/** Cielo, vulcano in eruzione, luci e neve che cade: tutto ciò che segue la camera. */
import * as THREE from 'three';
import { CRATER, FOG } from './config';
import { makeRng, noise2 } from './math';

/** Sprite morbido usato per fumo e bagliori. */
export function softTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = makeRng(5);
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = r() * 26, rad = 16 + r() * 22;
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,.2)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

export class Scenery {
  readonly sun = new THREE.DirectionalLight(0xffa261, 2.3);
  private backdrop = new THREE.Group();
  private time = { value: 0 };
  private rage = { value: 0 };
  private smoke: { m: THREE.Sprite; t: number; x: number; k: number }[] = [];
  private flakes: THREE.Points;
  private flakeCenter = { value: new THREE.Vector3() };
  private glow: THREE.Sprite;

  constructor(private scene: THREE.Scene) {
    scene.fog = new THREE.Fog(FOG.color, FOG.near, FOG.far);
    scene.add(new THREE.HemisphereLight(0x7f9cff, 0x3a2f5c, 1.5));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -26;
    sc.right = sc.top = 26;
    sc.near = 5;
    sc.far = 150;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun, this.sun.target);
    scene.add(this.backdrop);

    this.buildSky();
    this.buildVolcano();
    const tex = softTexture();
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: new THREE.Color(1.3, 0.3, 0.06), blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false, transparent: true,
    }));
    this.glow.scale.set(420, 340, 1);
    this.glow.position.set(CRATER.x, CRATER.y + 25, CRATER.z + 20);
    this.glow.renderOrder = -7;
    this.backdrop.add(this.glow);
    this.buildSmoke(tex);
    this.buildFountain();
    this.flakes = this.buildFlakes();
    scene.add(this.flakes);
  }

  private buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: {
        uFog: { value: new THREE.Color(FOG.color) },
        uDir: { value: new THREE.Vector3(CRATER.x, CRATER.y, CRATER.z).normalize() },
        uRage: this.rage,
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `
        varying vec3 vP; uniform vec3 uFog, uDir; uniform float uRage;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9,78.2,37.7)))*43758.5); }
        void main(){
          vec3 d = normalize(vP);
          float e = d.y;
          vec3 top = vec3(.018,.03,.11), midc = vec3(.12,.085,.21);
          vec3 c = mix(uFog, midc, smoothstep(-.12,.2,e));
          c = mix(c, top, smoothstep(.12,.65,e));
          float g = max(0., dot(d, uDir));
          c += vec3(1.,.27,.06) * (pow(g, 22.)*(.34+uRage*.35) + pow(g,4.)*.09) * smoothstep(-.22,.05,e);
          vec3 cell = floor(d*190.);
          float st = step(.9972, h(cell)) * smoothstep(.2,.5,e);
          c += st * vec3(.6,.7,.9) * h(cell+3.);
          gl_FragColor = vec4(c,1.);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 20), mat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.backdrop.add(sky);
  }

  private buildVolcano() {
    const H = 520, R = 640;
    const geo = new THREE.CylinderGeometry(52, R, H, 96, 40, true);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x), t = (y + H / 2) / H;
      const concave = 1 - 0.36 * Math.sin(Math.PI * t);
      const px = Math.cos(a) * 5, pz = Math.sin(a) * 5;
      const ridge = Math.abs(noise2(px + 20 + t * 2, pz + 20) - 0.5) * 2;
      const n = 1 + (ridge - 0.4) * 0.3 * (1 - t * 0.6) + (noise2(px * 4 + 50, pz * 4 + t * 9) - 0.5) * 0.12;
      p.setXYZ(i, x * concave * n, y + (t > 0.98 ? (noise2(px * 2, pz * 2 + 9) - 0.5) * 34 : 0), z * concave * n);
    }
    geo.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      fog: false,
      uniforms: { uTime: this.time, uRage: this.rage, uFog: { value: new THREE.Color(FOG.color) } },
      vertexShader: `varying vec3 vP, vN; varying float vA;
        void main(){ vP = position; vN = normal; vA = atan(position.z, position.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `
        varying vec3 vP, vN; varying float vA; uniform float uTime, uRage; uniform vec3 uFog;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          float t = (vP.y + 260.) / 520.;
          vec3 N = normalize(vN);
          float snow = smoothstep(.42,.62, n(vec2(vA*22., vP.y*.028)) * .6 + N.y * .8) * smoothstep(1.,.82,t);
          vec3 c = mix(vec3(.035,.025,.045), vec3(.13,.15,.3), snow);
          c *= .55 + .6*max(0., dot(N, normalize(vec3(.5,.6,.5))));
          // Riverbero caldo vicino al cratere.
          c += vec3(.8,.13,.02) * pow(max(t,0.), 7.) * (.5 + uRage*.6);
          // Colate: vene che serpeggiano dal cratere verso valle.
          float w = vA*7. + (n(vec2(vP.y*.02, 3.))-.5)*1.5 + (n(vec2(vP.y*.07, 8.))-.5)*.35;
          float id = floor(w), len = .25 + h(vec2(id,4.))*.55;
          float vein = smoothstep(.1*t+.03, .0, abs(fract(w)-.5)) * smoothstep(1.-len, 1.-len+.2, t);
          float pulse = .75 + .4*n(vec2(vP.y*.05 + uTime*1.1, id*7.));
          c += vec3(2.6,.34,.03) * vein * pulse;
          c = mix(uFog, c, smoothstep(.16,.62,t)*.92);
          gl_FragColor = vec4(c,1.);
        }`,
    });
    const cone = new THREE.Mesh(geo, mat);
    cone.position.set(CRATER.x, CRATER.y - H / 2, CRATER.z);
    cone.renderOrder = -8;
    cone.frustumCulled = false;
    this.backdrop.add(cone);
  }

  private buildSmoke(tex: THREE.Texture) {
    const r = makeRng(11);
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false, rotation: r() * 6.28,
      }));
      m.renderOrder = -9;
      this.backdrop.add(m);
      this.smoke.push({ m, t: i / 30, x: r() - 0.5, k: 0.7 + r() * 0.6 });
    }
  }

  private buildFountain() {
    const N = 420, r = makeRng(3);
    const geo = new THREE.BufferGeometry();
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < N * 4; i++) seed[i] = r();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: this.time, uRage: this.rage },
      vertexShader: `
        attribute vec4 aSeed; uniform float uTime, uRage; varying float vL;
        void main(){
          float T = 5. + aSeed.w*3.;
          float t = fract(uTime/T + aSeed.x) * T;
          float a = aSeed.y*6.283, sp = 6. + aSeed.z*26.;
          float up = (48. + aSeed.w*58.) * (.75 + .45*uRage);
          vec3 p = vec3(cos(a)*sp*t, up*t - 15.*t*t, sin(a)*sp*t*.5);
          vL = 1. - t/T;
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_PointSize = (3. + aSeed.z*5.) * (.4+vL);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vL;
        void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard;
          gl_FragColor = vec4(mix(vec3(1.6,.18,.02), vec3(3.,.85,.12), vL)*vL, 1.); }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.position.set(CRATER.x, CRATER.y - 8, CRATER.z);
    pts.frustumCulled = false;
    pts.renderOrder = -6;
    this.backdrop.add(pts);
  }

  private buildFlakes() {
    const N = 2600, r = makeRng(8);
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = r();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // La nevicata è una scatola che si ripete attorno alla camera.
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: this.time, uC: this.flakeCenter, uPx: { value: 1 } },
      vertexShader: `
        uniform float uTime, uPx; uniform vec3 uC; varying float vA;
        void main(){
          vec3 B = vec3(70.,40.,80.);
          vec3 p = position*B + vec3(sin(uTime*.7+position.y*40.)*1.2 - uTime*2.2, -uTime*4.5, 0.);
          p = mod(p - uC + B*.5, B) - B*.5;
          vec4 mv = viewMatrix * vec4(p + uC, 1.);
          float d = -mv.z;
          vA = smoothstep(1.,5.,d) * smoothstep(42.,18.,d);
          gl_PointSize = uPx * (2.2 + position.x*2.) * 14. / max(d, 2.);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; void main(){
        float a = smoothstep(.5,.1,length(gl_PointCoord-.5))*vA*.75; if(a<.01) discard;
        gl_FragColor = vec4(.95,.93,1.,a); }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }

  /** `rage` in [0,1]: intensità dell'eruzione in questo momento. */
  update(dt: number, cam: THREE.Camera, focus: THREE.Vector3, rage: number, pixelRatio: number) {
    this.time.value += dt;
    this.rage.value += (rage - this.rage.value) * Math.min(1, dt * 3);
    const R = this.rage.value;
    this.backdrop.position.copy(cam.position);
    this.flakeCenter.value.copy(cam.position);
    (this.flakes.material as THREE.ShaderMaterial).uniforms.uPx.value = pixelRatio;
    this.sun.target.position.copy(focus);
    this.sun.position.set(focus.x - 26, focus.y + 46, focus.z - 58);
    const flicker = Math.sin(this.time.value * 9) * 0.05 + Math.sin(this.time.value * 23) * 0.03;
    this.sun.intensity = 2.3 + R * 1.2 + flicker * (1 + R);
    this.glow.material.opacity = 0.5 + R * 0.4 + flicker;
    for (const p of this.smoke) {
      p.t = (p.t + dt * 0.022 * (1 + R)) % 1;
      const t = p.t, size = (90 + t * 420) * p.k;
      p.m.position.set(CRATER.x + p.x * 60 + t * t * 420 + p.x * t * 170, CRATER.y + 5 + t * 430, CRATER.z - 30);
      p.m.scale.set(size, size, 1);
      p.m.material.rotation += dt * 0.05 * p.x;
      const heat = Math.max(0, 1 - t * 3.6) * (0.7 + R * 0.8);
      p.m.material.color.setRGB(0.1 + heat * 0.95, 0.07 + heat * 0.23, 0.1 + heat * 0.05);
      p.m.material.opacity = Math.min(1, t * 14) * (1 - t) * 0.85;
    }
  }

  get fog() { return this.scene.fog as THREE.Fog; }
}
