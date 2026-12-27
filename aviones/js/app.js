import { $, clamp, es, reloj, bis, pon, lienzo, TIPO, MONO } from './util.js';
import { crearEscena } from './escena.js';
import { PANELES, GRAFICAS } from './paneles.js';
import * as almacen from './almacen.js';

const LOCAL = !!document.querySelector('meta[name="vuelos-locales"]'); // solo cuando lo sirve el visor del Mac
const VISTAS = {
  Completa: { izq: ['datos', 'bateria', 'plano'], der: ['horizonte', 'flaps', 'avion'], graf: ['alt', 'vel', 'gasP', 'flapP'] },
  Pilotar: { izq: [], der: ['horizonte', 'mando', 'flaps'], graf: [] },
  Analizar: { izq: ['datos'], der: ['bateria', 'flaps', 'resumen'], graf: ['alt', 'vel', 'aire', 'cabeceo', 'alabeo', 'gasP', 'flapP'] },
  'Solo mapa': { izq: [], der: [], graf: [] }
};
const BASE = { ...structuredClone(VISTAS.Completa), estela: 'auto', color: 'liso', cortina: false, relieve: true, nubes: true, ampliar: true, flapMax: 40, flapMedido: false, capacidad: 2000, celdas: 3, camara: 'seguir' };
let aj = structuredClone(BASE);
try { const g = JSON.parse(localStorage.getItem('aviones-vista')); if (g) { for (const k in BASE) if (typeof g[k] === typeof BASE[k]) aj[k] = g[k]; for (const k of ['izq', 'der']) aj[k] = aj[k].filter((x, i, a) => PANELES[x] && a.indexOf(x) === i); aj.der = aj.der.filter(x => !aj.izq.includes(x)); aj.graf = aj.graf.filter(x => GRAFICAS[x]); } } catch {}
const recordar = () => { try { localStorage.setItem('aviones-vista', JSON.stringify(aj)); } catch {} };
let F = null, L = null, ficha = null, t = 0, andando = false, ritmo = 1, sucio = true, escena = null, montados = {}, turno = 0;
const tocar = () => { sucio = true; };

