import { createGlobe } from './globe.js';

const C = window.VIAJE;
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), slidesEl = $('#slides'), barsEl = $('#bars'), hint = $('#hint'), fx = $('#fx');

const PLANE_PATH = 'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z';
const PLANE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PLANE_PATH}"/></svg>`;
const CAR = '<span class="car" aria-hidden="true">🚗</span>';

// ---------- utilidades ----------
const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const fmtDec = (n, d = 1) => n.toFixed(d).replace('.', ',');
const plural = (n, s, p) => (n === 1 ? s : p);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const vibrate = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (_) {} };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function distKm(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Estimación de tiempo de vuelo: crucero ~800 km/h + ~25 min de despegue/aterrizaje
const flightHours = (km) => km / 800 + 0.42;
const fmtH = (h) => {
  let hh = Math.floor(h), mm = Math.round((h - hh) * 60 / 5) * 5;
  if (mm === 60) { hh++; mm = 0; }
  return mm ? `${hh} h ${mm} min` : `${hh} h`;
};

function countUp(el, to, dur = 1600, delay = 0, dec = 0) {
  if (!el) return;
  const t0 = performance.now() + delay;
  el.textContent = dec ? fmtDec(0, dec) : '0';
  const f = (now) => {
    const t = Math.min(1, Math.max(0, (now - t0) / dur));
    const e = 1 - Math.pow(1 - t, 4);
    el.textContent = dec ? fmtDec(to * e, dec) : fmt(to * e);
    if (t < 1) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}

function letters(text, startIndex = 0) {
  let i = startIndex;
  return text.split(' ').map((w) =>
    `<span class="w">${[...w].map((ch) => `<span class="ch" style="--i:${i++}">${esc(ch)}</span>`).join('')}</span>`
  ).join(' ');
}

// ---------- fechas ----------
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const parseD = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const dayNum = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
function rangeTxt(a, b) {
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()}–${b.getDate()} ${MES[a.getMonth()]}`;
  return `${a.getDate()} ${MES[a.getMonth()]} – ${b.getDate()} ${MES[b.getMonth()]}`;
}
const longDate = (d) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

// ---------- relación ----------
const start = parseD(C.inicio);
const today = new Date();
const days = dayNum(today) - dayNum(start);
const ymd = (() => {
  let y = today.getFullYear() - start.getFullYear(), m = today.getMonth() - start.getMonth(), d = today.getDate() - start.getDate();
  if (d < 0) { m--; d += new Date(today.getFullYear(), today.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { y, m, d };
})();

// ---------- viajes ----------
const O = C.origen;
const trips = C.viajes.map((t) => ({ ...t })).sort((a, b) => parseD(a.ida) - parseD(b.ida));
trips.forEach((t, i) => {
  t.idaD = parseD(t.ida);
  t.vueltaD = parseD(t.vuelta);
  t.dias = dayNum(t.vueltaD) - dayNum(t.idaD) + 1;
  t.car = t.transporte === 'coche';
  const prevStop = typeof t.desde === 'string' ? trips.slice(0, i).reverse().find((o) => o.codigo === t.desde) : null;
  t.from = prevStop || O;
  t.cont = !!prevStop;
  t.km = t.car && t.kmCarretera ? t.kmCarretera : distKm(t.from, t);
  t.hours = t.car ? (t.horasCarretera || t.km / 85) : flightHours(t.km);
  t.kmOrigen = distKm(O, t);
  t.vez = trips.slice(0, i).filter((o) => o.ciudad === t.ciudad).length + 1;
});
trips.forEach((t) => { t.returns = !trips.some((o) => o.from === t); });

// trayectos (ida, conexiones y vuelta a casa)
const legs = [];
trips.forEach((t) => {
  legs.push({ car: t.car, km: t.km, h: t.hours });
  if (t.returns) {
    const km = t.car && t.kmCarretera ? t.kmCarretera : distKm(t, O);
    legs.push({ car: t.car, km, h: t.car ? (t.horasCarretera || km / 85) : flightHours(km) });
  }
});
const flights = legs.filter((l) => !l.car);
const totalKm = legs.reduce((s, l) => s + l.km, 0);
const airHours = flights.reduce((s, l) => s + l.h, 0);
const roadHours = legs.filter((l) => l.car).reduce((s, l) => s + l.h, 0);

// viajes agrupados (Sofía → Zagreb cuenta como un viaje con dos paradas)
const groups = [];
trips.forEach((t) => {
  if (!t.cont || !groups.length) groups.push({ trips: [] });
  const g = groups[groups.length - 1];
  g.trips.push(t);
  t.group = groups.length;
});
groups.forEach((g) => {
  g.ida = g.trips[0].idaD;
  g.vuelta = g.trips[g.trips.length - 1].vueltaD;
  g.dias = dayNum(g.vuelta) - dayNum(g.ida) + 1;
  g.name = g.trips.map((t) => t.ciudad).join(' + ');
});
const N = groups.length;

// días de viaje (sin contar dos veces el día de conexión)
const travelDaySet = new Set();
trips.forEach((t) => { for (let d = dayNum(t.idaD); d <= dayNum(t.vueltaD); d++) travelDaySet.add(d); });
const travelDays = travelDaySet.size;
const monthCount = new Array(12).fill(0);
travelDaySet.forEach((d) => monthCount[new Date(d * 864e5).getUTCMonth()]++);
const topMonth = monthCount.indexOf(Math.max(...monthCount));

const countryFlags = [];
trips.forEach((t) => { if (!countryFlags.some((c) => c.pais === t.pais)) countryFlags.push({ pais: t.pais, bandera: t.bandera }); });
const countries = countryFlags.length;
const longest = groups.reduce((a, b) => (b.dias > a.dias ? b : a));
const farthest = trips.reduce((a, b) => (b.kmOrigen > a.kmOrigen ? b : a));
const repeats = [...new Set(trips.filter((t) => t.vez > 1).map((t) => t.ciudad))]
  .map((c) => ({ ciudad: c, n: trips.filter((t) => t.ciudad === c).length }));
const carTrips = trips.filter((t) => t.car);

// sorpresa
const S = C.sorpresa;
const sFrom = O;
const sKm = distKm(sFrom, S);
const departure = new Date(S.salida);
const back = S.regreso ? new Date(S.regreso) : null;
const sDias = back ? dayNum(back) - dayNum(departure) + 1 : S.dias;
const hhmm = (d) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const weekdayTxt = (d) => cap(d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));

// ---------- slides ----------
const slides = [];
const add = (s) => slides.push(s);

// 0 · Portada
add({
  theme: 'night', cls: 'cover', dur: 1, noHint: true,
  globe: (g) => g.cover(),
  html: `
    <div class="kicker rv" style="--d:.15s">Para ${esc(C.nombreCorto || C.nombre)} ❤</div>
    <h1 class="h1 rv mt16" style="--d:.3s">Nuestro<br><em>wrapped</em><br>de viajes</h1>
    <p class="lead rv mt16" style="--d:.5s">${ymd.y} ${plural(ymd.y, 'año', 'años')} · ${N} ${plural(N, 'viaje', 'viajes')} · <span class="accent">1 sorpresa</span></p>
    <div class="grow"></div>
    <div class="pill rv" style="--d:.9s">Toca para empezar <svg viewBox="0 0 24 24" width="18" height="18" style="transform:rotate(90deg)"><path d="${PLANE_PATH}"/></svg></div>`,
});

// 1 · Días juntos
add({
  theme: 'pink', dur: 3000,
  html: `
    <div class="kicker rv" style="--d:.1s">Desde el ${longDate(start)}</div>
    <h2 class="h2 rv mt12" style="--d:.25s">llevamos <em>juntos</em></h2>
    <div class="grow"></div>
    <div class="mega rv pop" style="--d:.45s" data-days>0</div>
    <div class="unit rv" style="--d:.6s">días</div>
    <div class="chips rv mt16" style="--d:1.4s"><span class="chip">${ymd.y} ${plural(ymd.y, 'año', 'años')}, ${ymd.m} ${plural(ymd.m, 'mes', 'meses')} y ${ymd.d} ${plural(ymd.d, 'día', 'días')}</span></div>
    <div class="grow"></div>
    <div class="tiles rv" style="--d:1.8s">
      <div class="tile"><b data-hours>0</b><small>horas</small></div>
      <div class="tile"><b>${fmt(days / 7)}</b><small>fines de semana</small></div>
      <div class="tile"><b>${fmt(days / 29.53)}</b><small>lunas llenas 🌕</small></div>
    </div>`,
  enter(el) {
    countUp($('[data-days]', el), days, 1900, 450);
    countUp($('[data-hours]', el), days * 24, 1600, 1800);
  },
});

// 2 · Número de viajes
add({
  theme: 'blue', dur: 1500 + trips.length * 160 + 600,
  html: `
    <div class="kicker rv" style="--d:.1s">Y en todo este tiempo</div>
    <h2 class="h2 rv mt12" style="--d:.25s">hemos hecho</h2>
    <div class="mega rv pop mt8" style="--d:.45s" data-n>0</div>
    <div class="unit rv" style="--d:.6s">${plural(N, 'viaje', 'viajes')} <em>juntos</em></div>
    <div class="chips rv mt12" style="--d:.8s"><span class="chip">${trips.length} destinos</span><span class="chip">${countries} países</span></div>
    <div class="grow"></div>
    <div class="stamps">
      ${trips.map((t, i) => `
        <div class="stamp" style="--r:${[-9, 7, -4, 11, -12, 5, -6, 9, -3][i % 9]}deg;--d:${(1 + i * 0.16).toFixed(2)}s;--c:${i % 2 ? '#c8ff3d' : '#ffffff'}">
          <small>${MES[t.idaD.getMonth()]} ${t.idaD.getFullYear()}</small><b>${esc(t.codigo)}</b><span>${t.car ? '🚗' : t.bandera}</span>
        </div>`).join('')}
    </div>
    <div class="grow"></div>
    <p class="lead rv" style="--d:${(1.2 + trips.length * 0.16).toFixed(2)}s">¿Te acuerdas de cada uno? Vamos a recordarlos ✈️</p>`,
  enter(el, tk) {
    countUp($('[data-n]', el), N, 900, 450);
    trips.forEach((_, i) => setTimeout(() => tk === token && vibrate(10), 1050 + i * 160));
  },
});

// 3..N · Cada destino
trips.forEach((t, i) => {
  const from = t.from;
  const ang = distKm(from, t) / 6371;
  const g = groups[t.group - 1];
  let kick = `Viaje ${t.group} de ${N} · ${cap(MESES[t.idaD.getMonth()])} ${t.idaD.getFullYear()}`;
  if (t.cont) kick = `Viaje ${t.group} de ${N} · ${g.trips.indexOf(t) + 1}ª parada`;
  else if (t.vez > 1) kick = `Viaje ${t.group} de ${N} · ¡Repetimos!`;
  const how = t.car
    ? `🚗 ${esc(from.ciudad)} → ${esc(t.ciudad)} · ~${fmtH(t.hours)} en coche`
    : `✈️ ${esc(from.codigo)} → ${esc(t.codigo)} · ~${fmtH(t.hours)} de vuelo`;
  const s = {
    theme: 'night', cls: 'trip', style: `--ac:${t.color || '#ff6fb1'}`,
    dur: 300 + 1300 + ang * 1500 + 500, manualReady: true,
    html: `
      <div class="kicker rv" style="--d:.1s">${kick}</div>
      <div class="route rv mt12" style="--d:.2s"><span>${esc(from.codigo)}</span><span class="line">${t.car ? CAR : PLANE}</span><span class="q">???</span></div>
      <h2 class="city">${letters(t.ciudad)} <span class="ch flag" style="--i:${t.ciudad.length + 1}">${t.bandera}</span></h2>
      <div class="country la" style="--d:.35s">${esc(t.pais)}${t.vez > 1 ? ` · ${t.vez}ª vez` : ''}</div>
      <div class="grow"></div>
      <div class="card la" style="--d:.55s">
        ${t.foto ? `<div class="polaroid"><img src="${esc(t.foto)}" alt=""></div>` : ''}
        <div class="stats3">
          <div><small>${t.car ? 'Carretera' : 'Distancia'}</small><b data-km>0</b><span>km</span></div>
          <div><small>Duración</small><b>${t.dias}</b><span>${plural(t.dias, 'día', 'días')}</span></div>
          <div><small>Cuándo</small><b>${rangeTxt(t.idaD, t.vueltaD)}</b> <span>${t.vueltaD.getFullYear()}</span></div>
        </div>
        <div class="fact">${how}</div>
      </div>`,
    enter(el, tk) {
      $('.q', el).textContent = '???';
      s._land = () => {
        if (tk !== token || el.classList.contains('landed')) return;
        el.classList.add('landed');
        $('.q', el).textContent = t.codigo;
        countUp($('[data-km]', el), t.km, 1200, 500);
        vibrate([14, 50, 14]);
        setTimeout(() => setReady(tk), 500);
      };
      setTimeout(() => { if (!globe) s._land(); }, 1600);
    },
    globe: (gl) => gl.flight(i, () => s._land && s._land()),
  };
  add(s);
});

// Resumen con todas las rutas
add({
  theme: 'night', dur: 3600,
  globe: (g) => g.all(),
  html: `
    <div class="kicker rv" style="--d:.1s">Si lo sumamos todo…</div>
    <div class="big-km rv mt8" style="--d:.25s"><b data-total>0</b><span>km</span></div>
    <div class="lead rv" style="--d:.4s">recorridos juntos <span style="opacity:.6">(ida y vuelta)</span></div>
    <div class="grow"></div>
    <div class="card rv" style="--d:2s">
      <div class="tiles">
        <div class="tile"><b>${countries}</b><small>${plural(countries, 'país', 'países')}</small></div>
        <div class="tile"><b>${travelDays}</b><small>días de viaje</small></div>
        <div class="tile"><b>${flights.length}</b><small>despegues</small></div>
      </div>
      <div class="flags mt12">${countryFlags.map((c) => c.bandera).join(' ')}</div>
      <div class="small mt12">Eso es el <b class="accent">${fmtDec((totalKm / 40075) * 100, 0)}%</b> de una vuelta al mundo 🌍</div>
      <div class="bar-earth"><i data-earth></i></div>
    </div>`,
  enter(el) {
    countUp($('[data-total]', el), totalKm, 2000, 300);
    const bar = $('[data-earth]', el);
    bar.style.width = '0';
    setTimeout(() => (bar.style.width = Math.min(100, (totalKm / 40075) * 100) + '%'), 1900);
  },
});

// Analíticas
{
  const tiles = [
    `<div class="bx wide"><small>El viaje más largo</small><b>${esc(longest.name)}</b><span>${longest.dias} días · ${rangeTxt(longest.ida, longest.vuelta)} ${longest.vuelta.getFullYear()}</span></div>`,
    `<div class="bx"><small>El más lejos</small><b>${esc(farthest.ciudad)}</b><span>${fmt(farthest.kmOrigen)} km de Málaga</span></div>`,
    `<div class="bx"><small>En el aire</small><b>~<span data-air>0</span> h</b><span>en ${flights.length} vuelos juntos</span></div>`,
  ];
  if (carTrips.length) tiles.push(`<div class="bx"><small>En carretera</small><b>~${fmtDec(roadHours, 0)} h</b><span>${carTrips.map((t) => `${esc(O.ciudad)} ⇄ ${esc(t.ciudad)}`).join(', ')}</span></div>`);
  repeats.forEach((r) => tiles.push(`<div class="bx"><small>Repetimos</small><b>${esc(r.ciudad)} ×${r.n}</b><span>nos tuvo que gustar</span></div>`));
  tiles.push(`<div class="bx wide"><small>Nuestro mes más viajero</small><b>${cap(MESES[topMonth])}</b><span>${monthCount[topMonth]} días de viaje en ${MESES[topMonth]}</span></div>`);
  add({
    theme: 'sun', dur: 1200 + tiles.length * 180 + 800,
    html: `
      <div class="kicker rv" style="--d:.1s">En números</div>
      <h2 class="h2 rv mt8" style="--d:.2s">Nuestras <em>estadísticas</em></h2>
      <div class="grow"></div>
      <div class="bento">
        ${tiles.map((h, i) => h.replace('class="bx', `style="--d:${(0.4 + i * 0.18).toFixed(2)}s" class="rv bx`)).join('')}
      </div>
      <div class="grow"></div>`,
    enter(el) { countUp($('[data-air]', el), airHours, 1500, 800); },
  });
}

// Ranking
{
  const uniq = [];
  trips.forEach((t) => { if (!uniq.some((u) => u.ciudad === t.ciudad)) uniq.push(t); });
  uniq.forEach((t) => { t.kmRank = t.car ? t.km : t.kmOrigen; });
  const sorted = uniq.sort((a, b) => b.kmRank - a.kmRank);
  const max = sorted[0]?.kmRank || 1;
  add({
    theme: 'lime', dur: 1400 + sorted.length * 200 + 800,
    html: `
      <div class="kicker rv" style="--d:.1s">Nuestro top · desde Málaga</div>
      <h2 class="h2 rv mt8" style="--d:.2s">Del más <em>lejano</em><br>al más cercano</h2>
      <div class="grow"></div>
      <ol class="rank${sorted.length > 5 ? ' compact' : ''}">
        ${sorted.map((t, i) => `
          <li class="rv" style="--d:${(0.45 + i * 0.16).toFixed(2)}s">
            <span class="n">${i + 1}</span>
            <div>
              <div class="row"><span>${t.bandera} ${esc(t.ciudad)}</span><small>${t.car ? '🚗 ' : ''}${fmt(t.kmRank)} km</small></div>
              <div class="bar"><i style="--w:${((t.kmRank / max) * 100).toFixed(1)}%;--d:${(0.7 + i * 0.16).toFixed(2)}s"></i></div>
            </div>
          </li>`).join('')}
      </ol>
      <div class="grow"></div>
      <p class="lead rv" style="--d:${(0.9 + sorted.length * 0.16).toFixed(2)}s">¿Y el favorito? <em>Todos</em>, porque fuimos juntos.</p>`,
  });
}

// Teaser
add({
  theme: 'dusk', dur: 3400,
  globe: (g) => g.mystery(),
  html: `
    <div class="kicker rv" style="--d:.2s">Pero esta historia…</div>
    <h2 class="h1 rv mt12" style="--d:.9s">…aún no ha <em class="accent">terminado</em></h2>
    <div class="grow"></div>
    <p class="lead rv" style="--d:2s">Hay un viaje más esperándonos.</p>
    <p class="h2 rv mt8" style="--d:2.6s">Y esta vez, el destino lo <em>descubres tú.</em></p>`,
});

// Rasca y gana
const scratchSlide = {
  theme: 'violet', dur: 0, manualReady: true,
  html: `
    <div class="kicker rv" style="--d:.1s">Nuestro próximo destino</div>
    <h2 class="h2 rv mt8" style="--d:.2s">Rasca para <em>descubrirlo</em></h2>
    <div class="grow"></div>
    <div class="scratch rv" style="--d:.35s" data-nonav>
      <div class="under">
        <div class="kicker">Nos vamos a…</div>
        <div class="flag mt12">${S.bandera}</div>
        <div class="dest">${esc(S.ciudad)}</div>
        <div class="country">${esc(S.pais)}</div>
      </div>
      <canvas></canvas>
      <div class="shine"></div>
    </div>
    <div class="grow"></div>
    <div class="after"><p class="h2">¡¡Nos vamos a <em>${esc(S.ciudad)}</em>!!</p></div>`,
  block: () => !scratchSlide.revealed,
  enter(el, tk) {
    if (!scratchSlide.inited) initScratch(scratchSlide);
    if (scratchSlide.revealed) setTimeout(() => setReady(tk), 600);
  },
};
add(scratchSlide);

// Vuelo al destino sorpresa
{
  let iv = 0;
  const sH = flightHours(sKm);
  const s = {
    theme: 'night', cls: 'trip', style: `--ac:${S.color || '#ffd84d'}`,
    dur: 300 + (1300 + (sKm / 6371) * 1500) * 1.5 + 900, manualReady: true,
    html: `
      <div class="kicker rv" style="--d:.1s">Próxima parada</div>
      <div class="route rv mt12" style="--d:.2s"><span>${esc(sFrom.codigo)}</span><span class="line">${PLANE}</span><span class="q">???</span></div>
      <h2 class="city">${letters(S.ciudad)} <span class="ch flag" style="--i:${S.ciudad.length + 1}">${S.bandera}</span></h2>
      <div class="country la" style="--d:.35s">${esc(S.pais)}</div>
      <div class="grow"></div>
      <div class="card la" style="--d:.55s">
        <div class="small">Despegamos el</div>
        <div style="font-size:24px;font-weight:800;letter-spacing:-.03em;line-height:1.15">${esc(weekdayTxt(departure))}<span style="font-size:17px;font-weight:600;opacity:.65"> a las ${hhmm(departure)}</span></div>
        <div class="countdown mt12">
          <div><b data-cd="d">0</b><small>días</small></div>
          <div><b data-cd="h">0</b><small>horas</small></div>
          <div><b data-cd="m">0</b><small>min</small></div>
          <div><b data-cd="s">0</b><small>seg</small></div>
        </div>
        <div class="fact">✈️ ${esc(sFrom.codigo)} → ${esc(S.codigo)} · ${fmt(sKm)} km · ~${fmtH(sH)}</div>
        ${back ? `<div class="small mt8">Vuelta el ${back.getDate()} ${MES[back.getMonth()]} a las ${hhmm(back)} · ${sDias} días juntos</div>` : ''}
      </div>`,
    enter(el, tk) {
      $('.q', el).textContent = '???';
      const tick = () => {
        let ms = Math.max(0, departure - Date.now());
        const d = Math.floor(ms / 864e5); ms -= d * 864e5;
        const h = Math.floor(ms / 36e5); ms -= h * 36e5;
        const m = Math.floor(ms / 6e4); ms -= m * 6e4;
        const sec = Math.floor(ms / 1e3);
        $('[data-cd=d]', el).textContent = d;
        $('[data-cd=h]', el).textContent = String(h).padStart(2, '0');
        $('[data-cd=m]', el).textContent = String(m).padStart(2, '0');
        $('[data-cd=s]', el).textContent = String(sec).padStart(2, '0');
      };
      tick();
      clearInterval(iv);
      iv = setInterval(tick, 1000);
      s._land = () => {
        if (tk !== token || el.classList.contains('landed')) return;
        el.classList.add('landed');
        $('.q', el).textContent = S.codigo;
        vibrate([20, 60, 20, 60, 20]);
        confetti();
        setTimeout(() => setReady(tk), 900);
      };
      setTimeout(() => { if (!globe) s._land(); }, 1600);
    },
    leave() { clearInterval(iv); },
    globe: (g) => g.flight(trips.length, () => s._land && s._land()),
  };
  add(s);
}

// Final: tarjeta de embarque
{
  const dd = String(start.getDate()).padStart(2, '0'), mm = String(start.getMonth() + 1).padStart(2, '0');
  const dateShort = `${String(departure.getDate()).padStart(2, '0')} ${MES[departure.getMonth()].toUpperCase()} ${departure.getFullYear()}`;
  let seed = start.getDate() * 31 + start.getMonth();
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const bars = Array.from({ length: 46 }, () => `<i style="width:${1 + Math.floor(rnd() * 4)}px;margin-right:${1 + Math.floor(rnd() * 3)}px"></i>`).join('');
  add({
    theme: 'dusk', dur: 1, noHint: true,
    html: `
      <div class="kicker rv" style="--d:.1s;text-align:center">Tu tarjeta de embarque</div>
      <div class="grow"></div>
      <div class="pass rv" style="--d:.3s">
        <div class="pass-head"><span>✈ NEVADOX AIRLINES</span><span>BOARDING PASS</span></div>
        <div class="pass-route">
          <div><b>${esc(sFrom.codigo)}</b><small>${esc(sFrom.ciudad)}</small></div>
          <div class="mid">${PLANE}</div>
          <div class="r"><b>${esc(S.codigo)}</b><small>${esc(S.ciudad)}</small></div>
        </div>
        <div class="pass-grid">
          <div class="wide"><small>Pasajera</small><b>${esc(C.nombre)}</b></div>
          <div><small>Vuelo</small><b>NX ${dd}${mm}</b></div>
          <div><small>Fecha</small><b>${esc(dateShort)}</b></div>
          <div><small>Salida</small><b>${hhmm(departure)}</b></div>
          <div><small>Puerta</small><b>❤</b></div>
          <div class="wide"><small>Asiento</small><b>Junto a mí</b></div>
          <div><small>Clase</small><b>Primera</b></div>
        </div>
        <div class="perf"></div>
        <div class="barcode">${bars}</div>
      </div>
      <div class="grow"></div>
      <p class="final-msg serif rv" style="--d:1s">${esc(C.mensajeFinal)}</p>
      <div class="rv mt16" style="--d:1.4s;text-align:center"><button class="btn" data-nonav data-replay>↺ Ver otra vez</button></div>`,
    enter(el) {
      $('[data-replay]', el).onclick = () => go(0);
    },
  });
}

// ---------- montaje ----------
slides.forEach((s) => {
  const el = document.createElement('section');
  el.className = `slide ${s.cls || ''}`;
  if (s.style) el.setAttribute('style', s.style);
  el.innerHTML = s.html;
  slidesEl.appendChild(el);
  s.el = el;
  barsEl.appendChild(document.createElement('i'));
});
const barEls = [...barsEl.children];

// Si el contenido de una pantalla no cabe en alto, se escala lo justo para que quepa
function fitSlides() {
  const H = slidesEl.clientHeight;
  if (!H) return;
  slides.forEach(({ el }) => {
    el.style.setProperty('--k', 1);
    const pb = parseFloat(getComputedStyle(el).paddingBottom) || 0;
    let need = 0;
    for (const c of el.children) {
      if (c.classList.contains('grow')) continue;
      need = Math.max(need, c.offsetTop + c.offsetHeight);
    }
    need += pb;
    const k = need > H ? H / need : 1;
    el.style.setProperty('--k', k < 0.995 ? k.toFixed(4) : 1);
  });
}
let fitTimer = 0;
const refit = () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitSlides, 120); };
fitSlides();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSlides);
window.addEventListener('resize', refit);
window.addEventListener('orientationchange', refit);
if (window.visualViewport) visualViewport.addEventListener('resize', refit);

// ---------- globo ----------
let globe = null;
createGlobe({
  canvas: $('#globe'), labelLayer: $('#labels'), origin: O, surprise: S,
  trips: trips.map((t) => ({ ...t, desde: t.from })),
})
  .then((g) => { globe = g; applyGlobe(slides[cur]); })
  .catch((e) => console.warn('Globo no disponible', e));

function applyGlobe(s) {
  if (!globe || !s) return;
  if (s.globe) { globe.show(true); s.globe(globe); } else globe.show(false);
}

// ---------- navegación ----------
let cur = -1, token = 0, enteredAt = 0;

function setReady(tk) {
  if (tk !== token) return;
  const s = slides[cur];
  if (!s.noHint && cur < slides.length - 1) hint.classList.add('show');
}

function go(i) {
  if (i < 0 || i >= slides.length || i === cur) return;
  const prev = slides[cur];
  if (prev) {
    prev.leave && prev.leave();
    const pel = prev.el;
    pel.classList.remove('active');
    setTimeout(() => { if (!pel.classList.contains('active')) pel.classList.remove('on', 'landed'); }, 650);
  }
  cur = i;
  const tk = ++token;
  enteredAt = performance.now();
  const s = slides[i];
  app.dataset.theme = s.theme;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(app).getPropertyValue('--c1') || '#05071c';
  s.el.classList.remove('on', 'landed');
  s.el.classList.add('active');
  requestAnimationFrame(() => requestAnimationFrame(() => tk === token && s.el.classList.add('on')));

  barEls.forEach((b, j) => {
    b.style.setProperty('--t', '0s');
    b.style.setProperty('--p', j < i ? 1 : 0);
  });
  const bar = barEls[i];
  void bar.offsetWidth;
  requestAnimationFrame(() => {
    bar.style.setProperty('--t', `${Math.max(0.3, (s.dur || 400) / 1000)}s`);
    bar.style.setProperty('--p', 1);
  });

  hint.classList.remove('show');
  s.enter && s.enter(s.el, tk);
  applyGlobe(s);
  if (!s.manualReady && s.dur) setTimeout(() => setReady(tk), s.dur);
}

let started = false, audio = null;
function firstInteraction() {
  if (started) return;
  started = true;
  try {
    const de = document.documentElement;
    if (de.requestFullscreen && matchMedia('(pointer:coarse)').matches) de.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  } catch (_) {}
  try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (_) {}
  if (C.musica) {
    audio = new Audio(C.musica);
    audio.loop = true;
    audio.volume = 0.7;
    audio.play().catch(() => {});
    const mute = $('#mute');
    mute.hidden = false;
    mute.onclick = () => { audio.muted = !audio.muted; mute.classList.toggle('muted', audio.muted); };
  }
}

function next() {
  const s = slides[cur];
  if (s.block && s.block()) return;
  if (performance.now() - enteredAt < 650) return; // evita saltos por doble toque
  if (cur === 0) firstInteraction();
  if (cur < slides.length - 1) { vibrate(8); go(cur + 1); }
}
function prev() {
  if (cur > 0) { vibrate(8); go(cur - 1); }
}

let down = null;
app.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now(), nonav: !!e.target.closest('[data-nonav]') };
});
app.addEventListener('pointerup', (e) => {
  if (!down) return;
  const d = down;
  down = null;
  if (d.nonav) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { dx < 0 ? next() : prev(); return; }
  if (Math.hypot(dx, dy) > 14 || performance.now() - d.t > 800) return;
  if (e.clientX < window.innerWidth * 0.28 && cur > 0) prev(); else next();
});
app.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') next();
  if (e.key === 'ArrowLeft') prev();
});

// ---------- rasca ----------
function initScratch(slide) {
  slide.inited = true;
  const wrap = $('.scratch', slide.el);
  const cv = $('canvas', wrap);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const planeP = new Path2D(PLANE_PATH);
  let w = 0, h = 0, dpr = 1, drawing = false, lx = 0, ly = 0, moves = 0, lastV = 0, scratched = false;

  function paint() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const r = wrap.getBoundingClientRect();
    w = r.width; h = r.height;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#b8871d'); g.addColorStop(.22, '#ffe9a8'); g.addColorStop(.45, '#d4a72c');
    g.addColorStop(.7, '#fff3c4'); g.addColorStop(1, '#a87818');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 1;
    for (let x = -h; x < w; x += 6) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke(); }
    ctx.fillStyle = 'rgba(110,70,0,.22)';
    ctx.font = '800 18px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let k = 0;
    for (let y = 22, row = 0; y < h; y += 40, row++) {
      for (let x = (row % 2) * 24 + 16; x < w; x += 48, k++) {
        if (k % 3 === 2) { ctx.fillText('?', x, y); continue; }
        ctx.save(); ctx.translate(x, y); ctx.rotate(0.8); ctx.scale(0.8, 0.8); ctx.translate(-12, -12); ctx.fill(planeP); ctx.restore();
      }
    }
    // placa central
    const bw = Math.min(w * 0.78, 260), bh = 96, bx = (w - bw) / 2, by = (h - bh) / 2;
    ctx.fillStyle = 'rgba(42,14,84,.92)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 22); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 26px "Bricolage Grotesque", sans-serif';
    ctx.fillText('RASCA AQUÍ', w / 2, h / 2 - 12);
    ctx.font = '500 15px "Bricolage Grotesque", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.fillText('con el dedo ✨', w / 2, h / 2 + 20);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = '#000';
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    wrap.classList.add('ready');
  }

  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function stroke(x, y) {
    ctx.lineWidth = Math.max(40, w * 0.13);
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(x + 0.01, y); ctx.stroke();
    lx = x; ly = y;
  }
  function check() {
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let clear = 0, tot = 0;
    for (let i = 3; i < d.length; i += 4 * 23) { tot++; if (d[i] < 80) clear++; }
    if (clear / tot > 0.52) reveal();
  }
  function reveal() {
    if (slide.revealed) return;
    slide.revealed = true;
    drawing = false;
    cv.classList.add('gone');
    wrap.removeAttribute('data-nonav');
    slide.el.classList.add('revealed');
    vibrate([40, 60, 40, 60, 160]);
    confetti();
    setTimeout(() => setReady(token), 900);
  }

  cv.addEventListener('pointerdown', (e) => {
    if (slide.revealed) return;
    drawing = true;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    [lx, ly] = pos(e);
    stroke(lx, ly);
    if (!scratched) { scratched = true; wrap.classList.add('started'); }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    let evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (!evs.length) evs = [e];
    for (const ev of evs) { const [x, y] = pos(ev); stroke(x, y); }
    const now = performance.now();
    if (now - lastV > 60) { vibrate(5); lastV = now; }
    if (++moves % 8 === 0) check();
  });
  const end = () => { if (drawing) { drawing = false; check(); } };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);

  paint();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!scratched && !slide.revealed) paint(); });
  window.addEventListener('resize', () => { if (!scratched && !slide.revealed) paint(); });
}

// ---------- confeti ----------
function confetti() {
  const ctx = fx.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth, H = window.innerHeight;
  fx.width = W * dpr; fx.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = ['#ff6fb1', '#ffd84d', '#7f9dff', '#3ee0c5', '#ffffff', '#c026d3', '#c8ff3d'];
  const P = Array.from({ length: 180 }, (_, i) => {
    const left = i % 2 === 0;
    return {
      x: left ? -10 : W + 10, y: H * (0.55 + Math.random() * 0.3),
      vx: (left ? 1 : -1) * (3 + Math.random() * 7.5), vy: -(10 + Math.random() * 10),
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.35,
      s: 6 + Math.random() * 7, c: cols[i % cols.length], heart: Math.random() < 0.22,
    };
  });
  const t0 = performance.now();
  let last = t0;
  const f = (now) => {
    const k = Math.min(2.5, (now - last) / 16.67);
    last = now;
    ctx.clearRect(0, 0, W, H);
    for (const p of P) {
      p.vy += 0.3 * k; p.vx *= Math.pow(0.985, k); p.vy *= Math.pow(0.995, k);
      p.x += p.vx * k; p.y += p.vy * k; p.r += p.vr * k;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      if (p.heart) {
        const s = p.s * 0.9;
        ctx.beginPath(); ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s, -s * 0.3, -s * 0.45, -s, 0, -s * 0.4);
        ctx.bezierCurveTo(s * 0.45, -s, s, -s * 0.3, 0, s * 0.35);
        ctx.fill();
      } else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (now - t0 < 4200) requestAnimationFrame(f); else ctx.clearRect(0, 0, W, H);
  };
  requestAnimationFrame(f);
}

if (new URLSearchParams(location.search).has('debug')) window.__viaje = { go, globe: () => globe, slides };

go(0);
