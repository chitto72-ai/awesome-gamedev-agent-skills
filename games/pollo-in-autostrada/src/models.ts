import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRASS_Y, LANE, pick, rand } from './config';

/** Un solo materiale per tutto: i colori stanno nei vertici, così ogni modello è una draw call. */
export const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

type V3 = [number, number, number];

function paint(geo: THREE.BufferGeometry, color: number, pos: V3, rot: V3 = [0, 0, 0]): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...pos);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, rot?: V3) =>
  paint(new THREE.BoxGeometry(w, h, d), color, [x, y, z], rot);
const cyl = (r1: number, r2: number, h: number, seg: number, color: number, x: number, y: number, z: number, rot?: V3) =>
  paint(new THREE.CylinderGeometry(r1, r2, h, seg), color, [x, y, z], rot);
const ico = (r: number, color: number, x: number, y: number, z: number, detail = 0) =>
  paint(new THREE.IcosahedronGeometry(r, detail), color, [x, y, z]);
function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

export function mesh(geo: THREE.BufferGeometry, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, MAT);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

// ───────────────────────── Veicoli (muso verso +x) ─────────────────────────

export type VehicleKind = 'auto' | 'camion' | 'trattore' | 'ambulanza';

export interface VehicleSpec {
  kind: VehicleKind;
  victim: string; // "Investito da …"
  geos: THREE.BufferGeometry[];
  half: number; // semilunghezza
  top: number; // altezza tetto
  hood: number; // altezza cofano
  hoodFrom: number; // il cofano inizia da questa x locale
}

const DARK = 0x26222e;
const GLASS = 0x9fe3ff;
const LAMP = 0xfff3b0;
const BRAKE = 0xff3b30;

const wheel = (x: number, z: number, r = 0.3, w = 0.24) => [
  cyl(r, r, w, 10, DARK, x, r, z, [Math.PI / 2, 0, 0]),
  cyl(r * 0.5, r * 0.5, w + 0.03, 6, 0xd8d8e0, x, r, z, [Math.PI / 2, 0, 0]),
];
const wheels = (xs: number[], z: number, r?: number, w?: number) =>
  xs.flatMap((x) => [...wheel(x, z, r, w), ...wheel(x, -z, r, w)]);
const lamps = (front: number, back: number, y: number, z: number) => [
  box(0.08, 0.17, 0.26, LAMP, front, y, z), box(0.08, 0.17, 0.26, LAMP, front, y, -z),
  box(0.08, 0.17, 0.26, BRAKE, back, y, z), box(0.08, 0.17, 0.26, BRAKE, back, y, -z),
];

const car = (c: number) => merge([
  box(3.1, 0.5, 1.4, c, 0, 0.55, 0),
  box(1.6, 0.42, 1.18, GLASS, -0.35, 1.0, 0),
  box(1.45, 0.1, 1.24, c, -0.35, 1.24, 0),
  box(0.12, 0.44, 1.22, c, -0.35, 1.0, 0),
  box(0.14, 0.16, 1.44, 0xe8e8ee, 1.53, 0.4, 0),
  box(0.14, 0.16, 1.44, 0xe8e8ee, -1.53, 0.4, 0),
  ...lamps(1.56, -1.56, 0.65, 0.5),
  ...wheels([0.95, -0.95], 0.62),
]);

const truck = (cab: number, load: number) => merge([
  box(6.2, 0.22, 1.2, DARK, 0, 0.5, 0),
  box(4.4, 1.75, 1.55, load, -0.9, 1.45, 0),
  box(4.44, 0.28, 1.59, 0xffffff, -0.9, 1.3, 0),
  box(1.35, 1.5, 1.5, cab, 2.25, 1.2, 0),
  box(0.1, 0.58, 1.3, GLASS, 2.92, 1.5, 0),
  box(0.6, 0.45, 1.54, GLASS, 2.45, 1.55, 0),
  cyl(0.08, 0.08, 1.1, 6, 0xc8c8d0, 1.48, 2.1, 0.55),
  ...lamps(2.95, -3.12, 0.72, 0.5),
  ...wheels([2.2, -1.2, -2.3], 0.62, 0.38),
]);

