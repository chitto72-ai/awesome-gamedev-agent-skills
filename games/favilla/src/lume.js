// Luce e materiali: un solo modello di illuminazione morbido per tutto il gioco,
// motivi (strisce, pois, pietre, mattoni) calcolati per pixel così restano nitidi a ogni risoluzione.
import * as THREE from 'three';
const C = h => new THREE.Color(h), V3 = THREE.Vector3;
const lerp = (a, b, t) => a + (b - a) * t, rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
export const NL = 7; // luci locali accese insieme (la prima è la fiamma di Favilla)
export const U = {
  f1: { value: C('#ff5a1a') }, f2: { value: C('#ffd84a') }, time: { value: 0 }, rim: { value: C('#fff') }, rimI: { value: .5 }, glow: { value: 2 }, hue: { value: 0 }, noise: { value: null },
  sun: { value: new V3(0, 1, 0) }, back: { value: new V3(-.5, .5, -.7) }, sunC: { value: C('#fff') }, sky: { value: C('#fff') }, gnd: { value: C('#888') }, low: { value: C('#fff') }, hot: { value: C('#fff') }, sdir: { value: new V3(0, 0, -1) },
  fogC: { value: C('#fff') }, fogR: { value: new THREE.Vector4(20, 100, -6, .5) }, foot: { value: new THREE.Vector4(0, 0, 0, 0) },
  lp: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, 0, 0, 1)) }, lc: { value: Array.from({ length: NL }, () => new V3()) },
};
export function noiseTex() { // rumore ripetibile e molto morbido
  const n = 256, d = new Uint8Array(n * n * 4), r = rng(77), g = {};
  const grid = k => g[k] || (g[k] = Array.from({ length: k * k }, r)), sm = t => t * t * t * (t * (t * 6 - 15) + 10);
  const val = (x, y, k) => { const G = grid(k), fx = x / n * k, fy = y / n * k, i = Math.floor(fx), j = Math.floor(fy), a = sm(fx - i), b = sm(fy - j), q = (p, s) => G[(p % k) + (s % k) * k]; return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = (x + y * n) * 4; d[o] = 255 * (val(x, y, 8) * .5 + val(x, y, 16) * .3 + val(x, y, 32) * .2); d[o + 1] = 255 * (val(x, y, 32) * .4 + val(x, y, 64) * .35 + val(x, y, 128) * .25); d[o + 2] = 255 * val(x, y, 4); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const PARS = `
uniform float uTime, uRimI, uGlow, uHue; uniform vec3 uRim, uF1, uF2, uSun, uBack, uSunC, uSky, uGnd, uLow, uHot, uSdir, uFogC; uniform vec4 uFogR, uFoot; uniform sampler2D uNoise; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];
varying vec3 vWP; varying vec3 vWN; varying vec4 vPat;
vec2 h22(vec2 p){ vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float h21(vec2 p){ vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 nebbia(vec3 c, vec3 wp){ vec3 d = wp - cameraPosition; float l = length(d); vec3 v = d / l; float s = pow(max(0., dot(v, uSdir)), 6.);
  float f = smoothstep(uFogR.x, uFogR.y, l); f = max(f, uFogR.w * smoothstep(uFogR.z, uFogR.z - 16., wp.y) * smoothstep(uFogR.x * .7, uFogR.y * .6, l));
  return mix(c, mix(uFogC, uHot, s * .55), f); }`;

// l'illuminazione: chiave morbida, passaggio caldo tra luce e ombra, controluce, riflesso largo
const LUCE = gloss => `
  vec3 V = normalize(cameraPosition - vWP), alb = diffuseColor.rgb; float gl = ${gloss}, nl = dot(N, uSun), nv = clamp(dot(N, V), 0., 1.), sh = 1.;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if (receiveShadow) { DirectionalLightShadow ds = directionalLightShadows[0]; sh = ombra(directionalShadowMap[0], ds.shadowMapSize, ds.shadowBias, vDirectionalShadowCoord[0]); sh = mix(1., sh, smoothstep(-.02, .22, nl)); }
  #endif
  float key = smoothstep(-.22, .98, nl) * sh, term = smoothstep(-.45, .05, nl) * (1. - smoothstep(.05, .62, nl)) * mix(.35, 1., sh);
  vec3 rich = alb * mix(alb, vec3(1.), .62) * 1.12;
  vec3 amb = mix(uGnd, uSky, smoothstep(-.9, .8, N.y)) * (.62 + .38 * nv);
  vec3 col = rich * amb + alb * uSunC * key + alb * alb * uSunC * vec3(1., .5, .42) * term * .30;
  vec3 H = normalize(uSun + V); float nh = max(0., dot(N, H)); col += uSunC * sh * (pow(nh, mix(9., 70., gl)) * mix(.035, .5, gl) + gl * gl * pow(nh, 420.) * 1.6) * mix(vec3(1.), alb, .35);
  float fr = 1. - nv, fr3 = fr * fr * fr; col += uRim * uRimI * fr3 * smoothstep(-.15, .75, dot(N, uBack)) * (.30 + alb) * 2.1;
  if (gl > .4) { vec3 R = reflect(-V, N); col += mix(uLow, uSky, smoothstep(-.1, .7, R.y)) * (.05 + .55 * fr3) * gl; }
  for (int i = 0; i < ${NL}; i++) { vec3 d = uLP[i].xyz - vWP; float q = dot(d, d) / (uLP[i].w * uLP[i].w); if (q < 1.) { float k = (1. - q); d = normalize(d); col += (alb + .04) * uLC[i] * k * k * (.35 + .65 * max(0., dot(N, d) * .7 + .3)); } }
  if (uFoot.w > 0. && N.y > .35) { vec2 e = (vWP.xz - uFoot.xz) * vec2(1., 1.15); float dy = uFoot.y - vWP.y; if (dy > -.35 && dy < 9.) col *= 1. - uFoot.w * .62 * smoothstep(.52 + dy * .035, .05, length(e)) * (1. - dy / 9.); }`;

// ombra a tenda gaussiana 5x5 in nove letture: bordi morbidi e senza puntini
const OMBRA = `#include <shadowmap_pars_fragment>
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
float ombra(sampler2DShadow m, vec2 S, float bias, vec4 q) { vec3 p = q.xyz / q.w; p.z += bias; if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. || p.z > 1.) return 1.;
  S *= .62; vec2 uv = p.xy * S, b = floor(uv + .5), f = uv + .5 - b; b -= .5; vec3 w = vec3(4. - 3. * f.x, 7., 1. + 3. * f.x), z = vec3(4. - 3. * f.y, 7., 1. + 3. * f.y);
  vec3 u = vec3((3. - 2. * f.x) / w.x - 2., (3. + f.x) / w.y, f.x / w.z + 2.), v = vec3((3. - 2. * f.y) / z.x - 2., (3. + f.y) / z.y, f.y / z.z + 2.); float s = 0.;
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) s += w[i] * z[j] * texture(m, vec3((b + vec2(u[i], v[j])) / S, p.z)); vec2 e = min(p.xy, 1. - p.xy); return mix(1., s / 144., smoothstep(0., .05, min(e.x, e.y))); }
#endif`;
const VERT = (sway, flame) => s => s.replace('#include <common>', `#include <common>
uniform float uTime; attribute vec4 _pat; varying vec3 vWP; varying vec3 vWN; varying vec4 vPat;`)
  .replace('#include <begin_vertex>', `#include <begin_vertex>
  vPat = _pat;
  ${sway ? `{ vec3 o = vec3(0.);
    #ifdef USE_INSTANCING
      o = instanceMatrix[3].xyz;
    #endif
    float k = max(0., position.y) * ${sway.toFixed(3)}, g = .6 + .4 * sin(uTime * .37 + o.x * .11); transformed.x += (sin(uTime * 1.6 + o.x * .7 + position.y * .5) * g + .35 * g) * k; transformed.z += cos(uTime * 1.2 + o.x) * k * .45; }` : ''}
  ${flame ? `{ float k = clamp(position.y * 1.9, 0., 1.4); transformed.x += (sin(uTime * 8. - position.y * 7.) * .06 + sin(uTime * 5.3 - position.y * 4. + position.z * 5.) * .035) * k; transformed.z += cos(uTime * 6.5 - position.y * 6.) * .04 * k; transformed.y += sin(uTime * 9. + position.x * 12.) * .025 * k; }` : ''}`)
  .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 w = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      w = instanceMatrix * w;
    #endif
    vWP = (modelMatrix * w).xyz; vWN = (vec4(transformedNormal, 0.) * viewMatrix).xyz; }`);
const bind = s => { for (const [k, u] of Object.entries({ uTime: U.time, uRim: U.rim, uRimI: U.rimI, uGlow: U.glow, uNoise: U.noise, uHue: U.hue, uF1: U.f1, uF2: U.f2, uSun: U.sun, uBack: U.back, uSunC: U.sunC, uSky: U.sky, uGnd: U.gnd, uLow: U.low, uHot: U.hot, uSdir: U.sdir, uFogC: U.fogC, uFogR: U.fogR, uFoot: U.foot, uLP: U.lp, uLC: U.lc })) s.uniforms[k] = u; };
// innesta il corpo nel fragment di Lambert (ombre, istanze e colori li mette three)
const FRAG = (body, light, tail) => s => s.replace('#include <common>', '#include <common>' + PARS).replace('#include <shadowmap_pars_fragment>', OMBRA).replace('#include <lights_lambert_pars_fragment>', 'varying vec3 vViewPosition;')
  .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 N = normalize(vWN);
  #ifdef DOUBLE_SIDED
    if (!gl_FrontFacing) N = -N;
  #endif
  ${body}`)
  .replace('#include <lights_lambert_fragment>', light).replace('#include <lights_fragment_begin>', '').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '')
  .replace(/vec3 outgoingLight =[^;]*;/, `vec3 outgoingLight = col; ${tail || ''}`).replace('#include <fog_fragment>', 'gl_FragColor.rgb = nebbia(gl_FragColor.rgb, vWP);');

