/* Lector de la caja negra de INAV (LOGxxxxx.TXT). Funciona dentro del navegador, en un hilo aparte:
   el archivo nunca sale del ordenador. Formato "Blackbox" v2, el mismo de Betaflight/INAV. */
'use strict';
const HZ = 25;
const CAMPOS = { // nombre propio: [campo de INAV, divisor]
  alabeo: ['attitude[0]', 10], cabeceo: ['attitude[1]', -10], rumbo: ['attitude[2]', 10],
  n: ['navPos[0]', 100], e: ['navPos[1]', 100], alt: ['navPos[2]', 100],
  vn: ['navVel[0]', 100], ve: ['navVel[1]', 100], vario: ['navVel[2]', 100],
  rcA: ['rcData[0]', 1], rcE: ['rcData[1]', 1], rcR: ['rcData[2]', 1], rcT: ['rcData[3]', 1],
  motor: ['motor[0]', 1], prof: ['servo[1]', 1], aler: ['servo[2]', 1], timon: ['servo[4]', 1], flap: ['servo[5]', 1],
  volt: ['vbat', 100], amp: ['amperage', 100] };

const sx = (v, b) => (v << (32 - b)) >> (32 - b);
class Roto extends Error {}

function leer(d, avisar = () => {}) {
  // ---- cabecera: líneas "H clave:valor" ----
  const hdr = {}; let p = 0; const N = d.length;
  while (d[p] === 72 && d[p + 1] === 32) {
    let j = d.indexOf(10, p); if (j < 0) j = N; let s = ''; for (let i = p + 2; i < j; i++) s += String.fromCharCode(d[i]);
    const c = s.indexOf(':'); hdr[s.slice(0, c)] = s.slice(c + 1).trim(); p = j + 1;
  }
  if (!hdr['Field I name']) throw Error('Este archivo no parece un registro de caja negra de INAV.');
  const lista = k => hdr[k] ? hdr[k].split(',').map(Number) : [], nombres = k => hdr[k] ? hdr[k].split(',') : [];
  const nomI = nombres('Field I name'), nI = nomI.length, sgn = lista('Field I signed'), ix = {}; nomI.forEach((n, i) => ix[n] = i);
  const preI = lista('Field I predictor'), encI = lista('Field I encoding'), preP = lista('Field P predictor'), encP = lista('Field P encoding');
  const nomS = nombres('Field S name'), encS = lista('Field S encoding'), nomG = nombres('Field G name'), preG = lista('Field G predictor'), encG = lista('Field G encoding'), encH = lista('Field H encoding');
  const minthr = +(hdr.minthrottle || 0), vref = +(hdr.vbatref || 0), minmotor = hdr.motorOutput ? lista('motorOutput')[0] : minthr;
  const [pnum, pden] = (hdr['P interval'] || '1/1').split('/').map(Number), pasoP = Math.floor(pden / pnum), T = ix.time, M0 = ix['motor[0]'];

  // ---- lectura de números ----
  const byte = () => { if (p >= N) throw new Roto('fin'); return d[p++]; };
  const uvb = () => { let r = 0, k = 1; for (let i = 0; i < 5; i++) { const b = byte(); r += (b & 127) * k; if (b < 128) return r; k *= 128; } throw new Roto('número'); };
  const svb = () => { const u = uvb() >>> 0; return (u >>> 1) ^ -(u & 1); };
  const b16 = () => { const a = byte(); return a | byte() << 8; };
  const val = new Float64Array(Math.max(nI, nomS.length, nomG.length, 4) + 16);
  function campos(enc) {
    const n = enc.length; let i = 0;
    while (i < n) {
      const e = enc[i];
      if (e === 0) val[i++] = svb();
      else if (e === 1) val[i++] = uvb();
      else if (e === 3) val[i++] = -sx(uvb(), 14);
      else if (e === 9) val[i++] = 0;
      else if (e === 6) { let j = i + 1; while (j < n && j < i + 8 && enc[j] === 6) j++; if (j - i === 1) val[i] = svb(); else { let h = byte(); for (let k = i; k < j; k++, h >>= 1) val[k] = h & 1 ? svb() : 0; } i = j; }
      else if (e === 7) {
        const l = byte(), s = l >> 6;
        if (s === 0) { val[i] = sx(l >> 4, 2); val[i + 1] = sx(l >> 2, 2); val[i + 2] = sx(l, 2); }
        else if (s === 1) { const b = byte(); val[i] = sx(l, 4); val[i + 1] = sx(b >> 4, 4); val[i + 2] = sx(b, 4); }
        else if (s === 2) { val[i] = sx(l, 6); val[i + 1] = sx(byte(), 6); val[i + 2] = sx(byte(), 6); }
        else for (let k = 0; k < 3; k++) { const t = l >> (k * 2) & 3; if (t === 0) val[i + k] = sx(byte(), 8); else if (t === 1) val[i + k] = sx(b16(), 16); else if (t === 2) { const a = b16(); val[i + k] = sx(a | byte() << 16, 24); } else { const a = b16(); val[i + k] = a | b16() << 16; } }
        i += 3;
      } else if (e === 8) {
        let sel = byte(), nib = 0, buf = 0;
        for (let k = 0; k < 4; k++, sel >>= 2) {
          const t = sel & 3; let v = 0;
          if (t === 1) { if (!nib) { buf = byte(); v = sx(buf >> 4, 4); nib = 1; } else { v = sx(buf, 4); nib = 0; } }
          else if (t === 2) { if (!nib) v = sx(byte(), 8); else { let c = buf << 4 & 255; buf = byte(); c |= buf >> 4; v = sx(c, 8); } }
          else if (t === 3) { const c1 = byte(), c2 = byte(); if (!nib) v = sx(c1 << 8 | c2, 16); else { v = sx(buf << 12 | c1 << 4 | c2 >> 4, 16); buf = c2; } }
          val[i + k] = v;
        }
        i += 4;
      } else throw Error(`Codificación ${e} desconocida: el registro es de una versión que no conozco.`);
    }
  }

  // ---- columnas que se guardan (crecen según haga falta) ----
  const cols = [], pos = []; for (const k in CAMPOS) if (CAMPOS[k][0] in ix) { cols.push(k); pos.push(ix[CAMPOS[k][0]]); }
  const accZ = ix['accSmooth[2]']; let cap = 1 << 16, nf = 0, times = new Float64Array(cap), g = new Float32Array(cap), C = cols.map(() => new Float32Array(cap));
  const crecer = () => { cap *= 2; const c = (a, K) => { const b = new K(cap); b.set(a); return b; }; times = c(times, Float64Array); g = c(g, Float32Array); C = C.map(a => c(a, Float32Array)); };

  let prev = new Float64Array(nI), prev2 = new Float64Array(nI), out = new Float64Array(nI), hay = false, home = [0, 0], rotos = 0, cerrado = false, ultT = 0, hayT = false, marca = 0;
  const slow = [], gps = [], valido = new Uint8Array(256); for (const c of 'IPSGHE') valido[c.charCodeAt(0)] = 1;
  const arreglar = (pre, esI) => {
    for (let i = 0; i < nI; i++) {
      let v = val[i];
      switch (pre[i]) {
        case 1: v += prev[i]; break; case 2: v += 2 * prev[i] - prev2[i]; break; case 3: v += Math.trunc((prev[i] + prev2[i]) / 2); break;
        case 4: v += minthr; break; case 5: v += esI ? out[M0] : prev[M0]; break; case 6: if (!esI) v = prev[i] + pasoP; break;
        case 8: v += 1500; break; case 9: v += vref; break; case 11: v += minmotor; break;
      }
      out[i] = sgn[i] ? v | 0 : v >>> 0;
    }
  };
  while (p < N) {
    const ini = p; let tipo = 0;
    if (p > marca) { avisar(p / N); marca = p + N / 40; }
    try {
      tipo = byte();
      if (tipo === 73) { campos(encI); arreglar(preI, true); }
      else if (tipo === 80) { if (!hay) throw new Roto('P sin I'); campos(encP); arreglar(preP, false); }
      else if (tipo === 83) { campos(encS); const o = { _t: hayT ? ultT : null }; nomS.forEach((n, i) => o[n] = val[i]); slow.push(o); }
      else if (tipo === 72) { campos(encH); home = [val[0], val[1]]; }
      else if (tipo === 71) { campos(encG); const o = {}; nomG.forEach((n, i) => { let v = val[i]; if (preG[i] === 10) v += hayT ? ultT : 0; else if (preG[i] === 7) v += n.endsWith('[0]') ? home[0] : home[1]; o[n] = v; }); gps.push(o); }
      else if (tipo === 69) {
        const ev = byte();
        if (ev === 255) { cerrado = true; break; }
        else if (ev === 0 || ev === 40) uvb(); else if (ev === 14 || ev === 30) { uvb(); uvb(); }
        else if (ev === 13) { if (byte() & 128) p += 4; else svb(); } else throw new Roto('evento');
      } else throw new Roto('byte');
      if (p < N && !valido[d[p]]) throw new Roto('fotograma');
      if (tipo === 73 || tipo === 80) {
        const t = out[T]; ultT = t; hayT = true;
        // el tiempo solo puede avanzar: lo demás es basura de un registro cortado
        if (!nf || (t > times[nf - 1] && t - times[nf - 1] < 5e6)) {
          if (nf === cap) crecer(); times[nf] = t; if (accZ !== undefined) g[nf] = out[accZ]; for (let k = 0; k < cols.length; k++) C[k][nf] = out[pos[k]]; nf++;
        }
        if (tipo === 80) { const a = prev2; prev2 = prev; prev = out; out = a; } else { prev = out; out = new Float64Array(nI); prev2 = prev.slice(); }
        hay = true;
      }
    } catch (e) {
      if (!(e instanceof Roto)) throw e;
      rotos++; const s = d.indexOf(73, ini + 1); if (s < 0) break; p = s; hay = false;
    }
  }
  if (nf < 50) throw Error('El registro está vacío o demasiado dañado para leerlo.');

  // ---- resumen a 25 datos por segundo ----
  const t0 = times[0], t1 = times[nf - 1], dur = (t1 - t0) / 1e6, n = Math.floor(dur * HZ) + 1, D = { t: new Float32Array(n), g: new Float32Array(n) };
  const busca = t => { let l = 0, h = nf; while (l < h) { const m = l + h >> 1; times[m] < t ? l = m + 1 : h = m; } return Math.min(l, nf - 1); };
  const G1 = +(hdr.acc_1G || 2048); for (const k in CAMPOS) D[k] = new Float32Array(n); let ult = 0;
  for (let k = 0; k < n; k++) {
    const i = busca(t0 + k * 1e6 / HZ); D.t[k] = k / HZ; cols.forEach((c, j) => D[c][k] = C[j][i] / CAMPOS[c][1]);
    let pico = g[i]; for (let q = ult + 1; q <= i; q++) if (Math.abs(g[q]) > Math.abs(pico)) pico = g[q]; D.g[k] = pico / G1; ult = i; // la carga: el pico, para no perder golpes
  }
  const Q = gps.filter(q => q.GPS_fixType >= 1 && q.time >= t0 && q.time <= t1 && Math.abs(q['GPS_coord[0]']) > 1000);
  const GP = { t: Q.map(q => (q.time - t0) / 1e6), lat: Q.map(q => q['GPS_coord[0]'] / 1e7), lon: Q.map(q => q['GPS_coord[1]'] / 1e7), alt: Q.map(q => q.GPS_altitude), vel: Q.map(q => q.GPS_speed * .036), sat: Q.map(q => q.GPS_numSat), hdop: Q.map(q => q.GPS_hdop / 100) };
  // lat/lon del origen de navPos: mediana de la diferencia entre el GPS y la posición de INAV
  let origen = null;
  if (Q.length && 'navPos[0]' in ix) {
    const la = [], lo = [], cn = C[cols.indexOf('n')], ce = C[cols.indexOf('e')], med = a => { a.sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
    Q.forEach((q, j) => { const i = busca(q.time); la.push(GP.lat[j] - cn[i] / 100 / 111320); lo.push(GP.lon[j] - ce[i] / 100 / (111320 * Math.cos(GP.lat[j] * Math.PI / 180))); }); origen = [med(la), med(lo)];
  }
  // modos, radio y viento
  let modos = []; const radio = [], viento = []; let ant = 0;
  for (const s of slow) {
    const t = s._t === null ? 0 : (s._t - t0) / 1e6; if (t < ant || t > dur) break; ant = t;
    if (s.failsafePhase > 7) continue; // valor imposible en INAV: dato roto, no un corte de radio
    const m = modo(s.activeFlightModeFlags || 0), r = s.rxSignalReceived && !s.failsafePhase ? 1 : 0;
    if (!modos.length || modos.at(-1)[1] !== m) modos.push([t, m]);
    if (!radio.length || radio.at(-1)[1] !== r) radio.push([t, r]);
    if ('wind[0]' in s) { const w = [t, s['wind[0]'] / 100, s['wind[1]'] / 100], u = viento.at(-1); if (!u || u[1] !== w[1] || u[2] !== w[2]) viento.push(w); }
  }
  const lim = []; modos.forEach(([t, m], i) => { if ((modos[i + 1]?.[0] ?? dur) - t >= .1 && lim.at(-1)?.[1] !== m) lim.push([t, m]); }); if (lim.length) modos = lim; // INAV pasa unos ms por estados intermedios
  return { v: 1, inicio: hdr['Log start datetime'] || '', firmware: hdr['Firmware revision'] || '', dur, hz: HZ, d: D, gps: GP, origen, modos, radio, viento, rotos, cerrado, minmotor: +(hdr.minthrottle || 1000), faltan: Object.keys(CAMPOS).filter(k => !cols.includes(k)) };
}

function modo(f) { // activeFlightModeFlags de INAV
  const on = b => f >>> b & 1;
  return on(9) ? 'FAILSAFE' : on(4) ? 'RTH' : on(11) ? 'MISIÓN' : on(7) ? 'LAUNCH' : on(12) ? (on(3) ? 'CRUISE' : 'COURSE HOLD') : on(5) ? 'POSHOLD' : on(8) ? 'MANUAL' : on(0) ? 'ANGLE' : on(1) ? 'HORIZON' : 'ACRO';
}

if (typeof WorkerGlobalScope !== 'undefined') onmessage = e => {
  try { const r = leer(new Uint8Array(e.data), x => postMessage({ avance: x })); postMessage({ ok: r }, Object.values(r.d).map(a => a.buffer)); }
  catch (x) { postMessage({ error: x.message }); }
};
if (typeof module !== 'undefined') module.exports = { leer };
