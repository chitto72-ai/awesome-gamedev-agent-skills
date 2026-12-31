import * as THREE from 'three';
import { Geo, canvasTexture } from './geo';
import { glowMaterial } from './fx';
import {
  Box, CHECK_ROWS, GATE, HALF, MAX_X, MAX_Z, NX, NZ, Puddle, S, Stop, V2, WALL_COL, WALL_X, lerp, makePuddles, makeStops, pick, rng, roadX, roadZ,
} from './layout';

const BLOCK = S - HALF * 2; // lato isolato, marciapiede compreso
const WALL_H = 3.7;
const EXT = 400; // lato della texture-maschera del suolo, in metri

interface Lamp { x: number; z: number; hx: number; hz: number; ry: number; color: THREE.Color; fall: number; dir: number; down: boolean }
interface Slab { x: number; z: number; len: number; sx: number; cross: boolean }
export interface Checkpoint { z: number; arms: THREE.Group[]; open: number; wait: number; broken: number; passed: boolean }

/** Tutto ciò che sta fermo (o quasi): costruito una volta da un seme, fuso in poche draw call. */
export class City {
  readonly group = new THREE.Group();
  readonly mirror = new THREE.Group(); // copia specchiata sotto l'asfalto: riflessi bagnati senza render target
  readonly boxes: Box[] = [];
  readonly puddles: Puddle[];
  readonly stops: Stop[];
  readonly checkpoints: Checkpoint[] = [];
  readonly glowMat = glowMaterial();
  wallDown = false;

  private lamps: Lamp[] = [];
  private poles!: THREE.InstancedMesh; private heads!: THREE.InstancedMesh; private pools!: THREE.InstancedMesh;
  private halos!: THREE.Points;
  private lights: THREE.PointLight[] = [];
  private slabs: Slab[] = []; private wall!: THREE.InstancedMesh; private fallT = -1;
  private beams: THREE.Object3D[] = [];
  private uTime = { value: 0 };
  private wallProps = new THREE.Group();

  constructor() {
    const r = rng(1989);
    this.puddles = makePuddles(r);
    this.stops = makeStops(r);
    this.mirror.scale.y = -1;
    this.buildGround();
    this.buildBlocks(r);
    this.buildWall();
    this.buildCheckpoints();
    this.buildLandmarks();
    this.buildLamps();
    this.group.add(this.mirror, this.wallProps);
  }