export function paint({ sway = 0, flame = 0, gloss = .12, cloud = 0, soft = 0, vc = 1, emi = 0, ...o } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: !!vc, fog: false, ...o });
  m.onBeforeCompile = s => {
    bind(s); s.vertexShader = VERT(sway, flame)(s.vertexShader);
    const pat = '{ float a = max(fwidth(vPat.w), 1e-4) * .8, k = 1. - smoothstep(-a, a, vPat.w); diffuseColor.rgb = mix(diffuseColor.rgb, vPat.rgb, k); }';
    if (flame) s.fragmentShader = FRAG('', `vec3 V = normalize(cameraPosition - vWP); float nv = clamp(dot(N, V), 0., 1.), h = vColor.g; vec3 col;
      if (uHue > .5) { float q = uTime * .5 + vWP.y * .9; col = .5 + .5 * cos(6.283 * (q + vec3(0., .33, .67))); col *= mix(1.1, 2.1, nv * nv); }
      else { h = clamp((h - .1) / .58, 0., 1.); float k = smoothstep(.12, .92, nv * 1.05 - h * h * .62 + .10 + .10 * sin(uTime * 7. - vWP.y * 9.)); col = mix(uF1 * 1.05, uF2 * 1.55, k) + uF2 * pow(nv, 5.) * .5 * (1. - h); }`)(s.fragmentShader);
    else if (cloud) s.fragmentShader = FRAG('', `vec3 V = normalize(cameraPosition - vWP); float nl = dot(N, uSun), nv = clamp(dot(N, V), 0., 1.); vec3 base = diffuseColor.rgb;
      vec3 col = base * (mix(uGnd * .8, uSky, smoothstep(-.8, .9, N.y)) * .84 + uSunC * .60 * smoothstep(-.45, .9, nl)); col += uHot * .5 * pow(1. - nv, 2.5) * pow(max(0., dot(-V, uSdir)), 3.) + uRim * uRimI * .5 * pow(1. - nv, 3.) * smoothstep(0., 1., N.y);`)(s.fragmentShader);
    else s.fragmentShader = FRAG(pat, LUCE(gloss.toFixed(2)), `outgoingLight += diffuseColor.rgb * ${vc ? `(1. - vColor.a) * uGlow` : emi.toFixed(2)};${soft ? 'diffuseColor.a = mix(opacity, 1., fr3);' : ''}`)(s.fragmentShader);
  };
  m.customProgramCacheKey = () => ['p', sway, flame, gloss, cloud, soft, vc, emi].join(); return m;
}

