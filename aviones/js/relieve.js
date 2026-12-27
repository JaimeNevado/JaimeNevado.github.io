// Relieve real del terreno. España: modelo del IGN (5, 25 y 200 m por punto). Resto del mundo: Terrain Tiles (~30 m).
import { rad, clamp } from './util.js';

const WCS = 'https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&FORMAT=image/tiff';
const TERR = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

// se guarda en el navegador: la segunda vez no hace falta internet para el relieve
async function bajar(url) {
  let c = null; try { c = await caches.open('aviones-relieve'); const r = await c.match(url); if (r) return r; } catch {}
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Error('sin relieve'); if (c) c.put(url, r.clone()).catch(() => {}); return r;
}
// GeoTIFF sencillo: enteros de 16 bits sin comprimir, que es lo que entrega el IGN
function tiff(buf) {
  const v = new DataView(buf), le = v.getUint16(0) === 0x4949, o = v.getUint32(4, le), T = {};
  for (let i = 0; i < v.getUint16(o, le); i++) { const p = o + 2 + 12 * i, tipo = v.getUint16(p + 2, le), n = v.getUint32(p + 4, le), tam = { 3: 2, 4: 4, 12: 8 }[tipo]; if (!tam) continue; const q = n * tam <= 4 ? p + 8 : v.getUint32(p + 8, le); T[v.getUint16(p, le)] = Array.from({ length: n }, (_, k) => tipo === 3 ? v.getUint16(q + 2 * k, le) : tipo === 4 ? v.getUint32(q + 4 * k, le) : v.getFloat64(q + 8 * k, le)); }
  const w = T[256][0], h = T[257][0], d = new Float32Array(w * h); if (T[258][0] !== 16 || (T[259]?.[0] ?? 1) !== 1) throw Error('formato'); let k = 0;
  T[273].forEach((p, s) => { for (let b = 0; b < T[279][s] && k < d.length; b += 2) d[k++] = v.getInt16(p + b, le); });
  return { w, h, d, lo: T[33922][3], la: T[33922][4], dlo: T[33550][0], dla: T[33550][1] };
}
// las alturas vienen en metros enteros: se suavizan para que no salgan escalones
function suaviza({ w, h, d }, r, veces) {
  for (let v = 0; v < veces; v++) for (const [n, m, a, b] of [[h, w, w, 1], [w, h, 1, w]]) { const f = new Float32Array(m); for (let i = 0; i < n; i++) { let s = 0; const g = k => d[i * a + clamp(k, 0, m - 1) * b]; for (let k = -r; k <= r; k++) s += g(k); for (let k = 0; k < m; k++) { f[k] = s / (2 * r + 1); s += g(k + r + 1) - g(k - r); } for (let k = 0; k < m; k++) d[i * a + k * b] = f[k]; } }
}
const mira = (g, x, y) => { x = clamp(x, 0, g.w - 1.001); y = clamp(y, 0, g.h - 1.001); const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * g.w + i; return (g.d[k] * (1 - u) + g.d[k + 1] * u) * (1 - v) + (g.d[k + g.w] * (1 - u) + g.d[k + g.w + 1] * u) * v; };

// zonas: [resolución, radio en metros, centro x, centro z, suavizado], de la más fina a la más amplia
export async function cargarRelieve([la, lo], zonas, espana) {
  const R = 40075016.686 * Math.cos(la * rad), my = a => (1 - Math.asinh(Math.tan(a * rad)) / Math.PI) / 2, y0 = my(la);
  const lon = x => lo + x / R * 360, lat = z => Math.atan(Math.sinh(Math.PI * (1 - 2 * (y0 + z / R)))) / rad;
  const ign = async ([res, r, cx, cz, s]) => {
    const p = res > 50 ? .01 : .002, f = (v, q) => (Math[q](v / p) * p).toFixed(3), g = tiff(await (await bajar(`${WCS}&COVERAGEID=Elevacion4258_${res}&SUBSET=Lat(${f(lat(cz + r), 'floor')},${f(lat(cz - r), 'ceil')})&SUBSET=Long(${f(lon(cx - r), 'floor')},${f(lon(cx + r), 'ceil')})`)).arrayBuffer());
    let malos = 0; for (let i = 0; i < g.d.length; i++) if (g.d[i] < -100 || g.d[i] > 4000) { g.d[i] = 0; malos++; } if (malos > g.d.length * .6) throw Error('sin datos'); suaviza(g, s, 3);
    return { cx, cz, r, h: (x, z) => mira(g, (lon(x) - g.lo) / g.dlo - .5, (g.la - lat(z)) / g.dla - .5) };
  };
  const mundo = async ([, r, cx, cz], i) => {
    const z = i ? 11 : 13, n = 2 ** z, m = R / n, X = (lo + 180) / 360 * n, Y = y0 * n, x1 = Math.floor(X + (cx - r) / m), x2 = Math.floor(X + (cx + r) / m), y1 = Math.floor(Y + (cz - r) / m), y2 = Math.floor(Y + (cz + r) / m), g = { w: (x2 - x1 + 1) * 256, h: (y2 - y1 + 1) * 256 }; g.d = new Float32Array(g.w * g.h);
    const T = []; for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) T.push([x, y]);
    await Promise.all(T.map(async ([x, y]) => { const im = await createImageBitmap(await (await bajar(TERR(z, x, y))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(im, 0, 0); const p = q.getImageData(0, 0, 256, 256).data; for (let j = 0; j < 256; j++) for (let k = 0; k < 256; k++) { const o = (j * 256 + k) * 4; g.d[((y - y1) * 256 + j) * g.w + (x - x1) * 256 + k] = p[o] * 256 + p[o + 1] + p[o + 2] / 256 - 32768; } }));
    suaviza(g, 1, 2); return { cx, cz, r, h: (x, z2) => mira(g, (X + x / m - x1) * 256 - .5, (Y + z2 / m - y1) * 256 - .5) };
  };
  const intenta = async f => (await Promise.allSettled(f)).filter(x => x.status === 'fulfilled').map(x => x.value);
  let capas = espana ? await intenta(zonas.map(ign)) : [], fuente = 'relieve IGN'; if (!capas.length) { capas = await intenta([zonas[1], zonas[2]].map(mundo)); fuente = 'relieve Terrain Tiles'; }
  if (!capas.length) return null;
  // entre una zona y la siguiente se mezcla poco a poco: sin cortes
  const alto = (x, z, i = 0) => { const c = capas[i]; if (i === capas.length - 1) return c.h(x, z); const k = clamp((c.r - Math.max(Math.abs(x - c.cx), Math.abs(z - c.cz))) / (c.r * .15), 0, 1); return k >= 1 ? c.h(x, z) : k <= 0 ? alto(x, z, i + 1) : c.h(x, z) * k + alto(x, z, i + 1) * (1 - k); };
  return { alto, fuente };
}
