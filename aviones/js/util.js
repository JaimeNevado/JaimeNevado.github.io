export const $ = id => document.getElementById(id), rad = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const es = (v, d = 0) => Number.isFinite(v) ? v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false }).replace(/^-(0(,0+)?)$/, '$1').replace('-', '−') : '–';
export const reloj = (s, dec = true) => `${Math.floor(s / 60)}:${dec ? es(Math.floor(s % 60 * 10) / 10, 1).padStart(4, '0') : String(Math.floor(s % 60)).padStart(2, '0')}`;
export const lado = (v, u) => Math.abs(v) < .5 ? 'centro' : `${es(Math.abs(v))}${u} ${v > 0 ? 'derecha' : 'izquierda'}`;
export const arriba = (v, u, a, b) => Math.abs(v) < .5 ? 'centro' : `${es(Math.abs(v))}${u} ${v > 0 ? a : b}`;
export function bis(a, v) { let l = 0, h = a.length; while (l < h) { const m = l + h >> 1; a[m] <= v ? l = m + 1 : h = m; } return Math.max(0, l - 1); }
export const pon = (e, v) => { if (e && e.textContent !== v) e.textContent = v; };
// lienzo nítido en cualquier pantalla
export function lienzo(c) { const r = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; }
// escalas que cambian también en brillo: se distinguen con daltonismo
const mezcla = (E, x) => { const n = E.length - 1, k = clamp(x, 0, 1) * n, i = Math.min(Math.floor(k), n - 1); return E[i].map((v, j) => v + (E[i + 1][j] - v) * (k - i)); };
export const rampa = x => mezcla([[.16, .25, .62], [.45, .50, .62], [.80, .72, .42], [1, .93, .35]], x);
export const flapColor = p => `rgb(${mezcla([[74, 118, 208], [140, 150, 168], [255, 214, 64]], p / 100).map(Math.round).join(',')})`;
export const TIPO = '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif', MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace';
