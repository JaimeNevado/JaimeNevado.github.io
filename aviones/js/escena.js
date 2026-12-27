// Vista 3D: terreno con ortofoto, estela y cámaras.
import * as THREE from 'three';
import { OrbitControls } from '../lib/OrbitControls.js';
import { crearAvion, luces } from './avion.js';
import { clamp, rad, bis, rampa, flapColor } from './util.js';

const CIELO = 0xa9bdcf, altura = a => Math.max(a, 0) + 1.6;
// línea de grosor constante en pantalla: ni de cerca tapa el avión, ni de lejos desaparece
const VERT = `uniform vec2 uRes; uniform float uAncho; attribute vec3 ant, sig, tono; attribute float lado, t; varying float vT, vMal, vLado; varying vec3 vC;
void main(){ mat4 M = projectionMatrix * modelViewMatrix; vec4 a = M * vec4(ant,1.), p = M * vec4(position,1.), b = M * vec4(sig,1.); vT = t; vC = tono; vLado = lado; vMal = min(min(a.w, b.w), p.w) < 1.5 ? 1. : 0.;
  vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; float l = length(d); d = l > .001 ? d / l : vec2(1., 0.); gl_Position = p; gl_Position.xy += vec2(-d.y, d.x) * lado * uAncho / uRes * p.w; }`;
const FRAG = `uniform float uT, uLargo, uFondo; varying float vT, vMal, vLado; varying vec3 vC;
void main(){ float e = uT - vT; if (vMal > 0. || e < .12) discard; float a = max(uFondo, .95 * smoothstep(uLargo, 0., e)); a *= smoothstep(1., .55, abs(vLado)); if (a < .01) discard; gl_FragColor = vec4(vC, a); }`;

