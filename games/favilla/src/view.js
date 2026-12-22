// Tutto ciò che si vede: scena, materiali, animazioni procedurali, particelle, camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const V3 = THREE.Vector3, C = h => new THREE.Color(h);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;

export const THEMES = {
  meadow: { top: '#2f86e8', mid: '#8fd0ff', low: '#ffdcae', fog: '#a9d6f7', near: 24, far: 120, sun: '#fff0d0', sunI: 3.3, sunP: [-9, 16, 11], hemi: ['#bfe2ff', '#c08a6a', 1.55], rim: '#fff2c8', rimI: .38, glow: 2.0, stars: 0, cloud: '#ffffff', bloom: .26, expo: .96, sunDir: [.42, .3, -1] },
  forest: { top: '#0a0b33', mid: '#27307e', low: '#4a68b8', fog: '#2b3f8e', near: 20, far: 95, sun: '#a9c4ff', sunI: 2.1, sunP: [8, 17, 9], hemi: ['#6f8cff', '#3a1f66', 1.5], rim: '#7af5ff', rimI: .6, glow: 1.9, stars: 1, cloud: '#5a6cc8', bloom: .36, expo: 1.12, sunDir: [-.3, .34, -1] },
  castle: { top: '#4b3fb8', mid: '#ff8fb8', low: '#ffdf9c', fog: '#f0a9c8', near: 28, far: 140, sun: '#ffd9a8', sunI: 3.1, sunP: [12, 11, 10], hemi: ['#ffc4e4', '#7a58b8', 1.5], rim: '#ffd27a', rimI: .5, glow: 2.0, stars: .35, cloud: '#ffe4ee', bloom: .3, expo: .95, sunDir: [.35, .12, -1] },
  boss: { top: '#060a2c', mid: '#16306e', low: '#3f7cb0', fog: '#1d3a78', near: 34, far: 120, sun: '#d8c0ff', sunI: 2.5, sunP: [-7, 16, 14], hemi: ['#a8b4ff', '#50305a', 1.7], rim: '#ff9ae0', rimI: .5, glow: 2.0, stars: 1, cloud: '#5a78c8', bloom: .55, expo: 1.1, sunDir: [.0, .45, -1] },
  map: { top: '#2a3fb0', mid: '#ff9f9a', low: '#ffcf8f', fog: '#f7a9a8', near: 46, far: 170, sun: '#ffe2b8', sunI: 3.2, sunP: [-14, 16, 14], hemi: ['#c8d4ff', '#c07a8a', 1.6], rim: '#ffe0a0', rimI: .35, glow: 2.0, stars: .5, cloud: '#fff0ee', bloom: .26, expo: .95, sunDir: [.6, .2, -1] },
};

const U = { time: { value: 0 }, rim: { value: C('#fff') }, rimI: { value: .5 }, glow: { value: 2 }, wind: { value: 1 }, hue: { value: 0 }, noise: { value: null } };
function noiseTex() { // rumore ripetibile: dà grana dipinta alle superfici
  const n = 256, d = new Uint8Array(n * n * 4), r = rng(77), g = {};
  const grid = k => g[k] || (g[k] = Array.from({ length: k * k }, r)), sm = t => t * t * (3 - 2 * t);
  const val = (x, y, k) => { const G = grid(k), fx = x / n * k, fy = y / n * k, i = Math.floor(fx), j = Math.floor(fy), a = sm(fx - i), b = sm(fy - j), q = (p, s) => G[(p % k) + (s % k) * k]; return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = (x + y * n) * 4; d[o] = 255 * (val(x, y, 8) * .5 + val(x, y, 16) * .3 + val(x, y, 32) * .2); d[o + 1] = 255 * (val(x, y, 32) * .4 + val(x, y, 64) * .35 + val(x, y, 128) * .25); d[o + 2] = 255 * val(x, y, 4); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function paint({ sway = 0, flame = 0, detail = 0, rough = .78, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0, ...o });
  m.onBeforeCompile = s => {
    for (const [k, u] of Object.entries({ uTime: U.time, uRim: U.rim, uRimI: U.rimI, uGlow: U.glow, uNoise: U.noise, uHue: U.hue })) s.uniforms[k] = u;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vWP; varying vec3 vWN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${sway ? `{ vec3 o = vec3(0.);
        #ifdef USE_INSTANCING
          o = instanceMatrix[3].xyz;
        #endif
        float k = max(0., position.y) * ${sway.toFixed(3)}; transformed.x += sin(uTime * 1.7 + o.x * .7 + position.y * .6) * k; transformed.z += cos(uTime * 1.3 + o.x) * k * .5; }` : ''}
      ${flame ? `{ float k = clamp(position.y * 1.9, 0., 1.4); transformed.x += (sin(uTime * 11. + position.y * 9.) * .055 + sin(uTime * 7.3 + position.z * 8.) * .03) * k; transformed.z += cos(uTime * 9. + position.y * 7.) * .035 * k; transformed.y += sin(uTime * 13. + position.x * 20.) * .03 * k; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w = vec4(transformed, 1.); vec3 nn = objectNormal;
        #ifdef USE_INSTANCING
          w = instanceMatrix * w; nn = mat3(instanceMatrix) * nn;
        #endif
        vWP = (modelMatrix * w).xyz; vWN = normalize(mat3(modelMatrix) * nn); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uRimI, uGlow, uHue; uniform vec3 uRim; uniform sampler2D uNoise; varying vec3 vWP; varying vec3 vWN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${detail ? `{ vec3 b = pow(abs(vWN), vec3(4.)); b /= b.x + b.y + b.z; vec3 q = vWP * .17;
        vec3 a = texture2D(uNoise, q.zy).rgb * b.x + texture2D(uNoise, q.xz).rgb * b.y + texture2D(uNoise, q.xy).rgb * b.z;
        vec3 f = texture2D(uNoise, q.zy * 4.3).rgb * b.x + texture2D(uNoise, q.xz * 4.3).rgb * b.y + texture2D(uNoise, q.xy * 4.3).rgb * b.z;
        diffuseColor.rgb *= 1. + ((a.r - .5) * .55 + (f.g - .5) * .5) * ${detail.toFixed(2)}; }` : ''}
      ${flame ? `if (uHue > .5) { float h = uTime * .5 + vWP.y * .9; diffuseColor.rgb = .5 + .5 * cos(6.283 * (h + vec3(0., .33, .67))); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
        totalEmissiveRadiance += diffuseColor.rgb * (1. - vColor.a) * ${flame ? '1.15' : 'uGlow'};
      #endif
      { float fr = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.); totalEmissiveRadiance += ${flame ? 'vec3(1., .22, .02) * 1.6' : 'uRim'} * fr * uRimI * (.35 + .65 * clamp(vWN.y * .7 + .5, 0., 1.)) * (.25 + diffuseColor.rgb); }`);
  };
  m.customProgramCacheKey = () => [sway, flame, detail].join();
  return m;
}

const QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: C('#fff') }, mid: { value: C('#fff') }, low: { value: C('#fff') }, sun: { value: C('#fff') }, dir: { value: new V3() }, stars: { value: 0 }, time: U.time, noise: U.noise },
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 d; uniform vec3 top, mid, low, sun, dir; uniform float stars, time; uniform sampler2D noise;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    void main(){ vec3 n = normalize(d); float y = n.y;
      vec3 c = mix(low, mid, smoothstep(-.12, .13, y)); c = mix(c, top, smoothstep(.08, .55, y));
      float s = max(0., dot(n, normalize(dir))); c += sun * (pow(s, 900.) * 1.6 + pow(s, 90.) * .22 + pow(s, 10.) * .07);
      vec2 q = n.xz / (abs(y) + .18); float cl = texture2D(noise, q * .05 + time * .0012).r * .6 + texture2D(noise, q * .13 - time * .002).g * .4;
      c = mix(c, mix(low, vec3(1.), .55), smoothstep(.53, .72, cl) * .4 * smoothstep(-.02, .16, y));
      vec2 g = vec2(atan(n.x, -n.z) * 60., y * 70.), i = floor(g), f = fract(g) - .5; float r = h(i);
      float st = step(.9, r) * smoothstep(.22 * fract(r * 57.), 0., length(f - (vec2(h(i + 3.), h(i + 7.)) - .5) * .6));
      c += st * stars * (.55 + .45 * sin(time * (1. + r * 3.) + r * 40.)) * smoothstep(.02, .3, y) * 1.6;
      gl_FragColor = vec4(c, 1.); }`,
});
const windMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: U.time, noise: U.noise, k: { value: new THREE.Vector2(1, 1) } }, vertexShader: QUAD,
  fragmentShader: `varying vec2 vUv; uniform float time; uniform sampler2D noise; uniform vec2 k; void main(){ vec2 p = vUv * k; float a = texture2D(noise, vec2(p.x * .22, p.y * .025 - time * .20)).g; float b = texture2D(noise, vec2(p.x * .13 + .4, p.y * .018 - time * .13)).r;
    float e = smoothstep(0., .25, vUv.x) * smoothstep(1., .75, vUv.x) * smoothstep(0., .1, vUv.y) * smoothstep(1., .8, vUv.y); float v = smoothstep(.55, .78, a) * .9 + smoothstep(.5, .75, b) * .35; gl_FragColor = vec4(vec3(1., .93, .8) * (v + .07) * e * .75, 1.); }` });
const rayMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: U.time, col: { value: C('#fff') }, ph: { value: 0 } }, vertexShader: QUAD,
  fragmentShader: 'varying vec2 vUv; uniform float time, ph; uniform vec3 col; void main(){ float e = pow(sin(vUv.x * 3.1416), 2.) * smoothstep(0., .5, vUv.y) * smoothstep(1., .85, vUv.y); gl_FragColor = vec4(col * e * (.045 + .02 * sin(time * .5 + ph)), 1.); }' });

class Particles {
  constructor(n = 900) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ l: 0 }));
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.aux = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('aux', new THREE.BufferAttribute(this.aux, 4));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { px: { value: 900 } },
      vertexShader: 'attribute vec4 col, aux; varying vec4 vC; varying vec4 vA; uniform float px; void main(){ vC = col; vA = aux; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = aux.x * px / -p.z; }',
      fragmentShader: `varying vec4 vC, vA; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float c = cos(vA.z), s = sin(vA.z); p = mat2(c, -s, s, c) * p; float r = length(p), a;
        if (vA.y < .5) a = smoothstep(1., 0., r); else if (vA.y < 1.5) { vec2 q = abs(p); a = max(smoothstep(.16, 0., q.x * q.y * 5.) * smoothstep(1., .2, r), smoothstep(.35, 0., r)); }
        else if (vA.y < 2.5) a = smoothstep(.14, .0, abs(r - .8)); else if (vA.y < 3.5) a = smoothstep(1., .72, r) * (.75 + .25 * p.y); else a = smoothstep(1., .75, length(p * vec2(1.9, 1.) + vec2(p.y * p.y * .5, 0.)));
        a *= vC.a; if (a < .004) discard; gl_FragColor = vec4(vC.rgb * a, a * (1. - vA.w)); }` });
    this.obj = new THREE.Points(g, this.m); this.obj.frustumCulled = false; this.obj.renderOrder = 5;
  }
  // kind: 0 morbida, 1 scintilla, 2 anello, 3 sbuffo, 4 petalo
  add(x, y, z, o) { const p = this.p[this.i = (this.i + 1) % this.n]; Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, s0: .2, s1: 0, l: 1, t: 0, kind: 0, add: 1, r: Math.random() * 6, vr: 0, a: 1, fade: .15, wob: 0 }, o); p.c = C(o.c || '#fff'); p.life = p.l; return p; }
  burst(x, y, z, n, o, v = 5, up = 0) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = v * (.35 + Math.random() * .65); this.add(x, y, z, { ...o, vx: Math.cos(a) * q, vy: Math.sin(a) * q + up, vz: (Math.random() - .5) * q * .6, l: (o.l || .6) * (.6 + Math.random() * .6), s0: (o.s0 || .2) * (.6 + Math.random() * .7) }); } }
  tick(dt) {
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i], j = i * 3, k = i * 4;
      if (p.l <= 0) { this.aux[k] = 0; this.col[k + 3] = 0; continue; }
      p.l -= dt; p.t += dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d;
      p.x += (p.vx + (p.wob ? Math.sin(p.t * 2.2 + p.r) * p.wob : 0)) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt;
      const q = 1 - Math.max(0, p.l) / p.life; this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
      this.aux[k] = lerp(p.s0, p.s1, q); this.aux[k + 1] = p.kind; this.aux[k + 2] = p.r; this.aux[k + 3] = p.add;
      this.col[k] = p.c.r * (p.k || 1); this.col[k + 1] = p.c.g * (p.k || 1); this.col[k + 2] = p.c.b * (p.k || 1); this.col[k + 3] = p.a * Math.min(1, p.t / p.fade) * Math.min(1, (1 - q) * 2.5);
    }
    for (const a of ['position', 'col', 'aux']) this.g.attributes[a].needsUpdate = true;
  }
}

class Scarf { // nastro a verlet: insegue il collo e sbatte al vento
  constructor(n = 11) {
    this.n = n; this.p = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0 }));
    const g = new THREE.BufferGeometry(); this.v = new Float32Array(n * 2 * 3); g.setAttribute('position', new THREE.BufferAttribute(this.v, 3));
    const idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
    this.obj = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ff3566', roughness: .7, side: THREE.DoubleSide, emissive: '#ff2050', emissiveIntensity: .12 })); this.obj.castShadow = true; this.obj.frustumCulled = false;
  }
  reset(x, y, z) { for (const q of this.p) { q.x = q.ox = x; q.y = q.oy = y; q.z = q.oz = z; } }
  tick(x, y, z, dt, t, face, sc = 1) {
    const L = .115 * sc, h = this.p[0]; if (Math.hypot(h.x - x, h.y - y) > 4) this.reset(x, y, z); h.x = x; h.y = y; h.z = z;
    for (let i = 1; i < this.n; i++) { const q = this.p[i], vx = (q.x - q.ox) * .9, vy = (q.y - q.oy) * .9, vz = (q.z - q.oz) * .85; q.ox = q.x; q.oy = q.y; q.oz = q.z; const k = dt * dt; q.x += vx + (-face * 5 + Math.sin(t * 6 - i * .7) * 5) * k * sc; q.y += vy + (-9 + Math.sin(t * 9 - i) * 13) * k * sc; q.z += vz + Math.cos(t * 5 - i * .8) * 7 * k * sc; }
    for (let i = 1; i < this.n; i++) { // segui il capo: ogni nodo resta a distanza fissa, il nastro non si allunga mai
      const a = this.p[i - 1], b = this.p[i], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-4, k = L / d; b.x = a.x + dx * k; b.y = a.y + dy * k; b.z = a.z + dz * k; }
    for (let i = 0; i < this.n; i++) { const q = this.p[i], w = (.06 + .075 * i / this.n) * sc, j = i * 6; this.v[j] = q.x; this.v[j + 1] = q.y + w; this.v[j + 2] = q.z + .02; this.v[j + 3] = q.x; this.v[j + 4] = q.y - w; this.v[j + 5] = q.z - .02; }
    this.obj.geometry.attributes.position.needsUpdate = true; this.obj.geometry.computeVertexNormals();
  }
}

