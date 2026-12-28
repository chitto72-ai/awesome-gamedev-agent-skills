// La catena finale: scena a risoluzione variabile (senza mai riallocare), occlusione, profondità di campo,
// raggi, bagliore, colore e un ricampionamento nitido fino ai pixel dello schermo.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const V2 = THREE.Vector2, HF = { type: THREE.HalfFloatType, depthBuffer: false };
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mat = (fragmentShader, u, o) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, toneMapped: false, ...o });
const LIN = 'uniform vec2 nf; float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }';

export class Resa {
  constructor(r, scene, cam) {
    Object.assign(this, { r, scene, cam, s: 1, tier: 3 }); this.q = new FullScreenQuad(); this.nf = new V2(cam.near, cam.far); const S = this.S = new V2(1, 1), nf = this.nf;
    // metà risoluzione: colore + sfocatura voluta in alfa
    this.mHalf = mat(`${LIN} uniform sampler2D t, d; uniform vec2 S, px; uniform vec4 fuoco; void main(){ vec2 m = S - px; vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.) * px; vec3 k = min(texture2D(t, min(vUv * S + o, m)).rgb, vec3(24.)); float q = 1. / (1. + max(k.r, max(k.g, k.b))); c += k * q; w += q; }
      float z = lin(texture2D(d, min(vUv * S, m)).r); gl_FragColor = vec4(c / w, clamp(max(smoothstep(fuoco.x, fuoco.y, z) * fuoco.w, smoothstep(fuoco.z, fuoco.z * .45, z)), 0., 1.)); }`, { t: null, d: null, S, px: new V2(), nf, fuoco: new THREE.Vector4(30, 90, 9, 1) });
    this.mDof = mat(`uniform sampler2D t; uniform vec2 px; void main(){ vec4 c = texture2D(t, vUv); vec3 a = c.rgb; float w = 1., R = max(c.a, .3) * 3.4; for (int i = 1; i < 17; i++) { float f = float(i), r = sqrt(f / 17.) * R, g = f * 2.39996; vec4 k = texture2D(t, vUv + vec2(cos(g), sin(g)) * r * px); float q = smoothstep(0., .22, k.a) + .001; a += k.rgb * q; w += q; } gl_FragColor = vec4(a / w, c.a); }`, { t: null, px: new V2() });
    this.mPre = mat(`uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.) * px; c += texture2D(t, vUv + o).rgb; } c *= .25; float l = max(c.r, max(c.g, c.b)), k = clamp(l - th + .15, 0., .3); k = max(k * k / .6, l - th) / max(l, 1e-4); gl_FragColor = vec4(c * max(k, 0.), 1.); }`, { t: null, px: new V2(), th: 1 });
    this.mDown = mat(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.; for (int i = 0; i < 4; i++) c += texture2D(t, vUv + vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.) * px).rgb; gl_FragColor = vec4(c / 8., 1.); }`, { t: null, px: new V2() });
    this.mUp = mat(`uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.); c += texture2D(t, vUv + o * px * .75).rgb * 2. + texture2D(t, vUv + (i < 2 ? vec2(o.x, 0.) : vec2(0., o.x)) * px * 1.5).rgb; } gl_FragColor = vec4(c / 12. * k, 1.); }`, { t: null, px: new V2(), k: 1 }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    // raggi: il cielo vicino al sole filtra tra le sagome
    this.mRay = mat(`uniform sampler2D t, d; uniform vec2 S, sun; uniform float primo, len, asp; void main(){ vec2 v = (sun - vUv) * len; vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 10; i++) { float f = float(i) / 10.; vec2 p = clamp(vUv + v * f, 0., 1.); vec3 k; if (primo > .5) { float z = texture2D(d, p * S * .998).r; vec2 q = (p - sun) * vec2(asp, 1.); k = step(.9999, z) * min(texture2D(t, p).rgb, vec3(1.6)) * exp(-dot(q, q) * 5.); } else k = texture2D(t, p).rgb; float g = 1. - f * .5; c += k * g; w += g; } gl_FragColor = vec4(c / w, 1.); }`, { t: null, d: null, S, sun: new V2(), primo: 1, len: .3, asp: 1.7 });
    // occlusione dalla profondità: scurisce incavi e appoggi
    this.mAO = mat(`${LIN} uniform sampler2D d; uniform vec2 S, px; uniform float foc; void main(){ float z = lin(texture2D(d, vUv * S).r), a = 0.; if (z > 70.) { gl_FragColor = vec4(1.); return; } vec2 cella = mod(gl_FragCoord.xy, 4.); float j = mod(cella.x * 5. + cella.y * 7. + floor(cella.y * .5) * 3., 16.) / 16. * 6.283, R = foc * .62 / z; for (int i = 0; i < 10; i++) { float f = (float(i) + .5) / 10., g = float(i) * 2.39996 + j; vec2 o = vec2(cos(g) * px.x / px.y, sin(g)) * f * R; float z1 = lin(texture2D(d, min((vUv + o) * S, S - px)).r), z2 = lin(texture2D(d, min((vUv - o) * S, S - px)).r); float e = (z - z1) + (z - z2), w = .62 * f + .08; a += clamp(e / w, 0., 1.) * smoothstep(3.2, .6, max(z - z1, z - z2)); } gl_FragColor = vec4(vec3(1. - a / 10. * .95), 1.); }`, { d: null, S, px: new V2(), nf, foc: 1 });
    this.mFin = mat(`uniform sampler2D t, dof, bl, ray, ao; uniform vec2 S, res, px2; uniform vec4 flash; uniform vec3 fr, omb, luc; uniform float expo, bloom, dash, sat, con, kr, kd, ka, sharp, time;
      vec3 S1(vec2 u){ return texture2D(t, clamp(u, vec2(0.), vec2(1.) - .5 / (res * S)) * S).rgb; }
      // Catmull-Rom in cinque letture: ingrandisce senza quadretti e senza sfocare
      vec3 cat(vec2 u){ vec2 R = res * S, p = u * R, c = floor(p - .5) + .5, f = p - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2; vec2 a = (c - 1.) / R, b = (c + w2 / w12) / R, d = (c + 2.) / R;
        vec3 q = S1(vec2(b.x, a.y)) * w12.x * w0.y + S1(vec2(a.x, b.y)) * w0.x * w12.y + S1(b) * w12.x * w12.y + S1(vec2(d.x, b.y)) * w3.x * w12.y + S1(vec2(b.x, d.y)) * w12.x * w3.y; float w = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y; return max(q / w, 0.); }
      vec3 tono(vec3 c){ float s = .76, x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < s) return c; float d = 1. - s, n = 1. - d * d / (p + d - s); c *= n / p; return mix(c, vec3(n), 1. - 1. / (.12 * (p - n) + 1.)); }
      void main(){ vec2 p = vUv - .5; float r2 = dot(p, p); vec2 o = p * r2 * dash * .016; vec3 c = sharp > 0. ? cat(vUv) : S1(vUv); if (dash > .05) c = vec3(S1(vUv - o).r, c.g, S1(vUv + o).b);
        if (kd > 0.) { vec4 b = texture2D(dof, vUv); c = mix(c, b.rgb, smoothstep(.04, .55, b.a) * kd); }
        if (ka > 0.) { float a = 0.; for (int i = 0; i < 4; i++) a += texture2D(ao, vUv + (vec2(float(i & 1), float(i >> 1)) - .5) * 2. * px2).r; c *= mix(vec3(1.), mix(vec3(.30, .20, .46), vec3(1.), a * .25), ka); }
        if (kr > 0.) c += texture2D(ray, vUv).rgb * fr * kr; c += texture2D(bl, vUv).rgb * bloom; c = tono(c * expo);
        float l = dot(c, vec3(.25, .62, .13)); c = max(mix(vec3(l), c, sat), 0.); c = mix(c * mix(omb, vec3(1.), smoothstep(0., .42, l)), c * luc, smoothstep(.35, .95, l));
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); c = mix(c, c * c * (3. - 2. * c), con); c *= mix(vec3(1.), vec3(.60, .52, .74), smoothstep(.10, .62, r2)); c = mix(c, flash.rgb, flash.a);
        float n = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))); gl_FragColor = vec4(c + (n - .5) / 255., 1.); }`,
      { t: null, dof: null, bl: null, ray: null, ao: null, S, res: new V2(), px2: new V2(), flash: new THREE.Vector4(1, 1, 1, 0), fr: new THREE.Color('#fff'), omb: new THREE.Color('#fff'), luc: new THREE.Color('#fff'), expo: 1, bloom: .3, dash: 0, sat: 1.06, con: .3, kr: 0, kd: 1, ka: 1, sharp: 1, time: 0 });
    this.grade = this.mFin; this.sun = new THREE.Vector3(0, .3, -1); this.kd = 1; this.kr = 1;
  }
  // w,h: pixel di schermo già moltiplicati per la densità
  size(w, h, max, samples) {
    const k = Math.min(1, Math.sqrt(max / (w * h))); w = Math.max(4, Math.round(w * k)); h = Math.max(4, Math.round(h * k)); if (this.rt && this.W === w && this.H === h && this.rt.samples === samples) return;
    this.free(); this.W = w; this.H = h; this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const d = (n, o = HF) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w / n)), Math.max(1, Math.round(h / n)), o); this.h1 = d(2); this.h2 = d(2); this.ao = d(2, { depthBuffer: false }); this.b = [4, 8, 16, 32, 64, 128].map(n => d(n)); this.r1 = d(4); this.r2 = d(4); this.scale(this.s);
  }
  free() { for (const t of [this.rt, this.h1, this.h2, this.ao, this.r1, this.r2, ...(this.b || [])]) { t?.depthTexture?.dispose(); t?.dispose(); } }
  scale(s) { this.s = s; const w = Math.round(this.W * s), h = Math.round(this.H * s); this.rt.viewport.set(0, 0, w, h); this.rt.scissor.set(0, 0, w, h); this.rt.scissorTest = true; this.S.set(w / this.W, h / this.H); }
  pass(m, to, u, auto = true) { for (const k in u) { const q = m.uniforms[k], v = u[k]; if (Array.isArray(v)) q.value.set(...v); else q.value = v; } this.q.material = m; this.r.autoClear = false; this.r.setRenderTarget(to); this.q.render(this.r); }
  render() {
    const { r, rt, W, H, tier } = this, tx = t => t.texture, px = t => [1 / t.width, 1 / t.height], A = this.mFin.uniforms; this.nf.set(this.cam.near, this.cam.far);
    r.autoClear = true; r.setRenderTarget(rt); r.render(this.scene, this.cam);
    this.pass(this.mHalf, this.h1, { t: tx(rt), d: rt.depthTexture, px: [.5 / W, .5 / H] }); const dof = tier > 1 && this.kd > 0; if (dof) this.pass(this.mDof, this.h2, { t: tx(this.h1), px: px(this.h1) });
    const ao = tier > 2; if (ao) this.pass(this.mAO, this.ao, { d: rt.depthTexture, px: px(this.ao), foc: 1 / (2 * Math.tan(this.cam.fov * Math.PI / 360)) });
    const b = this.b, n = tier ? b.length : 4; this.pass(this.mPre, b[0], { t: tx(this.h1), px: px(this.h1) }); for (let i = 1; i < n; i++) this.pass(this.mDown, b[i], { t: tx(b[i - 1]), px: px(b[i - 1]) }); for (let i = n - 1; i > 0; i--) this.pass(this.mUp, b[i - 1], { t: tx(b[i]), px: px(b[i]), k: .82 });
    let kr = 0; if (tier > 0 && this.kr > 0) { const v = this._v || (this._v = new THREE.Vector3()); v.copy(this.sun).normalize().multiplyScalar(100).add(this.cam.position).project(this.cam); if (v.z < 1) { kr = this.kr * Math.max(0, 1 - Math.max(0, Math.max(Math.abs(v.x), Math.abs(v.y)) - 1) * 1.1); if (kr > .01) { const s = [v.x * .5 + .5, v.y * .5 + .5]; this.pass(this.mRay, this.r1, { t: tx(this.h1), d: rt.depthTexture, sun: s, primo: 1, len: .85, asp: W / H }); this.pass(this.mRay, this.r2, { t: tx(this.r1), sun: s, primo: 0, len: .085 }); } else kr = 0; } }
    const out = r.getDrawingBufferSize(this._o || (this._o = new V2())); this.pass(this.mFin, null, { t: tx(rt), dof: dof ? tx(this.h2) : null, bl: tx(b[0]), ray: kr ? tx(this.r2) : null, ao: ao ? tx(this.ao) : null, res: [W, H], px2: [1 / this.ao.width, 1 / this.ao.height], kr, kd: dof ? this.kd : 0, ka: ao ? .85 : 0, sharp: out.x > W * this.s * 1.02 ? 1 : 0 });
  }
}