  /** Aggiunge un oggetto e il suo riflesso. */
  reflect<T extends THREE.Mesh | THREE.InstancedMesh>(m: T, parent: THREE.Object3D = this.group): T {
    parent.add(m);
    let c: THREE.Mesh;
    if (m instanceof THREE.InstancedMesh) {
      const i = new THREE.InstancedMesh(m.geometry, m.material, m.count);
      i.instanceMatrix = m.instanceMatrix; i.instanceColor = m.instanceColor; i.frustumCulled = false;
      c = i;
    } else {
      c = new THREE.Mesh(m.geometry, m.material);
      c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale);
    }
    c.renderOrder = -1;
    this.mirror.add(c);
    m.userData.twin = c;
    return m;
  }

  // ---- suolo ----
  private buildGround(): void {
    const mask = canvasTexture(2048, 2048, (c) => {
      const k = 2048 / EXT, r = rng(7);
      c.fillStyle = '#000'; c.fillRect(0, 0, 2048, 2048);
      c.filter = 'blur(1.6px)'; c.fillStyle = '#fff';
      for (const p of this.puddles) {
        c.beginPath();
        for (let a = 0; a < 18; a++) {
          const t = (a / 18) * 6.283, w = 0.9 + r() * 0.22;
          c.lineTo((p.x + EXT / 2 + Math.cos(t) * p.rx * w) * k, (p.z + EXT / 2 + Math.sin(t) * p.rz * w) * k);
        }
        c.fill();
      }
    });
    mask.colorSpace = THREE.NoColorSpace; mask.flipY = false;
    const m = new THREE.MeshStandardMaterial({ color: '#23292d', roughness: 0.55, metalness: 0, transparent: true });
    m.onBeforeCompile = (s) => {
      s.uniforms.uMask = { value: mask }; s.uniforms.uTime = this.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; uniform sampler2D uMask; uniform float uTime;
        float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
        float ripple(vec2 p){ vec2 c=floor(p),f=fract(p)-.5; float h=h21(c),t=fract(uTime*1.3+h*7.); vec2 o=(vec2(h21(c+3.),h21(c+9.))-.5)*.5; float d=length(f-o); return smoothstep(.05,.0,abs(d-t*.42))*(1.-t); }`)
        .replace('#include <color_fragment>', `
        float pud=smoothstep(.25,.7,texture2D(uMask,vW.xz/${EXT.toFixed(1)}+.5).r);
        float wet=vn(vW.xz*.35)*.6+vn(vW.xz*1.7)*.4;
        float rip=ripple(vW.xz*1.1)+ripple(vW.xz*1.7+4.);
        diffuseColor.rgb*=.75+.5*wet; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.05,.075),pud);
        float graz=pow(1.-max(normalize(cameraPosition-vW).y,0.),3.);
        float refl=mix(.10,.52,graz)*(.35+.75*wet); refl=mix(refl,.62+.2*graz,pud);
        diffuseColor.a=1.-refl;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor-.2*wet,.12,pud);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.16,.24,.29)*rip*mix(.08,.75,pud);');
    };
    const g = new THREE.Mesh(new THREE.PlaneGeometry(EXT, EXT).rotateX(-Math.PI / 2), m);
    this.group.add(g);

    // segnaletica: un'unica geometria piatta
    const mk = new Geo(), quad = (w: number, d: number, x: number, z: number, c: string) => mk.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.02, z), c);
    const paint = '#7e8682';
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      const x = roadX(i), z = roadZ(j);
      if (j < NZ - 1) for (let k = 0; k < 5; k++) quad(0.16, 2.6, x, z + 11 + k * 5.5, paint);
      if (i < NX - 1 && i !== WALL_COL) for (let k = 0; k < 5; k++) quad(2.6, 0.16, x + 11 + k * 5.5, z, paint);
      if ((i + j) % 2 === 0) for (let k = -3; k <= 3; k++) { quad(0.7, 2.2, x + k * 1.8, z - 8.6, paint); quad(2.2, 0.7, x + 8.6, z + k * 1.8, paint); }
    }
    for (const j of CHECK_ROWS) for (const s of [-1, 1]) quad(0.6, HALF * 2, s * 13, roadZ(j), '#b7bcb6');
    this.group.add(new THREE.Mesh(mk.build(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })));
  }

  // ---- isolati ----
  private buildBlocks(r: () => number): void {
    const flat = new Geo(), props = new Geo();
    const fac = { p: [] as number[], n: [] as number[], c: [] as number[], cell: [] as number[], seed: [] as number[] };
    const col = new THREE.Color();
    const building = (x: number, z: number, w: number, d: number, h: number, color: string, east: boolean) => {
      col.set(color);
      const seed = r() * 90, floors = Math.max(2, Math.round(h / 3.2));
      const face = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, len: number) => {
        const cells = Math.max(1, Math.round(len / (east ? 2.4 : 3)));
        const v = [[ax, 0, az, 0, 0], [bx, 0, bz, cells, 0], [bx, h, bz, cells, floors], [ax, 0, az, 0, 0], [bx, h, bz, cells, floors], [ax, h, az, 0, floors]];
        for (const q of v) { fac.p.push(q[0], q[1], q[2]); fac.cell.push(q[3], q[4]); fac.n.push(nx, 0, nz); fac.c.push(col.r, col.g, col.b); fac.seed.push(seed, east ? 1 : 0); }
      };
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
      face(x0, z1, x1, z1, 0, 1, w); face(x1, z0, x0, z0, 0, -1, w); face(x1, z1, x1, z0, 1, 0, d); face(x0, z0, x0, z1, -1, 0, d);
      flat.box(w + 0.5, 0.5, d + 0.5, x, h - 0.1, z, east ? '#6d6d66' : '#5a5f66');
      if (!east && r() < 0.55) {
        const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 3.6)]);
        flat.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(x, h + 0.4, z - d / 2), pick(['#5e3630', '#3f454d', '#6a4236'], r));
      } else for (let k = 0; k < 3; k++) {
        flat.box(1 + r() * 2.4, 0.8 + r() * 1.8, 1 + r() * 2, x + (r() - 0.5) * (w - 4), h + 0.4, z + (r() - 0.5) * (d - 4), '#4c5257');
        flat.box(0.09, 3 + r() * 2, 0.09, x + (r() - 0.5) * (w - 3), h + 0.4, z + (r() - 0.5) * (d - 3), '#7a8084');
      }
      this.boxes.push({ x0, x1, z0, z1 });
    };

    const parks = new Set(['1,3', '5,1', '0,0', '6,4']);
    for (let bi = -1; bi <= NX - 1; bi++) for (let bj = -1; bj <= NZ - 1; bj++) {
      if (bi === WALL_COL) continue;
      const cx = roadX(bi) + S / 2, cz = roadZ(bj) + S / 2, east = bi > WALL_COL;
      flat.box(BLOCK, 0.17, BLOCK, cx, -0.02, cz, east ? '#4f514d' : '#575a5c');
      if (parks.has(`${bi},${bj}`)) { this.park(flat, props, cx, cz, east, r); continue; }
      const W = BLOCK - 6; // corpo edilizio
      const hue = east ? ['#8c8778', '#7d8079', '#9a8b6e', '#75797c', '#8f7f72'] : ['#a4614c', '#c2a27a', '#6f8a93', '#b5796a', '#8a8f77', '#c7b9a0', '#7a6d8c'];
      if (east) {
        const h = 16 + Math.floor(r() * 5) * 3.2, c = pick(hue, r);
        if (r() < 0.5) { building(cx, cz - W / 4, W, W / 2, h, c, true); building(cx, cz + W / 4, W, W / 2, h - 6.4, pick(hue, r), true); }
        else { building(cx - W / 4, cz, W / 2, W, h, c, true); building(cx + W / 4, cz, W / 2, W, h - 3.2, pick(hue, r), true); }
      } else {
        const cut = W * (0.4 + r() * 0.2), rowsA = r() < 0.5 ? 2 : 3;
        for (const [ox, w, n] of [[-W / 2 + cut / 2, cut, rowsA], [cut / 2, W - cut, 5 - rowsA]] as const)
          for (let k = 0; k < n; k++) building(cx + ox, cz - W / 2 + (k + 0.5) * (W / n), w, W / n, 9.6 + Math.floor(r() * 4) * 3.2, pick(hue, r), false);
      }
      this.signs(cx, cz, W / 2, east, r);
      this.streetProps(props, cx, cz, east, r);
    }

    // strade che escono dalla mappa: cantieri „Umleitung“
    const barrier = (x: number, z: number, alongX: boolean) => {
      const n = 7;
      for (let k = 0; k < n; k++) {
        const o = -HALF + (k + 0.5) * ((HALF * 2) / n), c = k % 2 ? '#d9d6cc' : '#c2281d';
        props.box(alongX ? 2 : 0.25, 0.5, alongX ? 0.25 : 2, x + (alongX ? o : 0), 0.7, z + (alongX ? 0 : o), c);
      }
      for (const o of [-6, 0, 6]) props.box(0.2, 1.1, 0.2, x + (alongX ? o : 0), 0, z + (alongX ? 0 : o), '#777');
      const a = alongX ? HALF : 0.4, b = alongX ? 0.4 : HALF;
      this.boxes.push({ x0: x - a, x1: x + a, z0: z - b, z1: z + b });
    };
    for (let i = 0; i < NX; i++) for (const s of [-1, 1]) barrier(roadX(i), s * (MAX_Z + HALF + 2), true);
    for (let j = 0; j < NZ; j++) for (const s of [-1, 1]) barrier(s * (MAX_X + HALF + 2), roadZ(j), false);

    const lam = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.reflect(new THREE.Mesh(flat.build(), lam));
    this.reflect(new THREE.Mesh(props.build(), lam));

    const g = new THREE.BufferGeometry();
    for (const [n, a, k] of [['position', fac.p, 3], ['normal', fac.n, 3], ['color', fac.c, 3], ['aCell', fac.cell, 2], ['aSeed', fac.seed, 2]] as const)
      g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    const fm = new THREE.MeshLambertMaterial({ vertexColors: true });
    fm.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell,aSeed; varying vec2 vCell; flat varying vec2 vSeed; varying float vH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell=aCell; vSeed=aSeed; vH=position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vCell; flat varying vec2 vSeed; varying float vH;
        float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 id=floor(vCell), f=fract(vCell), fw=fwidth(vCell)*.7+1e-4;
        bool east=vSeed.y>.5, shop=id.y<.5&&!east;
        vec2 lo=shop?vec2(.07,.1):east?vec2(.16,.3):vec2(.26,.24), hi=shop?vec2(.93,.74):east?vec2(.84,.78):vec2(.74,.82);
        vec2 q=smoothstep(lo-fw,lo+fw,f)*(1.-smoothstep(hi-fw,hi+fw,f)); float win=q.x*q.y;
        float h=hh(id+floor(vSeed.x)), h2=hh(id*1.7+vSeed.x);
        float lit=step(shop?.5:east?.74:.76,h);
        vec3 wc=east?mix(vec3(1.,.62,.25),vec3(.95,.8,.45),h2):h2>.82?vec3(.45,.65,1.):h2>.7?vec3(1.,.42,.55):vec3(1.,.72,.36);
        wc*=.45+.55*smoothstep(lo.y,hi.y,f.y);
        if(east){ float seam=max(1.-smoothstep(.0,.04+fw.x,f.x),1.-smoothstep(.0,.05+fw.y,f.y)); diffuseColor.rgb*=1.-.35*seam; }
        diffuseColor.rgb*=.55+.45*smoothstep(0.,5.,vH);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025,.04,.055),win);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=wc*win*lit*(shop?.95:.8);');
    };
    this.reflect(new THREE.Mesh(g, fm));
    this.flushSigns();
  }

  private park(flat: Geo, props: Geo, cx: number, cz: number, east: boolean, r: () => number): void {
    flat.box(BLOCK - 6, 0.06, BLOCK - 6, cx, 0.15, cz, '#24382a');
    for (let k = 0; k < 13; k++) {
      const x = cx + (r() - 0.5) * 21, z = cz + (r() - 0.5) * 21;
      if (Math.hypot(x - cx, z - cz) < 4.5) continue;
      const h = 3.4 + r() * 2.4;
      props.cyl(0.16, 0.24, 2.2, x, 0.1, z, '#3a2d22', 5);
      props.at(new THREE.IcosahedronGeometry(1.5 + r() * 0.8, 0), x, h, z, pick(['#8a5a22', '#6d6a2a', '#9b4320', '#47592b'], r), r(), r(), r());
      this.boxes.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 });
    }
    // monumento: a est un cosmonauta dimenticato, a ovest una cosa astratta che nessuno ha capito
    props.box(3, 1.4, 3, cx, 0.1, cz, '#6d6f6c');
    if (east) props.box(0.9, 2, 0.7, cx, 1.5, cz, '#7d8a84').at(new THREE.SphereGeometry(0.55, 8, 6), cx, 4, cz, '#93a39b').box(0.3, 1.8, 0.3, cx + 0.7, 2.9, cz, '#7d8a84');
    else props.at(new THREE.TorusGeometry(1.3, 0.3, 5, 9), cx, 3, cz, '#c8452e', 0.4, 0.7);
    this.boxes.push({ x0: cx - 1.5, x1: cx + 1.5, z0: cz - 1.5, z1: cz + 1.5 });
  }

  private streetProps(p: Geo, cx: number, cz: number, east: boolean, r: () => number): void {
    const e = BLOCK / 2 - 2.2;
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (r() < 0.45) continue;
      const o = (r() < 0.5 ? -1 : 1) * (5.5 + r() * 5), x = cx + (sx ? sx * e : o), z = cz + (sz ? sz * e : o);
      if (r() < 0.4) { // cabina telefonica
        const c = east ? '#7b7f78' : '#d8a512';
        p.box(1, 0.12, 1, x, 0.15, z, c).box(1.05, 0.3, 1.05, x, 2.2, z, c);
        for (const a of [-0.45, 0.45]) for (const b of [-0.45, 0.45]) p.box(0.1, 2.1, 0.1, x + a, 0.15, z + b, c);
        p.box(0.4, 0.6, 0.2, x, 1.2, z, '#22282b');
        this.boxes.push({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 });
      } else if (r() < 0.5) { // colonna Litfaß
        p.cyl(0.62, 0.62, 2.7, x, 0.15, z, '#a89f8b', 10).cyl(0.2, 0.8, 0.5, x, 2.85, z, '#3e4a45', 10);
        for (let k = 0; k < 5; k++) { const a = k * 1.256; p.box(0.62, 1.1, 0.06, x + Math.sin(a) * 0.6, 0.7 + r() * 0.6, z + Math.cos(a) * 0.6, pick(['#c23a2b', '#d9a32c', '#2f6f8a', '#e0d9c6', '#5a2f6b'], r), a); }
        this.boxes.push({ x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6 });
      } else for (let k = 0; k < 3; k++) p.cyl(0.26, 0.23, 0.85, x + (sz ? k * 0.65 : 0), 0.15, z + (sx ? k * 0.65 : 0), east ? '#565b57' : '#3c5a45', 7);
    }
  }

  // ---- insegne ----
  private sign = { p: [] as number[], uv: [] as number[], halo: [] as { x: number; y: number; z: number; c: string }[] };
  private readonly SIGNS: [string, string][] = [
    ['KINO', '#ff3b6b'], ['BAR', '#37e0ff'], ['HOTEL', '#ff5a3c'], ['TANZ', '#ff4fd8'], ['IMBISS', '#ffc02e'], ['CASINO', '#6dff8e'], ['VINYL', '#b07bff'], ['CURRYWURST', '#ff7a2e'],
    ['KONSUM', '#ffb45c'], ['INTERSHOP', '#ffe0a0'], ['MOKKA-BAR', '#ff9d52'], ['HO-KAUFHAUS', '#ff6b52'],
  ];
  private signs(cx: number, cz: number, half: number, east: boolean, r: () => number): void {
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (r() < (east ? 0.6 : 0.2)) continue;
      const row = east ? 8 + Math.floor(r() * 4) : Math.floor(r() * 8);
      const blade = !east && r() < 0.5, o = (r() - 0.5) * (half * 2 - 9);
      const rx = nz, rz = -nx; // destra della facciata vista dalla strada
      const put = (c: number[], a: number[], b: number[], w: number, h: number) => {
        const v0 = 1 - (row + 1) / 12, v1 = 1 - row / 12, P = (s: number, t: number) => c.map((q, k) => q + (a[k] * s * w) / 2 + (b[k] * t * h) / 2);
        const q = [[-1, -1, 0, v0], [1, -1, 1, v0], [1, 1, 1, v1], [-1, -1, 0, v0], [1, 1, 1, v1], [-1, 1, 0, v1]];
        for (const [s, t, u, v] of q) { this.sign.p.push(...P(s, t)); this.sign.uv.push(u, v); }
      };
      if (blade) { // insegna a bandiera, testo verticale, leggibile dai due sensi di marcia
        const d = half + 1, c = [cx + nx * d + rx * o, 7.4, cz + nz * d + rz * o];
        put(c, [0, -1, 0], [nx, 0, nz], 6.6, 1.45);
        put(c, [0, -1, 0], [-nx, 0, -nz], 6.6, 1.45);
        this.sign.halo.push({ x: c[0], y: c[1], z: c[2], c: this.SIGNS[row][1] });
      } else {
        const d = half + 0.32, c = [cx + nx * d + rx * o, 3.95, cz + nz * d + rz * o];
        put(c, [rx, 0, rz], [0, 1, 0], 7.4, 1.5);
        this.sign.halo.push({ x: c[0] + nx, y: c[1], z: c[2] + nz, c: this.SIGNS[row][1] });
      }
    }
  }
  private flushSigns(): void {
    const tex = canvasTexture(1024, 1536, (c) => {
      c.fillStyle = '#07090b'; c.fillRect(0, 0, 1024, 1536);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      this.SIGNS.forEach(([t, col], i) => {
        const y = i * 128 + 66;
        c.font = `${i < 8 ? 'italic ' : ''}bold 96px "Arial Narrow",Arial,sans-serif`;
        c.shadowColor = col; c.shadowBlur = 26; c.strokeStyle = col; c.lineWidth = 9; c.strokeText(t, 512, y, 900);
        c.lineWidth = 5; c.strokeRect(16, i * 128 + 10, 992, 108);
        c.shadowBlur = 0; c.fillStyle = '#fff6ea'; c.fillText(t, 512, y, 900);
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.sign.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.sign.uv, 2));
    this.reflect(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })));
  }

  // ---- muro ----
  private buildWall(): void {
    const tex = canvasTexture(4096, 512, (c) => {
      const r = rng(61), cols = ['#e8403a', '#f2b52c', '#2fa7c9', '#e85aa5', '#58b04a', '#f0ece0', '#7a4bb0', '#ef7a26'];
      c.fillStyle = '#8f918b'; c.fillRect(0, 0, 4096, 512);
      for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(40,45,45,${r() * 0.09})`; c.fillRect(r() * 4096, r() * 512, 20 + r() * 90, 4 + r() * 40); }
      c.save(); c.beginPath(); c.rect(0, 0, 4096, 256); c.clip();
      for (let i = 0; i < 80; i++) {
        c.fillStyle = pick(cols, r); c.globalAlpha = 0.75; c.beginPath();
        const x = r() * 4096, y = 60 + r() * 190, w = 40 + r() * 130, h = 20 + r() * 70;
        for (let a = 0; a < 9; a++) c.lineTo(x + Math.cos(a * 0.7) * w * (0.6 + r() * 0.5), y + Math.sin(a * 0.7) * h * (0.6 + r() * 0.5));
        c.fill();
      }
      c.globalAlpha = 1; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      ['FREIHEIT', 'LIEBE', 'TAXI?', 'TANZ!', 'NEIN', '1989', 'CIAO!', 'WARUM?', 'PIZZA'].forEach((t, i) => {
        c.save(); c.translate(230 + i * 455, 135 + (r() - 0.5) * 36); c.rotate((r() - 0.5) * 0.16);
        c.font = '900 165px Arial,sans-serif'; c.strokeStyle = '#14161a'; c.lineWidth = 26; c.strokeText(t, 0, 0, 400);
        c.strokeStyle = '#f7f3e8'; c.lineWidth = 11; c.strokeText(t, 0, 0, 400); c.fillStyle = cols[(i * 3) % 8]; c.fillText(t, 0, 0, 400); c.restore();
      });
      // teste di profilo
      for (let i = 0; i < 9; i++) {
        const x = 455 * i + 455, c1 = cols[(i * 5 + 1) % 8];
        c.fillStyle = c1; c.strokeStyle = '#14161a'; c.lineWidth = 8; c.beginPath(); c.moveTo(x - 38, 250); c.lineTo(x - 38, 90); c.quadraticCurveTo(x - 30, 40, x + 10, 46);
        c.quadraticCurveTo(x + 36, 52, x + 34, 100); c.lineTo(x + 58, 135); c.lineTo(x + 34, 146); c.lineTo(x + 46, 168); c.lineTo(x + 30, 178); c.lineTo(x + 34, 200); c.lineTo(x + 6, 206); c.lineTo(x + 6, 250); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 14, 98, 12, 0, 7); c.fill(); c.stroke();
      }
      c.restore();
    });
    const g = new Geo().box(0.32, WALL_H, 1, 0, 0, 0, '#fff')
      .at(new THREE.CylinderGeometry(0.27, 0.27, 1, 8), 0, WALL_H, 0, '#fff', Math.PI / 2).box(1, 0.22, 1, 0.3, 0, 0, '#fff').build();
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const face = nor.getX(i) < -0.95 && Math.abs(pos.getX(i) + 0.16) < 0.01;
      uv[i * 2] = pos.getZ(i) + 0.5; uv[i * 2 + 1] = face ? 0.505 + (pos.getY(i) / WALL_H) * 0.49 : 0.05 + (pos.getY(i) / WALL_H) * 0.35;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

    const end = MAX_Z + S, spans: [number, number][] = [];
    let z = -end;
    for (const j of CHECK_ROWS) { spans.push([z, roadZ(j) - HALF]); z = roadZ(j) + HALF; }
    spans.push([z, end]);
    const inRoad = (a: number) => Array.from({ length: NZ }, (_, j) => roadZ(j)).some((q) => Math.abs(a - q) < HALF);
    for (const sx of [-1, 1]) for (const [a, b] of spans) {
      const n = Math.round((b - a) / 3.6), len = (b - a) / n;
      for (let k = 0; k < n; k++) { const c = a + (k + 0.5) * len; this.slabs.push({ x: sx * WALL_X, z: c, len, sx, cross: inRoad(c) }); }
      this.boxes.push({ x0: sx * WALL_X - 0.4, x1: sx * WALL_X + 0.4, z0: a, z1: b, wall: true });
    }
    g.setAttribute('aU', new THREE.InstancedBufferAttribute(new Float32Array(this.slabs.map((_, k) => (k % 31) / 31)), 1));
    const m = new THREE.MeshLambertMaterial({ map: tex });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x=vMapUv.y>.5?vMapUv.x/31.+aU:vMapUv.x*.03+aU;');
    };
    this.wall = new THREE.InstancedMesh(g, m, this.slabs.length);
    this.wall.frustumCulled = false;
    this.reflect(this.wall);
    this.poseWall();

    // striscia della morte: sabbia, cavalli di frisia
    const st = new Geo(), r = rng(5);
    let a0 = -end;
    for (const j of CHECK_ROWS) { st.box(WALL_X * 2 - 0.6, 0.05, roadZ(j) - HALF - a0, 0, 0, (a0 + roadZ(j) - HALF) / 2, '#6b5f49'); a0 = roadZ(j) + HALF; }
    st.box(WALL_X * 2 - 0.6, 0.05, end - a0, 0, 0, (a0 + end) / 2, '#6b5f49');
    for (let k = 0; k < 26; k++) {
      const q = -end + 8 + k * ((end * 2 - 16) / 25);
      if (Math.abs(q - GATE.z) < 14 || CHECK_ROWS.some((j) => Math.abs(q - roadZ(j)) < HALF + 3)) continue;
      const x = (r() - 0.5) * 8;
      for (const [rx, rz] of [[0.8, 0.4], [-0.8, 0.4], [0, 1.4]]) st.at(new THREE.BoxGeometry(0.16, 2.2, 0.16), x, 0.8, q, '#4d3f37', rx, 0, rz);
    }
    this.group.add(new THREE.Mesh(st.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
  }

  private poseWall(): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    this.slabs.forEach((b, k) => {
      let a = 0, sink = 0;
      if (this.fallT >= 0) {
        const t = this.fallT - Math.abs(b.z - GATE.z) * 0.022 - ((k * 7) % 5) * 0.08;
        const u = Math.max(0, t) / 0.9;
        a = Math.min(1, u * u) * 1.52;
        if (u > 1) { a -= Math.abs(Math.sin((u - 1) * 5)) * 0.09 * Math.exp(-(u - 1) * 3); if (b.cross) sink = Math.min(1.5, (u - 1) * 0.5); }
      }
      e.set(0, a * (((k * 13) % 7) - 3) * 0.03, -b.sx * a);
      m.compose(p.set(b.x, -sink, b.z), q.setFromEuler(e), s.set(1, 1, b.len));
      this.wall.setMatrixAt(k, m);
    });
    this.wall.instanceMatrix.needsUpdate = true;
  }

  dropWall(): void {
    this.wallDown = true; this.fallT = 0;
    for (let i = this.boxes.length - 1; i >= 0; i--) if (this.boxes[i].wall) this.boxes.splice(i, 1);
  }

  /** Riporta la città alle condizioni iniziali del turno. */
  reset(): void {
    if (this.wallDown) {
      this.wallDown = false; this.fallT = -1; this.poseWall();
      const end = MAX_Z + S;
      for (const sx of [-1, 1]) {
        let z = -end;
        for (const j of [...CHECK_ROWS, -1]) {
          const b = j < 0 ? end : roadZ(j) - HALF;
          this.boxes.push({ x0: sx * WALL_X - 0.4, x1: sx * WALL_X + 0.4, z0: z, z1: b, wall: true });
          z = b + HALF * 2;
        }
      }
    }
    this.wallProps.visible = true;
    for (const c of this.checkpoints) { c.open = 0; c.wait = 0; c.broken = 0; c.passed = false; }
    for (const l of this.lamps) { l.fall = 0; l.down = false; }
    this.poseLamps();
  }

  // ---- checkpoint ----
  private buildCheckpoints(): void {
    const g = new Geo(), armG = new Geo();
    for (let k = 0; k < 7; k++) armG.box(0.14, 0.18, 0.96, 0, -0.09, 0.5 + k * 0.96, k % 2 ? '#e9e6dc' : '#cc2a1f');
    armG.box(0.3, 0.5, 0.7, 0, -0.25, -0.35, '#33393c');
    const arm = armG.build(), lam = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.06 });
    CHECK_ROWS.forEach((j, n) => {
      const z = roadZ(j), arms: THREE.Group[] = [];
      for (const s of [-1, 1]) {
        g.box(18, 1.1, 0.25, 0, 0, z + s * (HALF + 0.2), '#9a9c95');
        this.boxes.push({ x0: -WALL_X, x1: WALL_X, z0: z + s * (HALF + 0.2) - 0.2, z1: z + s * (HALF + 0.2) + 0.2 });
        for (const x of [-4.5, 4.5]) g.box(0.35, 5.6, 0.35, x, 0, z + s * (HALF + 0.6), '#8d9391');
        g.box(3.4, 2.8, 2.6, s * 3, 0, z + s * (HALF + 2.1), '#c4c5b9').box(3.8, 0.2, 3, s * 3, 2.8, z + s * (HALF + 2.1), '#4a4f50');
        g.box(2.6, 1, 0.1, s * 3, 1.3, z + s * (HALF + 0.76), '#182226');
        const p = new THREE.Group();
        p.position.set(0, 1.05, z + s * HALF); p.rotation.y = s > 0 ? Math.PI : 0;
        const tilt = new THREE.Group(); tilt.add(new THREE.Mesh(arm, lam)); p.add(tilt); this.wallProps.add(p); arms.push(tilt);
        g.box(0.4, 1.1, 0.4, 0, 0, z + s * (HALF + 0.1), '#3a4144');
        // guardie
        const gx = s * 1.6, gz = z + s * (HALF + 0.75);
        g.box(0.4, 0.8, 0.28, gx, 0, gz, '#2e3a33').box(0.52, 0.75, 0.34, gx, 0.8, gz, '#4c5a4d').box(0.3, 0.3, 0.3, gx, 1.55, gz, '#d3a183').cyl(0.24, 0.2, 0.12, gx, 1.84, gz, '#38453b', 8);
      }
      g.box(11, 0.45, HALF * 2 + 3, 0, 5.6, z, '#7d8583');
      this.checkpoints.push({ z, arms, open: 0, wait: 0, broken: 0, passed: false });

      const board = canvasTexture(1024, 512, (c) => {
        c.fillStyle = '#ece8da'; c.fillRect(0, 0, 1024, 512); c.fillStyle = '#17191b'; c.textAlign = 'center';
        c.font = 'bold 74px Arial,sans-serif';
        ['YOU ARE LEAVING', 'THE AMERICAN SECTOR'].forEach((t, i) => c.fillText(t, 512, 100 + i * 84, 960));
        c.font = 'bold 52px Arial,sans-serif'; c.fillText('ВЫ ВЫЕЗЖАЕТЕ ИЗ', 512, 270, 940); c.fillText('SIE VERLASSEN DEN', 512, 350, 940); c.fillText('AMERIKANISCHEN SEKTOR', 512, 420, 940);
      });
      const b = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), new THREE.MeshBasicMaterial({ map: board, color: '#b9b6ac' }));
      b.position.set(-14, 3.3, z + HALF + 2); b.rotation.y = -Math.PI / 2; this.reflect(b);
      for (const o of [-2, 2]) g.box(0.14, 4.4, 0.14, -13.9, 0, z + HALF + 2 + o, '#6d7375');
      const name = canvasTexture(1024, 128, (c) => {
        c.fillStyle = '#101416'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#ffd98a'; c.textAlign = 'center';
        c.font = 'bold 92px "Arial Narrow",Arial,sans-serif'; c.fillText(`CHECKPOINT ${['ANTON', 'BERTA', 'CÄSAR'][n]}`, 512, 97, 980);
      });
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.2), new THREE.MeshBasicMaterial({ map: name }));
        t.position.set(s * 5.55, 5.85, z); t.rotation.y = (s * Math.PI) / 2; this.reflect(t);
      }
    });
    const strip = new Geo();
    for (const j of CHECK_ROWS) for (const s of [-1, 1]) strip.box(9, 0.08, 0.3, 0, 5.52, roadZ(j) + s * 3.5, '#f2fbff');
    this.reflect(new THREE.Mesh(strip.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    this.reflect(new THREE.Mesh(g.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
  }

  // ---- monumenti ----
  private buildLandmarks(): void {
    const g = new Geo(), { x, z } = GATE, st = '#c9b48a';
    for (let k = 0; k < 6; k++) {
      const q = z - 12.5 + k * 5;
      g.box(7, 0.7, 1.7, x, 0, q, st).box(6.4, 9.2, 0.9, x, 0.7, q, '#a8946d');
      for (const s of [-1, 1]) g.cyl(0.62, 0.75, 9.2, x + s * 2.9, 0.7, q, st, 9);
      this.boxes.push({ x0: x - 3.5, x1: x + 3.5, z0: q - 0.9, z1: q + 0.9 });
    }
    g.box(7.6, 1.6, 27.4, x, 9.9, z, st).box(6.6, 1.9, 24, x, 11.5, z, '#b7a27a').box(5, 0.8, 9, x, 13.4, z, st);
    for (let k = 0; k < 4; k++) { const q = z - 2.4 + k * 1.6; g.box(2, 1, 0.6, x - 1.2, 14.9, q, '#4f8f7c').box(0.5, 1.2, 0.5, x - 2.3, 15.5, q, '#4f8f7c').box(0.3, 0.8, 0.3, x - 1.9, 14.2, q, '#4f8f7c'); }
    g.box(1.2, 1.4, 2, x + 0.9, 14.4, z, '#3f7a69').cyl(0.3, 0.5, 2, x + 0.9, 15.6, z, '#4f8f7c', 6).box(0.1, 3.4, 0.1, x + 0.6, 15.6, z + 0.7, '#4f8f7c');
    const gate = new THREE.Mesh(g.build(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#c97a30', emissiveIntensity: 0.2 }));
    this.reflect(gate);

    // torri di guardia con proiettore
    const tw = new Geo(), beamG = new THREE.ConeGeometry(5.5, 34, 20, 1, true).translate(0, -17, 0).rotateX(-Math.PI / 2 + 0.36);
    const beamM = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float d; void main(){ d=length(position)/34.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float d; void main(){ gl_FragColor=vec4(vec3(.75,.88,1.)*.16*pow(max(1.-d,0.),1.6),1.); }',
    });
    for (const q of [-113, -66, 24, 66, 112]) {
      tw.box(1.6, 8, 1.6, 0, 0, q, '#9c9f98').box(3.6, 2.4, 3.6, 0, 8, q, '#878b85').box(3.7, 1, 3.7, 0, 8.9, q, '#1b272c').box(4.2, 0.3, 4.2, 0, 10.4, q, '#5b605d');
      this.boxes.push({ x0: -0.9, x1: 0.9, z0: q - 0.9, z1: q + 0.9 });
      const b = new THREE.Mesh(beamG, beamM); b.position.set(0, 10.9, q); b.renderOrder = 4;
      this.group.add(b); this.beams.push(b);
    }
    this.reflect(new THREE.Mesh(tw.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));

    // skyline: la torre della TV indica sempre l'est, la chiesa spezzata l'ovest
    const sky = new Geo(), tx = 214, tz = -70;
    sky.cyl(1.6, 5, 84, tx, 0, tz, '#4b5661', 10).at(new THREE.IcosahedronGeometry(8.5, 2), tx, 88, tz, '#6f7f8c').cyl(0.5, 1.4, 34, tx, 95, tz, '#5a4a4c', 6);
    sky.cyl(5, 7, 34, -212, 0, -36, '#38404a', 8).add(new THREE.ConeGeometry(5, 16, 8).translate(0, 42, 0), '#2f3740', new THREE.Matrix4().makeTranslation(-212, 0, -36));
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * 6.283, h = 16 + ((k * 37) % 26);
      sky.box(22, h, 22, Math.cos(a) * 262, 0, Math.sin(a) * 240, k % 2 ? '#141d24' : '#111920', a);
    }
    this.group.add(new THREE.Mesh(sky.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    const wl = new Geo();
    for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; wl.box(0.9, 0.9, 0.9, tx + Math.cos(a) * 8.6, 87.5, tz + Math.sin(a) * 8.6, '#ffd79a', a); }
    wl.box(1.6, 1.6, 1.6, tx, 128, tz, '#ff3322');
    this.group.add(new THREE.Mesh(wl.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })));
  }

  // ---- lampioni ----
  private buildLamps(): void {
    const add = (x: number, z: number, nx: number, nz: number) => {
      const east = x > 0;
      this.lamps.push({
        x: x + nx * 8, z: z + nz * 8, hx: x + nx * 5.4, hz: z + nz * 5.4, ry: Math.atan2(-nx, -nz),
        color: new THREE.Color(east ? '#ff9a3a' : '#cfe6ff'), fall: 0, dir: 0, down: false,
      });
    };
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ - 1; j++) for (const [k, t] of [0.3, 0.72].entries()) {
      if (i === WALL_COL || i === WALL_COL + 1) add(roadX(i), roadZ(j) + S * t, i === WALL_COL ? -1 : 1, 0);
      else add(roadX(i), roadZ(j) + S * t, (i + j + k) % 2 ? 1 : -1, 0);
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX - 1; i++) if (i !== WALL_COL) for (const [k, t] of [0.3, 0.72].entries()) add(roadX(i) + S * t, roadZ(j), 0, (i + j + k) % 2 ? 1 : -1);

    const n = this.lamps.length;
    const pole = new Geo().cyl(0.07, 0.12, 6.2, 0, 0, 0, '#4d565a', 6).box(0.1, 0.1, 2.6, 0, 6.15, 1.25, '#4d565a').box(0.36, 0.16, 0.8, 0, 6.12, 2.6, '#4d565a').build();
    this.poles = new THREE.InstancedMesh(pole, new THREE.MeshLambertMaterial({ vertexColors: true }), n);
    this.heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.08, 0.7).translate(0, 6.08, 2.6), new THREE.MeshBasicMaterial({ toneMapped: false }), n);
    const poolTex = canvasTexture(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, '#6a6a6a'); g.addColorStop(0.35, '#343434'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2).translate(0, 0.19, 2.2),
      new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), n);
    this.pools.renderOrder = 2;
    this.lamps.forEach((l, k) => { this.heads.setColorAt(k, l.color); this.pools.setColorAt(k, l.color); });
    for (const m of [this.poles, this.heads, this.pools]) m.frustumCulled = false;
    this.reflect(this.poles); this.reflect(this.heads); this.group.add(this.pools);

    const extra = this.sign.halo, tot = n + extra.length, p = new Float32Array(tot * 3), c = new Float32Array(tot * 3), s = new Float32Array(tot), q = new THREE.Color();
    this.lamps.forEach((l, k) => { p.set([l.hx, 6.05, l.hz], k * 3); c.set([l.color.r, l.color.g, l.color.b], k * 3); s[k] = 3.4; });
    extra.forEach((h, k) => { q.set(h.c).multiplyScalar(0.42); p.set([h.x, h.y, h.z], (n + k) * 3); c.set([q.r, q.g, q.b], (n + k) * 3); s[n + k] = 11; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
    this.halos = new THREE.Points(g, this.glowMat); this.halos.frustumCulled = false; this.halos.renderOrder = 4;
    const twin = new THREE.Points(g, this.glowMat); twin.frustumCulled = false; twin.renderOrder = -1;
    this.group.add(this.halos); this.mirror.add(twin);
    for (let k = 0; k < 4; k++) { const l = new THREE.PointLight('#fff', 0, 24, 1.3); l.position.y = 5.6; this.group.add(l); this.lights.push(l); }
    this.poseLamps();
  }

  private poseLamps(): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), y = new THREE.Quaternion(), ax = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3(0, 0, 0), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const s = this.halos.geometry.getAttribute('size');
    this.lamps.forEach((l, k) => {
      y.setFromAxisAngle(up, l.ry);
      q.setFromAxisAngle(ax.set(Math.cos(l.dir), 0, -Math.sin(l.dir)), l.fall).multiply(y);
      m.compose(p.set(l.x, 0, l.z), q, one); this.poles.setMatrixAt(k, m); this.heads.setMatrixAt(k, m);
      m.compose(p, y, l.down ? zero : one); this.pools.setMatrixAt(k, m);
      s.setX(k, l.down ? 0 : 3.4);
    });
    s.needsUpdate = true;
    this.poles.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = this.pools.instanceMatrix.needsUpdate = true;
  }

  /** Abbatte il lampione toccato, se ce n'è uno. */
  hitLamp(p: V2, dir: number, speed: number): V2 | null {
    if (speed < 3) return null;
    for (const l of this.lamps) if (!l.down && (l.x - p.x) ** 2 + (l.z - p.z) ** 2 < 1.5) { l.down = true; l.dir = dir; l.fall = 0.01; return l; }
    return null;
  }

  inPuddle(x: number, z: number): boolean {
    for (const p of this.puddles) if (((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2 < 1) return true;
    return false;
  }

  /** Altezza del terreno: marciapiede o carreggiata. */
  groundAt(x: number, z: number): number {
    const fx = ((((x / S + 3.5) % 1) + 1) % 1) * S, fz = ((((z / S + 3) % 1) + 1) % 1) * S;
    return Math.abs(x) < 16 ? 0 : fx > HALF && fx < S - HALF && fz > HALF && fz < S - HALF ? 0.15 : 0;
  }

  update(dt: number, t: number, focus: V2): void {
    this.uTime.value = t % 1000;
    let moving = false;
    for (const l of this.lamps) if (l.down && l.fall < 1.5) { l.fall = Math.min(1.5, l.fall + dt * (0.6 + l.fall * 4)); moving = true; }
    if (moving) this.poseLamps();
    if (this.fallT >= 0 && this.fallT < 12) { this.fallT += dt; this.poseWall(); if (this.fallT > 0.6) this.wallProps.visible = false; }
    this.beams.forEach((b, k) => { b.rotation.y = Math.sin(t * 0.35 + k * 1.7) * 1.3 + (k % 2 ? 0 : Math.PI); });
    for (const c of this.checkpoints) c.arms.forEach((a) => { a.rotation.x = -c.open * 1.35; });
    // quattro luci vere inseguono i lampioni più vicini
    const near = this.lamps.filter((l) => !l.down).map((l) => ({ l, d: (l.hx - focus.x) ** 2 + (l.hz - focus.z) ** 2 })).sort((a, b) => a.d - b.d);
    this.lights.forEach((p, k) => {
      const e = near[k], lim = near[4].d;
      p.position.x = e.l.hx; p.position.z = e.l.hz; p.color.copy(e.l.color);
      p.intensity = 32 * lerp(0, 1, Math.min(1, (Math.sqrt(lim) - Math.sqrt(e.d)) / 6));
    });
  }
}
