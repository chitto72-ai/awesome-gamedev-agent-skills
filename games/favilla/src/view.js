// Tutto ciò che si vede: scena, materiali, animazioni procedurali, particelle, camera.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { U, NL, noiseTex, paint, terreno } from './lume.js';
import { Resa } from './resa.js';
import { vineAt } from './sim.js';

const V3 = THREE.Vector3, C = h => new THREE.Color(h);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;

export const THEMES = {
  meadow: { top: '#2f86e8', mid: '#8fd0ff', low: '#ffdcae', fog: '#a9d6f7', near: 24, far: 120, sun: '#fff0d0', sunI: 3.3, sunP: [-9, 16, 11], hemi: ['#bfe2ff', '#c08a6a', 1.55], rim: '#fff2c8', rimI: .38, glow: 2.0, stars: 0, cloud: '#ffffff', bloom: .26, expo: .96, sunDir: [.42, .3, -1] },
  forest: { top: '#0a0b33', mid: '#27307e', low: '#4a68b8', fog: '#2b3f8e', near: 20, far: 95, sun: '#a9c4ff', sunI: 2.1, sunP: [8, 17, 9], hemi: ['#6f8cff', '#3a1f66', 1.5], rim: '#7af5ff', rimI: .6, glow: 1.9, stars: 1, cloud: '#8a86c8', bloom: .36, expo: 1.12, sunDir: [-.3, .34, -1] },
  castle: { top: '#4b3fb8', mid: '#ff8fb8', low: '#ffdf9c', fog: '#f0a9c8', near: 28, far: 140, sun: '#ffd9a8', sunI: 3.1, sunP: [12, 11, 10], hemi: ['#ffc4e4', '#7a58b8', 1.5], rim: '#ffd27a', rimI: .5, glow: 2.0, stars: .35, cloud: '#ffe4ee', bloom: .3, expo: .95, sunDir: [.35, .12, -1] },
  boss: { top: '#060a2c', mid: '#16306e', low: '#3f7cb0', fog: '#1d3a78', near: 34, far: 120, sun: '#d8c0ff', sunI: 2.5, sunP: [-7, 16, 14], hemi: ['#a8b4ff', '#50305a', 1.7], rim: '#ff9ae0', rimI: .5, glow: 2.0, stars: 1, cloud: '#5a78c8', bloom: .55, expo: 1.1, sunDir: [.0, .45, -1] },
  candy: { top: '#5f9cf4', mid: '#b8c8ff', low: '#fff0cc', fog: '#d8ccf6', near: 26, far: 125, sun: '#fff0dc', sunI: 2.9, sunP: [-8, 16, 12], hemi: ['#ffe2f2', '#c87a9a', 1.6], rim: '#fff6e0', rimI: .4, glow: 1.9, stars: 0, cloud: '#fff6f4', bloom: .2, expo: .93, sunDir: [-.4, .3, -1] },
  sea: { top: '#1a7ad0', mid: '#5fd6ee', low: '#fff0c0', fog: '#86dcec', near: 26, far: 120, sun: '#fff4d8', sunI: 3.1, sunP: [9, 17, 11], hemi: ['#c8f6ff', '#3a8aa8', 1.7], rim: '#e0fff8', rimI: .45, glow: 2.0, stars: 0, cloud: '#ffffff', bloom: .27, expo: .95, sunDir: [.3, .28, -1] },
  clock: { top: '#2a1a62', mid: '#b4588e', low: '#ffbe72', fog: '#8e4c84', near: 24, far: 110, sun: '#ffdca0', sunI: 2.9, sunP: [10, 13, 13], hemi: ['#d8b0f0', '#8a4a4a', 1.6], rim: '#ffd88a', rimI: .5, glow: 1.9, stars: .7, cloud: '#e0a0c0', bloom: .32, expo: 1.0, sunDir: [.3, .1, -1] },
  clockboss: { top: '#1c1048', mid: '#7a3478', low: '#ff9a5a', fog: '#5e2c64', near: 34, far: 120, sun: '#ffe0b0', sunI: 2.8, sunP: [-7, 15, 15], hemi: ['#e0b8ff', '#7a3a3a', 1.65], rim: '#ffd070', rimI: .5, glow: 1.9, stars: 1, cloud: '#a86098', bloom: .4, expo: 1.03, sunDir: [0, .1, -1] },
  ice: { top: '#0e2f7e', mid: '#5aa4e4', low: '#e4f6ff', fog: '#a4d0f2', near: 24, far: 115, sun: '#eaf4ff', sunI: 2.5, sunP: [-10, 14, 12], hemi: ['#b8d8ff', '#4a68b8', 1.3], rim: '#d8fbff', rimI: .55, glow: 1.9, stars: .8, cloud: '#a8cbee', bloom: .2, expo: .84, sunDir: [-.45, .14, -1] },
  forge: { top: '#170818', mid: '#5c1a2e', low: '#ff7a2c', fog: '#642234', near: 22, far: 100, sun: '#ffc898', sunI: 2.7, sunP: [8, 13, 13], hemi: ['#ff9a7a', '#a8301a', 1.45], rim: '#ff9a4a', rimI: .75, glow: 2.1, stars: .3, cloud: '#6a3444', bloom: 0.32, expo: 0.95, sunDir: [.2, -.02, -1] , lamp: .6 },
  night: { top: '#03041a', mid: '#1c2068', low: '#5a44ac', fog: '#262868', near: 22, far: 95, sun: '#b8c8ff', sunI: 2.5, sunP: [9, 16, 12], hemi: ['#8a98ff', '#40286e', 1.6], rim: '#a0b8ff', rimI: .8, glow: 2.1, stars: 1, cloud: '#3e3e92', bloom: .42, expo: 1.15, sunDir: [.5, .2, -1] },
  moon: { top: '#04051e', mid: '#1e1e5c', low: '#6a64bc', fog: '#40408a', near: 28, far: 130, sun: '#f0ecff', sunI: 2.9, sunP: [-11, 13, 12], hemi: ['#b8b8ff', '#4a3f8a', 1.4], rim: '#d0e8ff', rimI: .6, glow: 2.1, stars: 1.2, cloud: '#6c68b8', bloom: .36, expo: 1.0, sunDir: [-.3, .2, -1] },
  void: { top: '#02020e', mid: '#1c1052', low: '#5a34ac', fog: '#22165c', near: 36, far: 120, sun: '#d8d0ff', sunI: 2.6, sunP: [-6, 15, 15], hemi: ['#a8a8ff', '#4a2a78', 1.7], rim: '#c8b0ff', rimI: .7, glow: 2.1, stars: 1.3, cloud: '#3c2c88', bloom: .5, expo: 1.12, sunDir: [0, .3, -1] },
  roots: { top: '#12506a', mid: '#4aa88a', low: '#ffe98a', fog: '#5aa88e', near: 17, far: 105, sun: '#fff0b0', sunI: 3.0, sunP: [-8, 15, 11], hemi: ['#a8f0c8', '#8a6a3a', 1.5], rim: '#f4ffa0', rimI: .55, glow: 2.0, stars: 0, cloud: '#f0ffd8', bloom: .3, expo: .98, sunDir: [-.35, .02, -1], ray: .6, lamp: .8 },
  cave: { top: '#050520', mid: '#14205e', low: '#2a6a9a', fog: '#173068', near: 20, far: 85, sun: '#a0b8ff', sunI: 1.75, sunP: [7, 16, 10], hemi: ['#6a8cf0', '#2a1a5a', 1.35], rim: '#6affea', rimI: .8, glow: 2.1, stars: .2, cloud: '#30508e', bloom: .45, expo: 1.16, sunDir: [.3, -.5, -1], lamp: 1.5 },
  dawn: { top: '#5a7ae8', mid: '#ffb4c0', low: '#fff0b4', fog: '#f7b8c4', near: 34, far: 160, sun: '#ffe4b8', sunI: 3.1, sunP: [10, 11, 12], hemi: ['#ffd8e4', '#a878b8', 1.5], rim: '#fff0b0', rimI: .5, glow: 2.0, stars: .25, cloud: '#fff2ea', bloom: .22, expo: .87, con: .46, sunDir: [.3, .08, -1], ray: .4 },
  echo: { top: '#030a28', mid: '#0f3a70', low: '#3ab0b8', fog: '#14447a', near: 34, far: 120, sun: '#d8f0ff', sunI: 2.5, sunP: [-7, 15, 15], hemi: ['#a0e0ff', '#2a3a7a', 1.6], rim: '#8affea', rimI: .6, glow: 2.0, stars: 1, cloud: '#2f78a0', bloom: .45, expo: 1.08, sunDir: [0, .3, -1] },
  map4: { top: '#0c2a6a', mid: '#3a98b0', low: '#ffe0a0', fog: '#4a98b0', near: 46, far: 160, sun: '#fff0d0', sunI: 2.9, sunP: [-12, 16, 14], hemi: ['#b0ecff', '#5a5a9a', 1.6], rim: '#c8fff0', rimI: .5, glow: 2.0, stars: .6, cloud: '#d8fff4', bloom: .32, expo: 1.0, sunDir: [.4, .06, -1] },
  map2: { top: '#3a2a9a', mid: '#d070c8', low: '#ffb0b8', fog: '#c878b8', near: 44, far: 160, sun: '#ffe4d0', sunI: 3.0, sunP: [-12, 16, 14], hemi: ['#e8d0ff', '#a0608a', 1.6], rim: '#ffd8f0', rimI: .4, glow: 2.0, stars: .8, cloud: '#ffe0f2', bloom: .3, expo: .95, sunDir: [.5, .2, -1] },
  map3: { top: '#03041c', mid: '#241c6a', low: '#7a50b8', fog: '#34287a', near: 46, far: 160, sun: '#d8d8ff', sunI: 2.8, sunP: [-12, 16, 14], hemi: ['#a8b0ff', '#5a3a8a', 1.6], rim: '#c8c8ff', rimI: .6, glow: 2.1, stars: 1.2, cloud: '#5a4aa8', bloom: .4, expo: 1.08, sunDir: [-.4, .3, -1] },
  map: { top: '#2a3fb0', mid: '#ff9f9a', low: '#ffcf8f', fog: '#f7a9a8', near: 46, far: 170, sun: '#ffe2b8', sunI: 3.2, sunP: [-14, 16, 14], hemi: ['#c8d4ff', '#c07a8a', 1.6], rim: '#ffe0a0', rimI: .35, glow: 2.0, stars: .5, cloud: '#fff0ee', bloom: .26, expo: .95, sunDir: [.6, .2, -1] },
};

