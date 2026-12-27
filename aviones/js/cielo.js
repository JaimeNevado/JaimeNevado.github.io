// Cielo: color según la altura del sol a la hora del vuelo y nubes con volumen. Se calcula una vez por vuelo y se guarda en una imagen: después no cuesta nada.
// Las nubes son decorativas; el registro no dice cómo estaba el cielo.
import * as THREE from 'three';
import { clamp, rad } from './util.js';

export const BRUMA = 0xc2d2e0; // el horizonte y la niebla del terreno comparten color para que no se note la unión

// posición del sol (aproximación del almanaque, error menor de 0,1°). Sin fecha válida o con el sol muy bajo, una tarde despejada
export function sol(fecha, lat, lon) {
  const d = new Date(fecha), dias = d / 864e5 - 10957.5, g = (357.528 + .9856003 * dias) * rad, q = 280.46 + .9856474 * dias, l = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = 23.439 * rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), ar = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), h = (280.46062 + 360.98564737 * dias + lon) * rad - ar, f = lat * rad;
  let alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h)), az = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(h));
  if (!(d.getFullYear() > 2015 && d.getFullYear() < 2036) || !isFinite(alt) || alt < 0) { alt = 38 * rad; az = 215 * rad; } alt = Math.max(alt, 12 * rad);
  return new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
}

const COCINA = `precision highp float; varying vec2 vUv; uniform vec3 uSol, uBruma; uniform float uNubes;
float az(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float ruido(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(mix(az(i), az(i + vec3(1,0,0)), f.x), mix(az(i + vec3(0,1,0)), az(i + vec3(1,1,0)), f.x), f.y), mix(mix(az(i + vec3(0,0,1)), az(i + vec3(1,0,1)), f.x), mix(az(i + vec3(0,1,1)), az(i + 1.), f.x), f.y), f.z); }
const mat3 G = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float bultos(vec3 p, int n){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * min(1., 2.4 * abs(2. * ruido(p) - 1.)); t += a; a *= .58; p = G * p * 2.11 + 7.3; } return s / t; } // lomos redondos y surcos marcados, como una coliflor
float suave(vec3 p, int n){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 7; i++) { if (i >= n) break; s += a * ruido(p); t += a; a *= .5; p = G * p * 2.03 + 3.1; } return s / t; }
const float BASE = 1.15, TECHO = 2.25; // km
float densidad(vec3 p, int n){ float h = (p.y - BASE) / (TECHO - BASE); if (h < 0. || h > 1.) return 0.;
  float c = suave(vec3(p.x * .62 + 11.7, 2.5, p.z * .62 + 4.3), 4) + .10 * (suave(vec3(p.xz * .13, 5.), 2) - .5); c = smoothstep(.525, .78, c); if (c <= 0.) return 0.; // dónde hay nube y cuánto crece
  float d = c * smoothstep(0., .05, h) * (1. - smoothstep(c * .35, c * 1.05 + .06, h)); if (d <= .01) return 0.;
  vec3 w = p + .12 * (vec3(suave(p * 2.7, 3), suave(p * 2.7 + 9., 3), suave(p * 2.7 + 21., 3)) - .5);
  float e = bultos(w * 2.6 + 5., n); return clamp((d - (1. - e) * .60 * (1. - .35 * d)) * 5., 0., 1.); }
void main(){
  float el = 1.5707963 * vUv.y * vUv.y, la = 6.2831853 * vUv.x; vec3 d = vec3(sin(la) * cos(el), sin(el), -cos(la) * cos(el)); float mu = dot(d, uSol), y = d.y;
  // aire: azul profundo arriba, claro y algo cálido junto al horizonte
  vec3 cielo = mix(vec3(.50, .68, .87), vec3(.17, .36, .66), pow(smoothstep(0., .95, y), .62)); cielo = mix(uBruma, cielo, 1. - exp(-y * 7.5));
  cielo += vec3(1., .93, .80) * (.16 * pow(max(mu, 0.), 6.) + .22 * pow(max(mu, 0.), 60.)) * (1. - .5 * y);
  vec3 disco = vec3(1., .97, .90) * (smoothstep(.99988, .99996, mu) + .75 * pow(max(mu, 0.), 1800.));
  vec3 col = cielo; float T = 1.;
  if (uNubes > .5 && y > .006) {
    // velo alto y fino
    vec2 q = d.xz / (y + .12); float ci = suave(vec3(q.x * .9 + q.y * .5, q.y * 3.2 - q.x * .8, 1.7) , 6) * smoothstep(.35, .7, suave(vec3(q * .55, 9.), 3)); ci = smoothstep(.30, .85, ci) * .38 * smoothstep(.03, .25, y); col = mix(col, vec3(.97, .98, 1.), ci);
    float a = BASE / y, b = TECHO / y, fin = min(b, 48.); if (a < 46.) {
      const int N = 110; float paso = (fin - a) / float(N), t = a + paso * az(vec3(gl_FragCoord.xy, 1.)); vec3 luz = vec3(0.); float dist = 0., peso = 0.;
      float fase = mix(.86, 1.25, pow(max(mu, 0.), 4.)); int oct = a > 14. ? 5 : 8;
      for (int i = 0; i < N; i++) { vec3 p = d * t; float r = densidad(p, oct);
        if (r > .003) { float s = 0.; for (int k = 1; k <= 5; k++) s += densidad(p + uSol * (.055 * float(k * k) * .55), 5) * .055 * float(2 * k - 1) * .55; // cuánta nube hay hasta el sol
          float h = (p.y - BASE) / (TECHO - BASE), sombra = max(exp(-s * 9.), .42 * exp(-s * 2.2)), polvo = 1. - .38 * exp(-r * 5.);
          vec3 c = vec3(1., .96, .90) * sombra * fase * polvo * 1.22 + mix(vec3(.55, .62, .72), vec3(.66, .75, .87), h) * .74;
          float o = 1. - exp(-r * paso * 17.); luz += T * o * c; dist += T * o * t; peso += T * o; T *= 1. - o; if (T < .01) break; }
        t += paso; }
      if (peso > 0.) { float lejos = 1. - exp(-pow(dist / peso / 24., 1.4)); vec3 n = luz / peso; n = n / (1. + max(max(n.r, max(n.g, n.b)) - .82, 0.) * .75); n = mix(n, mix(uBruma, cielo, .35), lejos); float A = (1. - T) * smoothstep(.006, .045, y); col = mix(col, n, A); T = 1. - A; }
    } }
  col += disco * T * T; col += (az(vec3(gl_FragCoord.xy, 7.)) - .5) / 255.; gl_FragColor = vec4(clamp(col, 0., 1.), 1.); }`;

