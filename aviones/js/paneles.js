// Los paneles del centro de control. Cada uno: título, contenido y cómo se dibuja en un instante.
import { $, clamp, es, lado, arriba, lienzo, pon, reloj, flapColor, rad, TIPO, MONO } from './util.js';
import { crearMini } from './escena.js';

const fila = (n, k) => `<dt>${n}</dt><dd data-k="${k}"></dd>`, q = (el, k) => el.querySelector(`[data-k="${k}"]`), pc = v => (v - 1500) / 5;

function horizonte(c, s) {
  const [g, w, h] = lienzo(c); if (!w) return; const cx = w / 2, cy = h / 2 + 2, E = h / 46; // píxeles por grado
  g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 8); g.clip();
  g.save(); g.translate(cx, cy); g.rotate(-s.alabeo * rad); g.translate(0, s.cabeceo * E);
  g.fillStyle = '#3f7fc4'; g.fillRect(-w * 2, -h * 6, w * 4, h * 6); g.fillStyle = '#5b3f22'; g.fillRect(-w * 2, 0, w * 4, h * 6); g.fillStyle = '#fff'; g.fillRect(-w * 2, -1, w * 4, 2);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 1.3; g.font = `500 10px ${TIPO}`; g.textBaseline = 'middle';
  for (let p = -80; p <= 80; p += 5) { if (!p || Math.abs(p - s.cabeceo) > 14) continue; const y = -p * E, a = p % 10 ? 11 : 24; g.beginPath(); g.moveTo(-a, y); g.lineTo(a, y); g.stroke(); if (!(p % 10)) { g.textAlign = 'right'; g.fillText(Math.abs(p), -a - 4, y); g.textAlign = 'left'; g.fillText(Math.abs(p), a + 4, y); } }
  g.restore();
  // escala de alabeo
  const R = h * .41; g.save(); g.translate(cx, cy); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 1.3;
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const x = Math.sin(a * rad), y = -Math.cos(a * rad), l = a % 30 ? 5 : 9; g.beginPath(); g.moveTo(x * R, y * R); g.lineTo(x * (R + l), y * (R + l)); g.stroke(); }
  g.rotate(clamp(-s.alabeo, -75, 75) * rad); g.beginPath(); g.moveTo(0, -R + 1); g.lineTo(-5, -R + 10); g.lineTo(5, -R + 10); g.fill(); g.restore();
  // avión fijo en el centro
  g.lineCap = 'round'; for (const [col, an] of [['#000', 6], ['#ffd640', 3]]) { g.strokeStyle = col; g.lineWidth = an; g.beginPath(); g.moveTo(cx - 36, cy); g.lineTo(cx - 15, cy); g.lineTo(cx - 8, cy + 7); g.moveTo(cx + 36, cy); g.lineTo(cx + 15, cy); g.lineTo(cx + 8, cy + 7); g.stroke(); } g.fillStyle = '#ffd640'; g.beginPath(); g.arc(cx, cy, 2.5, 0, 7); g.fill();
  // cintas: velocidad a la izquierda, altura a la derecha
  const cinta = (x, an, v, paso, px, der, dec) => { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, 0, an, h); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 1; g.font = `500 10px ${MONO}`; g.textAlign = der ? 'left' : 'right';
    for (let k = Math.ceil((v - cy / px) / paso) * paso; k <= v + cy / px; k += paso) { const y = cy + (v - k) * px, b = der ? x : x + an; g.beginPath(); g.moveTo(b, y); g.lineTo(b + (der ? 5 : -5), y); g.stroke(); if (Math.abs(y - cy) > 15 && y > 22) g.fillText(k, der ? x + 8 : x + an - 8, y); }
    g.fillStyle = '#000'; g.fillRect(x, cy - 12, an, 24); g.strokeStyle = '#fff'; g.strokeRect(x + .5, cy - 11.5, an - 1, 23); g.fillStyle = '#fff'; g.font = `600 13px ${MONO}`; g.textAlign = 'center'; g.fillText(es(v, dec), x + an / 2, cy + 1); };
  g.textBaseline = 'middle'; cinta(0, 40, s.vel, 10, 1.7, false, 0); cinta(w - 46, 46, s.alt, 10, 1.7, true, s.alt < 100 && s.alt > -10 ? 1 : 0);
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 40, 15); g.fillRect(w - 46, 0, 46, 15); g.fillStyle = '#fff'; g.font = `500 10px ${TIPO}`; g.fillText('km/h', 20, 8); g.fillText('m', w - 23, 8);
  // rumbo
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(40, h - 19, w - 86, 19); g.save(); g.beginPath(); g.rect(40, h - 19, w - 86, 19); g.clip(); g.fillStyle = '#fff'; const mx = 40 + (w - 86) / 2;
  for (let a = Math.ceil((s.rumbo - 50) / 15) * 15; a < s.rumbo + 50; a += 15) { const n = (a + 360) % 360, x = mx + (a - s.rumbo) * 1.9; if (Math.abs(x - mx) > 22) { g.font = `${n % 90 ? 400 : 700} 10px ${MONO}`; g.fillText(n % 90 ? n : 'NESO'[n / 90], x, h - 9); } } g.fillStyle = '#000'; g.fillRect(mx - 19, h - 19, 38, 19); g.fillStyle = '#fff'; g.font = `600 12px ${MONO}`; g.fillText(es(Math.round(s.rumbo) % 360) + '°', mx + 2, h - 9); g.restore();
  g.restore();
}