// decorazioni di ogni mondo: grandi dietro, medie, piccole; poi quelle delle isole lontane
const SETS = {
  meadow: { big: ['tree_a', 'tree_b', 'tree_a', 'house'], mid: ['bush', 'rock', 'bush'], low: ['grass', 'grass', 'flower_a', 'flower_b', 'flower_c', 'grass'], isle: 'isle_a', far: ['tree_a', 'tree_b', 'house'] },
  forest: { big: ['mush_a', 'pine', 'mush_b', 'pine'], mid: ['fern', 'crystal', 'mush_b', 'rock'], low: ['fern', 'grass', 'flower_c', 'fern'], isle: 'isle_b', far: ['pine', 'mush_a', 'mush_b'] },
  castle: { big: ['tower', 'moonlamp', 'gear', 'tower'], mid: ['pillows', 'crystal', 'rock'], low: ['flower_a', 'flower_b'], isle: 'isle_b', far: ['tower', 'moonlamp', 'tree_b'] },
  boss: { big: [], mid: [], low: [], isle: 'isle_b', far: ['tower', 'moonlamp'] },
  candy: { big: ['lecca_a', 'bastoncino', 'pasticcino', 'lecca_b', 'gelato', 'bastoncino'], mid: ['cioccolato', 'gelatina_a', 'gelatina_c', 'pasticcino'], low: ['gelatina_a', 'gelatina_b', 'gelatina_c', 'flower_a'], isle: 'isle_c', far: ['lecca_a', 'gelato', 'pasticcino', 'lecca_b'], tint: '#ffb8d8' },
  sea: { big: ['palma', 'palma', 'spugna'], mid: ['conchiglia', 'rock', 'stellamare'], low: ['stellamare', 'grass', 'flower_b'], isle: 'isle_a', far: ['palma', 'palma', 'house'], deep: { big: ['corallo_a', 'alga', 'corallo_b', 'spugna', 'alga'], mid: ['conchiglia', 'corallo_a', 'spugna', 'alga'], low: ['alga', 'stellamare', 'fern', 'alga'] } },
  clock: { big: ['pendola', 'clessidra', 'gear', 'pendola'], mid: ['mollone', 'clessidra', 'bullone'], low: ['bullone'], isle: 'isle_b', far: ['tower', 'gear', 'pendola'] },
  clockboss: { big: [], mid: [], low: [], isle: 'isle_b', far: ['tower', 'gear', 'pendola'] },
  ice: { big: ['pino_neve', 'ghiaccio', 'pino_neve', 'pupazzo'], mid: ['cumulo', 'ghiaccio', 'cumulo'], low: ['cumulo', 'cumulo', 'flower_a'], isle: 'isle_c', far: ['pino_neve', 'pino_neve', 'ghiaccio'] },
  forge: { big: ['basalto', 'crogiolo', 'basalto', 'incudine'], mid: ['brace', 'basalto', 'incudine'], low: ['brace'], isle: 'isle_c', far: ['basalto', 'crogiolo'], tint: '#5e3440' },
  night: { big: ['albero_notte', 'lampione', 'albero_notte', 'house'], mid: ['crystal', 'rock', 'mush_b'], low: ['erba_luna', 'fern', 'erba_luna'], isle: 'isle_b', far: ['albero_notte', 'tower', 'house'], tint: '#5a58b0' },
  moon: { big: ['fiore_luna', 'cratere', 'fiore_luna', 'razzo'], mid: ['cratere', 'fiore_luna', 'crystal'], low: ['erba_luna'], isle: 'isle_c', far: ['fiore_luna', 'razzo', 'crystal'], tint: '#a8a0e0' },
  void: { big: [], mid: [], low: [], isle: 'isle_c', far: ['albero_notte', 'crystal'], tint: '#4a3a9a' },
  roots: { big: ['radice_a', 'fiorone', 'radice_b', 'tree_b', 'fiorone'], mid: ['foglione', 'fern', 'mush_a', 'foglione'], low: ['grass', 'fern', 'grass', 'flower_a', 'flower_b', 'grass'], isle: 'isle_a', far: ['radice_a', 'tree_b', 'radice_b'] },
  cave: { big: ['stalagmite_a', 'fungo_lume', 'stalagmite_a', 'crystal'], mid: ['fungo_lume', 'stalagmite_b', 'crystal'], low: ['fungo_lume', 'fern', 'flower_c'], isle: 'isle_c', far: ['stalagmite_a', 'crystal', 'stalagmite_b'], tint: '#4a58a8', deep: { big: ['corallo_a', 'alga', 'stalagmite_a', 'alga'], mid: ['corallo_b', 'alga', 'fungo_lume'], low: ['alga', 'stellamare', 'alga'] } },
  dawn: { big: ['girasole', 'mongolfiera', 'tree_a', 'girasole'], mid: ['nido', 'girasole', 'bush'], low: ['grass', 'flower_b', 'flower_a', 'grass'], isle: 'isle_a', far: ['mongolfiera', 'girasole', 'house'], tint: '#ffd8c8' },
  echo: { big: [], mid: [], low: [], isle: 'isle_c', far: ['stalagmite_a', 'crystal'], tint: '#3a78a8' },
  map4: { isle: 'isle_a', far: ['radice_a', 'mongolfiera', 'crystal', 'girasole'] },
  map: { isle: 'isle_a', far: ['tree_a', 'house'] }, map2: { isle: 'isle_b', far: ['lecca_a', 'pendola', 'palma', 'moonlamp'] }, map3: { isle: 'isle_c', far: ['pino_neve', 'crystal', 'fiore_luna'], tint: '#5a50a8' },
};
// chi fa luce: colore, altezza, raggio, forza
const GLOW = { crystal: ['#6ad0ff', .6, 3.4, 1.1], lampione: ['#ffd070', 2.7, 6, 2.2], mush_a: ['#ffd890', 2.1, 4, 1.3], mush_b: ['#8ad8ff', 1.3, 3.2, 1.1], moonlamp: ['#ffd97a', 0, 5, 1.6], fiore_luna: ['#c8d8ff', 1.5, 3.6, 1.3], crogiolo: ['#ff8a2a', 1.1, 4.6, 2.2], brace: ['#ff6a1a', .2, 2.4, 1.2], albero_notte: ['#a8b0ff', 2.6, 5, 1.2], ghiaccio: ['#7ae0ff', .8, 3, .7], pendola: ['#ffcf80', 1.2, 3.4, 1], house: ['#ffd890', .7, 3, 1], fungo_lume: ['#5affe8', .9, 3.4, 1.3], stalagmite_a: ['#5affe0', .1, 2.4, .7], radice_a: ['#ffe07a', 1.6, 3.4, .7], radice_b: ['#ffe07a', 1.6, 3.4, .7] };
const SIZE = { tower: .82, gear: 1.2, mush_a: 1.15, lecca_a: 1.05, lecca_b: 1.1, bastoncino: 1.05, pasticcino: 1, gelato: .85, palma: 1.1, spugna: .95, corallo_a: 1.25, corallo_b: 1.2, alga: 1.15, pendola: .95, clessidra: .8, ghiaccio: 1, basalto: 1.05, crogiolo: .95, albero_notte: .95, lampione: .85, cratere: 1.1, fiore_luna: 1.15, razzo: .9, pupazzo: .95, radice_a: 1.05, radice_b: 1, fiorone: .85, foglione: .8, stalagmite_a: 1, stalagmite_b: .9, fungo_lume: .95, girasole: .9, mongolfiera: .62, nido: .7 }, FRONTAL = /girasole|radice|mongolfiera|tower|house|gear|moonlamp|lecca|bastoncino|pendola|pupazzo|razzo|incudine|crogiolo|lampione|conchiglia/;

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
// acqua e lava: 'lato' è la parete verso di noi, 'sopra' il pelo
const seaMat = (top, a, b, foam, op) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time, noise: U.noise, a: { value: C(a) }, b: { value: C(b) }, foam: { value: C(foam) }, k: { value: new THREE.Vector2(1, 1) }, op: { value: op }, top: { value: top } }, vertexShader: 'varying vec2 vUv; varying vec3 wp; void main(){ vUv = uv; vec4 q = modelMatrix * vec4(position, 1.); wp = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
  fragmentShader: `varying vec2 vUv; varying vec3 wp; uniform float time, op, top; uniform sampler2D noise; uniform vec2 k; uniform vec3 a, b, foam;
    void main(){ if (top > .5) { float n = texture2D(noise, wp.xz * .06 + time * .012).g + texture2D(noise, wp.xz * .11 - time * .017).g; vec3 c = mix(a, foam, smoothstep(1.08, 1.32, n) * .8); gl_FragColor = vec4(c, mix(op, 1., .35) ); return; }
      float w = .09 * sin(wp.x * 1.7 + time * 2.) + .05 * sin(wp.x * 3.1 - time * 2.7), d = (1. - vUv.y) * k.y - .3 - w; if (d < 0.) discard; float n = texture2D(noise, wp.xy * vec2(.07, .1) + vec2(time * .015, time * -.01)).g + texture2D(noise, wp.xy * .12 - time * .013).g;
      vec3 c = mix(a, b, clamp(d / 11., 0., 1.)) + foam * smoothstep(.98, 1.4, n) * .10; float e = smoothstep(.13, .05, d); c = mix(c, foam, e); gl_FragColor = vec4(c, clamp(max(op + d * .018, e * .95), 0., .97)); }` });
