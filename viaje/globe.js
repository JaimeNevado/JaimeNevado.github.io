// Globo 3D con avión: Three.js + puntos de tierra generados a partir de world-atlas.
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
const TOPO_URL = 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm';
const LAND_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json';

export async function createGlobe({ canvas, labelLayer, origin, trips, surprise }) {
  const THREE = await import(THREE_URL);
  const V3 = THREE.Vector3;
  const D2R = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeInOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function toVec(lat, lon, r = 1) {
    const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
    return new V3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
  }

  // ---------- Renderer / escena ----------
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 200);
  scene.add(camera);
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(1.5, 2.5, 2);
  camera.add(key);
  const fill = new THREE.DirectionalLight(0xb9c6ff, 1.0);
  fill.position.set(-2, -1, 1);
  camera.add(fill);

  const world = new THREE.Group();
  scene.add(world);

  const vsBasic = /* glsl */`
    varying vec3 vN; varying vec3 vV;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;

  // Núcleo del planeta
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.995, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { uA: { value: new THREE.Color('#070b2e') }, uB: { value: new THREE.Color('#2b3fb0') } },
      vertexShader: vsBasic,
      fragmentShader: /* glsl */`
        uniform vec3 uA; uniform vec3 uB; varying vec3 vN; varying vec3 vV;
        void main(){
          float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);
          gl_FragColor = vec4(mix(uA, uB, pow(f, 2.4)), 1.0);
        }`,
    })
  );
  world.add(core);

  // Atmósfera
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 48),
    new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color('#5d7bff') } },
      vertexShader: vsBasic,
      fragmentShader: /* glsl */`
        uniform vec3 uC; varying vec3 vN; varying vec3 vV;
        void main(){
          float d = -dot(normalize(vN), normalize(vV));
          float i = pow(smoothstep(0.0, 0.62, d), 1.8);
          gl_FragColor = vec4(uC * i, i);
        }`,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
  );
  atmo.scale.setScalar(1.17);
  world.add(atmo);

  // Estrellas
  {
    const n = 900, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new V3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(40 + Math.random() * 40);
      p.set([v.x, v.y, v.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: .7, depthWrite: false })));
  }

  // ---------- Puntos de tierra ----------
  const pointUniforms = {
    uScale: { value: 500 },
    uSize: { value: 0.0058 },
    uTime: { value: 0 },
    uC1: { value: new THREE.Color('#7f9dff') },
    uC2: { value: new THREE.Color('#d6a6ff') },
    uFade: { value: 0 },
    uMax: { value: 5.5 * DPR },
  };
  const landMat = new THREE.ShaderMaterial({
    uniforms: pointUniforms,
    vertexShader: /* glsl */`
      attribute float aR;
      uniform float uScale; uniform float uSize; uniform float uMax;
      varying float vA; varying float vR;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * position);
        vA = smoothstep(-0.05, 0.45, dot(n, normalize(-mv.xyz)));
        vR = aR;
        gl_PointSize = clamp(uSize * uScale / -mv.z, 1.6, uMax);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uC1; uniform vec3 uC2; uniform float uTime; uniform float uFade;
      varying float vA; varying float vR;
      void main(){
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.28, d) * vA * uFade;
        float tw = 0.78 + 0.22 * sin(uTime * 1.4 + vR * 40.0);
        gl_FragColor = vec4(mix(uC1, uC2, vR) * tw, a);
      }`,
    transparent: true,
    depthWrite: false,
  });

  async function buildLand() {
    try {
      const [{ feature }, topo] = await Promise.all([import(TOPO_URL), fetch(LAND_URL).then((r) => r.json())]);
      const land = feature(topo, topo.objects.land);
      const geoms = land.type === 'FeatureCollection' ? land.features.map((f) => f.geometry) : [land.geometry];
      const polys = [];
      for (const g of geoms) {
        if (g.type === 'Polygon') polys.push(g.coordinates);
        else if (g.type === 'MultiPolygon') polys.push(...g.coordinates);
      }
      const W = 1440, H = 720;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#fff';
      for (const poly of polys) {
        if (poly[0].every((p) => p[1] < -55)) continue; // fuera la Antártida
        // Longitudes continuas (los polígonos que cruzan ±180° se pintan con desplazamiento)
        const rings = poly.map((ring) => {
          let prev = ring[0][0];
          return ring.map(([lo, la]) => {
            while (lo - prev > 180) lo -= 360;
            while (lo - prev < -180) lo += 360;
            prev = lo;
            return [lo, la];
          });
        });
        for (const off of [-360, 0, 360]) {
          ctx.beginPath();
          for (const ring of rings) {
            ring.forEach(([lo, la], i) => {
              const x = ((lo + off + 180) / 360) * W, y = ((90 - la) / 180) * H;
              i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
            });
            ctx.closePath();
          }
          ctx.fill('evenodd');
        }
      }
      const data = ctx.getImageData(0, 0, W, H).data;
      const step = 0.5, pos = [], rnd = [];
      for (let lat = -56; lat <= 84; lat += step) {
        const n = Math.max(1, Math.round((360 * Math.cos(lat * D2R)) / step));
        for (let i = 0; i < n; i++) {
          const lon = -180 + (i * 360) / n;
          const x = Math.floor(((lon + 180) / 360) * W) % W, y = Math.floor(((90 - lat) / 180) * H);
          if (data[(y * W + x) * 4] > 127) {
            const v = toVec(lat, lon, 1);
            pos.push(v.x, v.y, v.z);
            rnd.push(Math.random());
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aR', new THREE.Float32BufferAttribute(rnd, 1));
      world.add(new THREE.Points(g, landMat));
    } catch (e) {
      console.warn('No se pudo cargar el mapa', e);
    }
  }
  const landReady = buildLand();

  // ---------- Avión ----------
  function makePlane() {
    const g = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .32, metalness: .08 });
    const grey = new THREE.MeshStandardMaterial({ color: 0xdfe4f3, roughness: .45, metalness: .25 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xff4f9a, roughness: .4, metalness: .1 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x18204d, roughness: .1, metalness: .7 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 1.0, 8, 24), white);
    body.rotation.x = Math.PI / 2;
    body.scale.set(1, 1, 0.95);
    g.add(body);

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), glass);
    cockpit.scale.set(0.105, 0.055, 0.1);
    cockpit.position.set(0, 0.075, 0.52);
    g.add(cockpit);

    const wing = new THREE.Shape();
    wing.moveTo(0, 0.3); wing.lineTo(0.98, -0.14); wing.lineTo(0.98, -0.27); wing.lineTo(0, -0.07);
    wing.lineTo(-0.98, -0.27); wing.lineTo(-0.98, -0.14); wing.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wing, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
    wingGeo.rotateX(Math.PI / 2);
    wingGeo.translate(0, 0.0175, 0);
    const wings = new THREE.Mesh(wingGeo, grey);
    wings.position.set(0, -0.05, 0.06);
    g.add(wings);

    const stab = new THREE.Mesh(wingGeo, grey);
    stab.scale.setScalar(0.38);
    stab.position.set(0, 0.03, -0.53);
    g.add(stab);

    const fin = new THREE.Shape();
    fin.moveTo(-0.36, 0); fin.lineTo(-0.64, 0.44); fin.lineTo(-0.76, 0.44); fin.lineTo(-0.72, 0); fin.closePath();
    const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
    finGeo.rotateY(-Math.PI / 2);
    finGeo.translate(0.015, 0, 0);
    const finM = new THREE.Mesh(finGeo, accent);
    finM.position.y = 0.07;
    g.add(finM);

    for (const s of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.07, 0.28, 20), grey);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(0.37 * s, -0.11, 0.17);
      g.add(eng);
      const intake = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.014, 8, 20), accent);
      intake.position.set(0.37 * s, -0.11, 0.31);
      g.add(intake);
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: s < 0 ? 0xff3355 : 0x33ff99 }));
      light.position.set(0.97 * s, -0.03, -0.17);
      g.add(light);
    }
    return g;
  }
  // ---------- Coche ----------
  function makeCar() {
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: 0xff4f9a, roughness: .3, metalness: .35 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x18204d, roughness: .1, metalness: .7 });
    const tyre = new THREE.MeshStandardMaterial({ color: 0x15151f, roughness: .8 });
    const rim = new THREE.MeshStandardMaterial({ color: 0xe8ecf7, roughness: .3, metalness: .6 });
    const side = (pts, depth, mat, bevel = 0.03) => {
      const sh = new THREE.Shape();
      pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
      sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 });
      geo.rotateY(-Math.PI / 2);
      geo.translate(depth / 2, 0, 0);
      return new THREE.Mesh(geo, mat);
    };
    // carrocería (perfil lateral extruido)
    g.add(side([[-0.5, 0.1], [0.5, 0.1], [0.52, 0.25], [0.3, 0.3], [0.12, 0.47], [-0.24, 0.47], [-0.4, 0.31], [-0.52, 0.28]], 0.44, paint));
    // ventanillas
    g.add(side([[0.24, 0.31], [0.1, 0.45], [-0.22, 0.45], [-0.35, 0.31]], 0.47, glass, 0.012));
    // ruedas
    for (const x of [-0.25, 0.25]) for (const z of [-0.3, 0.3]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 18), tyre);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.11, z);
      g.add(w);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.095, 12), rim);
      c.rotation.z = Math.PI / 2;
      c.position.set(x, 0.11, z);
      g.add(c);
    }
    // faros y pilotos
    for (const x of [-0.16, 0.16]) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
      f.position.set(x, 0.2, 0.53);
      g.add(f);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0xff3355 }));
      b.position.set(x, 0.22, -0.54);
      g.add(b);
    }
    return g;
  }

  const plane = makePlane();
  const car = makeCar();
  for (const v of [plane, car]) { v.visible = false; scene.add(v); }
  const vehQ = new THREE.Quaternion();
  const basis = new THREE.Matrix4();
  function orientVehicle(obj, pos, fwd, roll = 0) {
    const up = pos.clone().normalize();
    const right = new V3().crossVectors(up, fwd).normalize();
    const up2 = new V3().crossVectors(fwd, right).normalize();
    basis.makeBasis(right, up2, fwd.clone().normalize());
    vehQ.setFromRotationMatrix(basis);
    if (roll) vehQ.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), roll));
    obj.quaternion.slerp(vehQ, 0.5);
    obj.position.copy(pos);
  }
  const orientPlane = (pos, fwd, roll) => orientVehicle(plane, pos, fwd, roll);

  // ---------- Ciudades ----------
  const cities = [];
  const cityByKey = new Map();
  const ringGeo = new THREE.RingGeometry(0.72, 1, 48);
  const dotGeo = new THREE.CircleGeometry(1, 32);
  function city(c, color) {
    const k = `${c.lat.toFixed(3)},${c.lon.toFixed(3)}`;
    if (cityByKey.has(k)) return cityByKey.get(k);
    const dir = toVec(c.lat, c.lon, 1).normalize();
    const grp = new THREE.Group();
    grp.position.copy(dir).multiplyScalar(1.002);
    grp.lookAt(dir.clone().multiplyScalar(3));
    const mk = (geo, op) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }));
    const dot = mk(dotGeo, 1), ring = mk(ringGeo, 1), burst = mk(ringGeo, 0);
    ring.material.blending = THREE.AdditiveBlending;
    burst.material.blending = THREE.AdditiveBlending;
    grp.add(dot, ring, burst);
    grp.visible = false;
    world.add(grp);
    const label = document.createElement('div');
    label.className = 'glabel';
    label.textContent = c.codigo || c.ciudad;
    label.style.setProperty('--lc', color);
    labelLayer.appendChild(label);
    const m = { dir, grp, dot, ring, burst, label, on: 0, vis: 0, phase: Math.random(), burstAt: -1e9, showLabel: false };
    cities.push(m);
    cityByKey.set(k, m);
    return m;
  }

  // ---------- Rutas ----------
  const vsTube = /* glsl */`
    varying float vU;
    void main(){ vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const fsTube = /* glsl */`
    uniform float uP; uniform float uO; uniform vec3 uC; uniform float uDash; varying float vU;
    void main(){
      if (vU > uP) discard;
      if (uDash > 0.0 && fract(vU * uDash) > 0.55) discard;
      float head = smoothstep(uP - 0.18, uP, vU);
      float tail = smoothstep(0.0, 0.06, vU);
      vec3 c = mix(uC, vec3(1.0), head * 0.55);
      gl_FragColor = vec4(c, uO * (0.55 + 0.45 * tail));
    }`;
  const quatI = new THREE.Quaternion();
  function makeRoute(from, to, color, byCar = false) {
    const a = city(from, '#ffffff'), b = city(to, color);
    const ang = a.dir.angleTo(b.dir);
    const h = byCar ? 0.0015 : 0.012 + ang * 0.34;
    const q = new THREE.Quaternion().setFromUnitVectors(a.dir, b.dir);
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const qt = new THREE.Quaternion().slerpQuaternions(quatI, q, t);
      pts.push(a.dir.clone().applyQuaternion(qt).multiplyScalar(1.001 + h * Math.sin(Math.PI * t)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 }, uO: { value: 0 }, uC: { value: new THREE.Color(color) }, uDash: { value: byCar ? 22 : 0 } },
      vertexShader: vsTube,
      fragmentShader: fsTube,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, byCar ? 0.003 : 0.0022 + ang * 0.007, 8, false), mat);
    mesh.visible = false;
    world.add(mesh);
    const mid = a.dir.clone().add(b.dir).normalize();
    return { a, b, ang, curve, mesh, mat, mid, o: 0, oT: 0, p: 0, color, byCar };
  }
  const routes = trips.map((t) => makeRoute(t.desde || origin, t, t.color || '#ff6fb1', t.transporte === 'coche'));
  routes.push(makeRoute(surprise.desde || origin, surprise, surprise.color || '#ffd84d'));
  const originCity = city(origin, '#ffffff');

  // ---------- Cámara ----------
  const cam = { dir: toVec(28, 10).normalize(), dist: 3.3, tilt: 0, look: 0, off: -0.26 };
  const tgt = { dir: cam.dir.clone(), dist: cam.dist, tilt: cam.tilt, look: cam.look, off: cam.off };
  let W = 1, H = 1;

  function halfTan() {
    const v = Math.tan((camera.fov * D2R) / 2);
    return Math.min(v, v * camera.aspect);
  }
  function frame(dirs, pad = 1.3, minDist = 1.95) {
    const c = new V3();
    dirs.forEach((d) => c.add(d));
    c.normalize();
    let m = 0;
    dirs.forEach((d) => (m = Math.max(m, c.angleTo(d))));
    const dist = Math.max(minDist, Math.cos(m) + (Math.sin(m) * pad) / halfTan() + 0.28);
    return { c, dist };
  }

  function updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 3.4);
    cam.dir.lerp(tgt.dir, k).normalize();
    for (const p of ['dist', 'tilt', 'look', 'off']) cam[p] += (tgt[p] - cam[p]) * k;
    const d = cam.dir;
    const north = new V3(0, 1, 0).addScaledVector(d, -d.y);
    if (north.lengthSq() < 1e-6) north.set(0, 0, 1);
    north.normalize();
    const pd = d.clone().multiplyScalar(Math.cos(cam.tilt)).addScaledVector(north, -Math.sin(cam.tilt));
    camera.position.copy(pd.multiplyScalar(cam.dist));
    camera.up.set(0, 1, 0);
    camera.lookAt(d.clone().multiplyScalar(cam.look));
    camera.setViewOffset(W, H, 0, cam.off * H, W, H);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    pointUniforms.uScale.value = (H * DPR) / (2 * Math.tan((camera.fov * D2R) / 2));
    if (S.refit) S.refit();
  }

  // ---------- Modos ----------
  const S = { mode: 'cover', lon: 10, th: 0, refit: null };

  function resetScene() {
    routes.forEach((r) => { r.oT = 0; r.p = 0; });
    cities.forEach((c) => { c.on = 0; c.showLabel = false; });
    S.onLand = null;
    S.refit = null;
  }

  function orbitMode(mode) {
    resetScene();
    S.mode = mode;
    const fast = mode === 'mystery';
    tgt.dist = fast ? 5.2 : 3.3;
    tgt.tilt = 0;
    tgt.look = 0;
    tgt.off = fast ? 0.0 : -0.26;
    S.lat = fast ? 20 : 30;
    S.lon = Math.atan2(cam.dir.z, -cam.dir.x) / D2R - 180;
  }

  function flight(i, onLand) {
    resetScene();
    const r = routes[i];
    const isSurprise = i === routes.length - 1;
    routes.forEach((o, j) => {
      if (j < i && (j < routes.length - 1)) { o.oT = isSurprise ? 0.5 : 0.32; o.p = 1; }
    });
    r.oT = 1; r.p = 0;
    for (let j = 0; j < i && j < routes.length - 1; j++) { routes[j].b.on = 0.5; }
    r.a.on = 1; r.a.showLabel = true;
    r.b.on = 0; r.b.showLabel = false;
    S.mode = 'flight';
    S.route = r;
    S.veh = r.byCar ? car : plane;
    // Vuelos rápidos; el de la sorpresa algo más lento para darle emoción
    S.t0 = performance.now() + 300;
    S.dur = (1300 + r.ang * 1500) * (isSurprise ? 1.5 : 1);
    S.landed = false;
    S.onLand = onLand;
    S.refit = () => {
      const f = frame([r.a.dir, r.b.dir], 1.45, r.byCar ? 1.5 : 1.95);
      tgt.dist = f.dist + r.ang * 0.25;
    };
    S.refit();
    tgt.dir.copy(r.mid);
    tgt.tilt = r.byCar ? 0.5 : 0.36;
    tgt.look = 1;
    tgt.off = 0.05;
    for (const v of [plane, car]) { v.visible = false; v.scale.setScalar(0.0001); }
  }

  function all() {
    resetScene();
    S.mode = 'all';
    S.t0 = performance.now() + 300;
    const tripsR = routes.slice(0, -1);
    tripsR.forEach((r) => { r.oT = 1; r.p = 0; });
    originCity.on = 1; originCity.showLabel = true;
    tripsR.forEach((r) => { r.b.on = 1; r.b.showLabel = true; });
    const dirs = [originCity.dir, ...tripsR.map((r) => r.b.dir)];
    S.refit = () => {
      const f = frame(dirs, 1.08);
      tgt.dir.copy(f.c);
      tgt.dist = f.dist;
    };
    S.refit();
    tgt.tilt = 0.3;
    tgt.look = 1;
    tgt.off = 0.02;
  }

  // ---------- Bucle ----------
  let running = false;
  let last = performance.now();
  const tmp = new V3();
  const camRight = new V3(), camUp = new V3(), camBack = new V3();

  function tick(now) {
    requestAnimationFrame(tick);
    if (!running) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const time = now / 1000;
    pointUniforms.uTime.value = time;
    pointUniforms.uFade.value = Math.min(1, pointUniforms.uFade.value + dt * 1.2);

    // --- lógica de cada modo
    if (S.mode === 'cover' || S.mode === 'mystery') {
      const fast = S.mode === 'mystery';
      S.lon += dt * (fast ? 22 : 5);
      tgt.dir.copy(toVec(S.lat, S.lon).normalize());
      camera.matrixWorld.extractBasis(camRight, camUp, camBack);
      S.th += dt * (fast ? 1.25 : 0.62);
      const a = camUp.clone();
      const b = camBack.clone().multiplyScalar(0.93).addScaledVector(camRight, fast ? 0.38 : 0.36).normalize();
      const R = fast ? 1.32 : 1.18;
      const pos = a.clone().multiplyScalar(Math.cos(S.th) * R).addScaledVector(b, Math.sin(S.th) * R);
      const fwd = a.clone().multiplyScalar(-Math.sin(S.th)).addScaledVector(b, Math.cos(S.th)).normalize();
      car.visible = false;
      plane.visible = true;
      plane.scale.setScalar(plane.scale.x + ((fast ? 0.16 : 0.075) - plane.scale.x) * Math.min(1, dt * 3));
      orientPlane(pos, fwd, Math.sin(time * 1.7) * 0.18);
    } else if (S.mode === 'flight') {
      const r = S.route, veh = S.veh;
      const t = S.freeze != null ? S.freeze : clamp((now - S.t0) / S.dur, 0, 1);
      const e = easeInOut(t);
      r.p = e;
      if (now < S.t0 && S.freeze == null) {
        veh.visible = false;
      } else {
        const pe = clamp(e, 0.002, 0.998);
        const pos = r.curve.getPointAt(pe);
        const fwd = r.curve.getTangentAt(pe);
        const base = 0.027 * (cam.dist - 1) + 0.005;
        const s = base * (r.byCar ? 1.15 : 1) * smooth(0, 0.07, t) * (1 - smooth(0.93, 1, t));
        // el coche va pegado al suelo con un leve traqueteo
        pos.multiplyScalar(r.byCar ? 1.0025 + Math.abs(Math.sin(time * 22)) * s * 0.025 : 1.004);
        veh.visible = s > 0.0005;
        veh.scale.setScalar(Math.max(0.0001, s));
        orientVehicle(veh, pos, fwd, r.byCar ? 0 : Math.sin(t * Math.PI * 2) * 0.12);
        tgt.dir.copy(r.mid).lerp(tmp.copy(pos).normalize(), 0.3).normalize();
      }
      if (t >= 1 && !S.landed) {
        S.landed = true;
        r.b.on = 1;
        r.b.showLabel = true;
        r.b.burstAt = now;
        veh.visible = false;
        S.onLand && S.onLand();
      }
    } else if (S.mode === 'all') {
      plane.visible = false;
      car.visible = false;
      routes.slice(0, -1).forEach((r, i) => {
        r.p = easeInOut(clamp((now - S.t0 - i * 380) / 1300, 0, 1));
      });
    }

    updateCamera(dt);

    // --- rutas
    const k = 1 - Math.exp(-dt * 5);
    for (const r of routes) {
      r.o += (r.oT - r.o) * k;
      r.mat.uniforms.uO.value = r.o;
      r.mat.uniforms.uP.value = r.p;
      r.mesh.visible = r.o > 0.01 && r.p > 0.001;
    }

    // --- marcadores
    const ms = 0.0105 * (cam.dist - 1) + 0.004;
    for (const c of cities) {
      c.vis += (c.on - c.vis) * k;
      c.grp.visible = c.vis > 0.01;
      if (!c.grp.visible) { c.label.classList.remove('show'); continue; }
      const ph = (time * 0.7 + c.phase) % 1;
      c.dot.scale.setScalar(ms * 0.38 * Math.min(1, c.vis * 1.4));
      c.dot.material.opacity = Math.min(1, c.vis * 1.3);
      c.ring.scale.setScalar(ms * (0.5 + ph * 1.3));
      c.ring.material.opacity = (1 - ph) * 0.85 * c.vis;
      const bt = (now - c.burstAt) / 1100;
      if (bt < 1) {
        c.burst.visible = true;
        c.burst.scale.setScalar(ms * (0.5 + bt * 4.5));
        c.burst.material.opacity = (1 - bt) * 0.9;
      } else c.burst.visible = false;
    }

    renderer.render(scene, camera);

    // --- etiquetas HTML
    for (const c of cities) {
      if (!c.grp.visible || !c.showLabel || c.vis < 0.3) { c.label.classList.remove('show'); continue; }
      const facing = c.dir.dot(tmp.copy(camera.position).sub(c.dir));
      if (facing <= 0.05) { c.label.classList.remove('show'); continue; }
      tmp.copy(c.dir).project(camera);
      const x = ((tmp.x + 1) / 2) * W, y = ((1 - tmp.y) / 2) * H;
      c.label.style.transform = `translate3d(${x + 9}px, ${y - 26}px, 0)`;
      c.label.classList.add('show');
    }
  }

  let hideTimer = 0;
  const api = {
    show(v) {
      clearTimeout(hideTimer);
      if (v) {
        running = true;
        canvas.classList.remove('off');
        labelLayer.style.opacity = 1;
      } else {
        canvas.classList.add('off');
        labelLayer.style.opacity = 0;
        hideTimer = setTimeout(() => (running = false), 950);
      }
    },
    cover: () => orbitMode('cover'),
    mystery: () => orbitMode('mystery'),
    flight,
    all,
    landReady,
    freeze: (t) => { S.freeze = t; }, // solo para depurar
  };

  window.addEventListener('resize', resize);
  resize();
  orbitMode('cover');
  updateCamera(1);
  requestAnimationFrame(tick);
  return api;
}