const tractor = (c: number) => merge([
  box(1.5, 0.6, 0.8, c, 0.65, 0.95, 0),
  box(0.95, 0.5, 1.1, c, -0.55, 0.9, 0),
  box(0.85, 0.75, 1.0, GLASS, -0.5, 1.4, 0),
  box(1.15, 0.12, 1.25, 0xfff4d6, -0.5, 1.82, 0),
  cyl(0.07, 0.07, 0.8, 6, DARK, 0.95, 1.6, 0.22),
  box(0.06, 0.4, 0.6, DARK, 1.42, 0.92, 0),
  ...lamps(1.42, -1.05, 1.05, 0.28),
  ...wheels([-0.6], 0.62, 0.62, 0.32),
  ...wheels([1.0], 0.52, 0.36, 0.24),
  box(0.7, 0.5, 0.9, 0xf2c84b, -1.35, 0.75, 0), // balla di fieno
]);

const ambulance = () => merge([
  box(3.9, 0.55, 1.45, 0xffffff, 0, 0.6, 0),
  box(2.7, 1.15, 1.45, 0xffffff, -0.6, 1.35, 0),
  box(0.6, 0.75, 1.3, GLASS, 0.95, 1.2, 0),
  box(3.94, 0.2, 1.49, 0xf4511e, 0, 0.7, 0),
  box(0.75, 0.2, 1.49, 0xe5322d, -0.7, 1.4, 0),
  box(0.2, 0.7, 1.49, 0xe5322d, -0.7, 1.4, 0),
  box(0.2, 0.02, 0.8, 0xe5322d, -0.7, 1.94, 0),
  box(0.8, 0.02, 0.2, 0xe5322d, -0.7, 1.94, 0),
  ...lamps(1.96, -1.96, 0.72, 0.5),
  ...wheels([1.2, -1.2], 0.64, 0.33),
]);

export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  auto: {
    kind: 'auto', victim: 'un’utilitaria in ritardo', half: 1.6, top: 1.29, hood: 0.8, hoodFrom: 0.5,
    geos: [0xff5a4f, 0x2fa8ff, 0xffb400, 0xb46bff, 0x18c29c, 0xff7fb0].map(car),
  },
  camion: {
    kind: 'camion', victim: 'un camion di mangime', half: 3.15, top: 2.35, hood: 2.35, hoodFrom: 9,
    geos: [truck(0xe5322d, 0xf6ead0), truck(0x2563eb, 0xffa94d), truck(0x7c3aed, 0x7ce0c3)],
  },
  trattore: {
    kind: 'trattore', victim: 'un trattore a 12 all’ora', half: 1.6, top: 1.88, hood: 1.25, hoodFrom: 0,
    geos: [tractor(0x2e9e44), tractor(0xe5322d)],
  },
  ambulanza: {
    kind: 'ambulanza', victim: 'l’ambulanza. Comodo, almeno', half: 2, top: 1.95, hood: 0.9, hoodFrom: 1.2,
    geos: [ambulance()],
  },
};

export const ARROW_GEO = merge([
  cyl(0.34, 0, 0.5, 4, 0x35e06f, 0, 0, 0),
  box(0.2, 0.34, 0.2, 0x35e06f, 0, 0.4, 0),
]);

// ───────────────────────── Terreno ─────────────────────────

const roadCache = new Map<string, THREE.BufferGeometry>();
export function roadGeo(odd: boolean, dashedFront: boolean, solidBack: boolean): THREE.BufferGeometry {
  const key = `${odd}${dashedFront}${solidBack}`;
  let g = roadCache.get(key);
  if (!g) {
    const parts = [box(90, 0.2, LANE, odd ? 0x5b5470 : 0x544d68, 0, -0.1, 0)];
    if (dashedFront) for (let x = -44; x < 45; x += 4) parts.push(box(1.8, 0.02, 0.12, 0xf5f0ff, x, 0.01, LANE / 2 - 0.02));
    else parts.push(box(90, 0.02, 0.14, 0xffd21f, 0, 0.01, LANE / 2 - 0.2));
    if (solidBack) parts.push(box(90, 0.02, 0.14, 0xffd21f, 0, 0.01, -LANE / 2 + 0.2));
    roadCache.set(key, (g = merge(parts)));
  }
  return g;
}

