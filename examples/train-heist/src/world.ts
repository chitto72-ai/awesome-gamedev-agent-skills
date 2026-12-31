import * as THREE from 'three';
import { Kit, solid } from './geo.ts';
import { cactusGeometry, rockGeometry } from './models.ts';

const CHUNK = 120, COUNT = 5, TOTAL = CHUNK * COUNT, GORGE = 90;
export const HAZE = 0xe8935a;
export const SUN = new THREE.Vector3(0.42, 0.24, -0.88).normalize();
const SUN_DISC = new THREE.Vector3(0.4, 0.15, -0.9).normalize();

const mod = (a: number, n: number): number => ((a % n) + n) % n;
function rng(seed: number): () => number {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const gorge = { value: new THREE.Vector2(-9999, -9999) };
/** Taglia terreno e oggetti dove passa la gola del ponte. */
function cut<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGorge = gorge;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGz;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 gw=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          gw=instanceMatrix*gw;
        #endif
        vGz=(modelMatrix*gw).z;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGz; uniform vec2 uGorge;')
      .replace('void main() {', 'void main() {\n if(vGz<uGorge.x && vGz>uGorge.y) discard;');
  };
  return m;
}

function sandTexture(): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, r = rng(7);
  g.fillStyle = '#c98a55'; g.fillRect(0, 0, S, S);
  // Ogni macchia è disegnata anche oltre i bordi: la texture si ripete senza giunture.
  const blob = (x: number, y: number, w: number, h: number, col: string): void => {
    g.fillStyle = col;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.beginPath(); g.ellipse(x + dx, y + dy, w, h, 0, 0, 7); g.fill(); }
  };
  for (let i = 0; i < 70; i++) blob(r() * S, r() * S, 20 + r() * 60, 8 + r() * 26, r() > 0.5 ? 'rgba(226,166,108,.10)' : 'rgba(150,84,48,.09)');
  for (let i = 0; i < 1100; i++) { const q = r() * 1.9 + 0.5; blob(r() * S, r() * S, q, q * 0.8, r() > 0.45 ? 'rgba(104,54,32,.42)' : 'rgba(255,214,160,.4)'); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

function sky(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN_DISC } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
        vec3 c=mix(vec3(.95,.40,.13),vec3(.72,.22,.14),smoothstep(0.,.16,y));
        c=mix(c,vec3(.27,.13,.27),smoothstep(.12,.42,y)); c=mix(c,vec3(.05,.07,.20),smoothstep(.36,.95,y));
        float s=max(dot(v,sun),0.);
        vec2 q=v.xz/(y+.12); float cl=n(q*vec2(.7,2.4))*.6+n(q*vec2(1.6,5.2))*.4;
        cl=smoothstep(.52,.8,cl)*smoothstep(.03,.14,y)*(1.-smoothstep(.5,.9,y));
        c=mix(c,mix(vec3(.62,.24,.27),vec3(1.5,.78,.36),pow(s,5.)),cl*.75);
        c+=vec3(1.,.42,.1)*pow(s,8.)*.28+vec3(1.,.62,.25)*pow(s,90.)*.8;
        c=mix(c,vec3(3.2,2.5,1.5),smoothstep(.9966,.9972,s));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), m);
  o.renderOrder = -10; o.frustumCulled = false;
  return o;
}

function mesas(): THREE.Mesh {
  const k = new Kit(), r = rng(33);
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI * 0.95 + (i / 26) * Math.PI * 1.9, d = 560 + r() * 160, w = 28 + r() * 60, h = 26 + r() * 62;
    const x = Math.sin(a) * d, z = -Math.cos(a) * d;
    // Corridoio libero davanti al sole
    if (Math.abs(a - Math.atan2(SUN.x, -SUN.z)) < 0.24) continue;
    const c = new THREE.Color(0x9c4a3c).lerp(new THREE.Color(HAZE), (d - 480) / 330).getHex();
    k.cyl(w * 0.72, w, h, c, x, h / 2 - 2, z, 0, r() * 3, 0, 7).cyl(w * 0.66, w * 0.7, h * 0.3, c, x, h * 1.12, z, 0, r() * 3, 0, 7);
  }
  const m = new THREE.Mesh(k.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
  m.frustumCulled = false;
  return m;
}

/** Profilo periodico lungo tutto l'anello di chunk: le giunture combaciano. */
const wave = (s: number, a: number, b: number, c: number): number => {
  const w = (s / TOTAL) * Math.PI * 2;
  return Math.sin(w * 3 + a) * 0.5 + Math.sin(w * 8 + b) * 0.32 + Math.sin(w * 23 + c) * 0.18;
};

