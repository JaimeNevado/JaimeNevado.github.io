// Modelo del avión: entrenador de ala alta, hecho a partir de fotos. Morro hacia -Z, ala derecha hacia +X, medidas en metros.
// Las proporciones salen de las fotos; la envergadura (1,4 m) es una suposición.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), Z0 = -.36, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// superficie reglada a partir de filas de puntos
function malla(filas, mat, uv) {
  const m = filas[0].length, pos = [], idx = [], u = [];
  filas.forEach((f, i) => f.forEach((p, j) => { pos.push(p.x, p.y, p.z); if (uv) u.push(i / (filas.length - 1), j / (m - 1)); }));
  for (let i = 0; i < filas.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
const grosor = (c, t) => 5 * t * (.2969 * Math.sqrt(c) - .126 * c - .3516 * c * c + .2843 * c ** 3 - .1036 * c ** 4);
// trozo de ala entre las estaciones s0-s1 y entre las fracciones de cuerda c0-c1; punto(s, c, grosor) da la posición
function perfil(punto, s0, s1, c0, c1, mat, t, ns = 14) {
  const g = new THREE.Group(), filas = [], nc = 9, frente = [], fondo = [], tapa = [];
  for (let i = 0; i <= ns; i++) {
    const s = s0 + (s1 - s0) * i / ns, f = [];
    for (let j = nc; j >= 0; j--) { const c = c0 + (c1 - c0) * (j / nc) ** 1.7; f.push(punto(s, c, grosor(c, t))); }
    for (let j = c0 ? 0 : 1; j <= nc; j++) { const c = c0 + (c1 - c0) * (j / nc) ** 1.7; f.push(punto(s, c, -grosor(c, t) * .55)); }
    filas.push(f); fondo.push([f[0], f.at(-1)]);
    if (i === 0 || i === ns) { const n = f.length, a = []; for (let j = 0; j < n / 2; j++) a.push([f[j], f[n - 1 - j]]); tapa.push(a); }
  }
  g.add(malla(filas, mat), malla(fondo, mat)); tapa.forEach(a => a.length > 1 && g.add(malla(a, mat)));
  return g;
}
// superficie móvil: se construye en su sitio y se cuelga de una bisagra que gira sobre su propio eje
function bisagra(padre, a, b, pieza) {
  const base = new THREE.Group(), giro = new THREE.Group(), x = b.clone().sub(a).normalize(), y = Math.abs(x.y) > .9 ? V(-1, 0, 0) : V(0, 1, 0), z = x.clone().cross(y).normalize(); y.copy(z).cross(x);
  const M = new THREE.Matrix4().makeBasis(x, y, z).setPosition(a); base.applyMatrix4(M); pieza.applyMatrix4(M.clone().invert()); giro.add(pieza); base.add(giro); padre.add(base); return giro;
}

function pintura() { // dibujos del fuselaje
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#f5f5f3'; g.fillRect(0, 0, 1024, 512);
  for (const m of [0, 1]) { g.save(); if (m) { g.translate(0, 512); g.scale(1, -1); }
    g.fillStyle = '#23252a'; g.beginPath(); g.moveTo(430, 176); g.lineTo(655, 150); g.lineTo(560, 206); g.closePath(); g.fill();
    g.strokeStyle = '#8b9099'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(300, 128 + i * 9); g.lineTo(400 - i * 12, 128 + i * 9); g.stroke(); } g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function crearAvion() {
  const g = new THREE.Group(), M = (c, r = .7, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide, ...o });
  const blanco = M(0xf5f5f3), negro = M(0x1b1c20, .5), cristal = M(0x101216, .18, { metalness: .2 }), alambre = M(0x55585e, .4, { metalness: .6 }), movil = () => M(0xf0f0ee);

  // fuselaje: [posición a lo largo, semiancho, arriba, abajo]
  const S = [[.012, .012, .004, -.022], [.03, .026, .014, -.038], [.07, .038, .024, -.056], [.14, .048, .042, -.074], [.22, .053, .060, -.086], [.30, .054, .066, -.088], [.40, .050, .064, -.080], [.50, .040, .050, -.062], [.60, .029, .032, -.042], [.72, .020, .020, -.024], [.85, .015, .015, -.013], [.94, .011, .012, -.006], [.985, .003, .005, 0]];
  const sec = (tabla, k) => { const n = tabla.length - 1, x = clamp(k, 0, 1) * n, i = Math.min(Math.floor(x), n - 1), f = x - i, P = j => tabla[clamp(j, 0, n)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); return b.map((_, q) => .5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f ** 3)); };
  const aro = ([z, w, up, dn], n = 28, e = .82) => Array.from({ length: n + 1 }, (_, j) => { const a = j / n * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), h = (up - dn) / 2; return V(Math.sign(s) * Math.abs(s) ** e * w, (up + dn) / 2 + Math.sign(c) * Math.abs(c) ** e * h, z + Z0); });
  g.add(malla(Array.from({ length: 49 }, (_, i) => aro(sec(S, i / 48))), M(0xffffff, .7, { map: pintura() }), true));
  // cabina oscura, del morro al ala
  const C = [[.062, .004, .024, .012], [.085, .024, .036, .006], [.13, .037, .056, .008], [.19, .042, .073, .016], [.24, .040, .079, .026], [.272, .030, .076, .04]];
  g.add(malla(Array.from({ length: 21 }, (_, i) => aro(sec(C, i / 20), 24, .9)), cristal));

  // ala: borde de ataque recto que se curva hacia atrás en la punta, y puntas levantadas
  const B = .70, CU = .225, LE = .262;
  const ala = lado => (s, c, h) => { const r = clamp((s - .35) / .65, 0, 1), ci = clamp((s - .93) / .07, 0, 1), a = CU * .66 * r ** 2.8, b = CU * (1 - .05 * s) - CU * .10 * (1 - Math.sqrt(1 - ci * ci)), cu = b - a; return V(lado * s * B, .066 + .034 * s + .045 * clamp((s - .78) / .22, 0, 1) ** 2 + h * cu, LE + Z0 + a + c * cu); };
  const H = .74, piezas = {}, mv = {};
  for (const lado of [-1, 1]) {
    const P = ala(lado), T = .13, N = lado < 0 ? 'I' : 'D';
    g.add(perfil(P, 0, .10, 0, 1, blanco, T, 3), perfil(P, .10, .48, 0, H - .012, blanco, T), perfil(P, .48, .50, 0, 1, blanco, T, 1), perfil(P, .50, .88, 0, H - .012, blanco, T), perfil(P, .88, 1, 0, 1, blanco, T, 12));
    for (const [n, a, b] of [['flap', .103, .477], ['aler', .503, .877]]) {
      const m = movil(), A = P(a, H, 0), Bq = P(b, H, 0); mv[n + N] = m;
      piezas[n + N] = bisagra(g, lado < 0 ? Bq : A, lado < 0 ? A : Bq, perfil(P, a, b, H, 1, m, T, 8));
      const q = P((a + b) / 2, .5, -.03), servo = new THREE.Mesh(new THREE.BoxGeometry(.022, .008, .03), M(0x3c3e44)); servo.position.copy(q); g.add(servo); // servos bajo el ala
    }
  }
  // cola
  const est = lado => (s, c, h) => { const a = .085 * clamp((s - .15) / .85, 0, 1) ** 2.6, b = .125 - .02 * clamp((s - .8) / .2, 0, 1) ** 2, cu = b - a; return V(lado * s * .235, .004 + h * cu, .862 + Z0 + a + c * cu); };
  for (const lado of [-1, 1]) g.add(perfil(est(lado), 0, 1, 0, .62, blanco, .09));
  const mE = movil(), eL = perfil(est(-1), .07, .97, .64, 1, mE, .09), eR = perfil(est(1), .07, .97, .64, 1, mE, .09), elev = new THREE.Group(); elev.add(eL, eR); mv.elev = mE;
  piezas.elev = bisagra(g, V(-.22, .004, .862 + Z0 + .083), V(.22, .004, .862 + Z0 + .083), elev);
  const fin = (s, c, h) => { const a = .105 * s ** 1.15, b = .165 + .012 * s - .035 * clamp((s - .85) / .15, 0, 1) ** 2, cu = b - a; return V(h * cu, .006 + s * .172, .775 + Z0 + a + c * cu); };
  g.add(perfil(fin, 0, 1, 0, .60, blanco, .10)); const mT = movil(); mv.timon = mT; piezas.timon = bisagra(g, fin(.08, .62, 0), fin(.96, .62, 0), perfil(fin, .08, .97, .62, 1, mT, .10));

  // mástil del GPS, tren y hélice
  const cil = (a, b, r, m, r2 = r) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, a.distanceTo(b), 14), m); o.position.copy(a).lerp(b, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); g.add(o); return o; };
  cil(V(0, .015, .725 + Z0), V(0, .062, .722 + Z0), .005, blanco); cil(V(0, .060, .722 + Z0), V(0, .070, .722 + Z0), .015, blanco);
  for (const l of [-1, 1]) { const w = V(l * .092, -.158, .20 + Z0); cil(V(l * .03, -.078, .235 + Z0), w, .0028, alambre); cil(V(l * .03, -.076, .195 + Z0), w, .0028, alambre);
    cil(V(l * .084, -.158, .20 + Z0), V(l * .102, -.158, .20 + Z0), .030, negro); cil(V(l * .082, -.158, .20 + Z0), V(l * .104, -.158, .20 + Z0), .022, blanco); }
  cil(V(0, -.005, .90 + Z0), V(0, -.032, .915 + Z0), .0025, alambre); cil(V(-.005, -.036, .917 + Z0), V(.005, -.036, .917 + Z0), .012, negro);
  const cono = new THREE.Mesh(new THREE.SphereGeometry(.0165, 20, 14), blanco); cono.scale.z = 1.5; cono.position.set(0, -.009, .006 + Z0); g.add(cono);
  const helice = new THREE.Group(); helice.position.set(0, -.009, .002 + Z0); g.add(helice);
  for (const l of [-1, 1]) { const p = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), negro); p.scale.set(.056, .010, .0025); p.position.x = l * .062; p.rotation.x = l * .35; helice.add(p); }
  const disco = new THREE.Mesh(new THREE.RingGeometry(.018, .118, 48), new THREE.MeshBasicMaterial({ color: 0x15161a, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false })); disco.position.copy(helice.position); g.add(disco);

  g.rotation.order = 'YXZ'; const rad = Math.PI / 180, base = new THREE.Color(0xf0f0ee), tinte = new THREE.Color(0xff9a1f), k = 45 * rad / 500;
  g.poner = (s, { rumbo = true, t = 0, minmotor = 1000, flapMax = 40, flapColor }) => {
    g.rotation.set(s.cabeceo * rad, rumbo ? -s.rumbo * rad : 0, -s.alabeo * rad);
    const a = s.aler ? (s.aler - 1500) * k : 0, e = s.prof ? (s.prof - 1500) * k : 0, r = s.timon ? (s.timon - 1500) * k : 0, f = s.flapP / 100 * flapMax * rad; // servo de alerones > 1500: alabeo a la izquierda
    piezas.alerD.rotation.x = a; piezas.alerI.rotation.x = -a; piezas.elev.rotation.x = -e; piezas.timon.rotation.x = -r; piezas.flapD.rotation.x = piezas.flapI.rotation.x = f;
    const pinta = (m, x) => m.color.copy(base).lerp(tinte, clamp(Math.abs(x) / (14 * rad), 0, 1)); pinta(mv.alerD, a); pinta(mv.alerI, a); pinta(mv.elev, e); pinta(mv.timon, r); // más movida, más teñida
    const c = s.flapP < 1 ? base : new THREE.Color(flapColor(s.flapP)); mv.flapD.color.copy(c); mv.flapI.color.copy(c);
    const gira = s.motor > Math.max(1040, minmotor - 5); disco.visible = gira; helice.rotation.z = gira ? t * 37 : .5;
  };
  return g;
}
export function luces(s) { s.add(new THREE.HemisphereLight(0xe6eef8, 0xb9b2a4, 1.75)); const d = new THREE.DirectionalLight(0xfff6e8, 2.0); d.position.set(-4, 8, 3); s.add(d); }