/* ---------- preparar un vuelo ---------- */
const maxDe = (a, f = x => x) => { let m = -Infinity, k = 0; for (let i = 0; i < a.length; i++) { const v = f(a[i]); if (v > m) { m = v; k = i; } } return [m, k]; };
function preparar(f, fi) {
  F = f; ficha = fi; const D = F.d, G = F.gps, n = D.t.length, nuevo = () => new Float32Array(n);
  D.vel = nuevo(); D.aire = nuevo(); D.gasP = nuevo(); D.flapP = nuevo(); D.palA = nuevo(); D.palE = nuevo(); D.dist = nuevo(); F.mah = nuevo();
  // el 27-12 se movió el punto de flaps recogidos de 1580 a 1625: se reconoce por el valor más alto del registro
  const plano = maxDe(D.flap)[0] <= 1585 ? 1580 : 1625, sinFlap = F.faltan.includes('flap'); let q = 0, j = 0, a = -1, z = -1;
  for (let i = 0; i < G.t.length; i++) { if (a < 0 && G.vel[i] > 25) { const u = bis(G.t, G.t[i] + 5); let ok = u > i; for (let k = i; k <= u; k++) if (G.vel[k] <= 25) ok = false; if (ok) a = i; } if (G.vel[i] > 15) z = i; } // despegue: 5 s seguidos a más de 25 km/h
  const volo = a >= 0, t0 = volo ? Math.max(0, G.t[a] - 1.5) : 0, t1 = volo && z >= 0 ? G.t[z] : F.dur, i0 = Math.min(n - 1, Math.round(t0 * F.hz)), i1 = Math.min(n - 1, Math.round(t1 * F.hz));
  const ox = D.e[i0], on = D.n[i0]; let km = 0;
  for (let i = 0; i < n; i++) {
    while (j < F.viento.length - 1 && F.viento[j + 1][0] <= D.t[i]) j++; const w = F.viento[j] || [0, 0, 0];
    D.vel[i] = Math.hypot(D.vn[i], D.ve[i]) * 3.6; D.aire[i] = Math.hypot(D.vn[i] - w[1], D.ve[i] - w[2]) * 3.6; D.gasP[i] = clamp((D.motor[i] - 1000) / 10, 0, 100); D.flapP[i] = sinFlap ? 0 : clamp((plano - D.flap[i]) / (plano - 1225) * 100, 0, 100);
    D.palA[i] = (D.rcA[i] - 1500) / 5; D.palE[i] = (D.rcE[i] - 1500) / 5; D.dist[i] = Math.hypot(D.e[i] - ox, D.n[i] - on); F.mah[i] = q += D.amp[i] / 3.6 / F.hz; if (i > i0 && i <= i1) km += D.vel[i] / 3600 / F.hz;
  }
  let x1 = Infinity, x2 = -Infinity, z1 = Infinity, z2 = -Infinity; for (let i = i0; i <= i1; i++) { x1 = Math.min(x1, D.e[i]); x2 = Math.max(x2, D.e[i]); z1 = Math.min(z1, -D.n[i]); z2 = Math.max(z2, -D.n[i]); }
  L = { x: ox, z: -on, ini: Math.max(0, t0 - 4), t0, t1, volo, cx: (x1 + x2) / 2, cz: (z1 + z2) / 2, r: Math.max(60, (x2 - x1) / 2, (z2 - z1) / 2) };
  const [alt, ia] = maxDe(D.alt), [vel, iv] = maxDe(D.vel), [gm, ig] = maxDe(D.g, Math.abs), [amp] = maxDe(D.amp), [dist, id] = maxDe(D.dist); F.max = { alt, vel }; F.res = { aire: t1 - t0, alt, vel, g: gm, amp, dist, km, mah: q };
  F.batIni = fi.bat ?? 100;
  // tensión: se compara con lo que puede dar la batería
  const [vM] = maxDe(D.volt), vm = -maxDe(D.volt, v => -v)[0]; F.voltMal = F.faltan.includes('volt') ? '' : vM > aj.celdas * 4.35 || vm < aj.celdas * 2.5 ? `Tensión no fiable: de ${es(vm, 1)} a ${es(vM, 1)} V es imposible en una ${aj.celdas}S. La batería se estima con los mAh gastados.` : '';
  // momentos destacados
  const E = []; if (volo) E.push([t0, 'Despegue']); F.modos.forEach(([s, m]) => s > L.ini && E.push([s, m])); E.push([D.t[ia], `Altura máxima, ${es(alt)} m`]);
  if (volo) { E.push([D.t[iv], `Velocidad máxima, ${es(vel)} km/h`], [Math.max(0, D.t[ig] - 1.5), `Carga máxima, ${es(gm, 1)} g`], [D.t[id], `Más lejos, ${es(dist)} m`], [t1, 'Fin del vuelo']); }
  F.radio.forEach(([s, r]) => !r && E.push([s, 'Sin señal de radio']));
  if (volo && F.viento.length) { let c = -1; const auto = k => { const m = modoEn(D.t[k]); return m === 'RTH' || m === 'CRUISE' || m === 'MISIÓN'; }; for (let i = i0; i <= i1; i++) { const len = D.aire[i] < 36 && auto(i); if (len && c < 0) c = i; if ((!len || i === i1) && c >= 0) { if (i - c > 3 * F.hz) E.push([D.t[c], `Lento en automático, ${es((i - c) / F.hz)} s`]); c = -1; } } }
  F.ev = E.sort((x, y) => x[0] - y[0]);
}
const modoEn = tt => { let r = F.modos[0]?.[1] ?? '–'; for (const [s, m] of F.modos) if (s <= tt) r = m; else break; return r; };
const radioEn = tt => { let r = 1; for (const [s, m] of F.radio) if (s <= tt) r = m; else break; return r; };

function muestra(tt) {
  const D = F.d, x = clamp(tt * F.hz, 0, D.t.length - 1), i = Math.floor(x), j = Math.min(i + 1, D.t.length - 1), k = x - i, s = { i };
  for (const c in D) if (c !== 't') s[c] = c === 'rumbo' ? (D[c][i] + ((D[c][j] - D[c][i] + 540) % 360 - 180) * k + 360) % 360 : D[c][i] + (D[c][j] - D[c][i]) * k;
  s.g = D.g[i]; const w = F.viento[bis(F.viento.map(v => v[0]), tt)] || [0, 0, 0]; s.viento = [w[1], w[2]]; s.gi = F.gps.t.length ? bis(F.gps.t, tt) : -1; return s;
}