export function crearCielo(gl, scene, avisa) {
  const ancho = Math.min(gl.capabilities.maxTextureSize, matchMedia('(pointer: coarse)').matches ? 2048 : 4096), alto = ancho / 4;
  const rt = new THREE.WebGLRenderTarget(ancho, alto, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, generateMipmaps: false });
  const b = new THREE.Color(BRUMA).getRGB({}, THREE.SRGBColorSpace), bruma = { value: new THREE.Vector3(b.r, b.g, b.b) }, uni = { uSol: { value: new THREE.Vector3(0, 1, 0) }, uBruma: bruma, uNubes: { value: 1 } };
  const taller = new THREE.Scene(), ojo = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); taller.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: uni, depthTest: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: COCINA })));
  const boveda = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ uniforms: { uT: { value: rt.texture }, uBruma: bruma }, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D uT; uniform vec3 uBruma; varying vec3 vD; void main(){ vec3 d = normalize(vD); float el = max(asin(clamp(d.y, -1., 1.)), 0.); vec3 c = texture2D(uT, vec2(atan(d.x, -d.z) / 6.2831853, sqrt(el / 1.5707963))).rgb; gl_FragColor = vec4(mix(uBruma, c, smoothstep(0., .012, d.y)), 1.); }` }));
  boveda.renderOrder = -100; boveda.frustumCulled = false; boveda.visible = false; boveda.onBeforeRender = (r, s, c) => { boveda.position.copy(c.position); boveda.updateMatrixWorld(); boveda.modelViewMatrix.multiplyMatrices(c.matrixWorldInverse, boveda.matrixWorld); }; scene.add(boveda);
  let hecho = '', turno = 0;
  return { poner(dir, nubes) { // por franjas, una en cada fotograma, para no bloquear la página
    const clave = dir.toArray().map(v => v.toFixed(3)) + nubes; if (clave === hecho) return; hecho = clave; const mio = ++turno, N = 16; let k = 0; uni.uSol.value.copy(dir); uni.uNubes.value = nubes ? 1 : 0;
    const franja = () => { if (mio !== turno) return; const y0 = Math.round(alto * k / N), y1 = Math.round(alto * (k + 1) / N), auto = gl.autoClear; rt.scissorTest = true; rt.scissor.set(0, y0, ancho, y1 - y0); gl.autoClear = false; gl.setRenderTarget(rt); gl.render(taller, ojo); gl.setRenderTarget(null); gl.autoClear = auto; if (++k < N) requestAnimationFrame(franja); else { boveda.visible = true; avisa(); } }; franja();
  } };
}
