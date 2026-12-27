// Modelo del avión: Eclipson Model A XL, con las formas de sus piezas reales (piezas.js). Morro hacia -Z, ala derecha hacia +X, en metros.
// Aproximado: la hélice, las varillas del tren y la posición de la rueda de cola.
import * as THREE from 'three';
import datos, { ejes } from './piezas.js';
import { clamp } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), S0 = 626, P = (x, h, s) => V(x / 1000, h / 1000, (s - S0) / 1000); // S0: centro de gravedad aproximado, en mm desde el origen de los planos
const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer, hechas = {};
function pieza(n) { // la geometría se prepara una vez y la comparten el avión grande y el del panel
  if (hechas[n]) return hechas[n]; const d = datos[n], q = new Int16Array(bytes(d.v)), i = d.n > 65535 ? new Uint32Array(bytes(d.i)) : new Uint16Array(bytes(d.i)), v = new Float32Array(q.length);
  for (let k = 0; k < q.length; k += 3) { v[k] = q[k] / 40000; v[k + 1] = q[k + 1] / 40000; v[k + 2] = q[k + 2] / 40000 + (800 - S0) / 1000; }
  // sombreado: suave en las curvas y vivo en las aristas de más de 35°
  const T = i.length / 3, N = new Float32Array(T * 3), toca = new Uint32Array(d.n + 1), pos = new Float32Array(i.length * 3), nor = new Float32Array(i.length * 3);
  for (let t = 0; t < T; t++) { const [a, b, c] = [i[t * 3] * 3, i[t * 3 + 1] * 3, i[t * 3 + 2] * 3], x1 = v[b] - v[a], y1 = v[b + 1] - v[a + 1], z1 = v[b + 2] - v[a + 2], x2 = v[c] - v[a], y2 = v[c + 1] - v[a + 1], z2 = v[c + 2] - v[a + 2]; N[t * 3] = y1 * z2 - z1 * y2; N[t * 3 + 1] = z1 * x2 - x1 * z2; N[t * 3 + 2] = x1 * y2 - y1 * x2; }
  for (const k of i) toca[k + 1]++; for (let k = 0; k < d.n; k++) toca[k + 1] += toca[k]; const lista = new Uint32Array(i.length), lleva = toca.slice(); i.forEach((k, o) => { lista[lleva[k]++] = o / 3 | 0; });
  const largo = t => Math.hypot(N[t * 3], N[t * 3 + 1], N[t * 3 + 2]) || 1e-20;
  for (let o = 0; o < i.length; o++) { const t = o / 3 | 0, k = i[o], l = largo(t); let x = 0, y = 0, z = 0; for (let w = toca[k]; w < toca[k + 1]; w++) { const u = lista[w], e = N[u * 3] * N[t * 3] + N[u * 3 + 1] * N[t * 3 + 1] + N[u * 3 + 2] * N[t * 3 + 2]; if (e > .82 * l * largo(u)) { x += N[u * 3]; y += N[u * 3 + 1]; z += N[u * 3 + 2]; } } const m = Math.hypot(x, y, z) || 1; nor.set([x / m, y / m, z / m], o * 3); pos.set([v[k * 3], v[k * 3 + 1], v[k * 3 + 2]], o * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return hechas[n] = g;
}
// superficie móvil: se construye en su sitio y se cuelga de una bisagra que gira sobre su propio eje
function bisagra(padre, a, b, pieza) {
  const base = new THREE.Group(), giro = new THREE.Group(), x = b.clone().sub(a).normalize(), y = Math.abs(x.y) > .9 ? V(-1, 0, 0) : V(0, 1, 0), z = x.clone().cross(y).normalize(); y.copy(z).cross(x);
  const M = new THREE.Matrix4().makeBasis(x, y, z).setPosition(a); base.applyMatrix4(M); pieza.applyMatrix4(M.clone().invert()); giro.add(pieza); base.add(giro); padre.add(base); return giro;
}

export function crearAvion() {
  const g = new THREE.Group(), M = (c, r = .6, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide, ...o });
  const blanco = M(0xf5f5f3), rojo = M(0xc3141f, .55), negro = M(0x17181b, .35), goma = M(0x2a2b2f, .85), alambre = M(0x8a8d93, .4, { metalness: .6 }), piezas = {}, mv = {};
  for (const [n, m] of [['cuerpo', blanco], ['cabina', negro], ['alas', rojo], ['cola', rojo], ['aleta', blanco]]) g.add(new THREE.Mesh(pieza(n), m));
  for (const n of ['flapI', 'flapD', 'alerI', 'alerD', 'elev', 'timon']) { const e = ejes[n], m = mv[n] = M(0xf0f0ee); piezas[n] = bisagra(g, P(...e.slice(0, 3)), P(...e.slice(3)), new THREE.Mesh(pieza(n).clone(), m)); }

  // tren (varillas y ruedas según los planos), cono y hélice
  const cil = (a, b, r, m, r2 = r) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, a.distanceTo(b), 24), m); o.position.copy(a).lerp(b, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); g.add(o); return o; };
  for (const l of [-1, 1]) {
    cil(P(l * 40, -46, 556), P(l * 127, -134, 556), .0015, alambre); cil(P(l * 127, -134, 556), P(l * 154, -134, 556), .0015, alambre); cil(P(l * 40, -46, 618), P(l * 124, -131, 559), .0015, alambre);
    cil(P(l * 140, -134, 556), P(l * 152, -134, 556), .0275, goma); cil(P(l * 139.5, -134, 556), P(l * 152.5, -134, 556), .0205, blanco);
  }
  cil(P(0, 6, 1296), P(0, -20, 1306), .0008, alambre); cil(P(-4, -20, 1306), P(4, -20, 1306), .0125, goma); cil(P(-4.4, -20, 1306), P(4.4, -20, 1306), .007, blanco);
  // el eje del motor: centro e inclinación de la boca del morro, medidos en Fus1 (5° hacia abajo y 2° a la derecha)
  const motor = new THREE.Group(), eje = V(.040, -.087, -.995).normalize(); motor.position.copy(P(.27, -3.04, 311.85)).addScaledVector(eje, .0012); motor.quaternion.setFromUnitVectors(V(0, 0, -1), eje); g.add(motor);
  const helice = new THREE.Group(), cono = new THREE.Mesh(pieza('cono'), blanco); motor.add(helice); cono.position.copy(P(0, -19.2, 310)).negate(); helice.add(cono);
  for (const l of [-1, 1]) { // pala: cuerda, giro y grosor cambian de la raíz a la punta
    const v = [], q = [], n = 22, m = 12; for (let a = 0; a <= n; a++) { const u = a / n, R = .010 + .108 * u, c = .0125 * (.5 + .5 * Math.sin(Math.PI * Math.pow(.04 + .9 * u, .75))) * Math.sqrt(Math.max(.02, 1 - u ** 7)), h = .0022 * (1 - .7 * u), w = Math.atan(.13 / (2 * Math.PI * Math.max(R, .03))); for (let b = 0; b < m; b++) { const f = b / m * 2 * Math.PI, y = c * Math.cos(f), z = h * Math.sin(f); v.push(l * R, l * (y * Math.cos(w) - z * Math.sin(w)), y * Math.sin(w) + z * Math.cos(w)); if (a) { const e = (a - 1) * m, k = (b + 1) % m; q.push(e + b, e + m + b, e + k, e + k, e + m + b, e + m + k); } } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); o.setIndex(q); o.computeVertexNormals(); const pala = new THREE.Mesh(o, goma); pala.position.z = -.0085; helice.add(pala); }
  const disco = new THREE.Mesh(new THREE.RingGeometry(.022, .118, 48), new THREE.MeshBasicMaterial({ color: 0x303238, transparent: true, opacity: .14, side: THREE.DoubleSide, depthWrite: false })); disco.position.z = -.0085; motor.add(disco);

  g.rotation.order = 'YXZ'; const rad = Math.PI / 180, base = new THREE.Color(0xf0f0ee), tinte = new THREE.Color(0xff9a1f), k = 45 * rad / 500;
  g.poner = (s, { rumbo = true, t = 0, minmotor = 1000, flapMax = 40, flapColor }) => {
    g.rotation.set(s.cabeceo * rad, rumbo ? -s.rumbo * rad : 0, -s.alabeo * rad);
    const a = s.aler ? (s.aler - 1500) * k : 0, e = s.prof ? (s.prof - 1500) * k : 0, r = s.timon ? (s.timon - 1500) * k : 0, f = s.flapP / 100 * flapMax * rad; // servo de alerones > 1500: alabeo a la izquierda
    piezas.alerD.rotation.x = a; piezas.alerI.rotation.x = -a; piezas.elev.rotation.x = -e; piezas.timon.rotation.x = -r; piezas.flapD.rotation.x = piezas.flapI.rotation.x = f;
    const pinta = (m, x) => m.color.copy(base).lerp(tinte, clamp(Math.abs(x) / (14 * rad), 0, 1)); pinta(mv.alerD, a); pinta(mv.alerI, a); pinta(mv.elev, e); pinta(mv.timon, r); // más movida, más teñida
    const c = s.flapP < 1 ? base : new THREE.Color(flapColor(s.flapP)); mv.flapD.color.copy(c); mv.flapI.color.copy(c);
    const gira = s.motor > Math.max(1040, minmotor - 5); disco.visible = gira; helice.rotation.z = gira ? t * 37 : .5;
  };
  // Puntos que pueden tocar el suelo: los más salientes de cada pieza en 500 direcciones. Se calculan una vez, sobre las formas reales.
  let salientes = null; const DIR = Array.from({ length: 500 }, (_, i) => { const y = 1 - (2 * i + 1) / 500, a = i * 2.399963, q = Math.sqrt(1 - y * y); return [q * Math.cos(a), y, q * Math.sin(a)]; });
  g.contacto = () => salientes ??= (() => { const l = []; g.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position, m = new Map; for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)]; m.set(v.map(q => Math.round(q * 400)).join(), v); }
    const vs = [...m.values()], ya = new Set; for (const [a, b, c] of DIR) { let x = -1e9, k = 0; for (let i = 0; i < vs.length; i++) { const v = vs[i], d = v[0] * a + v[1] * b + v[2] * c; if (d > x) { x = d; k = i; } } ya.add(k); } l.push({ o, p: [...ya].map(k => V(...vs[k])) }); }); return l; })();
  g.toca = o => o === disco ? disco.visible : !(disco.visible && helice.children.includes(o) && o !== cono); // girando cuenta el círculo entero; parada, las palas
  // apoyos de las tres ruedas: principal izquierda, principal derecha y cola
  g.ruedas = [P(-146, -161.5, 556), P(146, -161.5, 556), P(0, -32.5, 1306)];
  return g;
}
export function luces(s) { s.add(new THREE.HemisphereLight(0xe6eef8, 0xb9b2a4, 1.75)); const d = new THREE.DirectionalLight(0xfff6e8, 2.0); d.position.set(-4, 8, 3); s.add(d); return d; }