/* ---------- gráficas ---------- */
const ALTO = 38, M = 8; let fondo = null;
function dibujaBanda() {
  const [g, w, h] = lienzo($('banda')); const X = v => M + v / F.dur * (w - 2 * M);
  F.modos.forEach(([s, m], i) => { const e = F.modos[i + 1]?.[0] ?? F.dur, x = X(s), W = Math.max(1.5, X(e) - x - 1), man = m === 'MANUAL'; g.fillStyle = man ? '#29292d' : '#d9d9de'; g.beginPath(); g.roundRect(x, 3, W, 18, Math.min(4, W / 2)); g.fill(); g.font = `600 11px ${MONO}`; if (g.measureText(m).width + 10 < W) { g.fillStyle = man ? '#c4c4cb' : '#111'; g.fillText(m, x + 5, 16); } });
  cursor(g, X(t), h, true);
}
function cursor(g, x, h, asa) { g.fillStyle = '#000'; g.fillRect(x - 2, 0, 4, h); g.fillStyle = '#ff9e1f'; g.fillRect(x - 1, 0, 2, h); if (asa) { g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.roundRect(x - 4, 1, 8, h - 2, 4); g.stroke(); g.fill(); } }
function dibujaGraficas(s) {
  const c = $('graficas'); if (!aj.graf.length || !c.clientWidth) return; const [g, w, h] = lienzo(c), X = v => M + v / F.dur * (w - 2 * M), clave = [w, h, devicePixelRatio, aj.graf].join();
  if (!fondo || fondo.F !== F || fondo.clave !== clave) {
    fondo = document.createElement('canvas'); fondo.width = c.width; fondo.height = c.height; fondo.F = F; fondo.clave = clave; const b = fondo.getContext('2d'); b.scale(c.width / w, c.height / h);
    F.modos.forEach(([a, m], i) => { if (m === 'MANUAL') return; b.fillStyle = 'rgba(255,255,255,.045)'; b.fillRect(X(a), 0, X(F.modos[i + 1]?.[0] ?? F.dur) - X(a), h); });
    aj.graf.forEach((k, f) => {
      const d = F.d[k], o = GRAFICAS[k], y = f * ALTO + 4, H = ALTO - 8; let lo = 0, hi = o.max;
      if (o.tipo === 1) lo = -hi; else if (o.tipo === 0) hi ??= Math.max(o.min, maxDe(d)[0]); else { hi = maxDe(d)[0]; lo = -maxDe(d, v => -v)[0]; const e = Math.max(0, (o.min - hi + lo) / 2); hi += e; lo -= e; }
      const Y = v => y + H - (clamp(v, lo, hi) - lo) / (hi - lo) * H, base = o.tipo === 1 ? Y(0) : y + H; b.strokeStyle = '#303035'; b.lineWidth = 1; b.beginPath(); b.moveTo(M, Math.round(base) + .5); b.lineTo(w - M, Math.round(base) + .5); b.stroke();
      // un trazo vertical por píxel con el mínimo y el máximo: no se pierde ningún pico
      b.strokeStyle = o.c; b.lineWidth = 1.4; b.lineJoin = 'round'; b.beginPath(); const N = d.length, paso = Math.max(1, N / (w * 1.5)); for (let p = 0; p < N; p += paso) { let u = Infinity, v = -Infinity, e = Math.min(N, Math.floor(p + paso) || 1); for (let i = Math.floor(p); i < e; i++) { u = Math.min(u, d[i]); v = Math.max(v, d[i]); } const x = X(p / F.hz); b.lineTo(x, Y(u)); if (v !== u) b.lineTo(x, Y(v)); } b.stroke();
      b.font = `10px ${TIPO}`; b.fillStyle = '#8d8d96'; b.textAlign = 'right'; if (o.tipo === 1) { b.fillText(o.e[0], w - M, y + 7); b.fillText(o.e[1], w - M, y + H); } else b.fillText(es(hi), w - M, y + 7);
    });
  }
  g.drawImage(fondo, 0, 0, w, h); cursor(g, X(t), h); aj.graf.forEach((k, i) => pon($('etiquetas').children[i]?.lastChild, GRAFICAS[k].v(s)));
}
function montaGraficas() { $('etiquetas').innerHTML = aj.graf.map(k => `<div>${GRAFICAS[k].n}<b></b></div>`).join(''); $('graficas').style.height = aj.graf.length * ALTO + 'px'; $('graficas').hidden = $('etiquetas').hidden = !aj.graf.length; tocar(); }