export function crearEscena(lienzo, hayMapaLocal) {
  const gl = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true }); gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(CIELO); scene.fog = new THREE.Fog(CIELO, 1200, 4800); luces(scene);
  const cam = new THREE.PerspectiveCamera(50, 1, 1, 9000), orbit = new OrbitControls(cam, lienzo); orbit.maxPolarAngle = Math.PI / 2 - .02; orbit.enableDamping = false;
  const avion = crearAvion(); scene.add(avion);
  const linea = (o) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: o })); scene.add(l); return l; };
  const plomada = linea(.55);
  const anillo = new THREE.Mesh(new THREE.RingGeometry(.80, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthTest: false })); anillo.rotation.x = -Math.PI / 2; scene.add(anillo);
  const vuelo = new THREE.Group(); scene.add(vuelo);
  const uni = { uRes: { value: new THREE.Vector2(1, 1) }, uAncho: { value: 4 }, uT: { value: 0 }, uLargo: { value: 12 }, uFondo: { value: 0 } };
  let F = null, L = null, modo = 'seguir', estela = null, cortina = null, op = {}, giro = { az: 0, el: 0, k: 1 }, avisa = () => {}, credito = '';
  orbit.addEventListener('change', () => avisa());

  function vaciar() { vuelo.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); vuelo.clear(); estela = cortina = null; }
  function trazar() {
    for (const o of [estela, cortina]) if (o) { o.geometry.dispose(); o.material.dispose(); vuelo.remove(o); }
    const D = F.d, st = 3, N = Math.ceil(D.t.length / st), P = new Float32Array(N * 6), A = new Float32Array(N * 6), S = new Float32Array(N * 6), K = new Float32Array(N * 6), T = new Float32Array(N * 2), B = new Float32Array(N * 2), W = new Float32Array(N * 6), I = [];
    const pt = k => { const i = clamp(k, 0, N - 1) * st, q = Math.min(i, D.t.length - 1); return [D.e[q], altura(D.alt[q]), -D.n[q], q]; };
    const dato = op.color === 'vel' ? D.vel : op.color === 'alt' ? D.alt : null, tope = dato ? Math.max(1, F.max[op.color]) : 1;
    for (let k = 0; k < N; k++) {
      const p = pt(k), a = pt(k - 1), b = pt(k + 1), c = dato ? rampa(dato[p[3]] / tope) : [1, .62, .12];
      for (const m of [0, 1]) { const o = k * 6 + m * 3; P.set(p.slice(0, 3), o); A.set(a.slice(0, 3), o); S.set(b.slice(0, 3), o); K.set(c, o); T[k * 2 + m] = D.t[p[3]]; B[k * 2 + m] = m ? 1 : -1; W.set([p[0], m ? .4 : p[1], p[2]], o); }
      if (k) { const q = 2 * k - 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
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
  async function suelo(mio) {
    const rejilla = () => { const g = new THREE.GridHelper(4000, 80, 0x7d8894, 0x93a0ad); vuelo.add(g); credito = 'sin mapa'; avisa(); };
    const o = F.origen; if (!o) return rejilla();
    const [la, lo] = o, es = (la > 35.7 && la < 43.9 && lo > -9.5 && lo < 4.5) || (la > 27.5 && la < 29.5 && lo > -18.3 && lo < -13.3), fuentes = [...(hayMapaLocal ? [(z, x, y) => `mapa/${z}/${x}/${y}.jpg`] : []), ...(es ? [IGN] : []), ESRI];
    let hay = false; const usadas = new Set();
    await Promise.all([[15, 5, -1.5], [18, 9, 0]].map(async ([z, r, y]) => {
      const n = 2 ** z, m = 40075016.686 * Math.cos(la * rad) / n, fx = (lo + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(la * rad)) / Math.PI) / 2 * n; // m: metros por tesela
      const X0 = Math.floor(fx + (z === 18 ? L.cx / m : 0)) - r, Y0 = Math.floor(fy + (z === 18 ? L.cz / m : 0)) - r, lado = 2 * r + 1, c = document.createElement('canvas'); c.width = c.height = lado * 256;
      const g = c.getContext('2d'), cola = []; let ok = 0; for (let i = 0; i < lado; i++) for (let j = 0; j < lado; j++) cola.push([i, j]); cola.sort((a, b) => Math.hypot(a[0] - r, a[1] - r) - Math.hypot(b[0] - r, b[1] - r));
      await Promise.all(Array.from({ length: 10 }, async () => { while (cola.length && mio === F) { const [i, j] = cola.shift(); for (const f of fuentes) try { g.drawImage(await imagen(f(z, X0 + i, Y0 + j)), i * 256, j * 256, 256, 256); ok++; usadas.add(f === ESRI ? 'Esri, Maxar' : 'PNOA © IGN'); break; } catch {} } }));
      if (!ok || mio !== F) return; hay = true; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(lado * m, lado * m), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: 0xd6d6d6 })); p.rotation.x = -Math.PI / 2; p.position.set((X0 + r + .5 - fx) * m, y, (Y0 + r + .5 - fy) * m); p.renderOrder = z === 18 ? -1 : -2; vuelo.add(p); avisa();
    }));
    if (mio !== F) return; if (!hay) rejilla(); else { credito = 'Mapa: ' + [...usadas].join(' · '); avisa(); }
  }

  // ---- cámara que sigue al avión; se puede girar y acercar arrastrando ----
  let ult = null; const sigue = () => modo === 'seguir';
  lienzo.addEventListener('pointerdown', e => { if (sigue()) { ult = [e.clientX, e.clientY]; lienzo.setPointerCapture(e.pointerId); } });
  lienzo.addEventListener('pointermove', e => { if (!ult || !sigue()) return; giro.az -= (e.clientX - ult[0]) * .006; giro.el = clamp(giro.el + (e.clientY - ult[1]) * .005, -.3, 1.2); ult = [e.clientX, e.clientY]; avisa(); });
  for (const n of ['pointerup', 'pointercancel']) lienzo.addEventListener(n, () => ult = null);
  lienzo.addEventListener('wheel', e => { if (!sigue()) return; e.preventDefault(); giro.k = clamp(giro.k * Math.exp(e.deltaY * .001), .45, 8); avisa(); }, { passive: false });
  lienzo.addEventListener('dblclick', () => { giro = { az: 0, el: 0, k: 1 }; if (!sigue()) api.camara(modo); avisa(); });
  // rumbo suavizado (±1 s): la cámara no da tirones y vale también al arrastrar el tiempo
  const rumboSuave = t => { let a = 0, b = 0; const D = F.d.rumbo, c = Math.round(t * F.hz); for (let i = c - 25; i <= c + 25; i++) { const h = D[clamp(i, 0, D.length - 1)] * rad; a += Math.sin(h); b += Math.cos(h); } return Math.atan2(a, b); };

  const api = {
    get credito() { return credito; }, get modo() { return modo; },
    alCambiar(f) { avisa = f; },
    opciones(o) { const c = op.color !== o.color; op = { ...o }; if (F && c) trazar(); },
    cargar(f, l) { vaciar(); F = f; L = l; credito = ''; giro = { az: 0, el: 0, k: 1 }; trazar(); const poste = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, 6, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); poste.position.set(L.x, 3, L.z); vuelo.add(poste); suelo(F); api.camara(modo); },
    cerrar() { F = null; vaciar(); },
    camara(m) {
      modo = m; orbit.enabled = m === 'libre' || m === 'cenital'; orbit.enableRotate = m === 'libre'; if (!L) return;
      if (orbit.enabled) { const { cx, cz, r } = L; cam.fov = 50; orbit.target.set(cx, m === 'libre' ? 20 : 0, cz); m === 'libre' ? cam.position.set(cx - r * .9, r * .9, cz + r * 1.2) : cam.position.set(cx, r * 2.6, cz + .01); orbit.update(); }
    },
    tamano(w, h) { if (!w || !h) return; gl.setSize(w, h, false); cam.aspect = w / h; uni.uRes.value.set(w, h); },
    pintar(s, t, aj) {
      const p = new THREE.Vector3(s.e, altura(s.alt), -s.n), lejos = modo === 'libre' || modo === 'cenital';
      if (modo === 'seguir') { const h = rumboSuave(t) + giro.az, el = clamp(.27 + giro.el, -.05, 1.5), d = 23 * giro.k; cam.fov = 50; cam.up.set(0, 1, 0); cam.position.set(p.x - Math.sin(h) * Math.cos(el) * d, Math.max(1.5, p.y + Math.sin(el) * d), p.z + Math.cos(h) * Math.cos(el) * d); cam.lookAt(p.x, p.y + .8, p.z); }
      if (modo === 'suelo') { const d = Math.max(5, Math.hypot(p.x - L.x, p.y - 1.7, p.z - L.z - 14)); cam.fov = clamp(2 * Math.atan(26 / d) / rad, 8, 60); cam.position.set(L.x, 1.7, L.z + 14); cam.lookAt(p); }
      if (modo === 'abordo') { cam.fov = 72; cam.position.copy(p); cam.rotation.set(s.cabeceo * rad, -s.rumbo * rad, -s.alabeo * rad, 'YXZ'); }
      const dist = cam.position.distanceTo(p), K = lejos ? clamp(dist * .055, 10, 70) : 10; // de lejos se amplía más, para no perderlo
      avion.visible = modo !== 'abordo'; avion.scale.setScalar(K); avion.position.copy(p); avion.poner(s, { t, minmotor: F.minmotor, flapMax: aj.flapMax, flapColor });
      const marcas = modo !== 'abordo' && modo !== 'suelo'; plomada.visible = anillo.visible = marcas; plomada.position.set(p.x, .1, p.z); plomada.scale.y = p.y; anillo.position.set(p.x, .4, p.z); anillo.scale.setScalar(K * .55);
      const e = op.estela, completa = e === 'completa' || (e === 'auto' && lejos); estela.visible = e !== 'no' && modo !== 'suelo' && !(modo === 'abordo' && e === 'auto');
      uni.uT.value = t; uni.uLargo.value = e === 'corta' || !lejos ? 10 : 20; uni.uFondo.value = completa ? .5 : 0; uni.uAncho.value = lejos ? 3 : 5; cortina.visible = !!op.cortina && marcas;
      cam.updateProjectionMatrix(); gl.render(scene, cam); return K;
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