// l'ombra di Mezzanotte: un fronte nero col bordo mangiato
const gloomMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time, noise: U.noise }, vertexShader: 'varying vec2 vUv; varying vec3 wp; void main(){ vUv = uv; wp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vUv; varying vec3 wp; uniform float time; uniform sampler2D noise; void main(){ float n = texture2D(noise, vec2(time * .09, wp.y * .045 + time * .02)).r * .6 + texture2D(noise, vec2(time * -.13 + .3, wp.y * .13)).g * .4; float e = 24. - 4. + (n - .5) * 7. + sin(wp.y * .8 + time * 3.) * .4 - wp.x; if (e < 0.) discard; float g = smoothstep(1.2, 0., e); float s = step(.985, texture2D(noise, wp.xy * .31).g * 1.35) * .8;
    gl_FragColor = vec4(mix(vec3(.012, .008, .05), vec3(.5, .3, 1.), g * g) + s * vec3(.7, .8, 1.), smoothstep(0., .5, e) * .96); }` });
const ringMat = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: U.time, r: { value: 0 }, col: { value: C(c) } }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec2 p; uniform float r, time; uniform vec3 col; void main(){ float d = length(p) - r, a = atan(p.y, p.x); float k = smoothstep(.5, .1, abs(d + .08 * sin(a * 14. + time * 8.))) + .35 * smoothstep(1.6, 0., -d) * step(d, 0.); if (k < .01) discard; gl_FragColor = vec4(col * k * 1.5, 1.); }' });
// pericoli che si annunciano: k = 0 avviso, 1 colpisce
const hazMat = (c, dark) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time, noise: U.noise, k: { value: 0 }, warn: { value: 0 }, asp: { value: 1 }, dark: { value: dark ? 1 : 0 }, col: { value: C(c) } }, vertexShader: QUAD,
  fragmentShader: `varying vec2 vUv; uniform float time, k, warn, asp, dark; uniform vec3 col; uniform sampler2D noise; void main(){ float x = abs(vUv.x - .5) * 2., n = texture2D(noise, vec2(vUv.x * .4, vUv.y * asp * .06 - time * .9)).g; float w = (smoothstep(.98, .9, x) * smoothstep(.8, .9, x) * .8 + .16) * warn * (.6 + .4 * sin(time * 22.)) * step(.35, fract(vUv.y * asp * .5 - time * 1.4) + .2);
    float b = smoothstep(1., .55, x + (n - .5) * .5) * k, e = b * smoothstep(.35, .95, x + (n - .5) * .6); vec3 c = mix(mix(col, vec3(1.), .5 * b), vec3(.02, .01, .09), dark * b * (1. - e)); c = mix(c, col * 1.8, e * dark); gl_FragColor = vec4(c, clamp(w + b, 0., 1.)); }` });
const rayMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: U.time, col: { value: C('#fff') }, ph: { value: 0 } }, vertexShader: QUAD,
  fragmentShader: 'varying vec2 vUv; uniform float time, ph; uniform vec3 col; void main(){ float e = pow(sin(vUv.x * 3.1416), 2.) * smoothstep(0., .5, vUv.y) * smoothstep(1., .85, vUv.y); gl_FragColor = vec4(col * e * (.045 + .02 * sin(time * .5 + ph)), 1.); }' });

const _tinte = {}, tinta = h => typeof h === 'string' ? (_tinte[h] ||= C(h)) : h;
// molla smorzata al punto giusto: la camera accelera e frena, non cambia mai velocità di colpo
const molla = (o, k, to, w, dt) => { const v = o._v || (o._v = {}), x = o[k] - to, q = ((v[k] || 0) + w * x) * dt, e = Math.exp(-w * dt); o[k] = to + (x + q) * e; v[k] = ((v[k] || 0) - w * q) * e; };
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
  add(x, y, z, o) { const p = this.p[this.i = (this.i + 1) % this.n]; Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, s0: .2, s1: 0, l: 1, t: 0, kind: 0, add: 1, r: Math.random() * 6, vr: 0, a: 1, fade: .15, wob: 0 }, o); p.c = tinta(o.c || '#fff'); p.life = p.l; return p; }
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
  constructor(n = 15) {
    this.n = n; this.p = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0 }));
    const g = new THREE.BufferGeometry(); this.v = new Float32Array(n * 2 * 3); g.setAttribute('position', new THREE.BufferAttribute(this.v, 3));
    const idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 6), 3)); this.obj = new THREE.Mesh(g, paint({ vc: 0, color: '#ff2f60', side: THREE.DoubleSide, emi: .10, gloss: .3 })); this.obj.castShadow = true; this.obj.frustumCulled = false;
  }
  reset(x, y, z) { for (const q of this.p) { q.x = q.ox = x; q.y = q.oy = y; q.z = q.oz = z; } }
  tick(x, y, z, dt, t, face, sc = 1) { // la stoffa va a passo fisso: si muove uguale a 60 come a 144 Hz
    this.ac = Math.min(.05, (this.ac || 0) + dt); const h0 = this.p[0]; let n = Math.floor(this.ac * 90); this.ac -= n / 90; const X = h0.x, Y = h0.y, Z = h0.z; for (let i = 1; i <= n; i++) this.passo(lerp(X, x, i / n), lerp(Y, y, i / n), lerp(Z, z, i / n), 1 / 90, t, face, sc); this.tela(x, y, z, sc);
  }
  passo(x, y, z, dt, t, face, sc) {
    const h = this.p[0]; if (Math.hypot(h.x - x, h.y - y) > 4) this.reset(x, y, z); h.x = x; h.y = y; h.z = z;
    for (let i = 1; i < this.n; i++) { const q = this.p[i], vx = (q.x - q.ox) * .935, vy = (q.y - q.oy) * .935, vz = (q.z - q.oz) * .9; q.ox = q.x; q.oy = q.y; q.oz = q.z; const k = dt * dt; q.x += vx + (-face * 5 + Math.sin(t * 6 - i * .7) * 5) * k * sc; q.y += vy + (-9 + Math.sin(t * 9 - i) * 13) * k * sc; q.z += vz + Math.cos(t * 5 - i * .8) * 7 * k * sc; }
  }
  tela(x, y, z, sc) {
    const L = .098 * sc, h = this.p[0]; h.x = x; h.y = y; h.z = z;
    for (let i = 1; i < this.n; i++) { // segui il capo: ogni nodo resta a distanza fissa, il nastro non si allunga mai
      const a = this.p[i - 1], b = this.p[i], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-4, k = L / d; b.x = a.x + dx * k; b.y = a.y + dy * k; b.z = a.z + dz * k; }
    for (let i = 0; i < this.n; i++) { const q = this.p[i], k = i / (this.n - 1), w = (.055 + .10 * Math.sin(k * 2.2) * k) * sc, j = i * 6; this.v[j] = q.x; this.v[j + 1] = q.y + w; this.v[j + 2] = q.z + .02; this.v[j + 3] = q.x; this.v[j + 4] = q.y - w; this.v[j + 5] = q.z - .02; }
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
    else if (s.slide) { put('hL', .1, .3, .22, 40); put('hR', -.1, .42, .22, 40); put('fL', 0, .12, .16, 40); put('fR', 0, -.02, .12, 40); put('body', 0, 0, 0); put('head', 0, 0, -.03); }
    else if (s.water) { const k = S(t * 9); put('hL', .1 + k * .12, .2, .18 - k * .2); put('hR', -.1 - k * .12, .2, .18 - k * .2); put('fL', 0, .06, -.2 + k * .16); put('fR', 0, .06, -.2 - k * .16); put('body', 0, 0, 0); put('head', 0, .02, .05); }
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

const t0 = w => w.time;
export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.info.autoReset = false; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping;
    U.noise.value = noiseTex();
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(35, 1, 1, 420);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 32), skyMat()); this.sky.frustumCulled = false; this.sky.renderOrder = 9; this.scene.add(this.sky);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0005; this.sun.shadow.normalBias = .03; this.sun.shadow.radius = 3.2; this.scene.add(this.sun, this.sun.target);
    this.mats = { solid: paint({ gloss: .22 }), ground: paint({ gloss: .08 }), plant: paint({ sway: .03, gloss: .16 }), leaf: paint({ sway: .28, gloss: .1 }), flame: paint({ flame: 1 }), shiny: paint({ gloss: .85 }), cloud: paint({ cloud: 1 }), far: paint({ gloss: .05 }), eco: paint({ vc: 0, color: '#b03ae0', gloss: .9, emi: .5, transparent: true, opacity: .86 }), ghost: new THREE.MeshBasicMaterial({ color: '#7ab4ff', transparent: true, opacity: .5, depthWrite: false }) };
    this.fx = new Particles(); this.world = null; this.shake = 0; this.t = 0; this.camP = new V3(0, 3, 18); this.camT = new V3(); this.zoom = 1; this.tier = 3; this.qs = 1; this.mode = 'auto'; this.lamps = []; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.touch = matchMedia('(pointer: coarse)').matches;
    this.resa = new Resa(r, this.scene, this.cam); this.grade = this.resa.grade; this.resize();
  }
  async load(files) {
    const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder); this.lib = {};
    const parse = async b => L.parseAsync(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), '');
    const m = await parse(files.models); for (const o of [...m.scene.children]) this.lib[o.name] = o;
    this.terr = await Promise.all(files.terrain.map(async f => this.blocks((await parse(f)).scene.getObjectByProperty('isMesh', true).geometry))); await MeshoptSimplifier.ready;
    const kind = { tree_a: 'plant', tree_b: 'plant', pine: 'plant', bush: 'plant', grass: 'leaf', flower_a: 'leaf', flower_b: 'leaf', flower_c: 'leaf', fern: 'leaf', hero_flame: 'flame', lantern_fire: 'flame', note: 'shiny', star: 'shiny', ember: 'shiny', crystal: 'shiny', wall: 'shiny', carillon_bell: 'shiny', alga: 'plant', albero_notte: 'plant', palma: 'plant', fiore_luna: 'leaf', erba_luna: 'leaf', corallo_a: 'plant', corallo_b: 'plant', campana: 'shiny', ghiaccio: 'shiny', gelatina_a: 'shiny', gelatina_b: 'shiny', gelatina_c: 'shiny', lecca_a: 'shiny', lecca_b: 'shiny', bastoncino: 'shiny', isle_c: 'far', luna_nera: 'ground', luna_isole: 'ground', sogno_isole: 'ground', re_crown: 'shiny', balena_isole: 'ground', isle_a: 'ground', isle_b: 'ground', rock: 'ground', foglione: 'plant', fiorone: 'plant', girasole: 'plant', stalagmite_a: 'shiny', stalagmite_b: 'shiny', campanula_body: 'shiny', voce_isole: 'ground', cuscino_nube: 'cloud', eco_body: 'shiny' };
    for (const k in this.lib) this.lib[k].traverse(o => { if (o.isMesh) { o.material = this.mats[kind[o.name] || (o.name.startsWith('cloud') ? 'cloud' : 'solid')]; o.castShadow = !/flame|fire|fuoco|cloud|note$|isle|lancetta|_no$|halo|ponte|cuscino|campanula_luce/.test(o.name); o.receiveShadow = !/flame|fire|cloud|eyes|hero/.test(o.name); } });
    this.hero = new Hero(this);
  }
  // il terreno a blocchi di 14 unità: si disegna solo quel che si vede, e solo quello fa ombra
  blocks(g) {
    const P = g.attributes.position, I = g.index.array, by = new Map(), out = [], v = new V3();
    for (let i = 0; i < I.length; i += 3) { const x = P.getX(I[i]), y = P.getY(I[i]), k = Math.floor(x / 14) * 1000 + Math.floor(y / 22); let a = by.get(k); if (!a) by.set(k, a = []); a.push(I[i], I[i + 1], I[i + 2]); }
    for (const a of by.values()) { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(a); const b = new THREE.Box3(); for (const i of a) b.expandByPoint(v.fromBufferAttribute(P, i)); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); out.push(q); } return out;
  }
  // la versione leggera di un modello, per i fondali: stessa sagoma, un quarto dei triangoli
  lite(n) {
    const o = this.lib[n]; if (o.lite) return o.lite; const g = o.geometry, P = g.attributes.position, pos = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
    const idx = new Uint32Array(g.index.array), [ix] = MeshoptSimplifier.simplify(idx, pos, 3, Math.floor(idx.length / 3 * (n.startsWith('cloud') ? .45 : .24)) * 3, .035, ['Permissive']), q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(ix, 1)); q.boundingSphere = g.boundingSphere; q.boundingBox = g.boundingBox; return o.lite = q;
  }
  clone(n) { const o = this.lib[n].clone(); o.position.set(0, 0, 0); return o; }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2), lite = this.mode === 'leggera', max = lite ? 1.1e6 : this.mode === 'alta' ? 5e6 : this.touch ? 1.7e6 : 3.2e6; this.r.setPixelRatio(d); this.r.setSize(w, h); this.resa.size(w * d, h * d, max, lite ? 2 : 4);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.wide = Math.max(1, 1.45 / this.cam.aspect); this.setQ();
  }
  setQ() { // applica la qualità: scala di resa e livello degli effetti
    const t = this.mode === 'leggera' ? 0 : this.mode === 'alta' ? 3 : this.tier, s = this.mode === 'auto' ? this.qs : 1, m = t < 2 ? 1024 : 2048; this.resa.tier = t; this.resa.scale(s); this.fx.m.uniforms.px.value = this.resa.H * s / (2 * Math.tan(this.cam.fov * Math.PI / 360));
    if (this.sun.shadow.mapSize.x !== m) { this.sun.shadow.mapSize.set(m, m); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }
  quality(m) { this.mode = m; this.tier = 3; this.qs = 1; this.tetto = 9; this.frames = null; this.resize(); }
  theme(n) {
    const T = this.T = THEMES[n], u = this.sky.material.uniforms; for (const k of ['top', 'mid', 'low', 'sun']) u[k].value.set(T[k]); u.dir.value.set(...T.sunDir); u.stars.value = T.stars;
    const S = 1 / Math.PI, D = (T.dark ??= C(T.mid).getHSL({}).l < .42 ? 1 : 0); U.fogC.value.set(T.fog); U.fogR.value.set(T.near, T.far, -8, .55); U.sun.value.set(...T.sunP).normalize(); U.back.value.set(-T.sunP[0], 9, -13).normalize(); U.sunC.value.set(T.sun).multiplyScalar(T.sunI * S * (T.key || 1.34)); U.sky.value.set(T.hemi[0]).multiplyScalar(T.hemi[2] * S * (T.fill || .88)); U.gnd.value.set(T.hemi[1]).multiplyScalar(T.hemi[2] * S * .92); U.low.value.set(T.low); U.hot.value.set(T.low).lerp(C(T.sun), .4); U.sdir.value.set(...T.sunDir).normalize();
    U.rim.value.set(T.rim); U.rimI.value = T.rimI * (D ? 1.25 : 1.1); U.glow.value = T.glow * (D ? .85 : .5); const G = this.grade.uniforms; G.bloom.value = T.bloom * .9; G.expo.value = T.expo; G.omb.value.set(T.omb || (D ? '#d8dcff' : '#e6dcff')); G.luc.value.set(T.luc || '#fffaf0'); G.con.value = T.con ?? .34; G.fr.value.set(T.low).lerp(C(T.sun), .5); this.resa.sun.set(...T.sunDir); this.resa.kr = T.ray ?? (D ? .55 : .42); this.resa.mPre.uniforms.th.value = T.th || (D ? 1.0 : 1.3); this.lampK = T.lamp ?? (D ? 1.25 : .5);
    this.mats.cloud.color.set(T.cloud); this.mats.far.color.set(SETS[n].tint || '#ffffff'); this.themeName = n; this.mats.terra = terreno(({ map: 'meadow', map2: 'candy', map3: 'night', map4: 'roots' })[n] || n);
  }
  clear() { if (this.world) { this.scene.remove(this.world); this.world.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); o.material.dispose(); } if (o.userData.lite) o.dispose(); }); } this.world = new THREE.Group(); this.scene.add(this.world, this.fx.obj); for (const p of this.fx.p) p.l = 0; this.boss = this.map = this.gloom = null; this.spin = []; this.lamps = []; }
  // istanze a blocchi di 13 unità, così la camera scarta ciò che non vede
  scatter(items, group = this.world) {
    const by = {}; for (const i of items) { (by[i.n + '|' + Math.floor(i.x / (i.far ? 60 : 13)) + (group === this.world && !i.far ? '|' + Math.floor(i.y / 20) : '') + (i.far ? '|f' : '')] ||= []).push(i); const l = GLOW[i.n]; if (l && !i.far && group === this.world) this.lamps.push({ x: i.x, y: i.y + l[1] * i.s, z: i.z + .5, r: l[2], c: C(l[0]), i: l[3], s: i.x }); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new V3(), S = new V3();
    for (const k in by) { const n = k.split('|')[0], src = this.lib[n], far = by[k][0].far, im = new THREE.InstancedMesh(far ? this.lite(n) : src.geometry, src.material, by[k].length); by[k].forEach((i, j) => { const s = i.s || 1; im.setMatrixAt(j, M.compose(P.set(i.x, i.y, i.z), Q.setFromEuler(E.set(i.rx || 0, i.r || 0, 0)), S.set(s, s * (i.sy || 1), s))); }); im.castShadow = src.castShadow && !far && !/^(grass|fern|erba|bullone|brace|flower|alga|stella|cumulo)/.test(n); im.receiveShadow = src.receiveShadow && !far; im.computeBoundingSphere(); group.add(im); }
  }
  backdrop(x0, x1, base, th, tall) {
    const r = rng(th.length * 991 + 3), it = [], isle = SETS[th].isle, L = x1 - x0, deco = SETS[th].far, mp = th.startsWith('map'), H = tall || 0;
    for (let i = 0; i < (L + H * .8) / (mp ? 8 : 11); i++) { const z = -34 - r() * 70, x = x0 - 45 + r() * (L + 90), y = (H ? r() * H - 8 : base - 7 + (r() - .45) * 22) + z * (mp ? .16 : .03), s = 1 + r() * 1.7; it.push({ n: isle, x, y, z, s, r: r() * 6, far: 1 }); for (let k = 0; k < 4; k++) { const a = r() * 6.3, q = r() * 2.1 * s, n = deco[Math.floor(r() * deco.length)]; it.push({ n, x: x + Math.cos(a) * q, y: y + (n === 'moonlamp' ? 2.4 : .25) * s, z: z + Math.sin(a) * q * .7, s: s * (.35 + r() * .4), r: (r() - .5), far: 1 }); } }
    this.scatter(it); this.clouds = [];
    for (const n of ['cloud_a', 'cloud_b', 'cloud_c']) { const c = [], cnt = Math.ceil((L + H * .5) / 7), im = new THREE.InstancedMesh(this.lite(n), this.mats.cloud, cnt); im.frustumCulled = false; for (let i = 0; i < cnt; i++) { const sea = th === 'forge' ? 0 : th === 'cave' ? 1 : i % 3; const z = sea ? -15 - r() * 62 : -20 - r() * 60; c.push({ x: x0 - 40 + r() * (L + 80), y: H ? r() * (H + 20) - 12 : sea ? base - (th === 'sea' ? 24 : 16) - r() * 5 + z * .05 : base + 3 + r() * 22, z, s: sea ? 2.6 + r() * 3.6 : .9 + r() * 1.7, v: .15 + r() * .5 }); } this.world.add(im); this.clouds.push({ im, c, x0: x0 - 45, x1: x1 + 45 }); }
  }
  tickClouds(dt) { const M = this._m || (this._m = new THREE.Matrix4()); for (const k of this.clouds || []) { k.c.forEach((c, i) => { c.x += c.v * dt; if (c.x > k.x1) c.x = k.x0; M.makeScale(c.s * 1.25, c.s, c.s); M.setPosition(c.x, c.y, c.z); k.im.setMatrixAt(i, M); }); k.im.instanceMatrix.needsUpdate = true; } }

  buildLevel(L, li, w) {
    this.clear(); this.theme(L.theme); const G = this.world, th = L.theme, r = rng(li * 77 + 12345), it = [];
    for (const g of this.terr[li]) { const T = new THREE.Mesh(g, this.mats.terra); T.castShadow = T.receiveShadow = true; G.add(T); }
    const all = [...(L.g || []).map(a => [...a.slice(0, 3), 1]), ...(L.f || []).map(a => [...a.slice(0, 3), 0]), ...(L.b || []).filter(a => !L.tall && a[1] >= 3).map(a => [...a.slice(0, 3), 2])], x1 = Math.max(...all.map(a => a[0] + a[1])), base = all.reduce((s, a) => s + a[2], 0) / all.length;
    const SET = SETS[th];
    const busy = x => [...(L.s || []).map(s => s[0]), ...(L.k || []).map(s => s[0]), ...(L.j || []).map(s => s[0]), L.goal ? L.goal[0] : -99].some(q => Math.abs(q - x) < 1.3);
    for (const [x, wd, y, kd] of all) {
      const deep = kd === 1, set = SET.deep && y < -5 ? SET.deep : SET, back = kd === 2 ? -1.6 : deep ? -4.1 : -(Math.min(5, 2.6 + wd * .4) - 2.1), pick = a => a[Math.floor(r() * a.length)];
      for (let q = x + 1.4 + r() * 2; q < x + wd - 1.2; q += deep ? 3.2 + r() * 3.6 : 3) { const n = pick(set.big); if (!n || (!deep && /house|tower|pendola/.test(n)) || kd === 2) continue; const s = (deep ? .95 : .62) * (.8 + r() * .5) * (SIZE[n] || 1); it.push({ n, x: q, y: y + (n === 'moonlamp' ? 2.5 : n === 'gear' ? 1 : 0), z: deep ? -2.5 - r() * 1.2 : back + .5, s, r: FRONTAL.test(n) ? (r() - .5) * .5 : r() * 6 }); }
      for (let q = x + .8; q < x + wd - .6; q += 1.7 + r() * 2.2) { const n = pick(set.mid); if (n) it.push({ n, x: q, y, z: lerp(-1.35, back + .3, r()), s: .6 + r() * .5, r: r() * 6 }); }
      for (let q = x + .4; q < x + wd - .3; q += .32 + r() * .5) { const n = pick(set.low); if (!n) continue; const f = r() < .5; if (f && busy(q)) continue; it.push({ n, x: q, y, z: f ? .75 + r() * .6 : lerp(-.75, back, r()), s: (f ? .6 : .85) + r() * .5, r: r() * 6 }); }
    }
    this.scatter(it); this.backdrop(-20, x1, base, th, L.tall && 118);
    this.fondale(th, x1, base, L, r);
    if (/forest|meadow|sea|ice|roots|cave|dawn/.test(th)) for (let i = 0; i < x1 / 13; i++) { const m = rayMat(); m.uniforms.col.value.set({ forest: '#7ab8ff', sea: '#c8fff4', roots: '#e8ff9a', cave: '#4ac8ff', dawn: '#ffd0a0', ice: ['#7affc8', '#8ab0ff', '#d08aff'][i % 3] }[th] || '#ffe2a0'); m.uniforms.ph.value = i * 2; const p = new THREE.Mesh(new THREE.PlaneGeometry(4 + r() * 4, 30), m); p.position.set(i * 13 + r() * 8, base + 5, -5.5 - r() * 7); p.rotation.z = th === 'forest' ? .38 : -.42; p.userData.own = 1; G.add(p); }
    const add = (n, x, y, z = 0, s = 1) => { const o = this.clone(n); o.position.set(x, y, z); o.scale.setScalar(s); G.add(o); return o; };
    this.o = {
      movers: w.movers.map(m => { if (m.via) { const o = add('balenotto', 0, 0); this.bal = this.parts(o, 'balenotto_'); this.balL = { x: 0, y: 0, z: 2.2, r: 7, c: C('#9ae8ff'), i: 1.1, s: 0 }; this.lamps.push(this.balL); return o; } const o = add('mover', 0, 0); o.scale.set(m.w, 1.4, 1.7); return o; }), crumbles: w.crumbles.map(c => { const o = add('crumble', c.x + c.w / 2, c.top); o.scale.set(c.w, 1.3, 1.9); return o; }),
      springs: w.springs.map(s => add('spring', s.x, s.y)), enemies: w.enemies.map(e => add(e.type, e.x, e.y)), notes: this.pool('note', w.notes), stars: w.stars.map(s => add('star', s.x, s.y)), embers: w.embers.map(e => { const o = add('ember', e.x, e.y); o.add(this.clone('ember_ring')); o.children[0].rotation.x = Math.PI / 2; return o; }),
      walls: w.walls.map(b => { const o = add('wall', b.x + .6, b.bot); o.scale.set(1.15, (b.top - b.bot) / 1.35, 1.5); return o; }), checks: w.checks.map(k => { const nube = L.ride && k.x < L.ride.path.at(-1)[0], o = add('lantern', k.x - .5, k.y, nube ? -3.1 : -.55, nube ? 1.25 : 1); if (nube) add('cuscino_nube', k.x - .5, k.y + .12, -3.1, 1.5); return o; }), vines: w.vines.map(v => { const o = add('liana', v.x, v.y), f = add('liana_fiore', 0, 0); o.scale.y = v.len; add('foglione', v.x, v.y + .25, -.1, .62).rotation.x = Math.PI; return [o, f]; }), bells: w.bells.map(b => { const o = add('campanula', b.x, b.y, -.35, 1.05); o.userData.l = o.children.find(c => c.name === 'campanula_luce'); return o; }), bridges: w.bridges.map(b => { const c = [add('ponte', b.x + b.w / 2, b.top), add('ponte_no', b.x + b.w / 2, b.top)]; for (const o of c) o.scale.set(b.w, 1.5, 2.2); return c; }), blinks: w.blinks.map(b => { const n = b.group ? 'tac' : 'tic', c = [add(n, b.x + b.w / 2, b.top), add(n + '_no', b.x + b.w / 2, b.top)]; for (const o of c) o.scale.set(b.w, 1.5, 2.4); return c; }), jets: w.jets.map(j => { add('getto', j.x, j.y, 0, 1.15); return add('getto_fuoco', j.x, j.y + .1); }),
      cannons: w.cannons.map(c => { const o = add('soffione', c.x, c.y), g = Math.atan2(c.dy, c.dx) - Math.PI / 2; o.userData.a = g; o.rotation.z = g; return o; }), goal: w.goal ? add('carillon', w.goal.x + .6, w.goal.y, -.9, .95) : null,
    };
    const lp = (x, y, z, r, c, i, on = true) => { const l = {  x, y, z, r, c: C(c), i, s: x, on }; this.lamps.push(l); return l; }, La = this.luci = {
      checks: w.checks.map(k => lp(k.x - .2, k.y + 1.6, .6, 6, '#ffb04a', 2.4, false)), stars: w.stars.map(s => lp(s.x, s.y, 1, 4.4, '#7af0ff', 1.7)), embers: w.embers.map(e => lp(e.x, e.y, .9, 3.6, '#ff7a2a', 1.6)), jets: w.jets.map(j => lp(j.x, j.y + j.h * .4, 1, 5.6, '#ff8a2a', 2.6, false)), bells: w.bells.map(b => lp(b.x, b.y, 1, 6.5, '#ffe08a', 2.6, false)), bridges: w.bridges.map(b => lp(b.x + b.w / 2, b.top + .3, 1.2, 4.6, '#4affea', 1.5, false)), vines: w.vines.map(v => lp(v.x, v.y - v.len, .9, 3.2, '#ffc85a', 1.2)) };
    if (w.goal) lp(w.goal.x + .4, w.goal.y + 2, 1.2, 7, '#ffdc8a', 1.9);
    for (const t of w.thorns) for (let q = t.x + .45; q < t.r - .2; q += .7) add('thorn', q, t.y, (r() - .5) * .5, .95);
    for (const [cx, cy, R, , period] of L.r || []) { const t = new THREE.Mesh(new THREE.TorusGeometry(R, .05, 6, 72), new THREE.MeshBasicMaterial({ color: '#fff0c0', transparent: true, opacity: .4 })); t.position.set(cx, cy - .1, -.3); t.userData.own = 1; G.add(t); this.spin.push([add('mozzo', cx, cy - .1, -.3, 1.3), 6.283 / period]); this.spin.push([add('gear', cx, cy - .1, -1.1, 1.5), 6.283 / period]); }
    const pool = (x, w, y, h, a, b, foam, op, back) => { for (const [k, W, H, rx, py, pz] of [[1, w, back, -Math.PI / 2, y - .02, 1.75 - back / 2], [0, w, h + .3, 0, y - h / 2 + .15, 1.75]]) { const m = seaMat(k, a, b, foam, op), p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); m.uniforms.k.value.set(W, H); p.position.set(x + w / 2, py, pz); p.rotation.x = rx; p.userData.own = 1; p.renderOrder = 2 - k; G.add(p); } };
    for (const [x, wd, y, h] of L.q || []) { const m = seaMat(0, '#38b4d4', '#0b2f78', '#a8f0f0', 1), p = new THREE.Mesh(new THREE.PlaneGeometry(wd + 5, h + 9.3), m); m.uniforms.k.value.set(wd, h + 9.3); m.depthWrite = true; p.position.set(x + wd / 2, y - (h + 9) / 2 + .15, -5.2); p.userData.own = 1; p.renderOrder = 0; G.add(p); }
    for (const [x, wd, y, h] of L.q || []) pool(x - .3, wd + .6, y, h + 1, '#2ab8d8', '#0a3f8a', '#dcfff6', .34, 7);
    if (L.lava) pool(-60, x1 + 130, L.lava, 14, '#ff6a14', '#a01808', '#ffe27a', .93, 60);
    if (L.tall) { const q = rng(41); for (let i = 0, y = 4; y < 122; i++, y += 7) { const big = i % 3 === 1, s = big ? 3 + q() * 1.4 : 1.6 + q() * 2, side = i % 2 ? 6 + q() * 7 : 20 + q() * 8, o = add(big ? 'quadrante' : 'gear', side, y, big ? -11 : -7.5 - q() * 3, s); if (!big) this.spin.push([o, (q() - .5) * 1.6]); } }
    if (th === 'moon' || th === 'night') { const o = this.farm = add(th === 'moon' ? 'balena' : 'moonlamp', 0, 0, -75, th === 'moon' ? 1 : 9); o.traverse(k => { k.castShadow = false; }); o.userData.y = base + (th === 'moon' ? 14 : 24); if (th === 'moon') o.rotation.y = .5; } else this.farm = null;
    if (L.chase) { this.gloom = new THREE.Group(); for (const z of [1.6, -3.2, -7]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(48, 60), gloomMat()); p.position.set(-20 + z * .12, 0, z); p.userData.own = 1; p.renderOrder = 3; this.gloom.add(p); } const m = this.clone('notte'); m.position.set(-3.4, -3.4, -1.4); m.scale.setScalar(.72); m.rotation.y = 1.0; this.gloom.add(m); this.night = this.parts(m, 'notte_'); G.add(this.gloom); }
    for (const v of w.winds) { const m = windMat(), W = v.r - v.x + .8, H = v.top - v.y + 2; m.uniforms.k.value.set(W, H); for (const z of [-.7, .5]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); p.position.set((v.x + v.r) / 2, (v.y + v.top) / 2, z); p.userData.own = 1; G.add(p); } }
    if (L.boss) { const G = this.world, sh = n => Array.from({ length: n }, () => { const o = new THREE.Group(); G.add(o); return o; }), mk = (n, k, s = 1) => sh(k).map(o => { const c = this.clone(n); c.scale.setScalar(s); o.add(c); o.visible = false; return o; }), pl = (n, W, H, m) => sh(n).map(o => { const p = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m()); p.userData.own = 1; p.renderOrder = 4; o.add(p); o.visible = false; return o; });
      this.hz = { gears: mk('gear', 8, .92), rings: pl(6, 36, 36, () => ringMat(L.boss === 'mezzanotte' ? '#a88aff' : L.boss === 'eco' ? '#5affea' : '#ffb04a')), cols: pl(12, 2.3, 13, () => { const m = hazMat('#9a6aff', 1); m.uniforms.asp.value = 13; return m; }), lances: pl(4, 1.9, 34, () => { const m = hazMat('#8ae8ff'); m.uniforms.asp.value = 34; return m; }), bell: mk('campana', 5, 1.5), lamp: mk('lume', 6, 1.15), hand: mk('lancetta', 2) }; }
    if (L.boss === 'eco') { const b = this.boss = this.clone('eco'); b.position.set(0, -1.6, -8.6); G.add(b); b.traverse(o => { o.castShadow = false; }); this.bn = this.parts(b, 'eco_'); this.brest = {}; for (const k in this.bn) this.brest[k] = this.bn[k].position.clone();
      for (const [n, x, y, z, s] of [['stalagmite_a', -11.6, 0, -3, 1.2], ['stalagmite_a', 11.8, 0, -3, 1.3], ['fungo_lume', -9.2, 0, -3.2, 1.3], ['fungo_lume', 9.4, 0, -3.4, 1.2], ['crystal', -12.8, 0, -1.4, .9], ['crystal', 12.8, 0, -1.4, .9], ['conchiglia', -7.6, 0, -3.8, 1.3], ['stellamare', 7.8, 0, -3.4, 1.4]]) add(n, x, y, z, s);
      this.bp = { notes: this.mkPool('note', 9, 1.7), pillows: this.orbs(14, '#2ad0ff'), echi: [0, 1].map(() => { const o = this.clone('hero'); o.traverse(c => { if (c.isMesh) { if (!/eyes/.test(c.name)) c.material = this.mats.eco; c.castShadow = false; } }); o.visible = false; G.add(o); return o; }) }; }
    else if (L.boss && L.boss !== true) { const sv = L.boss === 'sveglia', b = this.boss = this.clone(sv ? 'sveglia' : 'notte'); b.position.set(0, sv ? -1.1 : -2.4, sv ? -7.5 : -9); b.scale.setScalar(sv ? 1.45 : 1.12); G.add(b); b.traverse(o => { o.castShadow = false; }); this.bn = this.parts(b, sv ? 'sveglia_' : 'notte_'); this.brest = {}; for (const k in this.bn) this.brest[k] = this.bn[k].position.clone();
      for (const [n, x, y, z, s] of sv ? [['pendola', -11.4, 0, -2.6, 1.1], ['pendola', 11.4, 0, -2.6, 1.1], ['clessidra', -9.2, 0, -3.2, 1], ['clessidra', 9.2, 0, -3.2, 1], ['quadrante', -13, 11, -15, 3.4], ['gear', 13, 10, -14, 3], ['gear', 9.6, 13, -15, 2]] : [['albero_notte', -11.4, 0, -3, 1.2], ['albero_notte', 11.6, 0, -3, 1.3], ['crystal', -9, 0, -3.4, 1], ['crystal', 9.4, 0, -3.6, 1.1], ['lampione', -12.6, 0, -1.6, 1], ['lampione', 12.6, 0, -1.6, 1]]) { const o = add(n, x, y, z, s); if (n === 'gear') this.spin.push([o, x > 10 ? .4 : -.6]); }
      this.bp = { notes: this.mkPool('note', 9, 1.7), waves: [], pillows: [], bubbles: this.orbs(14, sv ? '#ffb04a' : '#5a3aff', null) }; }
    if (L.boss === true) { const b = this.boss = this.clone('re'); b.position.set(0, -2.2, -9); G.add(b); this.bn = {}; b.traverse(o => { if (o.name) this.bn[o.name.replace('re_', '')] = o; o.castShadow = false; }); this.bn.handL.castShadow = this.bn.handR.castShadow = true; this.brest = {}; for (const k in this.bn) this.brest[k] = this.bn[k].position.clone();
      for (const [n, x, y, z, s] of [['tower', -13, -1, -12, 1.5], ['tower', 13, -1, -12, 1.5], ['moonlamp', -9.5, 10, -13, 1.6], ['pillows', -11, 0, -2.8, 1.1], ['pillows', 11, 0, -2.8, 1.2], ['gear', 9.8, 9, -13, 1.6]]) add(n, x, y, z, s);
      const sh = n => Array.from({ length: n }, () => { const o = new THREE.Group(); G.add(o); return o; }); const mk = (n, k, s = 1) => sh(k).map(o => { const c = this.clone(n); c.scale.setScalar(s); o.add(c); o.visible = false; return o; });
      this.bp = { waves: mk('bubble_z', 10, 1), pillows: mk('pillow', 14), notes: mk('note', 9, 1.7), bubbles: sh(14).map(o => { const s = new THREE.Mesh(new THREE.SphereGeometry(.62, 24, 16), paint({ vc: 0, color: '#b8a0ff', transparent: true, opacity: .28, gloss: 1, emi: .25, soft: 1 })); s.userData.own = 1; o.add(s, this.clone('bubble_z')); o.visible = false; return o; }) }; }
    G.add(this.hero.root, this.hero.scarf.obj); this.hero.root.scale.setScalar(1); this.hero.cheer = 0; this.hero.scarf.reset(w.p.x, w.p.y + .5, 0); if (!this.shade) { this.shade = this.clone('hero'); this.shade.traverse(o => { if (o.isMesh) { o.material = this.mats.ghost; o.castShadow = o.receiveShadow = false; } }); } this.shade.visible = false; G.add(this.shade); this.w = w; this.L = L;
    this.camP._v = null; this.camP.set(w.p.x + 2, w.p.y + 2, 13); this.look = 2; this.cy = w.p.y; this.zoom = .6; this.sleepK = 0; this.shadowBox(L.boss ? 17 : 14.5); this.resa.kd = 1; this.fov = [L.boss ? 40 : 28, L.boss ? 110 : 80]; this.warm();
  }
  // quinte proprie dei mondi nuovi: radici giganti e stalattiti che scendono dall'alto
  fondale(th, x1, base, L, r) {
    const it = [], via = L.ride?.path, lin = x => { const g = L.g; let a = g[0], b = g[g.length - 1]; for (const q of g) { if (q[0] <= x) a = q; if (q[0] > x) { b = q; break; } } const f = b === a ? 0 : clamp((x - a[0] - a[1]) / Math.max(1, b[0] - a[0] - a[1]), 0, 1); return Math.max(-2, lerp(a[2], b[2], f)); };
    if (th === 'roots') for (let x = -14; x < x1 + 10; x += 9 + r() * 7) { const s = 2.6 + r() * 2.4, y = lin(x); it.push({ n: r() < .5 ? 'radice_a' : 'radice_b', x, y: y - 9 - r() * 4, z: -19 - r() * 16, s: s * 1.35, r: (r() - .5) * .8, far: 1 }); if (r() < .75) it.push({ n: 'radice_a', x: x + 4, y: y + 21 + r() * 4, z: -17 - r() * 14, s: s * 1.2, rx: Math.PI, r: r() - .5, far: 1 }); }
    if (th === 'cave') for (let x = -16; x < x1 + 14; x += 3.4 + r() * 3.4) { const y = lin(x), z = -7 - r() * 13; it.push({ n: r() < .6 ? 'stalagmite_a' : 'stalagmite_b', x, y: y + 15.5 + r() * 5, z, s: 2 + r() * 2.8, rx: Math.PI, r: r() * 6, far: 1 }); if (r() < .7) it.push({ n: 'stalagmite_a', x: x + 2, y: y - 7 - r() * 3, z: z - 2, s: 2.4 + r() * 2.4, r: r() * 6, far: 1 }); }
    if (via) for (let i = 0; i < 26; i++) { const p = via[Math.floor(r() * via.length)]; it.push({ n: 'mongolfiera', x: p[0] + (r() - .5) * 30, y: p[1] - 6 + r() * 14, z: -13 - r() * 34, s: .8 + r() * 1.3, r: r() * 6, far: 1 }); }
    if (it.length) this.scatter(it);
  }
  shadowBox(k) { const c = this.sun.shadow.camera; this.sk = k; c.left = c.bottom = -k; c.right = c.top = k; c.near = 1; c.far = 80; c.updateProjectionMatrix(); }
  // disegna una volta tutto, anche ciò che è nascosto: shader e geometrie sono pronti prima di giocare
  warm() {
    const hid = [], cul = []; this.scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } if (o.frustumCulled) { cul.push(o); o.frustumCulled = false; } }); this.cam.position.copy(this.camP); this.sunAt(this.camP.x, this.camP.y);
    const g = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }); this.r.setRenderTarget(g); this.r.autoClear = true; this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); g.dispose(); for (const o of hid) o.visible = false; for (const o of cul) o.frustumCulled = true;
  }
  // le luci locali più vicine, con dissolvenza ai bordi così nessuna si accende di scatto
  lights(x, y, fi) {
    const k = this.lampK, A = this._la || (this._la = []); A.length = 0; for (const l of this.lamps) { const d = Math.hypot(l.x - x, (l.y - y) * 1.3); l.k = damp(l.k ?? 0, l.on === false ? 0 : 1, 9, this.dt); if (l.k < .01) continue; if (d < 19) A.push([d, l]); } A.sort((a, b) => a[0] - b[0]); const cut = A[NL - 1]?.[0] ?? 19;
    U.lp.value[0].set(x, y + 1.1, 1.0, 5.6); U.lc.value[0].setFromColor(this.fcol).multiplyScalar(fi);
    for (let i = 1; i < NL; i++) { const q = A[i - 1], c = U.lc.value[i]; if (!q) { c.set(0, 0, 0); continue; } const l = q[1], f = clamp((cut - q[0]) / 3, 0, 1) * k * l.k * l.i * (1 + .08 * Math.sin(this.t * 7 + (l.s || 0))); U.lp.value[i].set(l.x, l.y, l.z, l.r); c.set(l.c.r * f, l.c.g * f, l.c.b * f); }
  }
  parts(o, pre) { const r = {}; o.traverse(c => { if (c.name) r[c.name.replace(pre, '')] = c; }); return r; }
  mkPool(n, k, s = 1) { return Array.from({ length: k }, () => { const o = new THREE.Group(), c = this.clone(n); c.scale.setScalar(s); o.add(c); o.visible = false; this.world.add(o); return o; }); }
  orbs(k, c) { return Array.from({ length: k }, () => { const o = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(.6, 24, 16), paint({ vc: 0, color: C(c).multiplyScalar(.45), gloss: .95, emi: .9 })); s.userData.own = 1; o.add(s, this.clone('ember_ring')); o.children[1].scale.setScalar(1.7); o.visible = false; this.world.add(o); return o; }); }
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
      case 'walljump': h.squash(5); f.burst(x, y, .2, 9, { kind: 3, add: 0, c: '#ffffff', s0: .3, l: .4, drag: 4, fade: .01, a: .8 }, 4); f.add(x, y, .1, { kind: 2, c: '#ffd84a', s0: .3, s1: 2, l: .28, k: 1.4, fade: .01 }); break;
      case 'splash': f.burst(x, y, .4, 22, { c: '#d8fff8', add: .4, s0: .3, l: .7, g: 15, fade: .01 }, 6, 5); f.add(x, y, .5, { kind: 2, c: '#e8fffa', s0: .4, s1: 3.4, l: .5, fade: .01 }); break;
      case 'swim': h.squash(3); for (let i = 0; i < 6; i++) f.add(x + (Math.random() - .5) * .6, y, .3, { kind: 2, c: '#d8fff8', s0: .12, s1: .3, l: .9, vy: 1 + Math.random() * 2, wob: 1 }); break;
      case 'liana': h.squash(-3); f.burst(x, y, .3, 14, { kind: 4, add: 0, c: '#b8ec5a', s0: .22, l: .9, g: 4, vr: 3, drag: 2, fade: .1 }, 4, 1); f.add(x, y, .2, { kind: 2, c: '#ffe08a', s0: .4, s1: 2.6, l: .35, k: 1.4, fade: .01 }); break;
      case 'lascia': h.squash(5); h.flip = 1; f.burst(x, y, .2, 10, { kind: 1, c: '#ffd84a', s0: .35, l: .5, k: 1.8, drag: 2, fade: .01 }, 5); break;
      case 'lume': for (let i = 0; i < 3; i++) f.add(x, y, .4, { kind: 2, c: i ? '#7afff0' : '#ffe28a', s0: .4, s1: 4 + i * 3, l: .5 + i * .25, k: 1.5, fade: .01 }); f.burst(x, y, .3, 22, { kind: 1, c: '#a8fff0', s0: .45, l: .9, k: 1.9, drag: 2, g: -1, fade: .01 }, 6); break;
      case 'eco1': f.burst(x, y, .3, 14, { kind: 1, c: '#ffd84a', s0: .45, l: .6, k: 1.9, drag: 3, fade: .01 }, 5); f.add(x, y, .3, { kind: 2, c: '#5affea', s0: .5, s1: 4, l: .6, k: 1.5, fade: .01 }); break;
      case 'eco2': f.burst(x, y, .3, 26, { kind: 1, c: '#8afff0', s0: .55, l: .9, k: 2, drag: 2, fade: .01 }, 8); for (let i = 0; i < 2; i++) f.add(x, y, .3, { kind: 2, c: '#ffe8a0', s0: .4, s1: 4 + i * 2, l: .45 + i * .2, k: 1.5, fade: .01 }); break;
      case 'load': f.burst(x, y, .4, 12, { kind: 1, c: '#fff0a0', s0: .35, l: .4, k: 1.6, fade: .01 }, 4); break;
      case 'shoot': h.squash(9); this.shake = Math.max(this.shake, .4); this.dashK = 1; for (let i = 0; i < 26; i++) { const q = 3 + Math.random() * 10; f.add(x + e.dx * .7, y + e.dy * .7, .2, { kind: i % 2 ? 1 : 3, add: i % 2, c: i % 2 ? '#ffd84a' : '#fff0f6', s0: .5, l: .6, vx: e.dx * q + (Math.random() - .5) * 5, vy: e.dy * q + (Math.random() - .5) * 5, drag: 3, k: i % 2 ? 1.8 : 1, fade: .01 }); } break;
      case 'bell': this.shake = Math.max(this.shake, .5); for (let i = 0; i < 3; i++) f.add(x, y, .4, { kind: 2, c: '#ffd84a', s0: .6, s1: 5 + i * 2, l: .45 + i * .2, k: 1.5, fade: .01 }); f.burst(x, y, .3, 22, { kind: 1, c: '#fff0a0', s0: .5, l: .7, k: 1.9, drag: 2, fade: .01 }, 9); break;
      case 'lamp': f.burst(x, y, .3, 24, { kind: 1, c: '#ffd070', s0: .5, l: .9, k: 1.9, drag: 2, g: -1, fade: .01 }, 5); f.add(x, y, .3, { kind: 2, c: '#ffe28a', s0: .5, s1: 5, l: .5, k: 1.4, fade: .01 }); break;
      case 'unlit': f.burst(x, y, .3, 9, { kind: 3, add: 0, c: '#8a80c0', s0: .4, l: .6, fade: .01, drag: 3 }, 2); break;
      case 'spike': this.shake = Math.max(this.shake, .38); f.burst(x, .3, .4, 12, { c: '#a88aff', s0: .4, l: .5, k: 1.8, fade: .01, g: 8 }, 7, 5); break;
      case 'lance': this.shake = Math.max(this.shake, .3); break; case 'ring': f.add(x, y, .5, { kind: 1, c: '#ffe0a0', s0: 2.4, l: .4, k: 1.6, fade: .01 }); break;
      case 'pop': f.burst(x, y, .2, 16, { kind: 1, c: '#c8b0ff', s0: .5, l: .5, k: 1.7, fade: .01 }, 6); break;
      case 'puff': puff(8, '#ffd8ec', 5); break;
      case 'verse': this.flash('#fff0b0', .55); for (let i = 0; i < 80; i++) f.add((Math.random() - .5) * 20, Math.random() * 9, -2, { kind: 1, c: i % 2 ? '#ffe28a' : '#ffc0f0', s0: .6, l: 2 + Math.random(), vy: 2 + Math.random() * 3, k: 1.8, wob: 2 }); break;
      case 'asleep': h.cheer = 5; this.flash('#ffffff', .6); break;
    }
  }
  flash(c, a) { const k = C(c).convertLinearToSRGB(); this.grade.uniforms.flash.value.set(k.r, k.g, k.b, a); }

  // a: 0..1 interpolazione tra il passo precedente e quello attuale
  frame(w, prev, a, dt, ghost) {
    this.t += dt; this.dt = dt; const t = this.t, p = w.p, O = this.o, h = this.hero, x = lerp(prev.x, p.x, a), y = lerp(prev.y, p.y, a), f = this.fx, near = q => Math.abs(q - x) < 26 * this.wide;
    U.time.value = t;
    h.root.visible = h.scarf.obj.visible = p.dead === 0 && !p.can; if (p.inv > 0 && !p.dead && w.tick % 8 < 3) h.root.visible = h.scarf.obj.visible = false;
    h.tick({ x, y, vx: p.vx, vy: p.vy, ground: p.ground, dash: p.dash > 0 || p.fly > 0, glide: p.glide || !!p.vine, slide: p.slide, water: p.water && !p.ground, face: p.face, low: p.hp === 1 }, dt, t);
    const [c1, c2, c3] = this.fc; if (p.dash > 0 || p.fly > 0) for (let i = 0; i < 3; i++) f.add(x - p.face * Math.random() * .5, y + .2 + Math.random() * .6, 0, { c: i ? c1 : c2, s0: .55, l: .4, k: 1.7, vx: -p.face * 2, fade: .01 });
    if (!p.dead && !p.can && Math.random() < dt * 26) f.add(x + (Math.random() - .5) * .2 - p.face * .1, y + 1.2, -.05, { c: c3, s0: .13, l: .7, vy: 1.4, vx: -p.vx * .1, wob: 1, k: 2, fade: .05 });
    if (p.glide && Math.random() < dt * 30) f.add(x + (Math.random() - .5) * .9, y + 1.4, .1, { kind: 1, c: '#ffe8a0', s0: .25, l: .5, vy: p.wind ? 6 : 1, k: 1.4 });
    this.lights(x, y, (.35 + .75 * this.lampK) * (1 + Math.sin(t * 9) * .05 + Math.sin(t * 5.3) * .04) * (p.dead || p.can ? 0 : 1)); U.foot.value.set(x, y, 0, p.dead || p.can ? 0 : 1);
    if (p.slide && Math.random() < dt * 40) f.add(x + p.wall * .3, y + .2, .2, { kind: 3, add: 0, c: '#ffffff', s0: .2, s1: .05, l: .35, vy: 1.4, vx: -p.wall, a: .7, fade: .01 });
    if (p.water && Math.random() < dt * 9) f.add(x, y + 1, .3, { kind: 2, c: '#d8fff8', s0: .1, s1: .22, l: 1.4, vy: 2, wob: 1.4 });
    { const g = ghost, o = this.shade; o.visible = !!g && Math.hypot(g[0] - x, g[1] - y) > .7; if (o.visible) { o.position.set(g[0], g[1] + Math.abs(Math.sin(t * 12)) * .06, -.35); o.rotation.y = damp(o.rotation.y, g[2] * 1.15, 14, dt); } }
    for (const [o, v] of this.spin) o.rotation.z -= v * dt;
    w.blinks.forEach((b, i) => { const [a1, a2] = O.blinks[i], k = (t0(w) / 3.2 + b.group * .5) % 1, end = b.on && k > .43 ? Math.sin(t * 55) * .05 : 0; a1.visible = b.on; a2.visible = !b.on; a1.position.x = b.x + b.w / 2 + end; });
    w.jets.forEach((j, i) => { const o = O.jets[i], k = (t0(w) / j.period + j.phase) % 1, on = k > .62, wr = k > .45 && !on, h = on ? j.h * Math.min(1, (k - .62) * 14) * (.95 + Math.sin(t * 40 + i) * .05) : wr ? .28 + Math.sin(t * 50) * .1 : .001; this.luci.jets[i].on = on; o.visible = near(j.x); o.scale.set(on ? 1.25 : .7, h, on ? 1.25 : .7); if (o.visible && on && Math.random() < dt * 22) f.add(j.x + (Math.random() - .5) * .5, j.y + j.h * Math.random(), .3, { c: '#ffb04a', s0: .3, l: .5, vy: 4, k: 1.8, fade: .01 }); });
    w.cannons.forEach((c, i) => { const o = O.cannons[i], me = p.can === c, k = me ? 1 - p.canT / 24 : 0, s = me ? 1 + Math.sin(k * 24) * .1 * (1 - k) : c.t > 28 && c.t < 60 ? 1.18 : 1 + Math.sin(t * 3 + i) * .02; o.scale.set(1.05 * (2 - s), 1.05 * s, 1.05 * (2 - s)); o.rotation.z = o.userData.a + (me ? Math.sin(t * 50) * .03 : Math.sin(t * 1.7 + i) * .04); });
    if (this.gloom) { const X = w.front; this.gloom.position.set(X, this.cy + 2, 0); const n = this.night; n.halo.rotation.z = t * .3; n.head.rotation.z = Math.sin(t * 1.3) * .05; for (const [k, s] of [['handL', -1], ['handR', 1]]) n[k].position.set(s * 3.4 + 1.6, 3.6 + Math.sin(t * 3 + s) * .5, 3.6); for (const k of ['lidL', 'lidR']) { n[k].scale.y = .4; n[k].position.y = 1.71; } if (Math.random() < dt * 30) f.add(X - 1 + Math.random() * 1.5, y - 5 + Math.random() * 13, 1.8, { c: '#8a5aff', s0: .5, l: .8, vx: 4, k: 1.6, wob: 2 }); if (x - X < 8) this.shake = Math.max(this.shake, .16); }
    if (this.farm) { const o = this.farm; o.position.set(this.camP.x + (this.themeName === 'moon' ? 22 : 26), o.userData.y + (this.camP.y - o.userData.y) * .75 + 6 + Math.sin(t * .4) * 1.5, -75); }
    // oggetti
    w.movers.forEach((m, i) => { const o = O.movers[i], X = lerp(m.px, m.x, a) + m.w / 2, Y = lerp(m.py, m.top, a); o.position.set(X, Y, 0); if (!m.via) return;
      const g = this.bal, vy = clamp((m.top - m.py) * 60, -4, 4), go = m.x !== m.px, S = Math.sin, k = go ? 5 : 2.2; o.rotation.z = damp(o.rotation.z, vy * .022, 3, dt); g.tail.rotation.z = S(t * k) * .3; g.finL.rotation.x = S(t * k * .8) * .35; g.finR.rotation.x = -S(t * k * .8) * .35; const sq = p.ride === m ? 1 : 0; this.balK = damp(this.balK || 0, sq, 8, dt); o.scale.set(1 + this.balK * .02, 1 - this.balK * .03, 1 + this.balK * .02); this.balL.x = X + .6; this.balL.y = Y - .4;
      if (go && Math.random() < dt * 22) f.add(X - 3.6, Y - .8 + (Math.random() - .5), Math.random() - .5, { kind: Math.random() < .5 ? 1 : 2, c: '#c8f8ff', s0: .2, s1: .5, l: 1.2, vx: -2, wob: 1, k: 1.4 }); if (go && S(t * 1.1) > .985) f.burst(X - .6, Y + .3, -.6, 3, { c: '#e8ffff', add: .4, s0: .22, l: .9, g: 7, fade: .01 }, 2, 7); });
    w.vines.forEach((v, i) => { const [o, c] = O.vines[i], [X, Y, , , q] = vineAt(v, w.time); if (!(o.visible = c.visible = near(v.x))) return; o.rotation.z = q; c.position.set(X, Y, 0); c.rotation.z = q; const me = p.vine && w.vines.indexOf(p.vine) === i; c.scale.setScalar(damp(c.scale.x, me ? 1.25 : 1.05 + Math.sin(t * 4 + i) * .06, 12, dt)); const l = this.luci.vines[i]; l.x = X; l.y = Y; if (Math.random() < dt * 6) f.add(X, Y, .2, { kind: 1, c: '#ffe07a', s0: .22, l: .7, k: 1.6 }); });
    w.bells.forEach((b, i) => { const o = O.bells[i], on = b.t > 0, fine = on && b.t < 100; this.luci.bells[i].on = on; o.userData.l.scale.setScalar(damp(o.userData.l.scale.x, on ? 1.5 : .55, 9, dt)); o.rotation.z = Math.sin(t * (on ? 11 : 1.6) + i) * (on ? .05 + .22 * Math.max(0, 1 - (b.T - b.t) / 50) : .05); if (near(b.x) && Math.random() < dt * (on ? 12 : 3)) f.add(b.x + (Math.random() - .5) * .5, b.y - .3, .1, { kind: 1, c: fine ? '#ff9a7a' : on ? '#fff0a0' : '#8ad8ff', s0: .28, l: 1, vy: -.6, k: 1.7, wob: .8 }); });
    w.bridges.forEach((b, i) => { const [a1, a2] = O.bridges[i], left = b.k, lamp = this.luci.bridges[i]; b.v = damp(b.v || 0, b.on ? 1 : 0, 16, dt); a1.visible = b.v > .03; a2.visible = !b.on; lamp.on = b.on; a1.scale.x = b.w * b.v; const fin = b.on && left < 90 ? .5 + .5 * Math.sin(t * 26) : 1; a1.scale.y = 1.5 * (.5 + .5 * fin); a1.position.x = b.x + b.w / 2 + (b.on && left < 60 ? Math.sin(t * 60) * .04 : 0); if (b.on && near(b.x) && Math.random() < dt * 7) f.add(b.x + Math.random() * b.w, b.top, (Math.random() - .5) * 1.6, { kind: 1, c: '#a8fff0', s0: .22, l: 1, vy: .9, k: 1.6 }); });
    w.crumbles.forEach((c, i) => { const o = O.crumbles[i]; o.visible = !c.gone; const j = c.t ? .05 : 0; o.position.x = c.x + c.w / 2 + Math.sin(t * 70) * j; o.position.y = c.top - (c.t ? c.t * .004 : 0); });
    w.springs.forEach((s, i) => { const k = s.t / 24, q = k ? Math.sin(k * 14) * k * .45 : Math.sin(t * 3 + i) * .02; O.springs[i].scale.set(1 - q * .5, 1 + q, 1 - q * .5); });
    w.enemies.forEach((e, i) => { const o = O.enemies[i]; o.visible = e.alive && near(e.x); if (!o.visible) return; o.position.set(e.x, e.y, 0); o.rotation.y = damp(o.rotation.y, e.dir * .75, 8, dt); const k = t * 6 + i;
      if (e.type === 'falena') { const l = o.children.find(c => c.name === 'falena_wingL'), rr = o.children.find(c => c.name === 'falena_wingR'); l.rotation.y = Math.sin(t * 18) * .8; rr.rotation.y = -l.rotation.y; o.position.y -= .1; }
      else if (e.type === 'medusa') { const b = Math.sin(t * 3 + e.ph); o.scale.set(1.1 - b * .07, 1.1 + b * .1, 1.1 - b * .07); const q = o.children.find(c => c.name === 'medusa_tent'); q.scale.y = 1 - b * .2; o.rotation.y = Math.sin(t + i) * .4; o.position.y -= .1; }
      else if (e.type === 'palla') { const b = Math.sin(t * 4 + e.ph); o.scale.setScalar(1.08 + b * .05); for (const c of o.children) if (c.name.startsWith('palla_fin')) c.rotation.z = Math.sin(t * 16) * .4; o.rotation.z = b * .08; o.position.y -= .1; }
      else if (e.type === 'ombra') { o.scale.set(1.15, 1.15 + Math.sin(t * 4 + i) * .06, 1.15); o.rotation.z = -e.dir * (e.hunt ? .22 : .05); if (Math.random() < dt * 9) f.add(e.x + (Math.random() - .5) * .6, e.y + .1, 0, { c: '#6a4aff', s0: .4, l: .7, vy: -.6, k: 1.3 }); }
      else if (e.type === 'saltino') { const d = e.y - e.y0, a = d > .02, b = a ? .12 : -Math.max(0, Math.sin(((t0(w) * .85 + e.ph) % 1 - .6) / .4 * 3.14)) * .22; o.scale.set(1.12 - b * .6, 1.12 + b, 1.12 - b * .6); o.rotation.z = 0; }
      else { const b = Math.abs(Math.sin(k)); o.scale.set(1 + b * .05, 1 - b * .09, 1 + b * .05); o.rotation.z = Math.sin(k) * .07; if (e.type === 'sonno' && Math.random() < dt * .8) f.add(e.x + .3, e.y + 1.3, .2, { kind: 2, c: '#d8c8ff', s0: .12, s1: .45, l: 1.4, vy: .9, wob: 1 }); } });
    const M = this._m || (this._m = new THREE.Matrix4()), E = this._e || (this._e = new THREE.Euler()), Q = this._q || (this._q = new THREE.Quaternion()), P = this._p || (this._p = new V3()), S = this._s || (this._s = new V3());
    { let j = 0; w.notes.forEach((n, i) => { if (n.got || !near(n.x)) return; const s = 1.12; O.notes.setMatrixAt(j++, M.compose(P.set(n.x, n.y + Math.sin(t * 2.6 + i * .5) * .1, 0), Q.setFromEuler(E.set(0, Math.sin(t * 2 + i * .35) * .9, 0)), S.setScalar(s))); }); O.notes.count = j; } O.notes.instanceMatrix.needsUpdate = true;
    w.stars.forEach((s, i) => { const o = O.stars[i]; o.visible = this.luci.stars[i].on = !s.got; o.rotation.y = Math.sin(t * 1.5) * .7; o.rotation.z = Math.sin(t * 2.1) * .15; o.position.y = s.y + Math.sin(t * 2) * .12; if (o.visible && near(s.x) && Math.random() < dt * 9) f.add(s.x + (Math.random() - .5) * 1.2, s.y + (Math.random() - .5) * 1.2, .2, { kind: 1, c: '#b0f8ff', s0: .28, l: .8, k: 1.8, vy: .5 }); });
    w.embers.forEach((e, i) => { const o = O.embers[i]; this.luci.embers[i].on = !e.t; o.rotation.y = t * 1.6; o.scale.setScalar(damp(o.scale.x, e.t ? .25 : 1.05 + Math.sin(t * 5) * .06, 12, dt)); });
    w.walls.forEach((b, i) => { O.walls[i].visible = b.alive; });
    w.checks.forEach((k, i) => { const fi = O.checks[i].children.find(c => c.name === 'lantern_fire'), s = damp(fi.scale.x, k.on ? 1.25 : .001, 6, dt); this.luci.checks[i].on = k.on; fi.scale.setScalar(s); if (k.on && near(k.x) && Math.random() < dt * 5) f.add(k.x, k.y + 1.7, -.4, { c: '#ffb04a', s0: .16, l: 1, vy: 1.1, wob: .8, k: 1.8 }); });
    if (O.goal) { const b = O.goal.children.find(c => c.name === 'carillon_bell'); b.rotation.z = Math.sin(t * (w.done ? 9 : 1.6)) * (w.done ? .5 : .07); if (near(w.goal.x) && Math.random() < dt * 14) f.add(w.goal.x + .6 + (Math.random() - .5) * 2.6, w.goal.y + 1 + Math.random() * 2.6, -.4, { kind: 1, c: '#ffe28a', s0: .3, l: 1, vy: .9, k: 1.6 }); }
    for (const v of w.winds) if (near(v.x) && Math.random() < dt * 16) f.add(v.x + Math.random() * (v.r - v.x), Math.max(v.y, y - 9) + Math.random() * 12, (Math.random() - .5), { kind: Math.random() < .3 ? 4 : 0, c: '#fff0d0', s0: .13, l: 1, vy: 11, wob: 1 });
    this.ambient(x, y, dt);
    if (this.boss) { if (w.boss.kind === 're') this.bossFrame(w, dt, t, x); else if (w.boss.kind === 'eco') this.bossFrame3(w, dt, t, x); else this.bossFrame2(w, dt, t, x); }
    // camera
    const B = !!w.boss; this.look = damp(this.look, p.face * 2.3 + p.vx * .13, 1.9, dt); if (p.ground || y < this.cy - 1 || y > this.cy + 3.4) this.cy = damp(this.cy, y, p.vy < -14 ? 9 : 3.6, dt);
    this.zoom = damp(this.zoom, w.done ? .62 : 1, w.done ? 2 : 1.5, dt); const z = (B ? 25.5 : 17) * this.zoom * (this.zoomTest || 1) * (B ? Math.max(1, 1.75 / this.cam.aspect) : Math.max(1, 1.3 / this.cam.aspect)), tx = B ? x * .16 * (w.done ? 2 : 1) : clamp(x + (w.done ? .6 : this.look + (w.L.chase ? 2 : 0)), w.L.cam?.[0] ?? -1e9, w.L.cam?.[1] ?? 1e9), ty = B ? 5.3 : Math.max(this.cy, w.L.tall ? 2 : w.L.kill + 6) + (w.done ? 1.3 : 2.1);
    molla(this.camP, 'x', tx, 12, dt); molla(this.camP, 'y', ty + z * .085, 10, dt); molla(this.camP, 'z', z, 5, dt); this.aim(dt, this.camP.x, this.camP.y - this.camP.z * .085, 0);
    this.sunAt(this.camP.x, B ? 3 : y);
    this.dashK = Math.max(0, (this.dashK || 0) - dt * 3.5); this.grade.uniforms.dash.value = this.dashK; this.render(dt);
  }
  sunAt(x, y) { const T = this.T, s = this.sk * 2 / this.sun.shadow.mapSize.x * 2; x = Math.round(x / s) * s; y = Math.round(y / s) * s; this.sun.position.set(x + T.sunP[0] * 1.6, y + T.sunP[1] * 1.6, T.sunP[2] * 1.6); this.sun.target.position.set(x, y, 0); }
  aim(dt, tx, ty, tz) { this.shake = Math.max(0, this.shake - dt * 1.9); const s = this.calm ? 0 : this.shake * this.shake * .55, n = k => Math.sin(this.t * k) * s; this.cam.position.set(this.camP.x + n(61), this.camP.y + n(73), this.camP.z); this.cam.up.set(n(41) * .06, 1, 0); this.cam.lookAt(tx + n(47) * .4, ty + n(53) * .4, tz); this.sky.position.copy(this.cam.position); }
  ambient(x, y, dt) {
    const f = this.fx, th = this.themeName, X = x + (Math.random() - .5) * 34, Y = y + (Math.random() - .4) * 16, Z = -6 + Math.random() * 10;
    if (th === 'meadow' && Math.random() < dt * 7) f.add(X, Y + 5, Z, { kind: 4, add: 0, c: Math.random() < .5 ? '#ffc4d8' : '#ffffff', s0: .17, s1: .15, l: 5, vx: 1.6, vy: -.9, vr: 2, wob: 1.2, fade: .8, a: .9 });
    if (th === 'forest' && Math.random() < dt * 17) f.add(X, Y, Z, { c: Math.random() < .6 ? '#b8ff7a' : '#7af0ff', s0: .2, s1: .16, l: 4, vy: .3, wob: 1.6, k: 2, fade: 1 });
    if ((th === 'castle' || th === 'boss') && Math.random() < dt * 7) f.add(X, Y + 5, Z, { kind: 4, add: 0, c: '#fff4fa', s0: .24, s1: .22, l: 6, vx: -.7, vy: -.8, vr: 1.2, wob: 1.6, fade: 1, a: .85 });
    if (th === 'candy' && Math.random() < dt * 8) f.add(X, Y + 5, Z, { kind: 3, add: 0, c: ['#ff9ac8', '#a0e8ff', '#fff2a0', '#ffffff'][Math.floor(Math.random() * 4)], s0: .13, s1: .12, l: 6, vy: -1, vx: .5, wob: 1, fade: .8 });
    if (th === 'sea' && Math.random() < dt * 9) f.add(X, Math.min(Y, -1), Z * .3, { kind: 2, c: '#d8fff8', s0: .1, s1: .3, l: 3, vy: 1.4, wob: .8, fade: .5, a: .8 });
    if (/clock/.test(th) && Math.random() < dt * 10) f.add(X, Y, Z, { kind: 1, c: '#ffd070', s0: .24, l: 3.5, vy: .5, k: 1.5, wob: .7, fade: 1 });
    if (th === 'ice' && Math.random() < dt * 26) f.add(X, Y + 6, Z, { kind: 3, add: 0, c: '#ffffff', s0: .14, s1: .12, l: 6, vx: -1.6, vy: -1.7, wob: 1.2, fade: .6, a: .9 });
    if (th === 'forge' && Math.random() < dt * 26) f.add(X, Y - 5, Z, { c: Math.random() < .6 ? '#ff7a2a' : '#ffc04a', s0: .17, s1: .05, l: 3.6, vy: 2.6, wob: 1.6, k: 2, fade: .4 });
    if (/night|void/.test(th) && Math.random() < dt * 12) f.add(X, Y, Z, { kind: Math.random() < .4 ? 1 : 0, c: Math.random() < .5 ? '#a8b8ff' : '#d0a0ff', s0: .22, l: 3.5, vx: -1.2, vy: .3, wob: .8, k: 1.6, fade: 1 });
    if (th === 'moon' && Math.random() < dt * 12) f.add(X, Y, Z, { kind: 1, c: Math.random() < .5 ? '#d0f0ff' : '#fff0c0', s0: .22, l: 4.5, vy: .35, wob: .5, k: 1.6, fade: 1.2 });
    if (th === 'roots' && Math.random() < dt * 16) f.add(X, Y, Z, Math.random() < .5 ? { kind: 4, add: 0, c: Math.random() < .5 ? '#c8ee5a' : '#ffb0c0', s0: .2, s1: .17, l: 5, vx: .8, vy: -.8, vr: 1.6, wob: 1.4, fade: .8, a: .9 } : { c: '#fff08a', s0: .2, s1: .12, l: 4, vy: .5, wob: 1.2, k: 1.7, fade: 1 });
    if (/cave|echo/.test(th) && Math.random() < dt * 14) f.add(X, Y, Z, { kind: Math.random() < .3 ? 1 : 0, c: Math.random() < .6 ? '#5affe0' : '#8a9aff', s0: .19, l: 4, vy: .35, wob: 1, k: 1.8, fade: 1 });
    if (th === 'dawn' && Math.random() < dt * 11) f.add(X, Y + 3, Z, Math.random() < .5 ? { kind: 4, add: 0, c: '#fff8f0', s0: .22, s1: .2, l: 6, vx: -2.4, vy: -.3, vr: 1.2, wob: 1.4, fade: 1, a: .85 } : { kind: 1, c: '#ffe0a0', s0: .22, l: 3, vx: -1.6, k: 1.5, fade: .8 });
    if (th === 'boss' && Math.random() < dt * 5) f.add(X, Y, -5, { kind: 1, c: '#d8a0ff', s0: .3, l: 2, vy: .4, k: 1.4, fade: .8 });
  }
  bossFrame3(w, dt, t, px) {
    const b = w.boss, n = this.bn, R = this.brest, S = Math.sin, F = this.fx, H = this.hz, canta = b.phase === 3 || b.asleep; this.sleepK = damp(this.sleepK, canta ? 1 : 0, 1.4, dt); const sk = this.sleepK, br = S(t * 1.7), verso = b.state === 'verse';
    // timida: quando non canta si ritira nella conca, quando la chiami si affaccia
    const via = canta ? 0 : verso ? .15 : .55; this.eR = damp(this.eR ?? .5, via, 2, dt); this.boss.position.set(S(t * .4) * .3, -1.6 - this.eR * 1.3 + br * .1, -8.6 - this.eR * .8); this.boss.scale.set(1 - br * .008, 1 + br * .014, 1); this.boss.rotation.z = S(t * .8) * .02 + (canta ? S(t * 2.2) * .035 : 0);
    const eye = S(t * .9) > .97, lid = eye ? 1.7 : canta ? .1 + br * .05 : verso ? 0 : .35; for (const k of ['lidL', 'lidR']) n[k].rotation.x = damp(n[k].rotation.x, lid - .9, 9, dt);
    for (const k of ['pupilL', 'pupilR']) { n[k].position.x = R[k].x + clamp(px * .03, -.24, .24); n[k].position.y = R[k].y + clamp((w.p.y - 4) * .03, -.2, .2); }
    n.mouth.scale.setScalar(damp(n.mouth.scale.x, canta ? 1 + S(t * 4.4) * .35 : b.state === 'rings' ? 1.3 : .6, 9, dt)); for (const [k, s] of [['antL', -1], ['antR', 1]]) n[k].rotation.z = S(t * 1.6 + s) * .08 + s * this.eR * .25;
    const sync = (arr, src, fn) => arr.forEach((o, i) => { const s = src[i]; o.visible = !!s; if (o.visible) fn(o, s, i); });
    sync(this.bp.echi, b.echi, (o, e) => { const k = Math.min(1, e.l / 24), mv = Math.abs(e.dx || 0) > .02; o.position.set(e.x, e.y + (mv ? Math.abs(S(t * 13)) * .06 : 0), 0); o.scale.setScalar(.2 + .8 * k); o.rotation.y = damp(o.rotation.y, (e.face || 1) * (mv ? 1.15 : .6), 14, dt); if (Math.random() < dt * 26) F.add(e.x + (Math.random() - .5) * .5, e.y + Math.random() * 1.1, -.1, { kind: canta ? 1 : 0, c: canta ? '#ffe28a' : '#f08aff', s0: .3, l: .7, k: 1.6, vy: .4 }); });
    sync(H.rings, b.rings, (o, g) => { o.position.set(g.x, g.y, .2); o.children[0].material.uniforms.r.value = g.r; });
    sync(H.lances, b.lances, (o, c) => { o.position.set(0, c.y, .3); o.rotation.z = c.d * Math.PI / 2; const u = o.children[0].material.uniforms; u.warn.value = c.l < 58 ? .35 + c.l / 70 : 0; u.k.value = c.l < 56 ? 0 : c.l < 78 ? 1 : Math.max(0, 1 - (c.l - 78) / 10); });
    sync(this.bp.pillows, b.pillows, (o, q) => { o.position.set(q.x, Math.min(q.y, 13.5), 0); o.children[1].rotation.set(t * 2, t * 3, 0); if (q.l < 60 && Math.random() < .5) F.add(q.x + (Math.random() - .5) * 1.4, .15, .4, { kind: 1, c: '#5affea', s0: .35, l: .3, vy: 2, k: 1.6, fade: .01 }); });
    sync(this.bp.notes, b.notes.map(o => o.got ? null : o), (o, s, i) => { const me = s.me; o.position.set(s.x + (me ? S(t * 30) * .04 : 0), s.y + S(t * 3 + i) * .14, 0); o.rotation.y = me ? t * 7 : S(t * 2 + i) * .8; o.scale.setScalar(damp(o.scale.x, me ? .72 : 1, 10, dt)); if (Math.random() < dt * (me ? 5 : 3)) F.add(s.x, s.y, .2, { kind: 2, c: me ? '#5affea' : '#ffe08a', s0: me ? 2.4 : .5, s1: me ? .3 : 2.2, l: .6, k: 1.5 }); if (Math.random() < dt * 7) F.add(s.x, s.y, .2, { kind: 1, c: me ? '#8afff0' : '#ffe890', s0: .5, l: .7, k: 1.8, vy: .6 }); });
    if (canta && Math.random() < dt * 9) F.add((Math.random() - .5) * 14, 1 + Math.random() * 9, -5, { kind: 1, c: Math.random() < .5 ? '#8afff0' : '#ffe28a', s0: .5, l: 2.4, vy: 1, k: 1.6, wob: 1 });
  }
  bossFrame2(w, dt, t, px) {
    const b = w.boss, n = this.bn, R = this.brest, S = Math.sin, F = this.fx, sv = b.kind === 'sveglia', H = this.hz; this.sleepK = damp(this.sleepK, b.asleep ? 1 : 0, 1.1, dt); const sk = this.sleepK, br = S(t * (b.asleep ? 1.1 : 2)), rest = b.state === 'verse';
    const sync = (arr, src, fn) => arr.forEach((o, i) => { const s = src[i]; o.visible = !!s; if (o.visible) fn(o, s, i); }), eye = S(t * .9) > .97;
    if (sv) {
      const mad = !b.asleep && !rest, j = mad ? S(t * 47) * .03 * (1 + b.phase) : 0; this.boss.position.set(j, -1.1 + Math.abs(S(t * (mad ? 7 : 2))) * (mad ? .12 : .05), -7.5); this.boss.rotation.z = S(t * (mad ? 3.5 : 1)) * .025 + sk * .1;
      n.hammer.rotation.z = b.asleep ? .5 * sk : S(t * (mad ? 34 : 4)) * (mad ? .42 : .15); for (const [k, s] of [['bellL', 1], ['bellR', -1]]) n[k].rotation.z = mad ? S(t * 34 + s) * .05 : 0; n.key.rotation.y = 0; n.key.rotation.z = t * (b.asleep ? .2 : 1.5);
      for (const k of ['lidL', 'lidR']) n[k].rotation.x = damp(n[k].rotation.x, b.asleep ? 1.62 : eye ? 1.5 : rest ? .7 : .1, 9, dt); for (const k of ['pupilL', 'pupilR']) { n[k].position.x = R[k].x + clamp(px * .03, -.28, .28); n[k].position.y = R[k].y + clamp((w.p.y - 5) * .03, -.22, .15); }
      const m = b.asleep ? .4 + br * .12 : rest ? .7 : 1.05 + S(t * 26) * .25; n.mouth.scale.set(1, damp(n.mouth.scale.y, m, 12, dt), 1);
    } else {
      this.boss.position.set(S(t * .5) * .5, -2.4 + S(t * .9) * .35 - sk * 1.2, -9); this.boss.rotation.z = S(t * .6) * .02; n.body.rotation.y = S(t * .5) * .08; n.halo.rotation.z = t * (b.asleep ? .05 : .22 + b.phase * .1); n.halo.scale.setScalar(1 + br * .02); n.head.rotation.z = S(t * .8) * .04 + sk * .14; n.head.rotation.y = clamp(px * .02, -.3, .3);
      const cl = b.asleep ? 1 : eye ? 1 : rest ? .72 : .42; for (const k of ['lidL', 'lidR']) { n[k].scale.y = damp(n[k].scale.y, cl, 9, dt); n[k].position.y = R[k].y + (1 - n[k].scale.y) * .56; } for (const k of ['eyeL', 'eyeR']) { n[k].position.x = R[k].x + clamp(px * .012, -.1, .1); }
      for (const [k, s] of [['handL', -1], ['handR', 1]]) { const up = b.state === 'columns' ? 7.4 + S(t * 9 + s) * .5 : b.state === 'lances' ? 5.4 : b.state === 'orbs' ? 8.4 : b.state === 'rings' ? 6.4 : 3.4; const o = n[k]; o.position.x = damp(o.position.x, s * (b.state === 'rings' ? 3.2 : b.state === 'lances' ? 8.4 : 5.8) * (1 - sk * .55), 4, dt); o.position.y = damp(o.position.y, up - sk * .6 + S(t * 1.8 + s) * .3, 4, dt); o.position.z = damp(o.position.z, 2.6, 4, dt); o.rotation.z = damp(o.rotation.z, b.state === 'lances' ? -s * 1.0 : 0, 4, dt); }
    }
    sync(H.gears, b.gears, (o, g) => { o.position.set(g.x, g.y + .92, 0); o.rotation.z = -g.d * g.l * .11; if (Math.random() < .3) F.add(g.x - g.d * .4, g.y + .1, .4, { kind: 1, c: '#ffc04a', s0: .3, l: .35, vx: -g.d * 4, vy: 3, g: 10, k: 1.7, fade: .01 }); });
    sync(H.rings, b.rings, (o, g) => { o.position.set(g.x, g.y, .2); o.children[0].material.uniforms.r.value = g.r; });
    sync(H.cols, b.cols, (o, c) => { o.position.set(c.x, 6.4, .3); const u = o.children[0].material.uniforms; u.warn.value = c.l < 48 ? .35 + c.l / 60 : 0; u.k.value = c.l < 46 ? 0 : c.l < 76 ? 1 : Math.max(0, 1 - (c.l - 76) / 12); });
    sync(H.lances, b.lances, (o, c) => { o.position.set(0, c.y, .3); o.rotation.z = c.d * Math.PI / 2; const u = o.children[0].material.uniforms; u.warn.value = c.l < 58 ? .35 + c.l / 70 : 0; u.k.value = c.l < 56 ? 0 : c.l < 78 ? 1 : Math.max(0, 1 - (c.l - 78) / 10); });
    H.hand.forEach((o, i) => { const m = b.beam; o.visible = !!m && (i === 0 || m.two); if (!o.visible) return; o.position.set(0, 4.6, 0); o.rotation.z = m.a + i * 2.4; const k = Math.min(1, m.l / 60), on = m.l > 60; o.scale.set(.2 + .8 * k, on ? 1 : .35 + .2 * S(t * 30), 1); if (on && Math.random() < .5) { const q = 2 + Math.random() * 11, a = o.rotation.z; F.add(Math.cos(a) * q, 4.6 + S(a) * q, .3, { kind: 1, c: '#ffd070', s0: .35, l: .4, k: 1.7, fade: .01 }); } });
    const by = k => b.notes.filter(o => (o.k || 'note') === k);
    sync(H.bell, by('bell').filter(o => !o.got), (o, s, i) => { o.position.set(s.x, s.y + S(t * 3 + i) * .12, 0); o.rotation.z = S(t * 12 + i) * .14; if (Math.random() < dt * 8) F.add(s.x, s.y, .2, { kind: 2, c: '#c8fbff', s0: .5, s1: 2.6, l: .6, k: 1.3 }); });
    sync(H.lamp, by('lamp'), (o, s, i) => { o.position.set(s.x, s.y + S(t * 2 + i) * .1, 0); const fi = o.children[0].children.find(c => c.name === 'lume_fuoco'), lo = s.lit > 0 && s.lit < 150; fi.visible = s.got; fi.scale.setScalar(1.3 * (lo ? .55 + .25 * S(t * 25) : 1 + S(t * 11 + i) * .08)); if (Math.random() < dt * (s.got ? 9 : 3)) F.add(s.x, s.y + .2, .2, { kind: s.got ? 0 : 2, c: s.got ? '#ffb04a' : '#c8c0ff', s0: s.got ? .2 : .5, s1: s.got ? .1 : 1.8, l: .8, vy: s.got ? 1.4 : 0, k: 1.6 }); });
    sync(this.bp.notes, by('note').map(o => o.got ? null : o), (o, s, i) => { o.position.set(s.x, s.y + S(t * 3 + i) * .14, 0); o.rotation.y = S(t * 2 + i) * .8; if (Math.random() < dt * 7) F.add(s.x, s.y, .2, { kind: 1, c: '#ffe890', s0: .5, l: .7, k: 1.8, vy: .6 }); });
    sync(this.bp.bubbles, b.bubbles, (o, u) => { o.position.set(u.x, u.y, 0); o.scale.setScalar(Math.min(1, u.l / 18) * (1 + S(t * 9 + u.ph) * .06)); o.children[1].rotation.set(t * 2, t * 3, 0); if (Math.random() < .3) F.add(u.x, u.y, 0, { c: '#7a5aff', s0: .5, l: .5, k: 1.5 }); });
    if (b.asleep && Math.random() < dt * 5) F.add((Math.random() - .5) * 12, 2 + Math.random() * 9, -5, { kind: 1, c: sv ? '#ffe0a0' : '#c8d8ff', s0: .5, l: 2.4, vy: 1, k: 1.6, wob: 1 });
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
  buildMap(act = 0) {
    this.clear(); this.act = act; this.theme(['map', 'map2', 'map3', 'map4'][act]); this.spin = []; const G = this.world, w = this.map = act ? new THREE.Group() : this.clone('balena'), r = rng(909), it = [];
    G.add(w); this.nodes = [[[-8.2, 4.12, .6], [-2.4, 4.52, .4], [3.6, 4.62, .3], [8.8, 4.55, 0]], [[-9.5, 1.6, .6], [-3.4, 3.6, .9], [3, 2.6, .7], [9.4, 4.6, .4]], [[-9.6, 8.4, .9], [-5, 6.65, 1.4], [0, 6.15, 1.6], [5, 6.65, 1.4], [9.6, 8.4, .9]], [[-9.4, 1.4, .7], [-3.2, 3.0, .9], [3.2, 4.8, .7], [9.4, 2.8, .5]]][act];
    if (act) { for (const n of act === 3 ? ['voce_isole'] : act === 1 ? ['sogno_isole'] : ['luna_nera', 'luna_isole']) w.add(this.clone(n)); const k = this.host = this.clone(act === 3 ? 'eco' : act === 1 ? 're' : 'notte'); k.traverse(o => { o.castShadow = false; }); this.bn = this.parts(k, act === 3 ? 'eco_' : act === 1 ? 're_' : 'notte_'); if (act === 3) { k.position.set(0, .6, -19); k.scale.setScalar(1.5); } else if (act === 1) { k.position.set(0, -3.5, -13); k.scale.setScalar(1.4); this.bn.lidL.rotation.x = this.bn.lidR.rotation.x = 1.62; this.bn.mouth.scale.set(.8, .7, 1); this.bn.handL.position.set(-6, 1.2, 3); this.bn.handR.position.set(6, 1.2, 3); this.bn.crown.rotation.z = .3; } else { k.position.set(0, -1.6, -13); k.scale.setScalar(1.02); this.bn.handL.position.set(-5.4, 3.2, 3); this.bn.handR.position.set(5.4, 3.2, 3); } G.add(k); } else this.host = null;
    const deco = [['tree_a', 'tree_b', 'bush', 'house', 'flower_a', 'tree_a'], ['mush_a', 'pine', 'mush_b', 'crystal', 'fern', 'pine'], ['tower', 'pillows', 'tree_b', 'moonlamp', 'tower', 'gear'], ['tower', 'tower', 'crystal']], D2 = [['lecca_a', 'pasticcino', 'gelato', 'bastoncino', 'lecca_b', 'gelatina_a'], ['palma', 'corallo_a', 'conchiglia', 'palma', 'spugna', 'corallo_b'], ['pendola', 'clessidra', 'gear', 'pendola', 'mollone', 'tower'], ['gear', 'pendola', 'crystal']], D3 = [['pino_neve', 'ghiaccio', 'pino_neve', 'pupazzo'], ['basalto', 'crogiolo', 'basalto', 'incudine'], ['albero_notte', 'lampione', 'house', 'albero_notte'], ['fiore_luna', 'razzo', 'cratere', 'fiore_luna'], ['crystal', 'albero_notte', 'crystal']], D4 = [['radice_a', 'fiorone', 'foglione', 'radice_b', 'fiorone', 'foglione'], ['stalagmite_a', 'fungo_lume', 'crystal', 'stalagmite_b', 'fungo_lume', 'stalagmite_a'], ['girasole', 'mongolfiera', 'nido', 'girasole', 'tree_a', 'girasole'], ['stalagmite_a', 'conchiglia', 'crystal', 'fungo_lume']], DD = [deco, D2, D3, D4][act], small = act === 2;
    this.nodes.forEach(([x, y, z], i) => { const k = small ? 6 : i === 3 ? 7 : 12; for (let j = 0; j < k; j++) { const a = Math.PI * (1.02 + .96 * j / (k - 1)) , q = (small ? 1.25 : act ? 1.9 : i === 3 ? 1.55 : 2.1) - (j % 2) * (small ? .4 : .6), n = DD[i][j % DD[i].length]; it.push({ n, x: x + Math.cos(a) * q, y: y + (n === 'moonlamp' ? .95 : n === 'gear' ? .35 : -.12), z: z + Math.sin(a) * q * .85, s: (small ? .72 : 1) * ({ tower: i === 3 ? .42 : .3, house: .45, gear: .4, bush: .6, crystal: .5, pillows: .4, moonlamp: .4, flower_a: .9, fern: .7, lecca_a: .5, pasticcino: .5, gelato: .45, bastoncino: .5, palma: .5, corallo_a: .6, corallo_b: .6, conchiglia: .7, spugna: .6, pendola: .42, clessidra: .55, mollone: .6, ghiaccio: .55, pupazzo: .6, crogiolo: .6, incudine: .6, lampione: .42, radice_a: .42, radice_b: .42, fiorone: .5, foglione: .5, stalagmite_a: .55, stalagmite_b: .6, fungo_lume: .75, girasole: .65, mongolfiera: .36, nido: .6, fiore_luna: .7, cratere: .6, gelatina_a: 1.2 }[n] || .38) * (.85 + r() * .35), r: (r() - .5) * 1.2 }); } });
    this.scatter(it, w); this.backdrop(-50, 50, 0, this.themeName);
    this.figlio = null; if (act === 3 || (!act && this.famiglia)) { const c = this.figlio = this.clone('balenotto'); c.traverse(o => { o.castShadow = false; }); c.userData.p = this.parts(c, 'balenotto_'); G.add(c); }
    this.gems = this.nodes.map(([x, y, z], i) => { const o = this.clone('star'); o.position.set(x, y + 2.1, z + .8); o.scale.setScalar(.7); w.add(o); return o; });
    const h = this.hero; w.add(h.root); G.add(h.scarf.obj); h.root.scale.setScalar(1.25); this.hx = this.nodes[0][0]; this.hopFrom = null; this.camP.set(-6, 9, 40); this.camT.set(0, 3, 0); this.shadowBox(19); this.resa.kd = 1; this.fov = null; h.cheer = 0; this.warm();
  }
  // mode: 'title' | 'map' ; sel: nodo scelto ; done: strofe ritrovate
  mapFrame(mode, sel, done, dt) {
    this.t += dt; const t = this.t, w = this.map, h = this.hero, S = Math.sin, N0 = this.nodes[sel][0]; U.time.value = t; const g = n => w.getObjectByName('balena_' + n);
    const act = this.act, Y0 = act === 2 ? -3.6 : act === 3 ? -.6 : act === 1 ? -1 : 0; if (this.figlio) { const c = this.figlio, g = c.userData.p, a = t * .22, X = act ? S(a) * 15 : -17 + S(a) * 6, d = Math.cos(a) >= 0 ? 1 : -1; c.position.set(X, (act ? 8.4 : 9) + S(t * .9) * .8, act ? -6 : 2); c.scale.setScalar(act ? .8 : .95); c.rotation.y = damp(c.rotation.y, d > 0 ? -.35 : Math.PI + .35, 2, dt); g.tail.rotation.z = S(t * 3) * .3; g.finL.rotation.x = S(t * 2.4) * .35; g.finR.rotation.x = -S(t * 2.4) * .35; if (Math.random() < dt * 8) this.fx.add(X - d * 3, c.position.y - .6, c.position.z, { kind: 1, c: '#c8f8ff', s0: .3, l: 1.4, k: 1.5, wob: 1 }); }  w.position.y = Y0 + S(t * .5) * (act ? .35 : .6); w.rotation.z = S(t * .5 + 1) * .025; w.rotation.x = S(t * .37) * .02; if (this.host && act === 3) { const n = this.bn, ok = done > 3; for (const k of ['lidL', 'lidR']) n[k].rotation.x = damp(n[k].rotation.x, (S(t * .8) > .96 ? 1.7 : ok ? .1 : .3) - .9, 9, dt); for (const k of ['pupilL', 'pupilR']) n[k].position.x = (k === 'pupilL' ? -1.2 : 1.2) + N0 * .022; n.mouth.scale.setScalar(ok ? 1 + S(t * 3) * .3 : .7); this.host.rotation.z = S(t * .5) * .03; this.host.position.y = .6 + S(t * .7) * .4; } else if (this.host) { const n = this.bn, b = S(t * 1.1); if (act === 1) { this.host.scale.set(1.4 - b * .015, 1.4 + b * .03, 1.4); n.mouth.scale.y = .7 + b * .25; if (Math.random() < dt * 1.4) this.fx.add(3, 6, -8, { kind: 2, c: '#f0e0ff', s0: .5, s1: 2.4, l: 4, vy: 1.6, vx: 1, wob: 1.4 }); } else { n.halo.rotation.z = t * .12; n.head.rotation.z = S(t * .7) * .05; n.head.rotation.y = N0 * .02; const c = done > 12 ? .9 : S(t * .8) > .96 ? 1 : .5; for (const k of ['lidL', 'lidR']) { n[k].scale.y = damp(n[k].scale.y, c, 9, dt); n[k].position.y = 1.37 + (1 - n[k].scale.y) * .56; } this.host.position.y = -1.6 + S(t * .6) * .4; } }
    if (!act) { g('tail').rotation.z = S(t * .9) * .22; g('finL').rotation.x = S(t * .8) * .2; g('finR').rotation.x = -S(t * .8) * .2; }
    const N = this.nodes[sel], dx = N[0] - this.hx, mv = clamp(dx * 5, -9, 9); this.hx += mv * dt; let y = N[1], z = N[2] + .9; const gap = Math.abs(dx); { let i = 0; this.nodes.forEach((n, k) => { if (Math.abs(n[0] - this.hx) < Math.abs(this.nodes[i][0] - this.hx)) i = k; }); const d = Math.abs(this.nodes[i][0] - this.hx); y = this.nodes[i][1] + (gap > .15 ? Math.max(0, d - 1.4) * 1.1 + Math.abs(S(t * 9)) * .25 : 0); z = this.nodes[i][2] + .9; }
    h.root.visible = h.scarf.obj.visible = true; h.tick({ x: this.hx, y, z, vx: gap > .15 ? Math.sign(dx) * 7 : 0, vy: 0, ground: true, face: dx < -.1 ? -1 : 1, scale: 1.25, look: gap > .15 ? undefined : .15 }, dt, t);
    this.gems.forEach((o, i) => { o.rotation.y = t * 1.2 + i; o.position.y = this.nodes[i][1] + (i === sel ? 3.05 : 2.6) + S(t * 2 + i) * .12; const s = i < done ? .6 : i === done ? .42 : 0; o.scale.setScalar(damp(o.scale.x, i === sel ? s * 1.2 : s, 6, dt)); if (i < done && Math.random() < dt * 3) this.fx.add(this.nodes[i][0] + (Math.random() - .5) * 3, w.position.y + this.nodes[i][1] + Math.random() * 2, this.nodes[i][2] + 1, { kind: 1, c: '#ffe28a', s0: .4, l: 1.3, vy: 1, k: 1.7 }); });
    if (Math.random() < dt * 9) this.fx.add((Math.random() - .5) * 50, -4 + Math.random() * 18, -4 + Math.random() * 14, { kind: Math.random() < .3 ? 1 : 0, c: '#fff0c0', s0: .22, l: 4, vx: 2.2, wob: .6, fade: 1 });
    const asp = Math.max(1, 1.5 / this.cam.aspect), T = mode === 'title' ? [-3 + S(t * .12) * 3, 3.4, 37 * asp, -1.5, 5.9] : act === 1 ? [N[0] * .6, 9, 29 * asp, N[0] * .6, 1.6] : act === 3 ? [N[0] * .62, 8.6, 29 * asp, N[0] * .62, 2.6] : act === 2 ? [N[0] * .7, 8.4, 25 * asp, N[0] * .7, 2.2] : [N[0] * .7, 10, 27 * asp, N[0] * .7, .9];
    this.camP.x = damp(this.camP.x, T[0], 2.4, dt); this.camP.y = damp(this.camP.y, T[1], 2, dt); this.camP.z = damp(this.camP.z, T[2], 2, dt); this.camT.x = damp(this.camT.x, T[3], 2.4, dt); this.camT.y = damp(this.camT.y, T[4], 2, dt);
    U.foot.value.w = 0; U.lc.value.forEach(c => c.set(0, 0, 0)); this.aim(dt, this.camT.x, this.camT.y, 0); this.sunAt(0, 4); this.render(dt);
  }
  render(dt) {
    this.tickClouds(dt); this.fx.tick(dt); const f = this.grade.uniforms.flash.value; f.w = Math.max(0, f.w - dt * 1.6); this.r.info.reset(); const D = this.camP.z, F = this.resa.mHalf.uniforms.fuoco.value; if (this.fov) F.set(D + 16, D + 85, D - 5, .7); else F.set(D + 22, D + 120, D - 18, .6);
    this.resa.render(); this.info = this.r.info.render;
  }
  // dt vero del fotogramma: se il dispositivo arranca si toglie un gradino alla volta (prima la scala, poi gli effetti);
  // si risale con calma, e mai dove si è già inciampati
  adapt(dt) {
    if (this.mode !== 'auto' || this.auto === false || dt > .25) return; const F = this.frames || (this.frames = []); F.push(dt); if (F.length < 45 && F.reduce((a, b) => a + b, 0) < 1.2) return; F.sort((a, b) => a - b); const m = F[Math.floor(F.length * .62)]; this.frames = [];
    const L = this.gr ?? 0; if (m > .0195) { this.lento = (this.lento || 0) + 1; if (this.lento > 1 || m > .03) { this.lento = 0; this.tetto = Math.max(L, 1); this.grado(L + (m > .034 ? 2 : 1)); this.calma = 0; } } else { this.lento = 0; if (m < .0176 && L > 0 && ++this.calma > (L <= (this.tetto ?? 0) ? 40 : 5)) { this.calma = 0; this.grado(L - 1); } }
  }
  grado(i) { const G = [[3, 1], [3, .86], [2, .86], [2, .74], [1, .74], [1, .64], [0, .64], [0, .54]]; this.gr = clamp(i, 0, G.length - 1); [this.tier, this.qs] = G[this.gr]; this.setQ(); }
  // colore della fiamma: [scuro, chiaro, scintille] oppure 'arcobaleno'
  flame(c) { const rb = c === 'arcobaleno'; U.hue.value = rb ? 1 : 0; const [a, b, s] = rb ? ['#ff5a1a', '#ffd84a', '#ff9af0'] : c; U.f1.value.set(a); U.f2.value.set(b); this.fc = [a, b, s]; this.fcol = C(a).lerp(C(b), .45); }
}