/* ---------- paneles: mostrar, quitar y mover ---------- */
const ctx = { batInicial(v) { F.batIni = v; ficha.bat = v; if (ficha.guardado) almacen.guardar(limpia(ficha)).catch(() => {}); tocar(); } };
function montaPaneles() {
  for (const c of ['izq', 'der']) { $(c).replaceChildren(...aj[c].map(id => { if (!montados[id]) { const p = document.createElement('section'), d = PANELES[id]; p.className = 'panel'; p.dataset.id = id; p.innerHTML = `<h3 draggable="true" title="Arrastra para mover"><span>${d.n}</span><button class="x" aria-label="Quitar ${d.n}" title="Quitar">×</button></h3>${d.html}`; p.querySelector('.x').onclick = () => { colocar(id, null); }; d.monta?.(p, ctx); montados[id] = p; } return montados[id]; })); }
  medir();
}
function colocar(id, col, antes = null) { for (const c of ['izq', 'der']) aj[c] = aj[c].filter(x => x !== id); if (col) { const i = antes ? aj[col].indexOf(antes) : -1; aj[col].splice(i < 0 ? aj[col].length : i, 0, id); } recordar(); montaPaneles(); pintaAjustes(); }
let llevo = null; const quitaMarcas = () => { document.querySelectorAll('.antes,.final').forEach(e => e.classList.remove('antes', 'final')); };
document.addEventListener('dragstart', e => { const p = e.target.closest?.('.panel'); if (!p) return; llevo = p.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', llevo); e.dataTransfer.setDragImage(p, 20, 10); setTimeout(() => { p.classList.add('mueve'); $('control').classList.add('arrastrando'); }); });
document.addEventListener('dragend', () => { document.querySelectorAll('.mueve').forEach(e => e.classList.remove('mueve')); $('control').classList.remove('arrastrando'); quitaMarcas(); llevo = null; });
const destino = (c, y) => [...c.children].find(p => p.dataset.id !== llevo && y < p.getBoundingClientRect().top + p.offsetHeight / 2);
for (const id of ['izq', 'der']) { const c = $(id); c.addEventListener('dragover', e => { if (!llevo) return; e.preventDefault(); quitaMarcas(); const d = destino(c, e.clientY); d ? d.classList.add('antes') : c.classList.add('final'); }); c.addEventListener('drop', e => { if (!llevo) return; e.preventDefault(); const d = destino(c, e.clientY), k = llevo; colocar(k, id, d?.dataset.id); }); }

/* ---------- personalizar ---------- */
function pintaAjustes() {
  const seg = (n, v, op) => `<div class="seg" data-n="${n}" role="group">${op.map(([k, txt]) => `<button data-v="${k}" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}">${txt}</button>`).join('')}</div>`, a = $('ajustes'), y = a.scrollTop;
  a.innerHTML = `<h2>Vistas rápidas</h2><div class="rapidas">${Object.keys(VISTAS).map(k => `<button data-vista="${k}">${k}</button>`).join('')}</div>
    <h2>Paneles</h2>${Object.entries(PANELES).map(([k, p]) => `<div class="fila"><span>${p.n}</span>${seg('p:' + k, aj.izq.includes(k) ? 'izq' : aj.der.includes(k) ? 'der' : 'no', [['no', 'No'], ['izq', 'Izq.'], ['der', 'Der.']])}</div>`).join('')}<p>También puedes arrastrarlos por su título.</p>
    <h2>Gráficas</h2><div class="dos">${Object.entries(GRAFICAS).map(([k, g]) => `<label class="fila">${g.n}<input type="checkbox" data-g="${k}" ${aj.graf.includes(k) ? 'checked' : ''}></label>`).join('')}</div>
    <h2>Mapa</h2><div class="fila">${seg('estela', aj.estela, [['auto', 'Automática'], ['corta', 'Corta'], ['completa', 'Completa'], ['no', 'No']])}</div><div class="fila"><span>Color</span>${seg('color', aj.color, [['liso', 'Liso'], ['vel', 'Velocidad'], ['alt', 'Altura']])}</div>${aj.color === 'liso' ? '' : '<p>De oscuro (poco) a claro (mucho).</p>'}<label class="fila">Cortina hasta el suelo<input type="checkbox" data-cortina ${aj.cortina ? 'checked' : ''}></label><label class="fila">Ampliar el avión cuando está lejos<input type="checkbox" data-ampliar ${aj.ampliar ? 'checked' : ''}></label><label class="fila">Nubes<input type="checkbox" data-nubes ${aj.nubes ? 'checked' : ''}></label><label class="fila">Relieve real del terreno<input type="checkbox" data-relieve ${aj.relieve ? 'checked' : ''}></label>
    <h2>Tu avión</h2><label class="fila">Batería útil, mAh<input type="number" data-num="capacidad" min="100" max="30000" value="${aj.capacidad}"></label><label class="fila">Celdas de la batería<input type="number" data-num="celdas" min="1" max="12" value="${aj.celdas}"></label><label class="fila">Flaps a tope, grados<input type="number" data-num="flapMax" min="5" max="90" value="${aj.flapMax}"></label><p>Hasta que midas y escribas los grados, se suponen 40°.</p>
    <h2>Restablecer</h2><button data-reset>Volver a la vista original</button>`; a.scrollTop = y;
}
$('ajustes').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const n = b.parentElement.dataset.n;
  if (b.dataset.vista) { Object.assign(aj, structuredClone(VISTAS[b.dataset.vista])); } else if ('reset' in b.dataset) { const { flapMax, flapMedido, capacidad, celdas } = aj; aj = { ...structuredClone(BASE), flapMax, flapMedido, capacidad, celdas }; }
  else if (n?.startsWith('p:')) { const f = `[data-n="${n}"] [data-v="${b.dataset.v}"]`; colocar(n.slice(2), b.dataset.v === 'no' ? null : b.dataset.v); $('ajustes').querySelector(f)?.focus(); return; } else if (n) aj[n] = b.dataset.v; else return;
  aplicar();
};
$('ajustes').onchange = e => { const d = e.target.dataset; if (d.g) aj.graf = e.target.checked ? Object.keys(GRAFICAS).filter(k => k === d.g || aj.graf.includes(k)) : aj.graf.filter(k => k !== d.g); else if ('cortina' in d) aj.cortina = e.target.checked; else if ('relieve' in d) aj.relieve = e.target.checked; else if ('nubes' in d) aj.nubes = e.target.checked; else if ('ampliar' in d) aj.ampliar = e.target.checked; else if (d.num) { const v = +e.target.value; if (v >= +e.target.min && v <= +e.target.max) { aj[d.num] = v; if (d.num === 'flapMax') aj.flapMedido = true; if (d.num === 'celdas' && F) preparar(F, ficha); } } aplicar(); };
function aplicar() { recordar(); escena.opciones(aj); marcaRelieve(); montaPaneles(); montaGraficas(); pintaAjustes(); }
const abreAjustes = v => { $('ajustes').hidden = !v; $('personalizar').setAttribute('aria-expanded', v); if (v) pintaAjustes(); };
$('personalizar').onclick = () => abreAjustes($('ajustes').hidden);
document.addEventListener('pointerdown', e => { if (!$('ajustes').hidden && !e.target.closest('#ajustes,#personalizar')) abreAjustes(false); });