function palanca(c, vx, vy, ab, ar) {
  const [g, w, h] = lienzo(c), S = Math.min(w, h) - 16, x0 = (w - S) / 2, y0 = (h - S) / 2, p = v => clamp((v - 1000) / 1000, 0, 1) * S, cx = w / 2, cy = h / 2;
  g.strokeStyle = '#3b3b41'; g.lineWidth = 1; g.beginPath(); g.roundRect(x0, y0, S, S, 8); g.moveTo(cx, y0); g.lineTo(cx, y0 + S); g.moveTo(x0, cy); g.lineTo(x0 + S, cy); g.stroke();
  const X = x0 + p(vx), Y = y0 + S - p(vy); g.strokeStyle = '#f2f2f4'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(X, Y); g.stroke(); g.fillStyle = '#f2f2f4'; g.beginPath(); g.arc(X, Y, 7, 0, 7); g.fill();
}

function perfilFlap(c, p, tope) { // a la izquierda la bisagra, a la derecha el borde que baja
  const [g, w, H] = lienzo(c); if (!w) return; const hx = w * .42, hy = H * .33, len = Math.min(w * .40, H * .82), R = 9, at = a => [hx + Math.cos(a) * len, hy + Math.sin(a) * len], ang = p / 100 * tope * rad, mx = tope * rad;
  g.fillStyle = '#151517'; g.fillRect(0, 0, w, H); g.strokeStyle = '#50505a'; g.lineWidth = 1; g.setLineDash([3, 4]); for (const a of [0, mx]) { g.beginPath(); g.moveTo(hx, hy); g.lineTo(...at(a)); g.stroke(); } g.beginPath(); g.arc(hx, hy, len + 5, 0, mx); g.stroke(); g.setLineDash([]);
  if (ang > .01) { g.strokeStyle = flapColor(p); g.lineWidth = 3; g.beginPath(); g.arc(hx, hy, len + 5, 0, ang); g.stroke(); }
  g.fillStyle = '#ececef'; g.beginPath(); g.moveTo(0, hy - R * 1.9); g.quadraticCurveTo(hx * .6, hy - R * 1.7, hx - 3, hy - R - 3); g.arc(hx, hy, R + 3, -Math.PI / 2 - .25, Math.PI / 2 + .25, true); g.quadraticCurveTo(hx * .6, hy + R * 1.25, 0, hy + R * 1.2); g.closePath(); g.fill();
  g.save(); g.translate(hx, hy); g.rotate(ang); g.fillStyle = flapColor(p); g.beginPath(); g.arc(0, 0, R, Math.PI / 2, -Math.PI / 2); g.quadraticCurveTo(len * .5, -R * .75, len, -1); g.lineTo(len, 1); g.quadraticCurveTo(len * .5, R * .85, 0, R); g.fill(); g.restore();
  g.fillStyle = '#151517'; g.beginPath(); g.arc(hx, hy, 2.5, 0, 7); g.fill(); g.fillStyle = '#f2f2f4'; g.font = `500 22px ${MONO}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(`≈${es(p / 100 * tope)}°`, 10, H - 11);
}

function plano(c, s, F, L) {
  const [g, w, h] = lienzo(c); if (!w) return; const D = F.d, k = Math.min(w, h) * .43 / L.r, X = e => w / 2 + (e - L.cx) * k, Y = n => h / 2 + (-n - L.cz) * k; g.fillStyle = '#151517'; g.fillRect(0, 0, w, h);
  const camino = (a, b, col, an) => { g.strokeStyle = col; g.lineWidth = an; g.lineJoin = 'round'; g.beginPath(); for (let i = a; i <= b; i += 5) g.lineTo(X(D.e[i]), Y(D.n[i])); g.stroke(); };
  camino(0, D.t.length - 1, '#3f3f46', 1); camino(0, s.i, '#8d8d96', 1.2); camino(Math.max(0, s.i - 15 * F.hz), s.i, '#ff9e1f', 2.5);
  g.fillStyle = '#f2f2f4'; g.fillRect(X(L.x) - 3, Y(-L.z) - 3, 6, 6);
  g.save(); g.translate(X(s.e), Y(s.n)); g.rotate(s.rumbo * rad); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3.5); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  const m = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000].filter(v => v * k < w * .4).at(-1) || 5; g.strokeStyle = g.fillStyle = '#a3a3ab'; g.beginPath(); g.moveTo(10, h - 9); g.lineTo(10 + m * k, h - 9); g.stroke(); g.font = `11px ${TIPO}`; g.textAlign = 'left'; g.fillText(`${m} m`, 10, h - 14); g.textAlign = 'right'; g.fillText('N ↑', w - 9, 17);
}

export const PANELES = {
  horizonte: { n: 'Horizonte artificial', html: '<canvas style="height:176px"></canvas>', pinta: (el, s) => horizonte(el.querySelector('canvas'), s) },
  datos: { n: 'Datos de vuelo', html: `<div class="cifras"><div><small>Altura, m</small><span data-k="alt"></span></div><div><small>Suelo, km/h</small><span data-k="vel"></span></div></div><dl>${fila('Aire, estimada', 'aire')}${fila('Sube / baja', 'vario')}${fila('Al despegue', 'dist')}${fila('Alabeo', 'rol')}${fila('Cabeceo', 'cab')}${fila('Rumbo', 'rum')}${fila('Carga', 'g')}${fila('Viento', 'viento')}</dl>`,
    pinta(el, s, { F }) { pon(q(el, 'alt'), es(s.alt, 1)); pon(q(el, 'vel'), es(s.vel)); pon(q(el, 'aire'), F.viento.length ? `${es(s.aire)} km/h` : 'sin dato'); pon(q(el, 'vario'), `${s.vario > .05 ? '+' : ''}${es(s.vario, 1)} m/s`); pon(q(el, 'dist'), `${es(s.dist)} m`); pon(q(el, 'rol'), lado(s.alabeo, '°')); pon(q(el, 'cab'), arriba(s.cabeceo, '°', 'morro arriba', 'morro abajo')); pon(q(el, 'rum'), `${es(Math.round(s.rumbo) % 360)}° ${['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(s.rumbo / 45) % 8]}`); pon(q(el, 'g'), `${es(s.g, 1)} g`); pon(q(el, 'viento'), F.viento.length ? `${es(Math.hypot(...s.viento) * 3.6)} km/h` : 'sin dato'); } },
  bateria: { n: 'Motor y batería', html: `<div class="cifras"><div><small>Batería estimada, %</small><span data-k="bat"></span></div><div><small>Motor, %</small><span data-k="mot"></span></div></div><div class="carga"><i data-k="barra"></i></div><dl>${fila('Corriente', 'amp')}${fila('Gastado', 'mah')}${fila('Tensión', 'volt')}<dt>Batería al despegar, %</dt><dd><input type="number" min="1" max="100" data-k="ini" aria-label="Batería al despegar, en %"></dd></dl><p class="ojo" data-k="ojo" hidden></p>`,
    monta(el, x) { q(el, 'ini').onchange = e => x.batInicial(clamp(+e.target.value || 100, 1, 100)); },
    pinta(el, s, { F, aj }) { const b = clamp(F.batIni - F.mah[s.i] / aj.capacidad * 100, 0, 100); pon(q(el, 'bat'), es(b)); q(el, 'barra').style.width = b + '%'; pon(q(el, 'mot'), es(clamp((s.motor - 1000) / 10, 0, 100))); pon(q(el, 'amp'), `${es(s.amp, 1)} A`); pon(q(el, 'mah'), `${es(F.mah[s.i])} mAh`); pon(q(el, 'volt'), `${es(s.volt, 1)} V`); const i = q(el, 'ini'); if (document.activeElement !== i && i.value !== String(F.batIni)) i.value = F.batIni; const o = q(el, 'ojo'); o.hidden = !F.voltMal; pon(o, F.voltMal || ''); } },
  avion: { n: 'Avión visto desde atrás', html: '<canvas style="height:70px"></canvas><div class="pie"><span>Ala izquierda</span><span data-k="r"></span><span>Ala derecha</span></div>',
    monta(el) { el.mini = crearMini(el.querySelector('canvas')); }, pinta(el, s, { F, aj, t }) { el.mini.pintar(s, t, F, aj); pon(q(el, 'r'), lado(s.alabeo, '°')); } },
  flaps: { n: 'Flaps, de perfil', html: '<canvas style="height:84px"></canvas><div class="pie"><span data-k="f"></span><span data-k="e"></span></div>', pinta(el, s, { aj }) { perfilFlap(el.querySelector('canvas'), s.flapP, aj.flapMax); pon(q(el, 'f'), s.flapP < 2 ? 'Recogidos' : s.flapP > 97 ? 'Abajo del todo' : `${es(s.flapP)} % del recorrido`); pon(q(el, 'e'), aj.flapMedido ? '' : 'Grados estimados'); } },
  plano: { n: 'Plano del recorrido', html: '<canvas style="height:190px"></canvas>', pinta: (el, s, { F, L }) => plano(el.querySelector('canvas'), s, F, L) },
  mando: { n: 'Tu mando', html: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><canvas style="height:92px"></canvas><canvas style="height:92px"></canvas></div><dl>${fila('Gas', 'T')}${fila('Timón', 'R')}${fila('Alerones', 'A')}${fila('Profundidad', 'E')}</dl>`,
    pinta(el, s) { const [a, b] = el.querySelectorAll('canvas'); palanca(a, s.rcR, s.rcT); palanca(b, s.rcA, s.rcE); pon(q(el, 'T'), `${es(clamp((s.rcT - 1000) / 10, 0, 100))} %`); pon(q(el, 'R'), lado(pc(s.rcR), ' %')); pon(q(el, 'A'), lado(pc(s.rcA), ' %')); pon(q(el, 'E'), arriba(pc(s.rcE), ' %', 'picar', 'subir')); } },
  superficies: { n: 'Superficies del avión', html: `<dl>${fila('Alerones', 'a')}${fila('Profundidad', 'p')}${fila('Timón', 't')}</dl>`, pinta(el, s) { pon(q(el, 'a'), lado(-pc(s.aler), ' %')); pon(q(el, 'p'), arriba(pc(s.prof), ' %', 'arriba', 'abajo')); pon(q(el, 't'), lado(-pc(s.timon), ' %')); } },
  gps: { n: 'GPS', html: `<dl>${fila('Latitud', 'la')}${fila('Longitud', 'lo')}${fila('Altitud', 'al')}${fila('Satélites', 'sa')}${fila('Precisión (HDOP)', 'hd')}</dl>`, pinta(el, s, { F }) { const G = F.gps, i = s.gi, v = i < 0 ? ['–', '–', '–', '–', '–'] : [es(G.lat[i], 6), es(G.lon[i], 6), `${es(G.alt[i])} m`, es(G.sat[i]), es(G.hdop[i], 2)]; ['la', 'lo', 'al', 'sa', 'hd'].forEach((k, j) => pon(q(el, k), v[j])); } },
  resumen: { n: 'Resumen del vuelo', html: `<dl>${fila('En el aire', 'a')}${fila('Altura máxima', 'b')}${fila('Velocidad máxima', 'c')}${fila('Más lejos', 'd')}${fila('Recorrido', 'e')}${fila('Gastado', 'f')}${fila('Corriente máxima', 'g')}${fila('Carga máxima', 'h')}</dl>`, pinta(el, s, { F }) { const R = F.res; pon(q(el, 'a'), `${reloj(R.aire, false)} min`); pon(q(el, 'b'), `${es(R.alt)} m`); pon(q(el, 'c'), `${es(R.vel)} km/h`); pon(q(el, 'd'), `${es(R.dist)} m`); pon(q(el, 'e'), `${es(R.km, 1)} km`); pon(q(el, 'f'), `${es(R.mah)} mAh`); pon(q(el, 'g'), `${es(R.amp, 1)} A`); pon(q(el, 'h'), `${es(R.g, 1)} g`); } }
};

// Gráficas disponibles. tipo 0: desde cero; 1: centrada; 2: se ajusta sola
export const GRAFICAS = {
  alt: { n: 'Altura', tipo: 0, min: 10, c: '#6ea8fe', v: s => `${es(s.alt, 1)} m` }, vel: { n: 'Vel. suelo', tipo: 0, min: 30, c: '#f2f2f4', v: s => `${es(s.vel)} km/h` }, aire: { n: 'Vel. aire', tipo: 0, min: 30, c: '#bcd4f5', v: s => `≈${es(s.aire)} km/h` },
  gasP: { n: 'Motor', tipo: 0, max: 100, c: '#ff9e1f', v: s => `${es(clamp((s.motor - 1000) / 10, 0, 100))} %` }, flapP: { n: 'Flaps', tipo: 0, max: 100, c: '#ffd640', v: s => `${es(s.flapP)} %` },
  alabeo: { n: 'Alabeo', tipo: 1, max: 60, c: '#ff9e1f', e: ['derecha', 'izquierda'], v: s => lado(s.alabeo, '°') }, cabeceo: { n: 'Cabeceo', tipo: 1, max: 30, c: '#6ea8fe', e: ['arriba', 'abajo'], v: s => arriba(s.cabeceo, '°', 'arriba', 'abajo') },
  vario: { n: 'Sube / baja', tipo: 1, max: 6, c: '#f2f2f4', e: ['sube', 'baja'], v: s => `${es(s.vario, 1)} m/s` }, palA: { n: 'Pal. alerones', tipo: 1, max: 100, c: '#f2f2f4', e: ['derecha', 'izquierda'], v: s => lado(pc(s.rcA), ' %') }, palE: { n: 'Pal. profund.', tipo: 1, max: 100, c: '#f2f2f4', e: ['picar', 'subir'], v: s => arriba(pc(s.rcE), ' %', 'picar', 'subir') },
  amp: { n: 'Corriente', tipo: 0, min: 5, c: '#ff9e1f', v: s => `${es(s.amp, 1)} A` }, volt: { n: 'Tensión', tipo: 2, min: 1, c: '#6ea8fe', v: s => `${es(s.volt, 2)} V` }, g: { n: 'Carga', tipo: 1, max: 4, c: '#f2f2f4', e: ['', ''], v: s => `${es(s.g, 1)} g` }, dist: { n: 'Distancia', tipo: 0, min: 50, c: '#bcd4f5', v: s => `${es(s.dist)} m` }
};
