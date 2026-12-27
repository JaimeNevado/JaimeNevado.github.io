// Vista 3D: terreno con ortofoto, estela y cámaras.
import * as THREE from 'three';
import { OrbitControls } from '../lib/OrbitControls.js';
import { crearAvion, luces } from './avion.js';
import { cargarRelieve } from './relieve.js';
import { crearCielo, sol, BRUMA } from './cielo.js';
import { clamp, rad, bis, rampa, flapColor } from './util.js';

// línea de grosor constante en pantalla: ni de cerca tapa el avión, ni de lejos desaparece
const VERT = `uniform vec2 uRes; uniform float uAncho; attribute vec3 ant, sig, tono; attribute float lado, t; varying float vT, vMal, vLado; varying vec3 vC, vP;
void main(){ vP = position; mat4 M = projectionMatrix * modelViewMatrix; vec4 a = M * vec4(ant,1.), p = M * vec4(position,1.), b = M * vec4(sig,1.); vT = t; vC = tono; vLado = lado; vMal = min(min(a.w, b.w), p.w) < 1.5 ? 1. : 0.;
  vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; float l = length(d); d = l > .001 ? d / l : vec2(1., 0.); gl_Position = p; gl_Position.xy += vec2(-d.y, d.x) * lado * uAncho / uRes * p.w; }`;
const FRAG = `uniform float uT, uLargo, uFondo, uHueco; uniform vec3 uAvion; varying float vT, vMal, vLado; varying vec3 vC, vP;
void main(){ float e = uT - vT; if (vMal > 0. || e < 0. || distance(vP, uAvion) < uHueco) discard; // sin pasar por dentro del avión
  float a = max(uFondo, .95 * smoothstep(uLargo, 0., e)); a *= smoothstep(1., .55, abs(vLado)); if (a < .01) discard; gl_FragColor = vec4(vC, a); }`;