const tree = (x: number, z: number, s: number, c: number) => [
  cyl(0.16 * s, 0.22 * s, 0.9 * s, 6, 0x8a5a3c, x, 0.5 * s, z),
  ico(0.95 * s, c, x, 1.6 * s, z),
  ico(0.62 * s, c + 0x101408, x + 0.2 * s, 2.45 * s, z),
];
const cow = (x: number) => [
  box(1.3, 0.75, 0.75, 0xffffff, x, 0.95, 0),
  box(0.4, 0.4, 0.78, DARK, x - 0.25, 1.1, 0),
  box(0.3, 0.3, 0.78, DARK, x + 0.4, 0.85, 0),
  box(0.5, 0.5, 0.5, 0xffffff, x + 0.85, 1.4, 0),
  box(0.16, 0.26, 0.42, 0xffa7b5, x + 1.12, 1.3, 0),
  ...[-0.45, 0.45].flatMap((dx) => [-0.25, 0.25].map((z) => box(0.18, 0.6, 0.18, 0xffffff, x + dx, 0.4, z))),
];

function grass(variant: number): THREE.BufferGeometry {
  const parts = [box(90, 0.35, LANE, variant % 2 ? 0x7ed957 : 0x8be362, 0, GRASS_Y - 0.175, 0)];
  for (let i = 0; i < 12; i++) {
    const x = rand(-10, 10), z = rand(-0.8, 0.8);
    if (i % 2) parts.push(cyl(0, 0.13, 0.34, 4, 0x4fb53a, x, GRASS_Y + 0.15, z));
    else parts.push(ico(0.12, pick([0xffffff, 0xff7fb0, 0xffd21f]), x, GRASS_Y + 0.12, z));
  }
  for (const side of [-1, 1]) {
    for (let x = 12.5; x < 30; x += rand(2.6, 4.4)) {
      parts.push(...tree(side * x, rand(-0.3, 0.3), rand(0.8, 1.25), pick([0x2fa84f, 0x43b85a, 0x259155])));
    }
  }
  if (variant === 2) parts.push(...cow(-10.9));
  if (variant === 3) parts.push(...cow(9.9));
  return merge(parts);
}
export const GRASS_GEOS = [0, 1, 2, 3].map(grass);

// ───────────────────────── Oggetti ─────────────────────────

function cob(): THREE.BufferGeometry {
  return merge([
    cyl(0.12, 0.2, 0.75, 8, 0xffcf1f, 0, 0.55, 0),
    cyl(0.2, 0.14, 0.2, 8, 0xffb400, 0, 0.12, 0),
    box(0.1, 0.6, 0.28, 0x3fae49, 0.2, 0.28, 0, [0, 0, -0.35]),
    box(0.1, 0.6, 0.28, 0x3fae49, -0.2, 0.28, 0, [0, 0, 0.35]),
  ]);
}
export const COB_GEO = cob();
export const EGG_GEO = merge([paint(new THREE.SphereGeometry(0.32, 12, 9).scale(1, 1.35, 1) as THREE.BufferGeometry, 0xffffff, [0, 0.43, 0])]);
export const FRIED_GEO = merge([
  cyl(0.5, 0.55, 0.05, 9, 0xffffff, 0, 0.04, 0),
  cyl(0.3, 0.3, 0.05, 7, 0xffffff, 0.35, 0.04, 0.2),
  ico(0.2, 0xffb400, 0, 0.1, 0),
]);