/* ---------- pantalla completa: toda la web o solo el mapa ---------- */
let pantalla = ''; const raiz = document.documentElement, nativa = () => document.fullscreenElement || document.webkitFullscreenElement;
function ponPantalla(v) {
  pantalla = v; $('control').classList.toggle('llena', v === 'todo'); $('control').classList.toggle('mapa', v === 'mapa'); abreAjustes(false);
  for (const [id, k, n] of [['completa', 'todo', 'Pantalla completa'], ['mapaGrande', 'mapa', 'Mapa a pantalla completa (tecla F)']]) { const b = $(id), on = v === k, txt = on ? 'Salir de la pantalla completa (Esc)' : n; b.classList.toggle('dentro', on); b.setAttribute('aria-pressed', on); b.title = txt; b.setAttribute('aria-label', txt); }
  medir();
}
async function cambiaPantalla(k) {
  const v = pantalla === k ? '' : k; ponPantalla(v); // en el iPhone no existe la pantalla completa del navegador: se amplía dentro de la página
  try { if (v && !nativa()) await (raiz.requestFullscreen?.() ?? raiz.webkitRequestFullscreen?.()); else if (!v && nativa()) await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.()); } catch {}
}
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if (!nativa() && pantalla) ponPantalla(''); });
$('completa').onclick = () => cambiaPantalla('todo'); $('mapaGrande').onclick = () => cambiaPantalla('mapa');
const marcaRelieve = () => { $('relieve').classList.toggle('on', aj.relieve); $('relieve').setAttribute('aria-pressed', aj.relieve); };
$('relieve').onclick = () => { aj.relieve = !aj.relieve; aplicar(); };

/* ---------- pintar ---------- */
function pintar() {
  const s = muestra(t), m = modoEn(t), r = radioEn(t), x = { F, L, aj, t }; escena.pintar(s, t, aj);
  for (const c of ['izq', 'der']) for (const id of aj[c]) PANELES[id].pinta(montados[id], s, x);
  pon($('modo'), m); pon($('radio'), r ? 'Radio OK' : 'Sin señal de radio'); $('radio').className = r ? '' : 'mal'; pon($('ahora'), reloj(t)); $('cursor').value = t; pon($('credito'), escena.credito && '© ' + escena.credito); if (pantalla === 'mapa') pon($('resumen'), `${m}   ${es(s.alt)} m   ${es(s.vel)} km/h`); dibujaBanda(); dibujaGraficas(s);
}
function medir() { const v = $('vista'); escena?.tamano(v.clientWidth, v.clientHeight); tocar(); }
new ResizeObserver(medir).observe($('vista')); new ResizeObserver(tocar).observe($('graficas'));
let antes = performance.now();
function bucle(ya) { const dt = Math.min(.1, (ya - antes) / 1000); antes = ya; if (F && !$('control').hidden) { if (andando) { t += dt * ritmo; if (t >= F.dur) { t = F.dur; play(false); } sucio = true; } if (sucio) { sucio = false; pintar(); } } requestAnimationFrame(bucle); }