export function crearEscena(lienzo, hayMapaLocal) {
  const gl = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true }); gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(BRUMA); scene.fog = new THREE.Fog(BRUMA, 2500, 17000); const luzSol = luces(scene), cielo = crearCielo(gl, scene, () => avisa());
  const cam = new THREE.PerspectiveCamera(50, 1, 1.5, 30000), orbit = new OrbitControls(cam, lienzo); orbit.maxPolarAngle = Math.PI / 2 - .02; orbit.enableDamping = false;
  const avion = crearAvion(); scene.add(avion);
  const linea = (o) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: o })); scene.add(l); return l; };
  const plomada = linea(.55);
  const anillo = new THREE.Mesh(new THREE.RingGeometry(.80, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthTest: false })); anillo.rotation.x = -Math.PI / 2; scene.add(anillo);
  const vuelo = new THREE.Group(); scene.add(vuelo);
  const uni = { uRes: { value: new THREE.Vector2(1, 1) }, uAncho: { value: 4 }, uT: { value: 0 }, uLargo: { value: 12 }, uAvion: { value: new THREE.Vector3() }, uHueco: { value: 1 }, uFondo: { value: 0 } };
  let F = null, L = null, modo = 'seguir', estela = null, cortina = null, op = {}, giro = { az: 0, el: 0, k: 1 }, avisa = () => {}, credito = '', alzado = null, cero = 0, suelos = [], marca = null;
  // sombra suave bajo el avión: se nota en la pista y desaparece al subir
  const sombra = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), e = (X, Y, a, b) => { x.beginPath(); x.ellipse(X, Y, a, b, 0, 0, 7); x.fill(); }; x.filter = 'blur(3px)'; e(64, 58, 46, 8); e(64, 68, 4, 34); e(64, 100, 16, 4);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.visible = false; scene.add(m); return m; })();
  // Altura a la que se dibuja. El barómetro se va unos metros durante el vuelo: se corrige poco a poco para que el avión aterrice sobre la pista y no flotando.
  // Solo afecta al dibujo; los datos que se muestran son los del registro. RUEDAS: del centro del avión al suelo.
  const RUEDAS = .162; let deriva = 0;
  // altura del terreno tal como está dibujado: el triángulo exacto de la malla que se ve en ese punto
  const S = (x, z) => { let y = -Infinity; for (const m of suelos) { const { lado, hueco } = m.userData, q = hueco.value, u = x - m.position.x + lado / 2, v = z - m.position.z + lado / 2; if (u < 0 || v < 0 || u >= lado || v >= lado || (x > q.x && z > q.y && x < q.z && z < q.w)) continue;
    const P = m.geometry.attributes.position, N = Math.sqrt(P.count), e = lado / (N - 1), i = Math.min(N - 2, u / e | 0), j = Math.min(N - 2, v / e | 0), a = u / e - i, b = v / e - j, h = (c, d) => P.getY((j + d) * N + i + c); y = Math.max(y, a + b <= 1 ? h(0, 0) + a * (h(1, 0) - h(0, 0)) + b * (h(0, 1) - h(0, 0)) : h(1, 1) + (1 - a) * (h(0, 1) - h(1, 1)) + (1 - b) * (h(1, 0) - h(1, 1))); } return y > -Infinity ? y : H(x, z); };
  const enVuelo = t => L.volo ? clamp(Math.min(t - L.t0 + 1.5, L.t1 + 1.5 - t) / 1.5, 0, 1) : 0; // 0 en tierra, 1 en el aire

  // ---- el avión y el suelo: ninguna pieza puede quedar por debajo del terreno ----
  const v1 = new THREE.Vector3(), base3 = (a, b, c) => { const x = b.clone().sub(a).normalize(), y = c.clone().sub(a.clone().lerp(b, .5)).cross(x).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); };
  const posada = base3(...avion.ruedas).invert(), aplomo = new THREE.Euler(9.76 * rad, 0, 0, 'YXZ'); // sobre sus tres ruedas queda 9,8° morro arriba
  const falta = todo => { let y = -Infinity; avion.updateMatrixWorld(true); for (const { o, p } of avion.contacto()) { if (!avion.toca(o)) continue; if (todo) { const q = o.geometry.attributes.position; for (let i = 0; i < q.count; i++) { v1.fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld); y = Math.max(y, S(v1.x, v1.z) - v1.y); } } else for (const v of p) { v1.copy(v).applyMatrix4(o.matrixWorld); y = Math.max(y, S(v1.x, v1.z) - v1.y); } } return y; }; // cuánto se hunde el punto más hundido
  function posar(s, t, p, K) { // coloca el avión en p; en tierra lo apoya y, si no está volcado, lo deja sobre las ruedas
    const k = enVuelo(t), paso = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b), derecho = (1 - paso(28, 45, Math.abs(s.alabeo))) * (1 - paso(14, 28, -s.cabeceo)) * (1 - paso(40, 55, s.cabeceo));
    avion.scale.setScalar(K); avion.position.copy(p); const w = (1 - k) * derecho;
    if (w > 0) { aplomo.y = -s.rumbo * rad; const q = new THREE.Quaternion().setFromEuler(aplomo), r = avion.ruedas.map(v => { const a = v.clone().multiplyScalar(K).applyQuaternion(q).add(p); a.y = S(a.x, a.z); return a; }); avion.quaternion.slerp(base3(...r).multiply(posada), w); }
    if (k < 1 || p.y - S(p.x, p.z) < 1.5 * K + 1) { const d = falta() + .002 * K; p.y += k < 1 ? Math.max(d, d * (1 - k)) : Math.max(d, 0); avion.position.y = p.y; }
  }
  const altura = (a, x, z, t) => { const h = S(x, z), k = enVuelo(t); a = h + (a - deriva * clamp((t - L.t0) / Math.max(1, L.t1 - L.t0), 0, 1) - h) * k; return Math.max(a, h) + RUEDAS; };
  const mideDeriva = () => { const D = F.d, q = Math.min(D.t.length - 1, Math.round(L.t1 * F.hz)), v = D.alt[q] - H(D.e[q], -D.n[q]); deriva = L.volo && F.dur - L.t1 > .5 && Math.abs(v) < 12 ? v : 0; };
  orbit.addEventListener('change', () => avisa());

  function vaciar() { vuelo.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); vuelo.clear(); estela = cortina = alzado = null; cero = 0; suelos = []; }
  function trazar() {
    mideDeriva();
    for (const o of [estela, cortina]) if (o) { o.geometry.dispose(); o.material.dispose(); vuelo.remove(o); }
    const D = F.d, st = 3, N = Math.ceil(D.t.length / st), P = new Float32Array(N * 6), A = new Float32Array(N * 6), S = new Float32Array(N * 6), K = new Float32Array(N * 6), T = new Float32Array(N * 2), B = new Float32Array(N * 2), W = new Float32Array(N * 6), I = [];
    const pt = k => { const i = clamp(k, 0, N - 1) * st, q = Math.min(i, D.t.length - 1); return [D.e[q], altura(D.alt[q], D.e[q], -D.n[q], D.t[q]), -D.n[q], q]; };
    const dato = op.color === 'vel' ? D.vel : op.color === 'alt' ? D.alt : null, tope = dato ? Math.max(1, F.max[op.color]) : 1;
    for (let k = 0; k < N; k++) {
      const p = pt(k), a = pt(k - 1), b = pt(k + 1), c = dato ? rampa(dato[p[3]] / tope) : [1, .62, .12];
      for (const m of [0, 1]) { const o = k * 6 + m * 3; P.set(p.slice(0, 3), o); A.set(a.slice(0, 3), o); S.set(b.slice(0, 3), o); K.set(c, o); T[k * 2 + m] = D.t[p[3]]; B[k * 2 + m] = m ? 1 : -1; W.set([p[0], m ? H(p[0], p[2]) - 1 : p[1], p[2]], o); }
      if (k && !(L.volo && D.t[p[3]] < L.t0)) { const q = 2 * k - 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const G = (pos, extra) => { const g = new THREE.BufferGeometry(), at = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(a, s)); at('position', pos, 3); at('ant', A, 3); at('sig', S, 3); at('tono', K, 3); at('t', T, 1); at('lado', B, 1); g.setIndex(I); return g; };
    const mat = (v, f) => new THREE.ShaderMaterial({ uniforms: uni, vertexShader: v, fragmentShader: f, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    estela = new THREE.Mesh(G(P), mat(VERT, FRAG)); estela.frustumCulled = false; estela.renderOrder = 3; vuelo.add(estela);
    cortina = new THREE.Mesh(G(W), mat('attribute float t; varying float vT; void main(){ vT = t; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', 'uniform float uT, uLargo; varying float vT; void main(){ float e = uT - vT; if (e < 0.) discard; float a = .28 * smoothstep(uLargo, 0., e); if (a < .01) discard; gl_FragColor = vec4(1.,1.,1.,a); }')); cortina.frustumCulled = false; cortina.renderOrder = 2; vuelo.add(cortina);
  }

  // ---- ortofoto: IGN en España, Esri en el resto; si no hay internet, una rejilla ----
  const IGN = (z, x, y) => `https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&FORMAT=image/jpeg&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`;
  const ESRI = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  const imagen = url => new Promise((ok, no) => { const im = new Image(), r = setTimeout(() => { im.src = ''; no(); }, 12000); im.crossOrigin = 'anonymous'; im.onload = () => { clearTimeout(r); ok(im); }; im.onerror = () => { clearTimeout(r); no(); }; im.src = url; });
  // El suelo son cuatro cuadrados, de la sierra del fondo (basto) a la pista (fino). Todos se apoyan en el mismo relieve.
  const RADIOS = [[13, 4], [15, 5], [18, 9], ...(innerWidth > 860 ? [[19, 7]] : [])];
  const H = (x, z) => alzado && op.relieve ? alzado.alto(x, z) - cero : 0; // altura del terreno respecto al punto de despegue
  function alzar(p) {
    const g = p.geometry, P = g.attributes.position, N = Math.sqrt(P.count), paso = p.userData.lado / (N - 1), C = g.attributes.color, plano = !(alzado && op.relieve);
    for (let i = 0; i < P.count; i++) P.setY(i, H(P.getX(i) + p.position.x, P.getZ(i) + p.position.z));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const y = (a, b) => P.getY(clamp(b, 0, N - 1) * N + clamp(a, 0, N - 1)), dx = (y(i + 1, j) - y(i - 1, j)) / (2 * paso), dz = (y(i, j + 1) - y(i, j - 1)) / (2 * paso), l = plano ? .67 : clamp(.67 * (1 + .9 * ((dx + dz * .8 + 1) / Math.hypot(dx, dz, 1) - 1)), .34, .95); C.setXYZ(j * N + i, l, l, l); } // sombra suave: luz del noroeste
    P.needsUpdate = C.needsUpdate = true; g.computeBoundingSphere();
  }
  const apoyar = () => { suelos.forEach(alzar); if (F) trazar(); avisa(); };
  async function suelo(mio) {
    const rejilla = () => { const g = new THREE.GridHelper(4000, 80, 0x7d8894, 0x93a0ad); vuelo.add(g); credito = ''; avisa(); };
    const o = F.origen; if (!o) return rejilla();
    const [la, lo] = o, es = (la > 35.7 && la < 43.9 && lo > -9.5 && lo < 4.5) || (la > 27.5 && la < 29.5 && lo > -18.3 && lo < -13.3), local = (z, x, y) => `mapa/${z}/${x}/${y}.jpg`;
    const R = 40075016.686 * Math.cos(la * rad), usadas = new Set(); let hay = false; const pon = () => { credito = [...usadas].join(' · '); avisa(); };
    cargarRelieve(o, [[5, 1900, L.cx, L.cz, 3], [25, 6500, 0, 0, 1], [200, 19000, 0, 0, 1]], es).then(a => { if (!a || mio !== F) return; alzado = a; cero = a.alto(L.x, L.z); usadas.add(a.fuente); pon(); apoyar(); }).catch(() => {});
    await Promise.all(RADIOS.map(async ([z, r], nivel) => {
      const n = 2 ** z, m = R / n, fx = (lo + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(la * rad)) / Math.PI) / 2 * n, fuentes = [...(hayMapaLocal && z < 19 ? [local] : []), ...(es ? [IGN] : []), ...(z < 19 || !es ? [ESRI] : [])]; // m: metros por tesela
      const [ox, oz] = z === 18 ? [L.cx, L.cz] : z === 19 ? [L.x, L.z] : [0, 0], X0 = Math.floor(fx + ox / m) - r, Y0 = Math.floor(fy + oz / m) - r, lado = 2 * r + 1, c = document.createElement('canvas'); c.width = c.height = lado * 256;
      const g = c.getContext('2d'), cola = []; let ok = 0; for (let i = 0; i < lado; i++) for (let j = 0; j < lado; j++) cola.push([i, j]); cola.sort((a, b) => Math.hypot(a[0] - r, a[1] - r) - Math.hypot(b[0] - r, b[1] - r));
      await Promise.all(Array.from({ length: 8 }, async () => { while (cola.length && mio === F) { const [i, j] = cola.shift(); for (const f of fuentes) try { g.drawImage(await imagen(f(z, X0 + i, Y0 + j)), i * 256, j * 256, 256, 256); ok++; usadas.add(f === ESRI ? 'Esri, Maxar' : 'PNOA IGN'); break; } catch {} } }));
      if (!ok || mio !== F) return; hay = true; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = gl.capabilities.getMaxAnisotropy();
      const L2 = lado * m, G = new THREE.PlaneGeometry(L2, L2, 220, 220); G.rotateX(-Math.PI / 2); G.setAttribute('color', new THREE.BufferAttribute(new Float32Array(G.attributes.position.count * 3), 3));
      const hueco = { value: new THREE.Vector4(1, 1, 0, 0) }, M2 = new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, polygonOffset: true, polygonOffsetFactor: 3 - nivel, polygonOffsetUnits: (3 - nivel) * 4 });
      // cada cuadrado deja libre el sitio del siguiente, más fino, para que no se crucen
      M2.onBeforeCompile = s => { s.uniforms.hueco = hueco; s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vSuelo;\nvoid main() { vSuelo = (modelMatrix * vec4(position, 1.)).xz;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec4 hueco; varying vec2 vSuelo;\nvoid main() { if (vSuelo.x > hueco.x && vSuelo.y > hueco.y && vSuelo.x < hueco.z && vSuelo.y < hueco.w) discard;'); };
      const p = new THREE.Mesh(G, M2); p.position.set((X0 + r + .5 - fx) * m, 0, (Y0 + r + .5 - fy) * m); p.renderOrder = nivel - 5; p.userData = { nivel, lado: L2, hueco, entero: ok === lado * lado }; vuelo.add(p); suelos.push(p); alzar(p);
      for (const a of suelos) { const b = suelos.filter(q => q.userData.nivel > a.userData.nivel && q.userData.entero).sort((u, v) => u.userData.nivel - v.userData.nivel)[0]; if (b) { const k = b.userData.lado / 2 - 6 * (4 - b.userData.nivel); a.userData.hueco.value.set(b.position.x - k, b.position.z - k, b.position.x + k, b.position.z + k); } }
      trazar(); pon();
    }));
    if (mio === F && !hay) rejilla();
  }

  // ---- cámara que sigue al avión; se puede girar y acercar arrastrando ----
  let ult = null; const sigue = () => modo === 'seguir';
  lienzo.addEventListener('pointerdown', e => { if (sigue()) { ult = [e.clientX, e.clientY]; lienzo.setPointerCapture(e.pointerId); } });
  lienzo.addEventListener('pointermove', e => { if (!ult || !sigue()) return; giro.az -= (e.clientX - ult[0]) * .006; giro.el = clamp(giro.el + (e.clientY - ult[1]) * .005, -.3, 1.2); ult = [e.clientX, e.clientY]; avisa(); });
  for (const n of ['pointerup', 'pointercancel']) lienzo.addEventListener(n, () => ult = null);
  lienzo.addEventListener('wheel', e => { if (!sigue()) return; e.preventDefault(); giro.k = clamp(giro.k * Math.exp(e.deltaY * .0015), .4, 200); avisa(); }, { passive: false });
  lienzo.addEventListener('dblclick', () => { giro = { az: 0, el: 0, k: 1 }; if (!sigue()) api.camara(modo); avisa(); });
  // rumbo suavizado (±1 s): la cámara no da tirones y vale también al arrastrar el tiempo
  const rumboSuave = t => { let a = 0, b = 0; const D = F.d.rumbo, c = Math.round(t * F.hz); for (let i = c - 25; i <= c + 25; i++) { const h = D[clamp(i, 0, D.length - 1)] * rad; a += Math.sin(h); b += Math.cos(h); } return Math.atan2(a, b); };

  const ponCielo = () => { const d = sol(F.inicio, ...(F.origen || [40, -4])); luzSol.position.copy(d).multiplyScalar(10); cielo.poner(d, op.nubes !== false); };

  const api = {
    get credito() { return credito; }, get modo() { return modo; },
    alCambiar(f) { avisa = f; },
    opciones(o) { const c = op.color !== o.color, r = op.relieve !== o.relieve; op = { ...o }; if (F) ponCielo(); if (F && r) apoyar(); else if (F && c) trazar(); },
    cargar(f, l) { vaciar(); F = f; L = l; credito = ''; giro = { az: 0, el: 0, k: 1 }; trazar(); ponCielo(); marca = new THREE.Mesh(new THREE.RingGeometry(.42, .5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); marca.position.set(L.x, 0, L.z); vuelo.add(marca); suelo(F); api.camara(modo); },
    cerrar() { F = null; vaciar(); },
    camara(m) {
      modo = m; orbit.enabled = m === 'libre' || m === 'cenital'; orbit.enableRotate = m === 'libre'; if (!L) return;
      if (orbit.enabled) { const { cx, cz, r } = L; cam.fov = 50; orbit.target.set(cx, m === 'libre' ? 20 : 0, cz); m === 'libre' ? cam.position.set(cx - r * .9, r * .9, cz + r * 1.2) : cam.position.set(cx, r * 2.6, cz + .01); orbit.update(); }
    },
    holgura: () => -falta(true), // comprobación: distancia al suelo del vértice más bajo de todo el avión, en metros
    tamano(w, h) { if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; uni.uRes.value.set(w, h); },
    pintar(s, t, aj) {
      const p = new THREE.Vector3(s.e, altura(s.alt, s.e, -s.n, t), -s.n), base = S(p.x, p.z), lejos = modo === 'libre' || modo === 'cenital', marcas = modo !== 'abordo' && modo !== 'suelo', dSeguir = 3 * giro.k * clamp(1.1 / cam.aspect, 1, 2.2);
      const K = op.ampliar && marcas ? Math.max(1, (modo === 'seguir' ? dSeguir : cam.position.distanceTo(p)) * .03) : 1; // tamaño real; de lejos se amplía lo justo para no perderlo de vista
      avion.poner(s, { t, minmotor: F.minmotor, flapMax: aj.flapMax, flapColor }); posar(s, t, p, K); marca.position.y = S(L.x, L.z) + .02;
      if (modo === 'seguir') { const h = rumboSuave(t) + giro.az, el = clamp(.27 + giro.el, -.05, 1.5), d = dSeguir; cam.fov = 50; cam.up.set(0, 1, 0); cam.position.set(p.x - Math.sin(h) * Math.cos(el) * d, p.y + Math.sin(el) * d, p.z + Math.cos(h) * Math.cos(el) * d); cam.position.y = Math.max(cam.position.y, S(cam.position.x, cam.position.z) + .3); cam.lookAt(p.x, p.y + .08, p.z); }
      if (modo === 'libre') { const y = H(cam.position.x, cam.position.z) + 3; if (cam.position.y < y) { cam.position.y = y; cam.lookAt(orbit.target); } }
      if (modo === 'suelo') { const d = Math.max(3, Math.hypot(p.x - L.x, p.y - 1.7, p.z - L.z - 14)); cam.fov = clamp(2 * Math.atan(3.4 / d) / rad, .6, 60); cam.position.set(L.x, H(L.x, L.z + 14) + 1.7, L.z + 14); cam.lookAt(p); }
      if (modo === 'abordo') { cam.fov = 72; cam.position.copy(p); cam.quaternion.copy(avion.quaternion); }
      const dist = cam.position.distanceTo(p); avion.visible = modo !== 'abordo';
      const alto = Math.max(0, p.y - base - RUEDAS * K); sombra.visible = K < 3 && alto < 12 && modo !== 'abordo'; sombra.position.set(p.x, base + .015, p.z); v1.set(S(p.x - .7, p.z) - S(p.x + .7, p.z), 1.4, S(p.x, p.z - .7) - S(p.x, p.z + .7)).normalize(); sombra.quaternion.setFromUnitVectors(sombra.up, v1).multiply(new THREE.Quaternion().setFromAxisAngle(sombra.up, -s.rumbo * rad)); sombra.scale.setScalar(1 + alto * .06); sombra.material.opacity = .6 * (1 - alto / 12);
      plomada.visible = anillo.visible = marcas && p.y - base > 4; plomada.position.set(p.x, base + .1, p.z); plomada.scale.y = p.y - base; anillo.position.set(p.x, base + .4, p.z); anillo.scale.setScalar(Math.max(.8, cam.position.distanceTo(anillo.position) * .016));
      const e = op.estela, completa = e === 'completa' || (e === 'auto' && lejos); estela.visible = e !== 'no' && modo !== 'suelo' && !(modo === 'abordo' && e === 'auto');
      uni.uT.value = t; uni.uAvion.value.copy(avion.position); uni.uHueco.value = .85 * K; uni.uLargo.value = e === 'corta' || !lejos ? 10 : 20; uni.uFondo.value = completa ? .5 : 0; uni.uAncho.value = lejos ? 3 : 5; cortina.visible = !!op.cortina && marcas;
      cam.near = clamp(Math.min(dist - .8 * K, cam.position.y - H(cam.position.x, cam.position.z)) * .5, .12, 5); if (modo === 'abordo') cam.near = clamp((p.y - base) * .3, .04, .3); cam.updateProjectionMatrix(); gl.render(scene, cam); return K;
    }
  };
  return api;
}

// miniatura: el avión visto desde atrás
export function crearMini(lienzo) {
  const gl = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true }); gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  const s = new THREE.Scene(); luces(s); const a = crearAvion(); s.add(a);
  s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4, .05, -.8), new THREE.Vector3(4, .05, -.8)]), new THREE.LineBasicMaterial({ color: 0x5b5b64 })));
  const c = new THREE.PerspectiveCamera(19, 1, .1, 20); c.position.set(0, .7, 2.9); c.lookAt(0, .02, 0); let W = 0, H = 0;
  return { pintar(d, t, F, aj) { const w = lienzo.clientWidth, h = lienzo.clientHeight; if (!w) return; if (w !== W || h !== H) { W = w; H = h; gl.setSize(w, h, false); c.aspect = w / h; c.updateProjectionMatrix(); } a.poner(d, { rumbo: false, t, minmotor: F.minmotor, flapMax: aj.flapMax, flapColor }); gl.render(s, c); } };
}