function cliff(side: 1 | -1, start: number): THREE.BufferGeometry {
  const N = 26, pos: number[] = [], col: number[] = [];
  const strata = [0xc9693f, 0x9f4129, 0xd98350, 0xb4502f, 0x8a3626, 0xd1743f, 0xe09a63].map((c) => new THREE.Color(c));
  const rows = 7;
  const pt = (i: number, j: number): [number, number, number] => {
    const s = start + (i / N) * CHUNK, sn = mod(s, TOTAL);
    const w = wave(sn, side, 2 * side, 4), h = side < 0 ? 27 + wave(sn, 1, 5, 2) * 17 : Math.max(2.5, 8 + wave(sn, 4, 0, 1) * 13);
    const base = side < 0 ? 27 + w * 9 : 40 + w * 11;
    const step = Math.floor((j + 1) / 2) * 2.6 + j * 0.7;
    return [side * (base + step + Math.sin(sn * 0.9 + j * 2.1) * 0.7), (j / rows) * h + (j ? Math.sin(sn * 0.55 + j) * 0.5 : -1), -(s - start)];
  };
  const tri = (a: number[], b: number[], c: number[], q: THREE.Color): void => { for (const p of [a, b, c]) { pos.push(...p); col.push(q.r, q.g, q.b); } };
  for (let i = 0; i < N; i++) for (let j = 0; j < rows; j++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1), q = strata[j % strata.length]!;
    if (side < 0) { tri(a, b, c, q); tri(a, c, d, q); } else { tri(a, c, b, q); tri(a, d, c, q); }
  }
  for (let i = 0; i < N; i++) {
    // Altopiano sopra la parete
    const a = pt(i, rows), b = pt(i + 1, rows), c = [b[0] + side * 40, b[1] + 1, b[2]], d = [a[0] + side * 40, a[1] + 1, a[2]], q = strata[6]!;
    if (side < 0) { tri(a, b, c, q); tri(a, c, d, q); } else { tri(a, c, b, q); tri(a, d, c, q); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export class World {
  root = new THREE.Group();
  sun = new THREE.DirectionalLight(0xffb878, 3.6);
  private far = new THREE.Group();
  private chunks: { g: THREE.Group; base: number }[] = [];
  private ground: THREE.Mesh;
  private sand: THREE.CanvasTexture;
  private sleepers: THREE.Object3D;
  private bridge = new THREE.Group();

  constructor() {
    this.far.add(sky(), mesas());
    this.root.add(this.far, new THREE.HemisphereLight(0xb9a8d8, 0xc87848, 1.9));
    const fill = new THREE.DirectionalLight(0xc9a4c0, 1.1);
    fill.position.set(0.6, 0.9, 1);
    this.root.add(fill, this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    const c = this.sun.shadow.camera;
    c.left = -26; c.right = 26; c.top = 24; c.bottom = -20; c.near = 1; c.far = 130;

    this.sand = sandTexture();
    this.sand.repeat.set(50, 90);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 900), cut(new THREE.MeshLambertMaterial({ map: this.sand })));
    this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true;
    this.root.add(this.ground);

    // Binari, traversine e massicciata
    const rails = new Kit();
    // Segmenti corti: triangoli lunghi centinaia di metri perdono precisione di profondità
    for (const x of [-0.78, 0.78]) for (let i = 0; i < 30; i++) rails.box(0.1, 0.14, 30, 0x8c8a90, x, 0.17, 120 - i * 30);
    this.root.add(rails.mesh());
    const bed = new THREE.Mesh(new Kit().box(3.7, 0.07, 900, 0x8a5f48, 0, 0.02, -300).geometry(), cut(solid.clone()));
    bed.receiveShadow = true;
    const n = 420, sl = new THREE.InstancedMesh(new Kit().box(2.4, 0.12, 0.28, 0x4a2f20, 0, 0.07).geometry(), solid, n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) sl.setMatrixAt(i, m.makeTranslation(0, 0, 40 - i));
    sl.receiveShadow = true; sl.frustumCulled = false;
    this.sleepers = sl;
    this.root.add(bed, sl);
    this.buildChunks();
    this.buildBridge();
  }

  private buildChunks(): void {
    const mat = cut(solid.clone());
    const cacti = [1, 2, 3, 4].map(cactusGeometry), rocks = [1, 2, 3].map((s) => rockGeometry(s));
    const bush = new Kit();
    for (let i = 0; i < 9; i++) bush.cone(0.09, 0.8, i % 2 ? 0x9a8a48 : 0x7f7a3e, Math.cos(i * 0.7) * 0.2, 0.32, Math.sin(i * 0.7) * 0.2, Math.sin(i * 0.7) * 0.6, 0, -Math.cos(i * 0.7) * 0.6, 4);
    const tuft = bush.geometry();
    const pole = new Kit().cyl(0.09, 0.13, 7, 0x5c3a22, 0, 3.5, 0, 0, 0, 0, 6).box(1.9, 0.13, 0.13, 0x5c3a22, 0, 6.4).box(0.09, 0.2, 0.09, 0xd8e4d8, -0.8, 6.56).box(0.09, 0.2, 0.09, 0xd8e4d8, 0.8, 6.56)
      .box(0.02, 0.02, 40, 0x2f2522, -0.8, 6.6, -20).box(0.02, 0.02, 40, 0x2f2522, 0.8, 6.6, -20).geometry();
    for (let c = 0; c < COUNT; c++) {
      const g = new THREE.Group(), r = rng(100 + c);
      const place = (geo: THREE.BufferGeometry, n: number, f: (i: number) => [x: number, z: number, scale: number], shadow = true): void => {
        const im = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D();
        for (let i = 0; i < n; i++) {
          const [x, z, s] = f(i);
          o.position.set(x, 0, z); o.rotation.y = geo === pole ? 0 : r() * 6.3; o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
        }
        im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im);
      };
      const off = (): number => (r() < 0.42 ? -(6.5 + r() * 15) : 19 + r() * 17);
      cacti.forEach((geo) => place(geo, 5, () => [off(), -r() * CHUNK, 0.8 + r() * 0.7]));
      rocks.forEach((geo) => place(geo, 6, () => [off(), -r() * CHUNK, 0.5 + r() * r() * 3]));
      place(tuft, 46, () => [r() < 0.4 ? -(3 + r() * 20) : 3 + r() * 32, -r() * CHUNK, 0.5 + r() * 0.8], false);
      place(pole, 3, (i) => [-5.2, -i * 40, 1]);
      for (const side of [-1, 1] as const) { const w = new THREE.Mesh(cliff(side, c * CHUNK), mat); w.receiveShadow = false; g.add(w); }
      this.chunks.push({ g, base: c * CHUNK });
      this.root.add(g);
    }
  }

  private buildBridge(): void {
    const k = new Kit(), D = 46;
    // Pareti e fondo della gola
    const bands = [0xb4502f, 0x9f4129, 0xc9693f, 0x8a3626, 0x6f2b22];
    for (let j = 0; j < 5; j++) for (let i = -9; i <= 9; i++) {
      const y = -(j + 0.5) * (D / 5), inset = j * 1.6 + Math.sin(i * 2.3 + j) * 1.3;
      k.box(21, D / 5 + 0.1, 8, bands[j]!, i * 20, y, -GORGE - 4 + inset + 1.5).box(21, D / 5 + 0.1, 8, bands[j]!, i * 20, y, 4 - inset - 1.5);
    }
    k.box(400, 1, GORGE + 10, 0x5a2a24, 0, -D, -GORGE / 2).box(400, 0.4, 16, 0x3f6f78, 0, -D + 0.8, -GORGE / 2);
    // Traliccio in legno
    k.box(4.4, 0.35, GORGE + 4, 0x5c3a22, 0, -0.2, -GORGE / 2);
    for (const x of [-2.1, 2.1]) k.box(0.12, 0.12, GORGE, 0x6b4429, x, 1.1, -GORGE / 2);
    for (let z = 3; z < GORGE; z += 6) {
      for (const x of [-1, 1]) k.box(0.4, D, 0.4, 0x6b4429, x * 3.6, -D / 2, -z, 0, 0, x * 0.1).box(0.12, 1.2, 0.12, 0x6b4429, x * 2.1, 0.5, -z);
      for (let y = 5; y < D; y += 9) k.box(4 + y * 0.17, 0.3, 0.3, 0x5c3a22, 0, -y, -z).box(0.22, 0.22, 10.8, 0x5c3a22, -2.4 - y * 0.08, -y, -z - 3, 0.95);
    }
    const m = k.mesh(); m.castShadow = false; m.frustumCulled = false;
    // Archi segnaletici rossi all'ingresso: si vedono da lontano
    const gate = new Kit();
    for (const x of [-3.4, 3.4]) gate.box(0.5, 9, 0.5, 0x8f2620, x, 4.5, 0);
    gate.box(8.4, 0.7, 0.6, 0x8f2620, 0, 8.6, 0).box(6, 1.1, 0.2, 0xf0d9a8, 0, 7.6, 0.2);
    this.bridge.add(m, gate.mesh());
    this.root.add(this.bridge);
  }

  /** dist = metri percorsi; camS = posizione camera lungo il treno; edge = inizio della gola. */
  update(dist: number, cam: THREE.Vector3, edge: number, focus: THREE.Vector3): void {
    const camS = -cam.z;
    for (const c of this.chunks) c.g.position.z = -(mod(c.base - dist - camS + CHUNK + 20, TOTAL) - CHUNK - 20 + camS);
    this.ground.position.z = -(camS + 330);
    this.sand.offset.y = mod((dist + camS) / 10, 1);
    this.sleepers.position.z = -Math.floor(camS) + mod(dist, 1);
    this.far.position.set(cam.x, 0, cam.z);
    const on = edge < camS + 700;
    this.bridge.visible = on;
    this.bridge.position.z = -edge;
    if (on) gorge.value.set(-edge, -edge - GORGE); else gorge.value.set(-9999, -9999);
    // Ombra agganciata a passi interi per evitare tremolii
    this.sun.target.position.set(Math.round(focus.x), 1, Math.round(focus.z - 6));
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 60);
  }
}