/* ---------- controles ---------- */
function play(v) { if (!F) return; if (v && t >= F.dur - .05) t = L.ini; andando = v; pon($('play'), v ? 'Pausa' : 'Reproducir'); tocar(); }
const ir = v => { if (F) { t = clamp(v, 0, F.dur); tocar(); } };
const camara = c => { aj.camara = c; recordar(); escena.camara(c); document.querySelectorAll('#camaras button').forEach(b => { b.classList.toggle('on', b.dataset.c === c); b.setAttribute('aria-pressed', b.dataset.c === c); }); tocar(); };
$('camaras').onclick = e => e.target.dataset.c && camara(e.target.dataset.c); $('play').onclick = () => play(!andando); $('atras').onclick = () => ir(t - 5); $('alante').onclick = () => ir(t + 5); $('cursor').oninput = e => ir(+e.target.value);
for (const v of [.25, .5, 1, 2, 4, 8]) { const b = document.createElement('button'); b.textContent = `${String(v).replace('.', ',')}×`; b.className = v === 1 ? 'on' : ''; b.onclick = () => { ritmo = v; for (const x of $('ritmo').children) x.classList.toggle('on', x === b); }; $('ritmo').append(b); }
$('eventos').onchange = e => { if (e.target.value) ir(+e.target.value); e.target.value = ''; e.target.blur(); };
const roza = e => { const r = $('graficas').getBoundingClientRect(); ir((e.clientX - r.left - M) / (r.width - 2 * M) * F.dur); }; $('graficas').onpointerdown = e => { $('graficas').setPointerCapture(e.pointerId); roza(e); }; $('graficas').onpointermove = e => e.buttons && roza(e);
addEventListener('keydown', e => { if (e.code === 'Escape') { if (!$('ajustes').hidden) abreAjustes(false); else if (pantalla) cambiaPantalla(pantalla); return; } if (!F || $('control').hidden || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('select,input:not(#cursor)')) return; if (e.code === 'KeyF' && !e.repeat) cambiaPantalla('mapa'); if (e.code === 'Space' && !e.target.closest('button')) { e.preventDefault(); if (!e.repeat) play(!andando); } if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); ir(t + (e.code === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : .2)); } });
// los vuelos de la carpeta del Mac no están en el almacén: sus nombres se guardan aparte
const nombres = () => { try { return JSON.parse(localStorage.getItem('aviones-nombres')) || {}; } catch { return {}; } };
async function renombra(fi, n) { fi.nombre = n; if (fi.local) localStorage.setItem('aviones-nombres', JSON.stringify({ ...nombres(), [fi.id]: n })); else if (fi.guardado) await almacen.guardar(limpia(fi)); }
const regla = document.createElement('canvas').getContext('2d'), ajustaNombre = () => { regla.font = `600 15px ${TIPO}`; $('nombre').style.width = Math.max(60, regla.measureText($('nombre').value).width + 18) + 'px'; };
$('nombre').oninput = ajustaNombre; $('nombre').onchange = async e => { const n = e.target.value.trim(); e.target.value = n || ficha.nombre; ajustaNombre(); if (!n) return; document.title = n; try { await renombra(ficha, n); } catch { $('fecha').textContent = 'no se ha podido guardar el nombre'; } };
$('nombre').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.stopPropagation(); e.target.value = ficha.nombre; ajustaNombre(); e.target.blur(); } }; $('lapiz').onclick = () => { $('nombre').focus(); $('nombre').select(); };