function textPlane(text: string, w: number, h: number, bg: string, fg: string): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = fg;
  g.lineWidth = 12;
  g.strokeRect(16, 16, c.width - 32, c.height - 32);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(c.height * 0.52)}px "Trebuchet MS", sans-serif`;
  g.fillText(text, c.width / 2, c.height * 0.53, c.width - 70);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map }));
}

const signCache = new Map<string, THREE.Group>();
export function roadSign(text: string): THREE.Group {
  let s = signCache.get(text);
  if (!s) {
    s = new THREE.Group();
    const face = textPlane(text, 4.2, 1.3, '#00703c', '#ffffff');
    face.position.set(0, 2.5, 0.09);
    s.add(mesh(merge([
      box(0.16, 2.6, 0.16, 0xb9bcc8, -1.5, 1.3, 0),
      box(0.16, 2.6, 0.16, 0xb9bcc8, 1.5, 1.3, 0),
      box(4.3, 1.4, 0.12, 0xffffff, 0, 2.5, 0),
    ])), face);
    signCache.set(text, s);
  }
  return s;
}

export function kiosk(): { group: THREE.Group; cob: THREE.Mesh } {
  const group = new THREE.Group();
  const stripes = Array.from({ length: 8 }, (_, i) =>
    box(0.8, 0.12, 1.7, i % 2 ? 0xffffff : 0xe5322d, -2.8 + i * 0.8, 3.05, 1.35, [0.32, 0, 0]));
  group.add(mesh(merge([
    box(6, 1.3, 2, 0xffc21a, 0, 0.65, 0),
    box(6.4, 0.16, 2.5, 0xfff4d6, 0, 1.38, 0.1),
    box(6, 1.8, 0.2, 0xffe08a, 0, 2.3, -0.9),
    box(0.2, 2, 0.2, 0xfff4d6, -2.9, 2.3, 0.9),
    box(0.2, 2, 0.2, 0xfff4d6, 2.9, 2.3, 0.9),
    box(6.4, 0.2, 2.4, 0xe5322d, 0, 3.3, -0.2),
    ...stripes,
    ...[-2, -1.2, 1.2, 2].flatMap((x) => [cyl(0.12, 0.17, 0.6, 7, 0xffcf1f, x, 1.75, 0.6)]),
  ])));
  const face = textPlane('MAIS', 3, 0.85, '#ffd21f', '#1d1a24');
  face.position.set(0, 0.68, 1.02);
  group.add(face);
  const big = mesh(COB_GEO);
  big.scale.setScalar(3);
  big.position.y = 3.3;
  group.add(big);
  return { group, cob: big };
}

// ───────────────────────── Pollo (guarda verso -z) ─────────────────────────

export interface ChickenRig {
  root: THREE.Group; // posizione
  body: THREE.Group; // rotazione e squash
  wings: THREE.Group[];
  legs: THREE.Group[];
  head: THREE.Group;
}

export function chicken(): ChickenRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const W = 0xffffff, R = 0xe5322d, O = 0xff9d1e;
  body.add(mesh(merge([
    box(0.72, 0.62, 0.92, W, 0, 0.66, 0.04),
    box(0.56, 0.16, 0.7, 0xf0e6da, 0, 0.32, 0.04),
    box(0.44, 0.44, 0.22, W, 0, 0.95, 0.52, [-0.5, 0, 0]),
    box(0.14, 0.42, 0.16, 0xf0e6da, 0, 1.16, 0.66, [-0.4, 0, 0]),
  ])));
  const head = new THREE.Group();
  head.position.set(0, 0.95, -0.3);
  head.add(mesh(merge([
    box(0.46, 0.62, 0.42, W, 0, 0.22, 0),
    box(0.12, 0.2, 0.4, R, 0, 0.62, 0),
    box(0.12, 0.12, 0.14, R, 0, 0.76, -0.1),
    box(0.22, 0.14, 0.26, O, 0, 0.24, -0.32),
    box(0.12, 0.2, 0.1, R, 0, 0.06, -0.24),
    ...[-1, 1].flatMap((s) => [
      box(0.05, 0.18, 0.18, W, s * 0.24, 0.34, -0.09),
      box(0.05, 0.13, 0.11, 0x1d1a24, s * 0.26, 0.34, -0.12),
    ]),
  ])));
  body.add(head);
  const wings = [-1, 1].map((s) => {
    const w = new THREE.Group();
    w.position.set(s * 0.36, 0.86, 0.05);
    w.add(mesh(merge([box(0.12, 0.4, 0.62, 0xf0e6da, s * 0.06, -0.18, 0.04)])));
    body.add(w);
    return w;
  });
  const legs = [-1, 1].map((s) => {
    const l = new THREE.Group();
    l.position.set(s * 0.18, 0.3, 0);
    l.add(mesh(merge([box(0.08, 0.3, 0.08, O, 0, -0.15, 0), box(0.2, 0.06, 0.28, O, 0, -0.27, -0.07)])));
    body.add(l);
    return l;
  });
  return { root, body, wings, legs, head };
}