// ------------------------------------------------------------ il terreno
// colori: erba chiara, erba scura, bordo, roccia alta, roccia bassa, vena
const TERRE = {
  meadow: ['#8ed63e', '#46a63a', '#d6f26a', '#dc9458', '#7a4358', '#f6cf94', 0], forest: ['#2fb096', '#14666e', '#7cf0c0', '#8a74bc', '#3a2c74', '#46e0d4', 0], sea: ['#ffe8a8', '#f0c078', '#fffbe0', '#46a8b8', '#1a4676', '#ff9ab0', 0], night: ['#5560cc', '#343a96', '#b4c4ff', '#4a42a0', '#15123e', '#a8b8ff', 0], moon: ['#e4e0fa', '#b4acdf', '#ffffff', '#988fcc', '#3e3878', '#e8e4ff', 0],
  roots: ['#a4d63a', '#3f8a3c', '#eaff8a', '#b87444', '#4a2438', '#ffc86a', 0], cave: ['#3f8ac0', '#24488e', '#8af4ea', '#4c56a8', '#161440', '#5affe0', 0], dawn: ['#ffe2b0', '#ffb088', '#fffbe8', '#e08a80', '#6a3a78', '#fff0c8', 0], echo: ['#2f7ab0', '#1c4a86', '#8afff0', '#3a62a8', '#101a4a', '#7af0e4', 1],
  castle: ['#fff4f8', '#ecc6e6', '#ffffff', '#b296da', '#54408e', '#ffd9f0', 1], boss: ['#5468c0', '#3c4c9e', '#ffcf5a', '#6272c4', '#1f2a5e', '#ffcf5a', 1], clock: ['#d08244', '#a45434', '#ffdc80', '#965070', '#3a1c4c', '#ffc85a', 1], clockboss: ['#b2503e', '#822f3c', '#ffd060', '#965070', '#3a1c4c', '#ffc85a', 1], void: ['#40308e', '#2a1e68', '#ffe08a', '#3a2c86', '#0e0930', '#9a88f0', 1],
  candy: ['#ffb4d6', '#ff82b4', '#fff8fc', '#d08a4c', '#6a3018', '#fff2dc', 2], ice: ['#ffffff', '#cfe6fb', '#ffffff', '#74bce8', '#2c4a94', '#e8fbff', 3], forge: ['#6a4c5a', '#43303e', '#c08070', '#5a3e4a', '#1e131c', '#ff7a1e', 4],
};
export function aggiungiTerra(n, v) { TERRE[n] = v; }
const ROCCE = [
  // 0: ciottoli tondi incastonati nella terra
  `vec4 k = pietre(q * vec2(.78, 1.02) + (nz.xy - .5) * .3); float h = h21(k.zw), m = smoothstep(.05, .13, k.y) * step(.16, h); vec2 id = k.zw;
   c = mix(uP[3], uP[4], smoothstep(.2, 11., dz + nz.x * 2.)); vec3 terra = c * (.62 + .25 * nz.y + .10 * smoothstep(.3, .7, sin(q.y * 2.6 + nz.x * 7.) * .5 + .5));
   vec3 sasso = mix(c * (1.02 + .42 * h), uP[5] * .92, step(.88, h) * (1. - .65 * smoothstep(1., 9., dz))); c = mix(terra, sasso, m); g = m * gStone * 1.05; gl = .2 * m;`,
  // 1: mattoni bombati
  `float row = floor(q.y / .82); vec2 b = vec2(q.x / 1.7 + .5 * mod(row, 2.) + (h21(vec2(row, 3.)) - .5) * .3, q.y / .82); vec2 id = vec2(floor(b.x), row), f = (fract(b) - .5) * vec2(1.7, .82); float h = h21(id); vec2 e = max(abs(f) - vec2(.70, .26), 0.); float l = length(e), m = smoothstep(.135, .105, l);
   c = mix(uP[3], uP[4], smoothstep(.2, 9., dz)); vec3 fuga = c * .42; vec3 mat = c * (.88 + .38 * h); if (mod(row, 7.) == 0.) { mat = uP[5] * (.62 + .2 * h) * (1. - .5 * smoothstep(2., 10., dz)); gl = .5; } c = mix(fuga, mat, m); g = m * sign(f) * e * 7.5;`,
  // 2: torta a strati, crema e pan di spagna
  `float y = dz + sin(q.x * .9 + nz.x * 4.) * .10, p = mod(y - .9, 2.15), cr = smoothstep(.0, .07, p) * smoothstep(.62, .55, p); vec4 k = pietre(q * 3.1); float h = h21(k.zw), buco = smoothstep(.34, .22, length(k.x)) * step(.62, h);
   c = mix(uP[3], uP[4], smoothstep(1., 13., dz)) * (.95 + .16 * nz.y); c *= 1. - .33 * buco; g = -gStone * buco * .5; vec3 crema = uP[5] * (1. - .25 * smoothstep(2., 12., dz)); c = mix(c * (1. - .35 * smoothstep(.85, .6, p) * step(.5, p)), crema, cr); g = mix(g, vec2(0., (p - .31) * -2.6), cr); gl = .45 * cr;
   vec2 z = q * 1.15; vec2 zi = floor(z); float zh = h21(zi + 7.); if (zh > .72 && cr < .1) { vec2 d = fract(z) - .5 - (h22(zi) - .5) * .4; float r = length(d), s = smoothstep(.17, .15, r); c = mix(c, zh > .9 ? vec3(.9, .08, .16) : vec3(.35, .12, .05), s); g = mix(g, d * 6., s); gl = max(gl, s * .8); }`,
  // 3: ghiaccio a grandi facce
  `vec4 k = pietre(q * vec2(.42, .62) + nz.xy * .25); float h = h21(k.zw); vec2 t = h22(k.zw + 5.) - .5; float e = smoothstep(.09, .0, k.y); c = mix(uP[3], uP[4], smoothstep(.0, 10., dz)); c = c * (.80 + .45 * h) + uP[5] * .16 * smoothstep(.0, 1., sin(dot(q, t * 3. + .5) * 1.3 + h * 6.) * .5 + .5); c = mix(c, uP[5], e * .75); g = t * .85 + gStone * .12; gl = .85; glow = .10 * (1. - smoothstep(0., 9., dz)) + e * .1;`,
  // 4: basalto a colonne con le crepe che ardono
  `vec4 k = pietre(q * vec2(.95, .42) + nz.xy * .22); float h = h21(k.zw), e = smoothstep(.02, .15, k.y); c = mix(uP[3], uP[4], smoothstep(0., 7., dz)) * (.75 + .6 * h); g = gStone * e * vec2(1.1, .6); float ard = (1. - smoothstep(.0, .075, k.y)) * smoothstep(.42, .66, nz.x + .12 * sin(uTime * .8 + q.x * .4)); c = mix(c * mix(.35, 1., e), uP[5], ard); glow = ard * 1.7; gl = .3 * e;`,
];
const CAPPE = {
  // erba, neve, zucchero: macchie dipinte dai bordi morbidi
  base: `float a = smoothstep(.42, .60, nz.x * .7 + nz.y * .3), b = smoothstep(.60, .70, nz2.y); c = mix(uP[1], uP[0], .28 + .72 * a); c = mix(c, uP[2], b * .30); g = (nz2.xy - .5) * .35;`,
  // il fianco che cola: bordo chiaro in alto, più scuro verso la punta
  lato: `float w = smoothstep(.05, .15, dz + (nz2.y - .5) * .1); vec3 s = mix(uP[2], mix(uP[0], uP[1], .55), smoothstep(.10, .34, dz)); s *= 1. - .30 * smoothstep(.35, .95, dz); c = mix(c, s, w * smoothstep(.92, .55, N.y));`,
  meadow: `if (N.y > .5) { vec2 z = vWP.xz * vec2(1.5, 2.2); vec4 k = pietre(z); float t = smoothstep(.30, .12, k.x) * step(.55, h21(k.zw)); c = mix(c, mix(c, uP[2], .38), t); } else c *= .93 + .10 * sin(q.x * 9. + nz2.x * 9.);`,
  candy: `gl = .75; { vec2 z = (N.y > .5 ? vWP.xz * vec2(1., 1.) : q) * 2.3; vec2 i = floor(z); float h = h21(i); if (h > .55 && dz < .5) { vec2 d = fract(z) - .5 - (h22(i) - .5) * .4; float a = h * 40., cs = cos(a), sn = sin(a); d = mat2(cs, -sn, sn, cs) * d; d.x -= clamp(d.x, -.13, .13); float s = smoothstep(.062, .045, length(d)); vec3 p = h > .88 ? vec3(.25, .72, 1.) : h > .77 ? vec3(1., .85, .25) : h > .66 ? vec3(1.) : vec3(.95, .2, .45); c = mix(c, p, s); } }`,
  sea: `if (N.y > .5) { float r = sin(vWP.z * 9. + sin(vWP.x * 1.3 + nz.x * 5.) * 1.6 + nz2.x * 3.); c *= 1. + .05 * r; g += vec2(0., r * .10); }`,
  ice: `gl = .5; g *= .6; { vec2 z = vWP.xz * 9.; float s = h21(floor(z)); glow += step(.985, s) * pow(max(0., sin(uTime * 1.5 + s * 900. + vWP.x * 2.)), 12.) * .9; }`,
  tavole: `if (N.y > .5) { vec2 b = vec2(vWP.x / .95, (vWP.z + 9.) / 1.9 + .5 * mod(floor(vWP.x / .95), 2.)); vec2 id = floor(b), f = (fract(b) - .5) * vec2(.95, 1.9); vec2 e = max(abs(f) - vec2(.38, .85), 0.); float m = smoothstep(.095, .06, length(e)), h = h21(id); c = mix(uP[0], uP[1], h * .8) * (.92 + .16 * texture2D(uNoise, vWP.xz * vec2(.9, .06) + h).g); c = mix(c * .38, c, m); g = m * sign(f) * e * 5.; gl = .45; } else { c = mix(uP[2], uP[1], smoothstep(.12, .2, dz)); gl = .5; }`,
  lastre: `if (N.y > .5) { vec2 b = vWP.xz / vec2(1.5, 1.5) + .5; vec2 id = floor(b), f = (fract(b) - .5) * 1.5; vec2 e = max(abs(f) - .58, 0.); float m = smoothstep(.15, .11, length(e)); c = mix(uP[1], uP[0], .35 + .65 * h21(id)); c = mix(uP[1] * .45, c, m); g = m * sign(f) * e * 5.; gl = .5; } else { c = mix(uP[2], uP[1], smoothstep(.14, .24, dz)); gl = .6; glow = .18 * (1. - smoothstep(.14, .24, dz)); }`,
  boss: `if (N.y > .5 && abs(vWP.z) < 1.05) { float s = smoothstep(.98, .93, abs(vWP.z)); vec3 t = mix(vec3(1., .72, .2), vec3(.70, .08, .22) * (.9 + .2 * nz2.x), s); float r = abs(abs(fract(vWP.x / 2.4) - .5) * 2.4 - abs(vWP.z)); t = mix(t, vec3(1., .74, .26), smoothstep(.07, .04, abs(r - .35)) * s); c = t; g = vec2(0.); gl = .1; }`,
  cerchi: `if (N.y > .5) { float r = length(vec2(vWP.x, (vWP.z - 1.4 * -1.) * 1.9)), l = min(abs(r - 7.), min(abs(r - 7.5), abs(r - 11.))), a = max(fwidth(r), .01), k = 1. - smoothstep(.06, .06 + a, l); c = mix(c, uP[2], k); glow += k * .35; }`,
  moon: `if (N.y > .5) { vec4 k = pietre(vWP.xz * .8 + 3.); float r = .10 + .22 * h21(k.zw), l = length(vK), i = smoothstep(r, r - .06, l), o = smoothstep(r + .10, r + .02, l) * (1. - i); c = mix(c, c * .72, i); c = mix(c, uP[2], o * .6); g += vK / max(l, .01) * (i * -.45 * smoothstep(0., r, l) + o * .5); } gl = .25;`,
  grotta: `gl = .55; if (N.y > .5) { vec4 k = pietre(vWP.xz * vec2(1.1, 1.4)); float h = h21(k.zw), l = smoothstep(.17, .05, length(vK)) * step(.8, h); c = mix(c, uP[2], l); glow += l * (.55 + .35 * sin(uTime * 1.3 + h * 40.)); }`,
  forge: `gl = .35; if (N.y > .5) { vec4 k = pietre(vWP.xz * vec2(.7, .8) + nz.xy * .3); float ard = (1. - smoothstep(0., .06, k.y)) * smoothstep(.45, .62, nz.x); c = mix(c * (.8 + .4 * h21(k.zw)), uP[5], ard); glow = ard * 1.5; g = gStone * .5; }`,
};
const CAPPA = { meadow: 'meadow', forest: 'meadow', night: 'meadow', sea: 'sea', candy: 'candy', ice: 'ice', clock: 'tavole', clockboss: 'tavole+cerchi', void: 'lastre+cerchi', boss: 'lastre+boss', castle: 'ice', moon: 'moon', forge: 'forge', roots: 'meadow', cave: 'grotta', dawn: 'meadow', echo: 'lastre+cerchi' };
export function aggiungiCappa(n, v, code) { CAPPA[n] = v; if (code) Object.assign(CAPPE, code); }
export function terreno(theme) {
  const T = TERRE[theme], m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }), uP = { value: T.slice(0, 6).map(C) };
  m.onBeforeCompile = s => {
    bind(s); s.uniforms.uP = uP; s.vertexShader = VERT(0, 0)(s.vertexShader);
    s.fragmentShader = FRAG(`float gl = .1, glow = 0.;
      if (vPat.x < .75) { // 0 roccia, .5 cappa, 1 assi e cornici
        vec2 q = vec2(vWP.x + vWP.z * .83, vWP.y); vec2 g = vec2(0.); vec3 c; float dz = vPat.y * 16.; vec3 nz = texture2D(uNoise, q * .055).rgb, nz2 = texture2D(uNoise, (N.y > .5 ? vWP.xz : q) * .13 + .3).rgb;
        if (vPat.x < .25) { ${ROCCE[T[6]]} g *= smoothstep(-.95, -.2, N.y); c *= mix(.42, 1., smoothstep(.05, .75, dz)); vec3 X = normalize(cross(vec3(0., 1., .001), N)), Y = cross(N, X); N = normalize(N + X * g.x + Y * g.y); }
        else { if (N.y > .5) { nz = texture2D(uNoise, vWP.xz * .06).rgb; } ${CAPPE.base} ${CAPPE.lato} ${CAPPA[theme].split('+').map(k => CAPPE[k]).join('\n')} vec3 X = normalize(vec3(N.y, -N.x, 0.) + vec3(1e-4, 0., 0.)), Y = N.y > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.); N = normalize(N + X * g.x + Y * g.y); }
        diffuseColor.rgb = c * vColor.rgb; // il colore nei vertici porta solo l'ombra d'angolo
      } else gl = .35;`, LUCE('gl').replace('gl = gl,', ''), `outgoingLight += diffuseColor.rgb * ((1. - vColor.a) * uGlow + glow * 1.6);`)(s.fragmentShader)
      .replace('vec3 nebbia(', `uniform vec3 uP[6]; vec2 gStone, vK;
      // celle: x = distanza dal centro, y = distanza dal bordo, zw = nome della cella; gStone = pendenza tonda
      vec4 pietre(vec2 p){ vec2 n = floor(p), f = fract(p), mr, mg; float md = 8.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = h22(n + g) * .76 + .12, r = g + o - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
        float b = 8.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = mg + vec2(float(i), float(j)), o = h22(n + g) * .76 + .12, r = g + o - f; vec2 w = r - mr; if (dot(w, w) > 1e-4) { float e = dot(.5 * (mr + r), normalize(w)); b = b > 7. ? e : -log(exp(-14. * b) + exp(-14. * e)) / 14.; } }
        float l = sqrt(md); vK = -mr; gStone = -mr / max(l, .05) * (1. - smoothstep(.04, .34, b)); return vec4(l, b, n + mg); }
vec3 nebbia(`);
  };
  m.customProgramCacheKey = () => 'terra' + theme; return m;
}
