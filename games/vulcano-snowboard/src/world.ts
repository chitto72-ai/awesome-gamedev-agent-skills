/** Rappresentazione 3D del percorso: neve a blocchi, lava, rampe, geyser, porte, massi. */
import * as THREE from 'three';
import { FOG, GOAL, HALF_W } from './config';
import {
  center, rampRel, snowRel, toWorldY,
  type Boulder, type Course, type Gate, type Geyser, type Ramp, type River,
} from './course';
import { clamp, makeRng, noise2, smooth } from './math';

const LEN = 64, WIDTH = 104, NX = 58, NS = 32, CHUNKS = 9;
const PINES = 14, ROCKS = 12, POLES = 4;

function snowTexture() {
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f1f3fb';
  g.fillRect(0, 0, N, N);
  const r = makeRng(21);
  // Pista battuta: righe sottili verso valle, cancellate a chiazze, più grana.
  for (let x = 0; x < N; x += 8) {
    g.fillStyle = 'rgba(120,135,185,.2)';
    g.fillRect(x, 0, 3, N);
  }
  for (let i = 0; i < 46; i++) {
    const x = r() * N, y = r() * N, w = 8 + r() * 26, h = 20 + r() * 60;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      const tone = i % 3 ? '244,246,253' : '176,188,222';
      gr.addColorStop(0, `rgba(${tone},.75)`);
      gr.addColorStop(1, `rgba(${tone},0)`);
      g.save();
      g.translate(x + ox, y + oy);
      g.scale(w, h);
      g.fillStyle = gr;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.55)' : 'rgba(105,120,170,.28)';
    g.fillRect(r() * N, r() * N, 1.5, 1.5 + r() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function rockGeometry(seed: number, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = noise2(x * 1.7 + seed + 9, y * 1.7 + z * 2.3 + 9) * 0.45 + 0.76;
    p.setXYZ(i, x * n, y * n, z * n);
  }
  g.computeVertexNormals();
  return g;
}

interface Chunk { idx: number; mesh: THREE.Mesh }

export class World {
  private chunks: Chunk[] = [];
  private pines: THREE.InstancedMesh;
  private rocks: THREE.InstancedMesh;
  private poles: THREE.InstancedMesh;
  private flags: THREE.InstancedMesh;
  private live = new Map<number, THREE.Object3D>();
  private dying: { o: THREE.Object3D; t: number }[] = [];
  private uTime = { value: 0 };
  private lavaMat: THREE.ShaderMaterial;
  private rockMat = new THREE.MeshStandardMaterial({ color: 0x4a4150, roughness: 0.95, flatShading: true });
  private rampMat = new THREE.MeshStandardMaterial({ color: 0x8a7a86, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
  private chevron = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.5, 1.9), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  private iceMat = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, roughness: 0.12, metalness: 0.1, emissive: 0x1b9fd0, emissiveIntensity: 0.9, transparent: true, opacity: 0.88 });
  private airMat = new THREE.MeshStandardMaterial({ color: 0xffe2a0, roughness: 0.15, emissive: 0xffa21a, emissiveIntensity: 1.3 });
  private hotMat: THREE.MeshStandardMaterial;
  private boulderGeo = [rockGeometry(1), rockGeometry(4), rockGeometry(7)];
  private curtainMat = new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false });
  private ventMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.6, 1.7), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  private lodge: THREE.Group;
  private record: THREE.Group;
  private popped = new Set<number>();
  private course!: Course;

  constructor(private scene: THREE.Scene) {
    const snow = new THREE.MeshStandardMaterial({ map: snowTexture(), roughness: 0.82, vertexColors: true });
    snow.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aHeat; varying float vHeat;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHeat;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.,.2,.03) * vHeat * vHeat * .85;
          diffuseColor.rgb *= 1. - vHeat*.45;`);
    };
    for (let i = 0; i < CHUNKS; i++) {
      const n = (NX + 1) * (NS + 1), g = new THREE.BufferGeometry();
      for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aHeat', 1]] as const) {
        g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
      }
      const idx: number[] = [];
      for (let b = 0; b < NS; b++) for (let a = 0; a < NX; a++) {
        const q = b * (NX + 1) + a;
        idx.push(q, q + 1, q + NX + 1, q + 1, q + NX + 2, q + NX + 1);
      }
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, snow);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.chunks.push({ idx: NaN, mesh });
    }

    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const m = new THREE.InstancedMesh(geo, mat, n * CHUNKS);
      m.frustumCulled = false;
      m.castShadow = true;
      scene.add(m);
      return m;
    };
    this.pines = inst(this.pineGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), PINES);
    this.rocks = inst(rockGeometry(3, 1), this.rockMat, ROCKS);
    this.poles = inst(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: 0x2b2230 }), POLES);
    this.flags = inst(new THREE.PlaneGeometry(0.9, 0.5).translate(0.45, 2.3, 0), new THREE.MeshStandardMaterial({ color: 0xff4326, emissive: 0xaa1c06, side: THREE.DoubleSide }), POLES);

    this.lavaMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
      uniforms: { uTime: this.uTime, uFog: { value: new THREE.Color(FOG.color) }, uNF: { value: new THREE.Vector2(FOG.near, FOG.far) } },
      vertexShader: `attribute vec3 aL; varying vec3 vL; varying float vD;
        void main(){ vL = aL; vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
      // aL: distanza lungo il fiume, scostamento dal centro, semilarghezza (metri).
      fragmentShader: `
        varying vec3 vL; varying float vD; uniform float uTime; uniform vec3 uFog; uniform vec2 uNF;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ return n(p)*.55 + n(p*2.1+7.)*.3 + n(p*4.3+3.)*.15; }
        void main(){
          vec2 p = vec2(vL.x, vL.y);
          float edge = vL.z - abs(vL.y) + (n(p*1.3)-.5)*.55;
          float shore = smoothstep(-.95,-.45,edge) * smoothstep(.05,.8,vL.z);
          if (shore < .01) discard;
          vec2 q = vec2(p.x*.42 - uTime*.75, p.y*.6);
          q += (vec2(fbm(q*.8+uTime*.05), fbm(q*.8+9.))-.5)*1.6;
          float f = fbm(q*1.5);
          float crust = smoothstep(.47,.6,f) * .92;
          float crack = smoothstep(.09,0.,abs(fbm(q*2.3+4.)-.5));
          vec3 hot = mix(vec3(1.25,.1,.008), vec3(2.5,.5,.035), smoothstep(.58,.3,f));
          vec3 c = mix(hot, vec3(.07,.022,.025), crust);
          c += vec3(2.2,.5,.05)*crack*crust;
          c += vec3(1.5,.4,.04)*smoothstep(.45,.05,abs(edge-.2));
          c = mix(vec3(.045,.03,.04), c, smoothstep(-.12,.12,edge));
          c = mix(c, uFog, smoothstep(uNF.x,uNF.y,vD)*.85);
          gl_FragColor = vec4(c, shore);
        }`,
    });

    this.hotMat = new THREE.MeshStandardMaterial({ color: 0x2c222b, roughness: 0.95, flatShading: true });
    this.hotMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;')
        .replace('#include <emissivemap_fragment>', `
          float k = abs(sin(vO.x*4.+sin(vO.y*3.)*1.6) + sin(vO.y*4.6+vO.z*3.4) * .8);
          totalEmissiveRadiance += vec3(3.2,.55,.05) * smoothstep(.26,.0,k);`);
    };

    // Istanza invisibile: compila lo shader dei massi all'avvio, non a metà discesa.
    const warm = new THREE.Mesh(this.boulderGeo[0], this.hotMat);
    warm.scale.setScalar(0);
    warm.frustumCulled = false;
    scene.add(warm);

    this.lodge = this.buildLodge();
    this.record = this.buildRecord();
    scene.add(this.lodge, this.record);
  }

  /** Avvia una nuova discesa; `best` è la distanza record da segnalare in pista. */
  reset(course: Course, best: number) {
    this.course = course;
    for (const o of this.live.values()) this.dispose(o);
    this.live.clear();
    for (const d of this.dying) this.dispose(d.o);
    this.dying = [];
    this.popped.clear();
    for (const c of this.chunks) c.idx = NaN;
    this.record.visible = best > 150 && Math.abs(best - GOAL) > 60;
    if (this.record.visible) this.record.position.set(center(best), toWorldY(snowRel(center(best), best), best), -best);
  }

  private pineGeometry() {
    // Pini carbonizzati spolverati di neve, un'unica geometria.
    const pos: number[] = [], nor: number[] = [], col: number[] = [];
    const push = (g: THREE.BufferGeometry, y: number, a: THREE.Color, b: THREE.Color) => {
      const q = g.toNonIndexed();
      q.computeVertexNormals();
      const p = q.attributes.position, m = q.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i) + y, p.getZ(i));
        nor.push(m.getX(i), m.getY(i), m.getZ(i));
        const c = Math.floor(i / 3) % 3 === 0 ? b : a;
        col.push(c.r, c.g, c.b);
      }
    };
    const dark = new THREE.Color(0x1c2230), snow = new THREE.Color(0xb9c4e4), wood = new THREE.Color(0x1a1418);
    push(new THREE.CylinderGeometry(0.14, 0.24, 1.6, 6), 0.6, wood, wood);
    for (let i = 0; i < 4; i++) push(new THREE.ConeGeometry(1.75 - i * 0.38, 1.9, 8), 1.9 + i * 1.05, dark, snow);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }

  private buildChunk(slot: number, idx: number) {
    const { mesh } = this.chunks[slot];
    this.chunks[slot].idx = idx;
    const s0 = idx * LEN, a = mesh.geometry.attributes;
    const rivers = this.course.rivers.filter((r) => r.sMax > s0 - 16 && r.sMin < s0 + LEN + 16);
    const nrm = new THREE.Vector3();
    mesh.position.set(0, toWorldY(0, s0), -s0);
    let i = 0;
    for (let b = 0; b <= NS; b++) {
      const ds = (b / NS) * LEN, s = s0 + ds, c = center(s);
      for (let k = 0; k <= NX; k++, i++) {
        const u = (k / NX - 0.5) * WIDTH, x = c + u;
        const h = snowRel(x, s);
        a.position.setXYZ(i, x, toWorldY(h, ds), -ds);
        const gx = (snowRel(x + 0.6, s) - snowRel(x - 0.6, s)) / 1.2;
        const gs = (snowRel(x, s + 0.6) - snowRel(x, s - 0.6)) / 1.2 + toWorldY(0, 1);
        nrm.set(-gx, 1, gs).normalize();
        a.normal.setXYZ(i, nrm.x, nrm.y, nrm.z);
        a.uv.setXY(i, x / 8, ds / 16);
        const off = Math.abs(u);
        const rock = smooth(0.52, 0.72, noise2(x * 0.11 + 40, s * 0.11)) * smooth(24, 38, off);
        const l = 1 - smooth(15, 22, off) * 0.12;
        a.color.setXYZ(i, l * (1 - rock * 0.78), l * (1 - rock * 0.82), l * (1 - rock * 0.76));
        let near = -99;
        for (const r of rivers) near = Math.max(near, this.riverHeat(r, x, s));
        a.aHeat.setX(i, smooth(-6, 0.5, near) * 0.9);
      }
    }
    for (const n of ['position', 'normal', 'uv', 'color', 'aHeat']) a[n].needsUpdate = true;
    this.decorate(slot, idx);
  }

  private riverHeat(r: River, x: number, s: number) {
    const t = r.kind === 'long' ? s : x, o = r.kind === 'long' ? x : s;
    const tc = clamp(t, r.from, r.to), w = r.half(tc);
    return Math.min(w, 1) * 6 - 6 + w - Math.abs(o - r.mid(tc)) - Math.abs(t - tc);
  }

  private decorate(slot: number, idx: number) {
    const r = makeRng(idx * 7919 + 13), m = new THREE.Matrix4(), q = new THREE.Quaternion();
    const e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    const put = (im: THREE.InstancedMesh, i: number, x: number, s: number, dy: number, k: number, ry: number, tilt = 0) => {
      e.set(tilt, ry, tilt * 0.7);
      p.set(x, toWorldY(snowRel(x, s) + dy, s), -s);
      m.compose(p, q.setFromEuler(e), sc.setScalar(k));
      im.setMatrixAt(i, m);
    };
    for (let i = 0; i < PINES; i++) {
      const s = (idx + r()) * LEN, x = center(s) + (r() < 0.5 ? -1 : 1) * (30 + r() * 20);
      put(this.pines, slot * PINES + i, x, s, -0.3, 0.8 + r() * 0.9, r() * 6, (r() - 0.5) * 0.18);
    }
    for (let i = 0; i < ROCKS; i++) {
      const s = (idx + r()) * LEN, x = center(s) + (r() < 0.5 ? -1 : 1) * (30 + r() * 20);
      put(this.rocks, slot * ROCKS + i, x, s, 0, 0.8 + r() * 2.6, r() * 6, r());
    }
    for (let i = 0; i < POLES; i++) {
      const s = (idx + Math.floor(i / 2) / 2) * LEN, side = i % 2 ? 1 : -1, x = center(s) + side * (HALF_W + 2);
      put(this.poles, slot * POLES + i, x, s, -0.2, 1, 0);
      put(this.flags, slot * POLES + i, x, s, -0.2, 1, 0);
    }
    for (const im of [this.pines, this.rocks, this.poles, this.flags]) im.instanceMatrix.needsUpdate = true;
  }

  private riverMesh(r: River) {
    const step = r.kind === 'long' ? 1.6 : 1, n = Math.ceil((r.to - r.from) / step), K = 8;
    const pos: number[] = [], al: number[] = [], idx: number[] = [];
    const os = r.kind === 'long' ? r.from : r.mid((r.from + r.to) / 2);
    for (let i = 0; i <= n; i++) {
      const t = r.from + ((r.to - r.from) * i) / n, w = Math.max(0, r.half(t)), m = r.mid(t);
      for (let k = 0; k <= K; k++) {
        const o = (k / K - 0.5) * 2 * (w + 1.2);
        const x = r.kind === 'long' ? m + o : t, s = r.kind === 'long' ? t : m + o;
        pos.push(x, toWorldY(snowRel(x, s) + 0.1, s - os), -(s - os));
        al.push(t - r.from, o, w);
        if (i < n && k < K) {
          const q = i * (K + 1) + k;
          idx.push(q, q + K + 1, q + 1, q + 1, q + K + 1, q + K + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aL', new THREE.Float32BufferAttribute(al, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, this.lavaMat);
    mesh.position.set(0, toWorldY(0, os), -os);
    mesh.userData.own = true;
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    return mesh;
  }

  private rampMesh(r: Ramp) {
    const grp = new THREE.Group();
    const NXr = 12, NSr = 12, pos: number[] = [], idx: number[] = [];
    const h = (x: number, s: number, lift: number) => toWorldY(snowRel(x, s) + rampRel(r, x, s) + lift, s - r.s);
    for (let i = 0; i <= NSr; i++) for (let k = 0; k <= NXr; k++) {
      const s = r.s + (r.len * i) / NSr, x = r.x + (k / NXr - 0.5) * r.w;
      const edge = k === 0 || k === NXr;
      const jag = edge || i === 0 ? 0 : (noise2(x * 1.9 + 7, s * 1.7) - 0.5) * 0.12;
      pos.push(x, h(x, s, edge || i === 0 ? -0.25 : 0.02 + jag), -(s - r.s));
      if (i < NSr && k < NXr) {
        const q = i * (NXr + 1) + k;
        idx.push(q, q + 1, q + NXr + 1, q + 1, q + NXr + 2, q + NXr + 1);
      }
    }
    // Parete verticale sotto il labbro.
    const base = pos.length / 3;
    for (let k = 0; k <= NXr; k++) {
      const x = r.x + (k / NXr - 0.5) * r.w, s = r.s + r.len;
      const top = (NSr * (NXr + 1) + k) * 3;
      pos.push(pos[top], pos[top + 1], pos[top + 2]);
      pos.push(x, toWorldY(snowRel(x, s) - 0.4, s - r.s + 0.7), -(r.len + 0.7 * noise2(x * 2, 3)));
      if (k < NXr) idx.push(base + k * 2, base + k * 2 + 2, base + k * 2 + 1, base + k * 2 + 1, base + k * 2 + 2, base + k * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, this.rampMat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.own = true;
    grp.add(mesh);
    // Frecce luminose che indicano la linea di salto.
    const cp: number[] = [];
    for (const u of [0.24, 0.48, 0.72]) {
      const s = r.s + r.len * u;
      const v = (x: number, ds: number) => cp.push(r.x + x, h(r.x + x, s + ds, 0.12), -(s + ds - r.s));
      for (const q of [-1, 1]) {
        v(0, 1.1); v(q * 1.7, 0); v(q * 1.7, -0.6);
        v(0, 1.1); v(q * 1.7, -0.6); v(0, 0.5);
      }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    const cm = new THREE.Mesh(cg, this.chevron);
    cm.userData.own = true;
    grp.add(cm);
    grp.position.set(0, toWorldY(0, r.s), -r.s);
    return grp;
  }

  private gateMesh(g: Gate) {
    const grp = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, 0);
      m.userData.own = true;
      grp.add(m);
      return m;
    };
    if (g.h > 0) {
      add(new THREE.TorusGeometry(g.r, 0.2, 8, 36), this.airMat);
      add(new THREE.TorusGeometry(g.r - 0.45, 0.05, 6, 36), this.airMat);
    } else {
      add(new THREE.TorusGeometry(g.r, 0.3, 6, 18, Math.PI), this.iceMat, 0, 1.4).castShadow = true;
      for (const s of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.32, 0.42, 2.6, 6), this.iceMat, s * g.r, 0.3).castShadow = true;
        for (let i = 0; i < 3; i++) {
          const c = add(new THREE.ConeGeometry(0.2 - i * 0.03, 1.1 + i * 0.5, 5), this.iceMat, s * (g.r + 0.15 + i * 0.2), 0.7 + i * 0.75);
          c.rotation.z = -s * (0.45 + i * 0.12);
        }
      }
      for (let i = -2; i <= 2; i++) {
        const c = add(new THREE.ConeGeometry(0.11, 0.8 - Math.abs(i) * 0.12, 5), this.iceMat, i * 0.9, 1.4 + Math.sqrt(g.r * g.r - i * i * 0.81) - 0.6);
        c.rotation.x = Math.PI;
      }
      add(new THREE.CircleGeometry(g.r - 0.2, 20, 0, Math.PI), this.curtainMat, 0, 1.4);
      add(new THREE.PlaneGeometry(2 * g.r - 0.4, 1.5), this.curtainMat, 0, 0.65);
    }
    grp.position.set(g.x, toWorldY(snowRel(g.x, g.s) + g.h, g.s), -g.s);
    return grp;
  }

  private geyserMesh(g: Geyser) {
    const grp = new THREE.Group();
    const y = (x: number, ds: number) => toWorldY(snowRel(g.x + x, g.s + ds), g.s + ds) - toWorldY(snowRel(g.x, g.s), g.s);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * 6.283, k = 0.32 + (i % 3) * 0.1;
      const m = new THREE.Mesh(this.boulderGeo[i % 3], this.rockMat);
      const x = Math.cos(a) * g.r, z = Math.sin(a) * g.r;
      m.position.set(x, y(x, -z) + 0.05, z);
      m.scale.set(k, k * 0.7, k);
      m.castShadow = true;
      grp.add(m);
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(g.r, 28), this.ventMat);
    disc.rotation.x = -Math.PI / 2 - Math.atan(0.26);
    disc.position.y = 0.16;
    disc.userData.own = true;
    grp.add(disc);
    grp.position.set(g.x, toWorldY(snowRel(g.x, g.s), g.s), -g.s);
    return grp;
  }

  private boulderMesh(b: Boulder) {
    const m = new THREE.Mesh(this.boulderGeo[b.id % 3], b.moving ? this.hotMat : this.rockMat);
    m.scale.setScalar(b.r * 1.08);
    m.castShadow = true;
    return m;
  }

  private banner(text: string, sub: string, w: number, color: string) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 160;
    const g = c.getContext('2d')!;
    g.fillStyle = color;
    g.fillRect(0, 0, 1024, 160);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = '900 84px "Arial Black", Arial, sans-serif';
    g.fillText(text, 512, 88);
    g.font = '700 38px Arial, sans-serif';
    g.fillText(sub, 512, 138);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, (w * 160) / 1024), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
    return m;
  }

  private buildLodge() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b3d25, roughness: 0.9 });
    const c = center(GOAL), y0 = toWorldY(snowRel(c, GOAL), GOAL);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 12, 8), wood);
      p.position.set(s * 14, 5, 0);
      p.castShadow = true;
      g.add(p);
    }
    const b = this.banner('RIFUGIO', `${GOAL} m · sei salvo`, 28, '#0f7f95');
    b.position.y = 9.2;
    g.add(b);
    const hut = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(11, 5, 8), wood);
    walls.position.y = 2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(9.5, 5, 4), new THREE.MeshStandardMaterial({ color: 0xe8ecfa }));
    roof.position.y = 6.8;
    roof.rotation.y = Math.PI / 4;
    hut.add(walls, roof);
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.45) });
    for (const x of [-3, 0, 3]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.7), lit);
      w.position.set(x, 2.4, 4.03);
      hut.add(w);
    }
    const hs = GOAL + 24, hx = center(hs) + 26;
    hut.position.set(hx - c, toWorldY(snowRel(hx, hs), hs) - y0, -(hs - GOAL));
    hut.rotation.y = -0.5;
    g.add(hut);
    g.position.set(c, y0, -GOAL);
    return g;
  }

  private buildRecord() {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0x6a4a00 });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 9, 8), m);
      p.position.set(s * 11, 3.6, 0);
      g.add(p);
    }
    const b = this.banner('IL TUO RECORD', 'superalo!', 22, '#b8860b');
    b.position.y = 6.6;
    g.add(b);
    return g;
  }

  private dispose(o: THREE.Object3D) {
    o.traverse((c) => { if (c.userData.own) (c as THREE.Mesh).geometry.dispose(); });
    this.scene.remove(o);
  }

  /** Fa svanire una porta attraversata con un'espansione. */
  popGate(s: number) {
    const g = this.course.gates.find((q) => q.s === s);
    const o = g && this.live.get(g.id);
    if (g && o) {
      this.live.delete(g.id);
      this.popped.add(g.id);
      this.dying.push({ o, t: 0 });
    }
  }

  update(dt: number, s: number) {
    this.uTime.value += dt;
    const first = Math.floor((s - 40) / LEN);
    let budget = Number.isNaN(this.chunks[0].idx) ? CHUNKS : 1;
    for (let k = 0; k < CHUNKS && budget; k++) {
      const idx = first + k, slot = ((idx % CHUNKS) + CHUNKS) % CHUNKS;
      if (this.chunks[slot].idx !== idx) {
        this.buildChunk(slot, idx);
        budget--;
      }
    }

    const { course } = this, seen = new Set<number>();
    const sync = <T extends { id: number }>(list: T[], at: (t: T) => number, make: (t: T) => THREE.Object3D) => {
      for (const t of list) {
        if (at(t) > s + 480 || this.popped.has(t.id)) continue;
        seen.add(t.id);
        if (!this.live.has(t.id)) {
          const o = make(t);
          this.live.set(t.id, o);
          this.scene.add(o);
        }
      }
    };
    sync(course.rivers, (r) => r.sMin, (r) => this.riverMesh(r));
    sync(course.ramps, (r) => r.s, (r) => this.rampMesh(r));
    sync(course.geysers, (r) => r.s, (r) => this.geyserMesh(r));
    sync(course.gates, (r) => r.s, (r) => this.gateMesh(r));
    sync(course.boulders, (r) => r.s, (r) => this.boulderMesh(r));
    for (const [id, o] of this.live) if (!seen.has(id)) { this.dispose(o); this.live.delete(id); }

    for (const b of course.boulders) {
      const o = this.live.get(b.id);
      if (!o) continue;
      o.position.set(b.x, toWorldY(snowRel(b.x, b.s) + b.r * 0.8, b.s), -b.s);
      o.rotation.set(-b.roll, b.id, 0);
    }
    for (const d of this.dying) {
      d.t += dt * 2.6;
      d.o.scale.setScalar(1 + d.t * 0.6);
      if (d.t > 0.6) d.o.visible = false;
    }
    this.dying = this.dying.filter((d) => d.t < 1 || (this.dispose(d.o), false));
    this.ventMat.opacity = 0.6 + Math.sin(this.uTime.value * 5) * 0.25;
    this.airMat.emissiveIntensity = 1.2 + Math.sin(this.uTime.value * 6) * 0.35;
    this.record.visible &&= -this.record.position.z > s - 40;
  }
}