/* ---------- abrir, subir y guardar ---------- */
const limpia = ({ guardado, local, ...f }) => f;
const fecha = s => { const d = new Date(s); return isNaN(d) || d.getFullYear() > 2035 || d.getFullYear() < 2015 ? 'sin fecha del GPS' : d.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }); };
function mostrar(f, fi) {
  try { escena ??= crearEscena($('gl'), LOCAL); } catch { throw Error('Tu navegador no puede mostrar gráficos 3D (WebGL). Prueba con otro.'); }
  escena.alCambiar(tocar); preparar(f, fi); fondo = null; t = L.ini; $('portada').hidden = true; $('control').hidden = false; escena.opciones(aj); marcaRelieve(); escena.cargar(F, L); camara(aj.camara); montaPaneles(); montaGraficas(); play(false);
  $('nombre').value = fi.nombre; ajustaNombre(); document.title = fi.nombre; $('fecha').textContent = fecha(F.inicio) + (L.volo ? '' : ' · en tierra') + (F.cerrado ? '' : ' · registro cortado'); $('cursor').max = F.dur; $('total').textContent = '/ ' + reloj(F.dur);
  $('eventos').innerHTML = '<option value="">un momento del vuelo</option>' + F.ev.map(([s, n]) => `<option value="${s}">${reloj(s, false)}  ${n}</option>`).join(''); scrollTo(0, 0); medir();
}
const crudo = f => { const D = {}; for (const k in f.d) if (!['vel', 'aire', 'gasP', 'flapP', 'palA', 'palE', 'dist'].includes(k)) D[k] = f.d[k]; const { mah, max, res, ev, batIni, voltMal, ...r } = f; return { ...r, d: D }; };
const espera = txt => { $('espera').hidden = !txt; if (txt) { pon($('esperaTxt'), txt); $('progreso').value = 0; } };
const avisa = txt => { const a = $('aviso'); a.hidden = !txt; a.textContent = txt || ''; };
const leer = buf => new Promise((ok, no) => { const w = new Worker(new URL('./lector.js', import.meta.url)); w.onmessage = ({ data: d }) => { if ('avance' in d) $('progreso').value = d.avance; else { w.terminate(); d.ok ? ok(d.ok) : no(Error(d.error)); } }; w.onerror = () => { w.terminate(); no(Error('No se pudo leer el archivo.')); }; w.postMessage(buf, [buf]); });
async function subir(archivos) {
  archivos = [...archivos]; if (!archivos.length) return; const mio = ++turno, fallos = []; avisa(''); play(false); let abre = null, puede = true;
  for (const a of archivos) {
    espera(`Leyendo ${a.name}`);
    try {
      const f = await leer(await a.arrayBuffer()), fi = { id: `${a.name}|${a.size}|${f.inicio}`, nombre: a.name.replace(/\.[^.]+$/, ''), archivo: a.name, inicio: f.inicio, subido: Date.now() };
      const ya = await almacen.fichas().then(l => l.find(x => x.id === fi.id)).catch(() => null); if (ya) { fi.nombre = ya.nombre; if (ya.bat) fi.bat = ya.bat; }
      const guarda = crudo(f); preparar(f, fi); Object.assign(fi, { aire: L.volo ? F.res.aire : 0, dur: F.dur, alt: F.res.alt, dist: F.res.dist, mini: dibujito() });
      try { await almacen.guardar(limpia(fi), guarda); fi.guardado = true; } catch { puede = false; } abre = [f, fi];
    } catch (e) { fallos.push(`${a.name}: ${e.message}`); }
  }
  espera(''); if (mio !== turno) return; F = null; $('archivo').value = '';
  if (abre && archivos.length === 1) { mostrar(...abre); if (!puede) $('fecha').textContent += ' · no se ha podido guardar en este navegador'; } else { await portada(); avisa(fallos.join(' ') + (puede ? '' : ' No se han podido guardar en este navegador.')); }
}
function dibujito() { const D = F.d, a = Math.round(L.t0 * F.hz), b = Math.round(L.t1 * F.hz), n = 220, p = []; for (let i = 0; i <= n; i++) { const k = Math.min(D.t.length - 1, Math.round(a + (b - a) * i / n)); p.push([(38 + (D.e[k] - L.cx) / L.r * 24).toFixed(1), (26 + (-D.n[k] - L.cz) / L.r * 24).toFixed(1)]); } return p.join(' '); }
async function abrir(fi) {
  const mio = ++turno; avisa(''); espera(`Abriendo ${fi.nombre}`);
  try { let f; if (fi.local) { const r = await fetch('api/txt/' + fi.id); if (!r.ok) throw Error('no se encuentra el archivo'); f = await leer(await r.arrayBuffer()); } else f = await almacen.datos(fi.id); if (!f) throw Error('ya no está guardado'); if (mio === turno) mostrar(f, fi); } catch (e) { avisa(`No se pudo abrir ${fi.nombre}: ${e.message}`); } espera('');
}
const orden = f => fecha(f.inicio).startsWith('sin') ? '' : f.inicio; // los que no tienen fecha, al final
async function portada() {
  play(false); if (pantalla) cambiaPantalla(pantalla); F = null; $('control').hidden = true; $('portada').hidden = false; abreAjustes(false); document.title = 'Vuelos'; escena?.cerrar(); const cont = $('lista'); let mios = [], mac = [];
  try { mios = (await almacen.fichas()).map(f => ({ ...f, guardado: true })).sort((a, b) => orden(b).localeCompare(orden(a))); } catch {}
  if (LOCAL) try { mac = (await (await fetch('api/vuelos')).json()).filter(x => x.ok).map(x => ({ id: x.id, local: true, nombre: nombres()[x.id] || x.nombre || x.id.split('/')[1], pie: `${x.id.replace('/', ' · ')} · ${es(x.mb, 1)} MB`, bat: +(x.nombre.match(/batería (\d+)/)?.[1]) || undefined })); } catch {}
  const una = f => { const d = document.createElement('div'), b = document.createElement('button'), n = document.createElement('b'), p = document.createElement('span'), x = document.createElement('div'); d.className = f.local ? 'ficha sin' : 'ficha'; b.className = 'abrir'; n.textContent = f.nombre; p.textContent = f.pie || [fecha(f.inicio), f.aire ? `${reloj(f.aire, false)} min en el aire` : 'en tierra', f.aire ? `${es(f.alt)} m de altura` : '', f.aire ? `${es(f.dist)} m de distancia` : ''].filter(Boolean).join(' · ');
    b.innerHTML = `<svg viewBox="0 0 76 52" aria-hidden="true">${f.aire && /^[\d., -]+$/.test(f.mini || '') ? `<polyline points="${f.mini}" fill="none" stroke="#d9d9de" stroke-width="1.3" stroke-linejoin="round"/>` : ''}</svg>`; x.append(n, p); b.append(x); b.onclick = () => abrir(f); d.append(b);
    const l = document.createElement('button'); l.className = 'ico renombrar'; l.title = 'Cambiar el nombre'; l.setAttribute('aria-label', `Cambiar el nombre de ${f.nombre}`); l.innerHTML = $('lapiz').innerHTML; d.append(l);
    l.onclick = () => { const c = document.createElement('input'); c.className = 'escribe'; c.value = f.nombre; c.maxLength = 80; c.setAttribute('aria-label', 'Nombre del vuelo'); b.hidden = l.hidden = true; d.prepend(c); c.focus(); c.select(); let ya = false; const fin = async g => { if (ya) return; ya = true; const v = c.value.trim(); if (g && v && v !== f.nombre) try { await renombra(f, v); n.textContent = v; } catch { avisa('No se ha podido guardar el nombre.'); } c.remove(); b.hidden = l.hidden = false; }; c.onblur = () => fin(true); c.onkeydown = e => { if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); }; };
    if (!f.local) { const q = document.createElement('button'); q.className = 'quitar'; q.textContent = 'Borrar'; q.setAttribute('aria-label', `Borrar ${f.nombre}`); q.onclick = async () => { if (q.textContent === 'Borrar') { q.textContent = '¿Seguro?'; setTimeout(() => q.textContent = 'Borrar', 3000); return; } await almacen.borrar(f.id); portada(); }; d.append(q); } return d; };
  const grupo = (tit, l) => { if (!l.length) return []; const h = document.createElement('h2'); h.textContent = tit; return [h, ...l.map(una)]; }; cont.replaceChildren(...grupo('Guardados en este navegador', mios), ...grupo('En la carpeta caja_negra de este Mac', mac));
}
document.querySelectorAll('[data-subir]').forEach(b => b.onclick = () => $('archivo').click()); $('archivo').onchange = e => subir(e.target.files); $('volver').onclick = portada;
const conArchivo = e => e.dataTransfer?.types.includes('Files'); let dentro = 0;
addEventListener('dragenter', e => { if (conArchivo(e)) { dentro++; $('soltar').hidden = false; } }); addEventListener('dragleave', e => { if (conArchivo(e) && --dentro <= 0) { dentro = 0; $('soltar').hidden = true; } }); addEventListener('dragover', e => conArchivo(e) && e.preventDefault()); addEventListener('drop', e => { if (!conArchivo(e)) return; e.preventDefault(); dentro = 0; $('soltar').hidden = true; subir(e.dataTransfer.files); });

window.vuelo = { get escena() { return escena; }, get L() { return L; }, ir, play, camara, subir, abrir, get t() { return t; }, get F() { return F; }, get aj() { return aj; } };
requestAnimationFrame(bucle); portada();