class Hero {
  constructor(view) {
    this.g = view.clone('hero'); const f = n => this.g.getObjectByName(n);
    Object.assign(this, { body: f('hero_body'), head: f('hero_head'), eyes: f('hero_eyes'), flame: f('hero_flame'), hL: f('hero_handL'), hR: f('hero_handR'), fL: f('hero_footL'), fR: f('hero_footR') });
    this.rest = new Map(['body', 'head', 'hL', 'hR', 'fL', 'fR'].map(k => [k, this[k].position.clone()]));
    this.pivot = new THREE.Group(); this.root = new THREE.Group(); this.root.add(this.pivot); this.g.position.y = -.5; this.pivot.position.y = .5; this.pivot.add(this.g);
    this.scarf = new Scarf(); this.sq = 0; this.sqv = 0; this.phase = 0; this.yaw = .6; this.flip = 0; this.blink = 2; this.idle = 0; this.sleepy = 0; this.cheer = 0;
  }
  squash(v) { this.sqv += v; }
  // s: {x,y,vx,vy,ground,dash,glide,face}
  tick(s, dt, t) {
    const R = k => this.rest.get(k), sp = Math.abs(s.vx), run = clamp(sp / 8.6, 0, 1.2);
    this.root.position.set(s.x, s.y, s.z || 0);
    this.sqv += (-this.sq * 260 - this.sqv * 17) * dt; this.sq += this.sqv * dt;
    const st = clamp(this.sq + (s.ground ? 0 : clamp(s.vy * .007, -.05, .14)), -.45, .45), dx = s.dash ? .45 : 0;
    this.pivot.scale.set(1 - st * .6 + dx * .4, 1 + st - dx * .45, 1 - st * .6);
    const cheer = this.cheer > 0, wantYaw = cheer ? 0 : s.look !== undefined ? s.look : s.face * (sp > .5 || !s.ground ? 1.18 : .62); this.yaw = damp(this.yaw, wantYaw, 16, dt); this.g.rotation.y = this.yaw;
    this.flip = Math.max(0, this.flip - dt * 2.6); const fl = this.flip; this.pivot.rotation.z = -s.face * (fl > 0 ? (1 - fl) * (1 - fl) * -6.283 + 6.283 : 0) - s.vx * (s.ground ? .012 : .018) + (s.dash ? -s.face * .3 : 0);
    this.phase += sp * dt * 1.75; const ph = this.phase, S = Math.sin, K = Math.cos; const br = S(t * 2.6);
    this.idle = s.ground && sp < .3 && !cheer ? this.idle + dt : 0; this.sleepy = damp(this.sleepy, this.idle > 7 ? 1 : 0, 3, dt);
    const put = (k, x, y, z, q = 22) => { const r = R(k), o = this[k].position; o.x = damp(o.x, r.x + x, q, dt); o.y = damp(o.y, r.y + y, q, dt); o.z = damp(o.z, r.z + z, q, dt); };
    if (cheer) { this.cheer -= dt; put('hL', -.08, .52 + S(t * 14) * .06, .05); put('hR', .08, .52 + K(t * 14) * .06, .05); put('fL', 0, 0, 0); put('fR', 0, 0, 0); put('body', 0, 0, 0); put('head', 0, .02, 0); }
    else if (s.dash) { put('hL', .05, .02, -.35, 40); put('hR', -.05, .02, -.35, 40); put('fL', 0, .08, -.3, 40); put('fR', 0, .02, -.42, 40); put('body', 0, 0, 0); put('head', 0, -.02, .12, 40); }
    else if (s.glide) { put('hL', .12, .62, .02); put('hR', -.12, .62, .02); put('fL', 0, S(t * 8) * .05, -.05); put('fR', 0, -S(t * 8) * .05, .05); put('body', 0, 0, 0); put('head', 0, 0, 0); }
    else if (!s.ground) { const u = s.vy > 0; put('hL', -.06, u ? .02 : .33, u ? .16 : 0); put('hR', .06, u ? .3 : .33, u ? .08 : 0); put('fL', 0, u ? .1 : .02, u ? .14 : -.08); put('fR', 0, u ? -.04 : .06, u ? -.12 : .08); put('body', 0, 0, 0); put('head', 0, u ? .015 : .04, 0); }
    else if (sp > .5) { const b = Math.abs(S(ph)); for (const [k, h, o] of [['fL', 'hR', 0], ['fR', 'hL', Math.PI]]) { put(k, 0, Math.max(0, K(ph + o)) * .17 * run, S(ph + o) * .27 * run, 60); put(h, 0, .03 + Math.abs(S(ph + o)) * .07, S(ph + o) * .23 * run, 60); } put('body', 0, b * .055, .02, 60); put('head', 0, b * .075 - .02, .05, 45); }
    else { put('hL', 0, br * .015 - this.sleepy * .06, 0); put('hR', 0, br * .015 - this.sleepy * .06, 0); put('fL', 0, 0, 0); put('fR', 0, 0, 0); put('body', 0, br * .008, 0); put('head', 0, br * .015 - this.sleepy * .05, this.sleepy * .04); }
    this.fL.rotation.x = s.ground && sp > .5 ? -S(ph) * .6 : .25 * (s.ground ? 0 : 1); this.fR.rotation.x = s.ground && sp > .5 ? S(ph) * .6 : .25 * (s.ground ? 0 : 1);
    this.head.rotation.x = damp(this.head.rotation.x, this.sleepy * .3 + S(t * 1.3) * .03 + clamp(-s.vy * .015, -.2, .2) * (s.ground ? 0 : 1), 10, dt); this.head.rotation.y = damp(this.head.rotation.y, s.ground && sp < .5 && !cheer ? S(t * .55) * .3 : 0, 4, dt);
    this.blink -= dt; if (this.blink < -.12) this.blink = 1.5 + Math.random() * 3; this.eyes.scale.y = damp(this.eyes.scale.y, this.blink < 0 ? .08 : 1 - this.sleepy * .85, 40, dt);
    const fs = 1 + run * .12 + (s.dash ? .5 : 0) + (s.low ? -.4 : 0) + S(t * 9) * .03; this.flame.scale.set(1, fs, 1); this.flame.rotation.x = damp(this.flame.rotation.x, -clamp(run * .55 + (s.dash ? .7 : 0), 0, 1.2) - (s.ground ? 0 : clamp(s.vy * .01, -.2, .2)), 10, dt);
    this.g.updateWorldMatrix(true, true); const n = this.tmp || (this.tmp = new V3()); n.set(0, .49, -.1); this.g.localToWorld(n); this.scarf.tick(n.x, n.y, n.z, Math.min(dt, .03), t, s.face, s.scale || 1);
  }
}

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.info.autoReset = false; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping;
    U.noise.value = noiseTex();
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(35, 1, .5, 420); this.scene.fog = new THREE.Fog('#fff', 20, 100);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 24), skyMat()); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .035; this.sun.shadow.radius = 3; this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1.4); this.scene.add(this.hemi);
    this.lamp = new THREE.PointLight('#ffb45a', 0, 9, 1.6); this.scene.add(this.lamp);
    this.mats = { solid: paint(), ground: paint({ detail: 1, rough: .86 }), plant: paint({ sway: .035, detail: .5 }), leaf: paint({ sway: .3 }), flame: paint({ flame: 1 }), shiny: paint({ rough: .32 }) };
    const sh = this.mats.solid; this.mats.cloud = paint({ rough: 1 }); this.mats.cloud.transparent = false;
    this.fx = new Particles(); this.world = null; this.shake = 0; this.t = 0; this.camP = new V3(0, 3, 18); this.camT = new V3(); this.zoom = 1; this.q = 1; this.frames = []; this.low = false; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.comp = new EffectComposer(r, rt); this.comp.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .4, .5, 1.0); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, flash: { value: new THREE.Vector4(1, 1, 1, 0) }, dash: { value: 0 }, sat: { value: 1.08 } }, vertexShader: QUAD,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec4 flash; uniform float dash, sat; void main(){ vec2 p = vUv - .5; float r2 = dot(p, p); vec2 o = p * r2 * (.006 + dash * .05); vec3 c = vec3(texture2D(tDiffuse, vUv - o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + o).b);
        float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, sat); c = mix(c, c * c * (3. - 2. * c), .22); c *= 1. - r2 * .42; c = mix(c, flash.rgb, flash.a); gl_FragColor = vec4(c, 1.); }` });
    this.comp.addPass(this.grade); this.resize();
  }
  async load(files) {
    const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder); this.lib = {};
    const parse = b => L.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
    const m = await parse(files.models); for (const o of [...m.scene.children]) this.lib[o.name] = o;
    this.terr = []; for (const f of files.terrain) this.terr.push((await parse(f)).scene.getObjectByProperty('isMesh', true).geometry);
    const kind = { tree_a: 'plant', tree_b: 'plant', pine: 'plant', bush: 'plant', grass: 'leaf', flower_a: 'leaf', flower_b: 'leaf', flower_c: 'leaf', fern: 'leaf', hero_flame: 'flame', lantern_fire: 'flame', note: 'shiny', star: 'shiny', ember: 'shiny', crystal: 'shiny', wall: 'shiny', carillon_bell: 'shiny', re_crown: 'shiny', balena_isole: 'ground', isle_a: 'ground', isle_b: 'ground', rock: 'ground' };
    for (const k in this.lib) this.lib[k].traverse(o => { if (o.isMesh) { o.material = this.mats[kind[o.name] || (o.name.startsWith('cloud') ? 'cloud' : 'solid')]; o.castShadow = !/flame|fire|cloud|note|isle/.test(o.name); o.receiveShadow = !/flame|fire|cloud|eyes|hero/.test(o.name); } });
    this.hero = new Hero(this);
  }
  clone(n) { const o = this.lib[n].clone(); o.position.set(0, 0, 0); return o; }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2) * this.q; this.r.setPixelRatio(d); this.r.setSize(w, h); this.comp.setPixelRatio(d); this.comp.setSize(w, h); this.bloom.setSize(w * d / 2, h * d / 2);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.fx.m.uniforms.px.value = h * d / (2 * Math.tan(this.cam.fov * Math.PI / 360)); this.wide = Math.max(1, 1.45 / this.cam.aspect);
  }
  theme(n) {
    const T = this.T = THEMES[n], u = this.sky.material.uniforms; for (const k of ['top', 'mid', 'low', 'sun']) u[k].value.set(T[k]); u.dir.value.set(...T.sunDir); u.stars.value = T.stars;
    this.scene.fog.color.set(T.fog); this.scene.fog.near = T.near; this.scene.fog.far = T.far; this.sun.color.set(T.sun); this.sun.intensity = T.sunI; this.hemi.color.set(T.hemi[0]); this.hemi.groundColor.set(T.hemi[1]); this.hemi.intensity = T.hemi[2];
    U.rim.value.set(T.rim); U.rimI.value = T.rimI; U.glow.value = T.glow; this.bloom.strength = T.bloom; this.r.toneMappingExposure = T.expo; this.mats.cloud.color.set(T.cloud); this.themeName = n;
  }
  clear() { if (this.world) { this.scene.remove(this.world); this.world.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); o.material.dispose(); } }); } this.world = new THREE.Group(); this.scene.add(this.world, this.fx.obj); for (const p of this.fx.p) p.l = 0; this.boss = this.map = null; }
  // istanze a blocchi di 40 unità, così la camera scarta ciò che non vede
  scatter(items, group = this.world) {
    const by = {}; for (const i of items) (by[i.n + '|' + Math.floor(i.x / 40)] ||= []).push(i);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new V3(), S = new V3();
    for (const k in by) { const src = this.lib[k.split('|')[0]], im = new THREE.InstancedMesh(src.geometry, src.material, by[k].length); by[k].forEach((i, j) => { const s = i.s || 1; im.setMatrixAt(j, M.compose(P.set(i.x, i.y, i.z), Q.setFromEuler(E.set(i.rx || 0, i.r || 0, 0)), S.set(s, s * (i.sy || 1), s))); }); im.castShadow = src.castShadow && !by[k][0].far; im.receiveShadow = src.receiveShadow && !by[k][0].far; im.computeBoundingSphere(); group.add(im); }
  }
  backdrop(x0, x1, base, th) {
    const r = rng(th.length * 991 + 3), it = [], isle = th === 'meadow' || th === 'map' ? 'isle_a' : 'isle_b', L = x1 - x0;
    const deco = { meadow: ['tree_a', 'tree_b', 'house'], map: ['tree_a', 'house'], forest: ['pine', 'mush_a', 'mush_b'], castle: ['tower', 'moonlamp', 'tree_b'], boss: ['tower', 'moonlamp'] }[th];
    for (let i = 0; i < L / (th === 'map' ? 8 : 11); i++) { const z = -34 - r() * 70, x = x0 - 45 + r() * (L + 90), y = base - 7 + (r() - .45) * 22 + z * (th === 'map' ? .16 : .03), s = 1 + r() * 1.7; it.push({ n: isle, x, y, z, s, r: r() * 6, far: 1 }); for (let k = 0; k < 4; k++) { const a = r() * 6.3, q = r() * 2.1 * s, n = deco[Math.floor(r() * deco.length)]; it.push({ n, x: x + Math.cos(a) * q, y: y + (n === 'moonlamp' ? 2.4 : .25) * s, z: z + Math.sin(a) * q * .7, s: s * (.35 + r() * .4), r: (r() - .5), far: 1 }); } }
    this.scatter(it); this.clouds = [];
    for (const n of ['cloud_a', 'cloud_b', 'cloud_c']) { const c = [], cnt = Math.ceil(L / 7), im = new THREE.InstancedMesh(this.lib[n].geometry, this.mats.cloud, cnt); im.frustumCulled = false; for (let i = 0; i < cnt; i++) { const sea = i % 3; const z = sea ? -4 - r() * 60 : -14 - r() * 60; c.push({ x: x0 - 40 + r() * (L + 80), y: sea ? base - 13 - r() * 5 + z * .05 : base + 3 + r() * 22, z, s: sea ? 2.6 + r() * 3.6 : .9 + r() * 1.7, v: .15 + r() * .5 }); } this.world.add(im); this.clouds.push({ im, c, x0: x0 - 45, x1: x1 + 45 }); }
  }
  tickClouds(dt) { const M = this._m || (this._m = new THREE.Matrix4()); for (const k of this.clouds || []) { k.c.forEach((c, i) => { c.x += c.v * dt; if (c.x > k.x1) c.x = k.x0; M.makeScale(c.s * 1.25, c.s, c.s); M.setPosition(c.x, c.y, c.z); k.im.setMatrixAt(i, M); }); k.im.instanceMatrix.needsUpdate = true; } }

  buildLevel(L, li, w) {
    this.clear(); this.theme(L.theme); const G = this.world, th = L.theme, r = rng(li * 77 + 12345), it = [];
    const T = new THREE.Mesh(this.terr[li], this.mats.ground); T.castShadow = T.receiveShadow = true; G.add(T);
    const all = [...(L.g || []).map(a => [...a.slice(0, 3), 1]), ...(L.f || []).map(a => [...a.slice(0, 3), 0])], x1 = Math.max(...all.map(a => a[0] + a[1])), base = all.reduce((s, a) => s + a[2], 0) / all.length;
    const set = { meadow: { big: ['tree_a', 'tree_b', 'tree_a', 'house'], mid: ['bush', 'rock', 'bush'], low: ['grass', 'grass', 'flower_a', 'flower_b', 'flower_c', 'grass'] }, forest: { big: ['mush_a', 'pine', 'mush_b', 'pine'], mid: ['fern', 'crystal', 'mush_b', 'rock'], low: ['fern', 'grass', 'flower_c', 'fern'] }, castle: { big: ['tower', 'moonlamp', 'gear', 'tower'], mid: ['pillows', 'crystal', 'rock'], low: ['flower_a', 'flower_b'] }, boss: { big: [], mid: [], low: [] } }[th];
    const busy = x => [...(L.s || []).map(s => s[0]), ...(L.k || []).map(s => s[0]), L.goal ? L.goal[0] : -99].some(q => Math.abs(q - x) < 1.3);
    for (const [x, wd, y, deep] of all) {
      const back = deep ? -4.1 : -(Math.min(5, 2.6 + wd * .4) - 2.1), pick = a => a[Math.floor(r() * a.length)];
      for (let q = x + 1.4 + r() * 2; q < x + wd - 1.2; q += deep ? 3.2 + r() * 3.6 : 3) { const n = pick(set.big); if (!n || (!deep && /house|tower/.test(n))) continue; const s = (deep ? .95 : .62) * (.8 + r() * .5) * (n === 'tower' ? .82 : n === 'gear' ? 1.2 : n === 'mush_a' ? 1.15 : 1); it.push({ n, x: q, y: y + (n === 'moonlamp' ? 2.5 : n === 'gear' ? 1 : 0), z: deep ? -2.5 - r() * 1.2 : back + .5, s, r: /tower|house|gear|moon/.test(n) ? (r() - .5) * .5 : r() * 6 }); }
      for (let q = x + .8; q < x + wd - .6; q += 1.7 + r() * 2.2) { const n = pick(set.mid); if (n) it.push({ n, x: q, y, z: lerp(-1.35, back + .3, r()), s: .6 + r() * .5, r: r() * 6 }); }
      for (let q = x + .4; q < x + wd - .3; q += .32 + r() * .5) { const n = pick(set.low); if (!n) continue; const f = r() < .5; if (f && busy(q)) continue; it.push({ n, x: q, y, z: f ? .75 + r() * .6 : lerp(-.75, back, r()), s: (f ? .6 : .85) + r() * .5, r: r() * 6 }); }
    }
    this.scatter(it); this.backdrop(-20, x1, base, th);
    if (th === 'forest' || th === 'meadow') for (let i = 0; i < x1 / 13; i++) { const m = rayMat(); m.uniforms.col.value.set(th === 'forest' ? '#7ab8ff' : '#ffe2a0'); m.uniforms.ph.value = i * 2; const p = new THREE.Mesh(new THREE.PlaneGeometry(4 + r() * 4, 30), m); p.position.set(i * 13 + r() * 8, base + 5, -5.5 - r() * 7); p.rotation.z = th === 'forest' ? .38 : -.42; p.userData.own = 1; G.add(p); }
    const add = (n, x, y, z = 0, s = 1) => { const o = this.clone(n); o.position.set(x, y, z); o.scale.setScalar(s); G.add(o); return o; };
    this.o = {
      movers: w.movers.map(m => { const o = add('mover', 0, 0); o.scale.set(m.w, 1.4, 1.7); return o; }), crumbles: w.crumbles.map(c => { const o = add('crumble', c.x + c.w / 2, c.top); o.scale.set(c.w, 1.3, 1.9); return o; }),
      springs: w.springs.map(s => add('spring', s.x, s.y)), enemies: w.enemies.map(e => add(e.type, e.x, e.y)), notes: this.pool('note', w.notes), stars: w.stars.map(s => add('star', s.x, s.y)), embers: w.embers.map(e => { const o = add('ember', e.x, e.y); o.add(this.clone('ember_ring')); o.children[0].rotation.x = Math.PI / 2; return o; }),
      walls: w.walls.map(b => { const o = add('wall', b.x + .6, b.bot); o.scale.set(1.15, (b.top - b.bot) / 1.35, 1.5); return o; }), checks: w.checks.map(k => { const o = add('lantern', k.x - .5, k.y, -.55); return o; }), goal: w.goal ? add('carillon', w.goal.x + .6, w.goal.y, -.9, .95) : null,
    };
    for (const t of w.thorns) for (let q = t.x + .45; q < t.r - .2; q += .7) add('thorn', q, t.y, (r() - .5) * .5, .95);
    for (const v of w.winds) { const m = windMat(), W = v.r - v.x + .8, H = v.top - v.y + 2; m.uniforms.k.value.set(W, H); for (const z of [-.7, .5]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); p.position.set((v.x + v.r) / 2, (v.y + v.top) / 2, z); p.userData.own = 1; G.add(p); } }
    if (L.boss) { const b = this.boss = this.clone('re'); b.position.set(0, -2.2, -9); G.add(b); this.bn = {}; b.traverse(o => { if (o.name) this.bn[o.name.replace('re_', '')] = o; o.castShadow = false; }); this.bn.handL.castShadow = this.bn.handR.castShadow = true; this.brest = {}; for (const k in this.bn) this.brest[k] = this.bn[k].position.clone();
      for (const [n, x, y, z, s] of [['tower', -13, -1, -12, 1.5], ['tower', 13, -1, -12, 1.5], ['moonlamp', -9.5, 10, -13, 1.6], ['pillows', -11, 0, -2.8, 1.1], ['pillows', 11, 0, -2.8, 1.2], ['gear', 9.8, 9, -13, 1.6]]) add(n, x, y, z, s);
      const sh = n => Array.from({ length: n }, () => { const o = new THREE.Group(); G.add(o); return o; }); const mk = (n, k, s = 1) => sh(k).map(o => { const c = this.clone(n); c.scale.setScalar(s); o.add(c); o.visible = false; return o; });
      this.bp = { waves: mk('bubble_z', 10, 1), pillows: mk('pillow', 14), notes: mk('note', 9, 1.7), bubbles: sh(14).map(o => { const s = new THREE.Mesh(new THREE.SphereGeometry(.62, 24, 16), new THREE.MeshStandardMaterial({ color: '#b8a0ff', transparent: true, opacity: .42, roughness: .1, emissive: '#7a50ff', emissiveIntensity: .5 })); s.userData.own = 1; o.add(s, this.clone('bubble_z')); o.visible = false; return o; }) }; }
    G.add(this.hero.root, this.hero.scarf.obj); this.hero.root.scale.setScalar(1); this.hero.cheer = 0; this.hero.scarf.reset(w.p.x, w.p.y + .5, 0); this.w = w; this.L = L;
    this.camP.set(w.p.x + 2, w.p.y + 2, 13); this.look = 2; this.cy = w.p.y; this.zoom = .6; this.sleepK = 0; this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -19; this.sun.shadow.camera.right = this.sun.shadow.camera.top = 19; this.sun.shadow.camera.far = 70; this.sun.shadow.camera.updateProjectionMatrix();
  }
  pool(n, arr) { const s = this.lib[n], im = new THREE.InstancedMesh(s.geometry, s.material, Math.max(1, arr.length)); im.count = arr.length; im.frustumCulled = false; this.world.add(im); return im; }

  event(e) {
    const f = this.fx, h = this.hero, x = e.x, y = e.y;
    const puff = (n, c = '#ffffff', v = 3) => { for (let i = 0; i < n; i++) f.add(x + (Math.random() - .5) * .5, y + .1, .2 + Math.random() * .3, { kind: 3, add: 0, c, a: .75, vx: (Math.random() - .5) * v * 2, vy: Math.random() * v * .5, drag: 4, s0: .22 + Math.random() * .2, s1: .05, l: .45 + Math.random() * .2, fade: .02 }); };
    switch (e.t) {
      case 'jump': h.squash(4); puff(5); break;
      case 'jump2': h.squash(4); h.flip = 1; f.add(x, y + .1, 0, { kind: 2, c: '#ffd84a', s0: .3, s1: 2.4, l: .3, k: 1.6, fade: .01 }); f.burst(x, y + .1, 0, 10, { c: '#ff9a2a', s0: .3, l: .4, g: 3, k: 1.8, fade: .01 }, 4, -1); break;
      case 'land': if (e.v > 7) { h.squash(-Math.min(7, e.v * .33)); puff(e.v > 15 ? 9 : 4); } break;
      case 'dash': h.squash(-2); this.dashK = 1; f.burst(x, y, 0, 14, { c: '#ff7a1a', s0: .4, l: .35, k: 2, fade: .01 }, 5); f.add(x, y, 0, { kind: 2, c: '#ffe08a', s0: .4, s1: 3, l: .28, k: 1.5, fade: .01 }); break;
      case 'note': f.burst(x, y, .3, 7, { kind: 1, c: e.gold ? '#fff0a0' : '#ffd84a', s0: .36, l: .5, k: 1.8, drag: 3, fade: .01 }, 4); f.add(x, y, .3, { kind: 2, c: '#ffe28a', s0: .3, s1: e.gold ? 3.4 : 1.6, l: .35, k: 1.3, fade: .01 }); break;
      case 'star': f.burst(x, y, .3, 40, { kind: 1, c: '#8af4ff', s0: .55, l: 1.1, k: 2, drag: 2, fade: .01 }, 8); for (let i = 0; i < 3; i++) f.add(x, y, .3, { kind: 2, c: '#c0faff', s0: .4, s1: 4 + i * 2, l: .5 + i * .2, k: 1.5, fade: .01 }); this.flash('#c8f8ff', .25); break;
      case 'kill': f.burst(x, y, .3, 16, { kind: 3, add: 0, c: '#e8d8ff', s0: .4, l: .55, drag: 4, fade: .01 }, 6); f.burst(x, y, .4, 10, { kind: 1, c: '#fff6c0', s0: .5, l: .5, k: 2, drag: 3, fade: .01 }, 8); this.shake = Math.max(this.shake, .22); h.squash(5); break;
      case 'smash': for (let i = 0; i < 4; i++) f.burst(x, y + (i - 1.5) * e.h / 4, 0, 10, { kind: 1, c: i % 2 ? '#ff7ae0' : '#ffd0ff', s0: .6, l: .8, g: 12, k: 1.8, fade: .01 }, 9, 3); this.shake = .4; break;
      case 'spring': h.squash(8); f.burst(x, y, .2, 14, { kind: 1, c: '#ff9a5a', s0: .4, l: .5, k: 1.7, fade: .01 }, 5, 4); break;
      case 'ember': f.burst(x, y, 0, 18, { c: '#ff6a2a', s0: .4, l: .5, k: 2, fade: .01, drag: 3 }, 6); f.add(x, y, 0, { kind: 2, c: '#ffc04a', s0: .5, s1: 3.2, l: .35, k: 1.6, fade: .01 }); break;
      case 'check': f.burst(x, y + 1.5, -.3, 30, { kind: 1, c: '#ffd070', s0: .5, l: 1, k: 1.9, drag: 2, g: -1, fade: .01 }, 5); break;
      case 'crumble': f.burst(x, y, 0, 12, { kind: 3, add: 0, c: '#e0a070', s0: .4, l: .7, g: 16, fade: .01 }, 4); break;
      case 'hurt': this.shake = .5; this.flash('#ff4a6a', .35); h.squash(-5); f.burst(x, y, .3, 14, { c: '#ff5a2a', s0: .4, l: .6, g: 8, k: 1.8, fade: .01 }, 7); break;
      case 'die': f.burst(x, y, .3, 40, { c: '#ff8a2a', s0: .5, l: 1, k: 2, g: -2, drag: 2, fade: .01 }, 7); break;
      case 'respawn': f.burst(x, y + .5, .3, 24, { kind: 1, c: '#ffd84a', s0: .5, l: .7, k: 1.8, drag: 3, fade: .01 }, 6); h.squash(6); break;
      case 'goal': h.cheer = 6; for (let i = 0; i < 90; i++) f.add(x + (Math.random() - .5) * 2, y + 2.5, -.5 + Math.random(), { kind: i % 3 ? 1 : 0, c: ['#ffd84a', '#ff7ab0', '#8af4ff', '#ffffff'][i % 4], s0: .3 + Math.random() * .4, l: 1.4 + Math.random() * 1.6, vx: (Math.random() - .5) * 13, vy: 4 + Math.random() * 10, g: 7, drag: .8, k: 1.8, fade: .01 }); this.flash('#fff6d0', .5); this.zoomIn = 1; break;
      case 'slam': this.shake = 1; for (let i = 0; i < 26; i++) f.add(x + (Math.random() - .5) * 3, .2, Math.random(), { kind: 3, add: 0, c: '#d8b8f0', s0: .7, s1: .1, l: .6, vx: (Math.random() - .5) * 16, vy: Math.random() * 5, drag: 3, fade: .01 }); break;
      case 'pop': f.burst(x, y, .2, 16, { kind: 1, c: '#c8b0ff', s0: .5, l: .5, k: 1.7, fade: .01 }, 6); break;
      case 'puff': puff(8, '#ffd8ec', 5); break;
      case 'verse': this.flash('#fff0b0', .55); for (let i = 0; i < 80; i++) f.add((Math.random() - .5) * 20, Math.random() * 9, -2, { kind: 1, c: i % 2 ? '#ffe28a' : '#ffc0f0', s0: .6, l: 2 + Math.random(), vy: 2 + Math.random() * 3, k: 1.8, wob: 2 }); break;
      case 'asleep': h.cheer = 5; this.flash('#ffffff', .6); break;
    }
  }
  flash(c, a) { const k = C(c).convertLinearToSRGB(); this.grade.uniforms.flash.value.set(k.r, k.g, k.b, a); }

  // a: 0..1 interpolazione tra il passo precedente e quello attuale
  frame(w, prev, a, dt) {
    this.t += dt; const t = this.t, p = w.p, O = this.o, h = this.hero, x = lerp(prev.x, p.x, a), y = lerp(prev.y, p.y, a), f = this.fx, near = q => Math.abs(q - x) < 26 * this.wide;
    U.time.value = t;
    h.root.visible = h.scarf.obj.visible = p.dead === 0; if (p.inv > 0 && !p.dead && w.tick % 8 < 3) h.root.visible = h.scarf.obj.visible = false;
    h.tick({ x, y, vx: p.vx, vy: p.vy, ground: p.ground, dash: p.dash > 0, glide: p.glide, face: p.face, low: p.hp === 1 }, dt, t);
    if (p.dash > 0) for (let i = 0; i < 3; i++) f.add(x - p.face * Math.random() * .5, y + .2 + Math.random() * .6, 0, { c: i ? '#ff6a1a' : '#ffd84a', s0: .55, l: .4, k: 1.7, vx: -p.face * 2, fade: .01 });
    if (!p.dead && Math.random() < dt * 26) f.add(x + (Math.random() - .5) * .2 - p.face * .1, y + 1.2, -.05, { c: '#ff9a3a', s0: .13, l: .7, vy: 1.4, vx: -p.vx * .1, wob: 1, k: 2, fade: .05 });
    if (p.glide && Math.random() < dt * 30) f.add(x + (Math.random() - .5) * .9, y + 1.4, .1, { kind: 1, c: '#ffe8a0', s0: .25, l: .5, vy: p.wind ? 6 : 1, k: 1.4 });
    this.lamp.position.set(x, y + 1.7, 1.9); this.lamp.intensity = (this.themeName === 'meadow' ? 3 : 7) * (1 + Math.sin(t * 11) * .06);
    // oggetti
    w.movers.forEach((m, i) => O.movers[i].position.set(lerp(m.px, m.x, a) + m.w / 2, lerp(m.py, m.top, a), 0));
    w.crumbles.forEach((c, i) => { const o = O.crumbles[i]; o.visible = !c.gone; const j = c.t ? .05 : 0; o.position.x = c.x + c.w / 2 + Math.sin(t * 70) * j; o.position.y = c.top - (c.t ? c.t * .004 : 0); });
    w.springs.forEach((s, i) => { const k = s.t / 24, q = k ? Math.sin(k * 14) * k * .45 : Math.sin(t * 3 + i) * .02; O.springs[i].scale.set(1 - q * .5, 1 + q, 1 - q * .5); });
    w.enemies.forEach((e, i) => { const o = O.enemies[i]; o.visible = e.alive && near(e.x); if (!o.visible) return; o.position.set(e.x, e.y, 0); o.rotation.y = damp(o.rotation.y, e.dir * .75, 8, dt); const k = t * 6 + i;
      if (e.type === 'falena') { const l = o.children.find(c => c.name === 'falena_wingL'), rr = o.children.find(c => c.name === 'falena_wingR'); l.rotation.y = Math.sin(t * 18) * .8; rr.rotation.y = -l.rotation.y; o.position.y -= .1; }
      else { const b = Math.abs(Math.sin(k)); o.scale.set(1 + b * .05, 1 - b * .09, 1 + b * .05); o.rotation.z = Math.sin(k) * .07; if (e.type === 'sonno' && Math.random() < dt * .8) f.add(e.x + .3, e.y + 1.3, .2, { kind: 2, c: '#d8c8ff', s0: .12, s1: .45, l: 1.4, vy: .9, wob: 1 }); } });
    const M = this._m || (this._m = new THREE.Matrix4()), E = this._e || (this._e = new THREE.Euler()), Q = this._q || (this._q = new THREE.Quaternion()), P = this._p || (this._p = new V3()), S = this._s || (this._s = new V3());
    w.notes.forEach((n, i) => { const s = n.got || !near(n.x) ? 0 : 1.12; O.notes.setMatrixAt(i, M.compose(P.set(n.x, n.y + Math.sin(t * 2.6 + i * .5) * .1, 0), Q.setFromEuler(E.set(0, Math.sin(t * 2 + i * .35) * .9, 0)), S.setScalar(s))); }); O.notes.instanceMatrix.needsUpdate = true;
    w.stars.forEach((s, i) => { const o = O.stars[i]; o.visible = !s.got; o.rotation.y = Math.sin(t * 1.5) * .7; o.rotation.z = Math.sin(t * 2.1) * .15; o.position.y = s.y + Math.sin(t * 2) * .12; if (o.visible && near(s.x) && Math.random() < dt * 9) f.add(s.x + (Math.random() - .5) * 1.2, s.y + (Math.random() - .5) * 1.2, .2, { kind: 1, c: '#b0f8ff', s0: .28, l: .8, k: 1.8, vy: .5 }); });
    w.embers.forEach((e, i) => { const o = O.embers[i]; o.rotation.y = t * 1.6; o.scale.setScalar(damp(o.scale.x, e.t ? .25 : 1.05 + Math.sin(t * 5) * .06, 12, dt)); });
    w.walls.forEach((b, i) => { O.walls[i].visible = b.alive; });
    w.checks.forEach((k, i) => { const fi = O.checks[i].children.find(c => c.name === 'lantern_fire'), s = damp(fi.scale.x, k.on ? 1.25 : .001, 6, dt); fi.scale.setScalar(s); if (k.on && near(k.x) && Math.random() < dt * 5) f.add(k.x, k.y + 1.7, -.4, { c: '#ffb04a', s0: .16, l: 1, vy: 1.1, wob: .8, k: 1.8 }); });
    if (O.goal) { const b = O.goal.children.find(c => c.name === 'carillon_bell'); b.rotation.z = Math.sin(t * (w.done ? 9 : 1.6)) * (w.done ? .5 : .07); if (near(w.goal.x) && Math.random() < dt * 14) f.add(w.goal.x + .6 + (Math.random() - .5) * 2.6, w.goal.y + 1 + Math.random() * 2.6, -.4, { kind: 1, c: '#ffe28a', s0: .3, l: 1, vy: .9, k: 1.6 }); }
    for (const v of w.winds) if (near(v.x) && Math.random() < dt * 16) f.add(v.x + Math.random() * (v.r - v.x), Math.max(v.y, y - 9) + Math.random() * 12, (Math.random() - .5), { kind: Math.random() < .3 ? 4 : 0, c: '#fff0d0', s0: .13, l: 1, vy: 11, wob: 1 });
    this.ambient(x, y, dt);
    if (this.boss) this.bossFrame(w, dt, t, x);
    // camera
    const B = !!w.boss; this.look = damp(this.look, p.face * 2.3 + p.vx * .13, 1.9, dt); if (p.ground || y < this.cy - 1 || y > this.cy + 3.4) this.cy = damp(this.cy, y, p.vy < -14 ? 9 : 3.6, dt);
    this.zoom = damp(this.zoom, w.done ? .62 : 1, w.done ? 2 : 1.5, dt); const z = (B ? 25.5 : 17) * this.zoom * (this.zoomTest || 1) * (B ? Math.max(1, 1.75 / this.cam.aspect) : Math.max(1, 1.3 / this.cam.aspect)), tx = B ? x * .16 * (w.done ? 2 : 1) : x + (w.done ? .6 : this.look), ty = B ? 5.3 : Math.max(this.cy, w.L.kill + 6) + (w.done ? 1.3 : 2.1);
    this.camP.x = damp(this.camP.x, tx, 7, dt); this.camP.y = damp(this.camP.y, ty + z * .085, 6, dt); this.camP.z = damp(this.camP.z, z, 4, dt); this.aim(dt, this.camP.x, this.camP.y - this.camP.z * .085, 0);
    this.sunAt(this.camP.x, B ? 3 : y);
    this.dashK = Math.max(0, (this.dashK || 0) - dt * 3.5); this.grade.uniforms.dash.value = this.dashK; this.render(dt);
  }
  sunAt(x, y) { const T = this.T, s = 38 / 2048 * 4; x = Math.round(x / s) * s; y = Math.round(y / s) * s; this.sun.position.set(x + T.sunP[0] * 1.6, y + T.sunP[1] * 1.6, T.sunP[2] * 1.6); this.sun.target.position.set(x, y, 0); }
  aim(dt, tx, ty, tz) { this.shake = Math.max(0, this.shake - dt * 1.9); const s = this.calm ? 0 : this.shake * this.shake * .55, n = k => Math.sin(this.t * k) * s; this.cam.position.set(this.camP.x + n(61), this.camP.y + n(73), this.camP.z); this.cam.up.set(n(41) * .06, 1, 0); this.cam.lookAt(tx + n(47) * .4, ty + n(53) * .4, tz); this.sky.position.copy(this.cam.position); }
  ambient(x, y, dt) {
    const f = this.fx, th = this.themeName, X = x + (Math.random() - .5) * 34, Y = y + (Math.random() - .4) * 16, Z = -6 + Math.random() * 10;
    if (th === 'meadow' && Math.random() < dt * 7) f.add(X, Y + 5, Z, { kind: 4, add: 0, c: Math.random() < .5 ? '#ffc4d8' : '#ffffff', s0: .17, s1: .15, l: 5, vx: 1.6, vy: -.9, vr: 2, wob: 1.2, fade: .8, a: .9 });
    if (th === 'forest' && Math.random() < dt * 17) f.add(X, Y, Z, { c: Math.random() < .6 ? '#b8ff7a' : '#7af0ff', s0: .2, s1: .16, l: 4, vy: .3, wob: 1.6, k: 2, fade: 1 });
    if ((th === 'castle' || th === 'boss') && Math.random() < dt * 7) f.add(X, Y + 5, Z, { kind: 4, add: 0, c: '#fff4fa', s0: .24, s1: .22, l: 6, vx: -.7, vy: -.8, vr: 1.2, wob: 1.6, fade: 1, a: .85 });
    if (th === 'boss' && Math.random() < dt * 5) f.add(X, Y, -5, { kind: 1, c: '#d8a0ff', s0: .3, l: 2, vy: .4, k: 1.4, fade: .8 });
  }
  bossFrame(w, dt, t, px) {
    const b = w.boss, n = this.bn, R = this.brest, S = Math.sin; this.sleepK = damp(this.sleepK, b.asleep ? 1 : 0, 1.1, dt); const sk = this.sleepK, br = S(t * (b.asleep ? 1.1 : 1.9));
    this.boss.position.y = -2.2 - sk * .7 + br * .1; this.boss.scale.set(1 - br * .012, 1 + br * .016, 1); this.boss.rotation.z = S(t * .7) * .015 + sk * .09;
    const lid = b.asleep ? 1.62 : .28 + b.phase * .28 + (S(t * .9) > .96 ? 1 : 0) + (b.state === 'verse' ? .3 : 0) - (b.state === 'slam' ? .25 : 0);
    for (const k of ['lidL', 'lidR']) n[k].rotation.x = damp(n[k].rotation.x, lid, 7, dt);
    for (const [k, s] of [['pupilL', -1], ['pupilR', 1]]) { n[k].position.x = R[k].x + clamp((px - 0) * .035, -.4, .4); n[k].position.y = R[k].y - .12 + clamp((w.p.y - 5) * .02, -.2, .2); }
    for (const [k, s] of [['browL', 1], ['browR', -1]]) { n[k].rotation.z = damp(n[k].rotation.z, b.state === 'slam' ? -.35 * s : b.asleep || b.state === 'verse' ? .25 * s : -.05 * s, 6, dt); n[k].position.y = R[k].y + br * .06; }
    const yawn = b.state === 'yawn' ? 1.9 : b.state === 'bubbles' ? 1.25 + S(t * 9) * .3 : b.asleep ? .55 + br * .3 : .42 + S(t * 3) * .06; n.mouth.scale.set(damp(n.mouth.scale.x, .55 + yawn * .38, 6, dt), damp(n.mouth.scale.y, yawn, 6, dt), 1);
    n.crown.position.y = R.crown.y + Math.max(0, br) * .1; n.crown.rotation.z = .1 + sk * .28; n.crown.rotation.x = sk * .12;
    const H = b.hand, act = b.state === 'slam'; for (const [k, s] of [['handL', -1], ['handR', 1]]) { const me = act && H.side === s, o = n[k], T = me ? [H.x, H.y, 0] : [s * 8.6, (b.asleep ? .2 : 2 + S(t * 1.6 + s) * .5) + 0, -4.5]; const q = me ? 26 : 4; o.position.x = damp(o.position.x, T[0], q, dt); o.position.y = damp(o.position.y, T[1] - this.boss.position.y, me ? 60 : 4, dt); o.position.z = damp(o.position.z, T[2] - this.boss.position.z, me ? 9 : 4, dt); if (me && H.y > 3 && b.t > 30) o.position.x += S(t * 60) * .05; }
    const sync = (arr, src, fn) => arr.forEach((o, i) => { const s = src[i]; o.visible = !!s && !s.got; if (o.visible) fn(o, s, i); }), F = this.fx;
    sync(this.bp.waves, b.waves, (o, v) => { o.position.set(v.x, .5 + Math.abs(S(v.l * .3)) * .12, .2); o.rotation.z = -v.d * v.l * .12; o.scale.setScalar(1.15); if (Math.random() < .6) F.add(v.x, .15, .3, { kind: 3, add: 0, c: '#d8b0ff', s0: .4, l: .35, vy: 1.5, fade: .01 }); });
    sync(this.bp.bubbles, b.bubbles, (o, u) => { o.position.set(u.x, u.y, 0); const s = Math.min(1, u.l / 18) * (1 + S(t * 5 + u.ph) * .05); o.scale.setScalar(s); o.children[1].rotation.z = S(t * 3) * .3; });
    sync(this.bp.pillows, b.pillows, (o, q) => { o.position.set(q.x, Math.min(q.y, 13.5), 0); o.rotation.z = q.rot; if (q.l < 60 && Math.random() < .5) F.add(q.x + (Math.random() - .5) * 1.6, .15, .4, { kind: 1, c: '#ff7ab0', s0: .35, l: .3, vy: 2, k: 1.6, fade: .01 }); });
    sync(this.bp.notes, b.notes, (o, s, i) => { o.position.set(s.x, s.y + S(t * 3 + i) * .14, 0); o.rotation.y = S(t * 2 + i) * .8; if (Math.random() < dt * 7) F.add(s.x, s.y, .2, { kind: 1, c: '#ffe890', s0: .5, l: .7, k: 1.8, vy: .6 }); });
    if (b.push && Math.random() < .8) F.add(-Math.sign(b.push) * 14, Math.random() * 9, Math.random() * 2, { c: '#e8d8ff', s0: .22, l: .9, vx: Math.sign(b.push) * 26, vy: 0, a: .8 });
    if (b.asleep && Math.random() < dt * 2) F.add(1.5, 6 + Math.random(), -5, { kind: 2, c: '#d8c8ff', s0: .3, s1: 1.6, l: 3, vy: 1.4, vx: .8, wob: 1.2 });
  }

  // ------------------------------------------------------------ la mappa: la balena in volo
  buildMap() {
    this.clear(); this.theme('map'); const G = this.world, w = this.map = this.clone('balena'), r = rng(909), it = [];
    G.add(w); this.nodes = [[-8.2, 4.12, .6], [-2.4, 4.52, .4], [3.6, 4.62, .3], [8.8, 4.55, 0]];
    const deco = [['tree_a', 'tree_b', 'bush', 'house', 'flower_a', 'tree_a'], ['mush_a', 'pine', 'mush_b', 'crystal', 'fern', 'pine'], ['tower', 'pillows', 'tree_b', 'moonlamp', 'tower', 'gear'], ['tower', 'tower', 'crystal']];
    this.nodes.forEach(([x, y, z], i) => { const k = i === 3 ? 7 : 12; for (let j = 0; j < k; j++) { const a = Math.PI * (1.02 + .96 * j / (k - 1)) , q = (i === 3 ? 1.55 : 2.1) - (j % 2) * .6, n = deco[i][j % deco[i].length]; it.push({ n, x: x + Math.cos(a) * q, y: y + (n === 'moonlamp' ? .95 : n === 'gear' ? .35 : -.12), z: z + Math.sin(a) * q * .85, s: ({ tower: i === 3 ? .42 : .3, house: .45, gear: .4, bush: .6, crystal: .5, pillows: .4, moonlamp: .4, flower_a: .9, fern: .7 }[n] || .38) * (.85 + r() * .35), r: (r() - .5) * 1.2 }); } });
    this.scatter(it, w); this.backdrop(-50, 50, 0, 'map');
    this.gems = this.nodes.map(([x, y, z], i) => { const o = this.clone('star'); o.position.set(x, y + 2.1, z + .8); o.scale.setScalar(.7); w.add(o); return o; });
    const h = this.hero; w.add(h.root); G.add(h.scarf.obj); h.root.scale.setScalar(1.25); this.hx = this.nodes[0][0]; this.hopFrom = null; this.camP.set(-6, 9, 40); this.camT.set(0, 3, 0); this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -19; h.cheer = 0;
  }
  // mode: 'title' | 'map' ; sel: nodo scelto ; done: strofe ritrovate
  mapFrame(mode, sel, done, dt) {
    this.t += dt; const t = this.t, w = this.map, h = this.hero, S = Math.sin; U.time.value = t; const g = n => w.getObjectByName('balena_' + n);
    w.position.y = S(t * .5) * .6; w.rotation.z = S(t * .5 + 1) * .025; w.rotation.x = S(t * .37) * .02; g('tail').rotation.z = S(t * .9) * .22; g('finL').rotation.x = S(t * .8) * .2; g('finR').rotation.x = -S(t * .8) * .2;
    const N = this.nodes[sel], dx = N[0] - this.hx, mv = clamp(dx * 5, -9, 9); this.hx += mv * dt; let y = N[1], z = N[2] + .9; const gap = Math.abs(dx); { let i = 0; this.nodes.forEach((n, k) => { if (Math.abs(n[0] - this.hx) < Math.abs(this.nodes[i][0] - this.hx)) i = k; }); const d = Math.abs(this.nodes[i][0] - this.hx); y = this.nodes[i][1] + (gap > .15 ? Math.max(0, d - 1.4) * 1.1 + Math.abs(S(t * 9)) * .25 : 0); z = this.nodes[i][2] + .9; }
    h.root.visible = h.scarf.obj.visible = true; h.tick({ x: this.hx, y, z, vx: gap > .15 ? Math.sign(dx) * 7 : 0, vy: 0, ground: true, face: dx < -.1 ? -1 : 1, scale: 1.25, look: gap > .15 ? undefined : .15 }, dt, t);
    this.gems.forEach((o, i) => { o.rotation.y = t * 1.2 + i; o.position.y = this.nodes[i][1] + (i === sel ? 3.05 : 2.6) + S(t * 2 + i) * .12; const s = i < done ? .6 : i === done ? .42 : 0; o.scale.setScalar(damp(o.scale.x, i === sel ? s * 1.2 : s, 6, dt)); if (i < done && Math.random() < dt * 3) this.fx.add(this.nodes[i][0] + (Math.random() - .5) * 3, w.position.y + this.nodes[i][1] + Math.random() * 2, this.nodes[i][2] + 1, { kind: 1, c: '#ffe28a', s0: .4, l: 1.3, vy: 1, k: 1.7 }); });
    if (Math.random() < dt * 9) this.fx.add((Math.random() - .5) * 50, -4 + Math.random() * 18, -4 + Math.random() * 14, { kind: Math.random() < .3 ? 1 : 0, c: '#fff0c0', s0: .22, l: 4, vx: 2.2, wob: .6, fade: 1 });
    const asp = Math.max(1, 1.5 / this.cam.aspect), T = mode === 'title' ? [-3 + S(t * .12) * 3, 3.4, 37 * asp, -1.5, 5.9] : [N[0] * .7, 10, 27 * asp, N[0] * .7, .9];
    this.camP.x = damp(this.camP.x, T[0], 2.4, dt); this.camP.y = damp(this.camP.y, T[1], 2, dt); this.camP.z = damp(this.camP.z, T[2], 2, dt); this.camT.x = damp(this.camT.x, T[3], 2.4, dt); this.camT.y = damp(this.camT.y, T[4], 2, dt);
    this.lamp.intensity = 0; this.aim(dt, this.camT.x, this.camT.y, 0); this.sunAt(0, 4); this.render(dt);
  }
  render(dt) {
    this.tickClouds(dt); this.fx.tick(dt); const f = this.grade.uniforms.flash.value; f.w = Math.max(0, f.w - dt * 1.6); this.r.info.reset(); this.comp.render(dt);
    this.info = this.r.info.render; if (this.auto !== false) this.adapt(dt);
  }
  adapt(dt) { // se il dispositivo arranca, cala la risoluzione; se corre, la rialza
    this.frames.push(dt); this.ft = (this.ft || 0) + dt; if (this.frames.length < 75 && this.ft < 2) return; this.ft = 0; const a = this.frames.sort((x, y) => x - y)[Math.floor(this.frames.length * .6)]; this.frames = [];
    if (a > .0225 && this.q > .5) { this.q = Math.max(.5, this.q - .15); this.resize(); if (this.q < .7 && !this.low) { this.low = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } } else if (a < .0125 && this.q < 1 && (this.up = (this.up || 0) + 1) > 4) { this.up = 0; this.q = Math.min(1, this.q + .15); this.resize(); }
  }
  rainbow(on) { U.hue.value = on ? 1 : 0; }
}
