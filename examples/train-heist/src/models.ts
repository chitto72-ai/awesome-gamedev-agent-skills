import * as THREE from 'three';
import { CAR_LEN, CRATE, ROOF, type CarLayout } from './config.ts';
import { Kit, lit, pivot } from './geo.ts';


// ------------------------------------------------------------------ persone

export interface Pose { run?: number; crouch?: number; ride?: boolean; air?: number; aim?: number; stun?: number; phase: number }

export class Person {
  root = new THREE.Group();
  private hips: THREE.Group;
  private chest: THREE.Group;
  private head: THREE.Group;
  private arms: THREE.Group[] = [];
  private legs: THREE.Group[] = [];
  private shins: THREE.Group[] = [];
  private rifle: THREE.Mesh | null = null;
  private loot: THREE.Mesh | null = null;

  constructor(kind: 'outlaw' | 'guard') {
    const hero = kind === 'outlaw';
    const coat = hero ? 0x7d2f22 : 0x2c4a7c, dark = hero ? 0x3a2418 : 0x1b2c4c, pants = hero ? 0x3f4a5c : 0x4a5570;
    const skin = 0xd79a6b, hat = hero ? 0x2a1a12 : 0x1b2c4c;
    this.hips = pivot(this.root, 0, 0.88, 0, new Kit().box(0.36, 0.2, 0.24, pants).box(0.4, 0.07, 0.28, 0x24150d, 0, 0.1).box(0.09, 0.08, 0.03, 0xe0ac44, 0, 0.1, -0.15).mesh());
    const torso = new Kit().box(0.46, 0.54, 0.27, coat, 0, 0.36).box(0.18, 0.5, 0.02, hero ? 0xe8d6b0 : 0xd9b24a, 0, 0.36, -0.145);
    if (hero) {
      // Poncho a due falde e fazzoletto
      torso.box(0.62, 0.42, 0.06, 0xb9552f, 0, 0.42, 0.17, 0.12).box(0.62, 0.07, 0.07, 0xe9c077, 0, 0.3, 0.19, 0.12)
        .box(0.62, 0.05, 0.07, 0x2f5f5b, 0, 0.42, 0.18, 0.12).box(0.6, 0.12, 0.34, 0xb9552f, 0, 0.62).box(0.3, 0.12, 0.28, 0xc93a2a, 0, 0.69);
    } else {
      torso.box(0.56, 0.07, 0.29, 0xd9b24a, 0, 0.62).box(0.07, 0.66, 0.3, 0xe6e0d0, 0, 0.36, 0, 0, 0, 0.6);
    }
    this.chest = pivot(this.hips, 0, 0.08, 0, torso.mesh());
    const face = new Kit().box(0.24, 0.27, 0.25, skin, 0, 0.13).box(0.25, 0.1, 0.26, hero ? 0xc93a2a : 0x4a2c18, 0, 0.05, -0.01)
      .box(0.045, 0.04, 0.02, 0x1a1210, -0.06, 0.17, -0.13).box(0.045, 0.04, 0.02, 0x1a1210, 0.06, 0.17, -0.13);
    if (hero) face.cyl(0.36, 0.36, 0.035, hat, 0, 0.27, 0, 0.05, 0, 0, 14).cyl(0.14, 0.18, 0.22, hat, 0, 0.38).cyl(0.183, 0.187, 0.05, 0xc9a04a, 0, 0.31);
    else face.cyl(0.16, 0.18, 0.18, hat, 0, 0.36).box(0.28, 0.03, 0.17, 0x14100e, 0, 0.27, -0.17).box(0.09, 0.08, 0.02, 0xe0ac44, 0, 0.36, -0.17);
    this.head = pivot(this.chest, 0, 0.72, 0, face.mesh());
    for (const k of [-1, 1]) {
      this.arms.push(pivot(this.chest, 0.3 * k, 0.58, 0, new Kit().box(0.14, 0.34, 0.16, hero ? 0xb9552f : coat, 0, -0.13).box(0.11, 0.28, 0.12, coat, 0, -0.4).box(0.11, 0.1, 0.12, hero ? 0x4a2c18 : skin, 0, -0.57).mesh()));
      const shin = pivot(new THREE.Group(), 0, -0.4, 0, new Kit().box(0.14, 0.4, 0.16, dark, 0, -0.2).box(0.15, 0.1, 0.28, 0x24150d, 0, -0.42, -0.05).mesh());
      this.shins.push(shin);
      this.legs.push(pivot(this.hips, 0.11 * k, -0.02, 0, new Kit().box(0.17, 0.42, 0.19, pants, 0, -0.2).mesh(), shin));
    }
    if (hero) {
      this.loot = new Kit().ball(0.24, 0xc7a368, 0, 0, 0, 1, 1.1, 0.8).cyl(0.05, 0.1, 0.12, 0xa07f48, 0, 0.27).box(0.03, 0.2, 0.02, 0xe0ac44, 0, 0, 0.2).mesh();
      this.loot.position.set(0.05, 0.3, 0.36);
      this.loot.visible = false;
      this.chest.add(this.loot);
    } else {
      this.rifle = new Kit().box(0.06, 0.1, 0.4, 0x6b3f22, 0, 0, 0.1).cyl(0.02, 0.025, 0.7, 0x33343a, 0, 0.03, -0.42, Math.PI / 2, 0, 0, 6).mesh();
      this.rifle.position.set(0, -0.56, -0.1);
      this.arms[1]!.add(this.rifle);
    }
  }

  carry(n: number): void {
    if (!this.loot) return;
    this.loot.visible = n > 0;
    this.loot.scale.setScalar(0.75 + Math.min(n, 12) * 0.05);
  }

  pose(p: Pose): void {
    const run = p.run ?? 0, cr = p.crouch ?? 0, air = p.air ?? 0, aim = p.aim ?? 0, stun = p.stun ?? 0;
    const s = Math.sin(p.phase), c = Math.cos(p.phase);
    const [la, ra] = this.arms as [THREE.Group, THREE.Group];
    this.hips.position.y = 0.88 - cr * 0.5 + Math.abs(c) * 0.05 * run;
    this.hips.rotation.set(0, s * 0.12 * run, 0);
    this.chest.rotation.set(-0.12 * run - cr * 0.55 - air * 0.25, -s * 0.18 * run, 0);
    this.head.rotation.set(cr * 0.5 + 0.08 * run + air * 0.15, 0, 0);
    this.legs.forEach((leg, i) => {
      const k = i ? 1 : -1;
      leg.rotation.set(s * k * 0.85 * run * (1 - cr * 0.6) + cr * (i ? 1.45 : 0.75) + air * (i ? 0.95 : -0.55), 0, 0);
      this.shins[i]!.rotation.x = -Math.max(0, c * -k) * 1.1 * run - cr * (i ? 1.5 : 1.35) - air * (i ? 1 : 0.35);
    });
    la.rotation.set(s * 0.8 * run + air * 2.5 - cr * 0.3, 0, -0.12 - air * 0.6);
    ra.rotation.set(-s * 0.8 * run + air * 2.1 - cr * 0.3, 0, 0.12 + air * 0.6);
    if (p.ride) {
      this.hips.position.y = 0;
      this.legs.forEach((leg, i) => { leg.rotation.set(0.5, 0, i ? 0.52 : -0.52); this.shins[i]!.rotation.x = -0.75; });
      this.chest.rotation.set(-0.3 + s * 0.06, 0, 0);
      this.head.rotation.x = 0.2;
      la.rotation.set(0.85 + s * 0.12, 0, 0.1); ra.rotation.set(0.85 + s * 0.12, 0, -0.1);
    }
    if (this.rifle) {
      ra.rotation.x = Math.max(ra.rotation.x, 0) * (1 - aim) + 0.55 + aim;
      la.rotation.x = la.rotation.x * (1 - aim) + 1.35 * aim;
      la.rotation.y = -0.5 * aim;
      this.rifle.rotation.x = -Math.PI / 2 + (1 - aim) * 0.5;
    }
    this.root.rotation.x = stun * 1.5;
    this.root.position.y += stun * 0.15;
  }
}

// ------------------------------------------------------------------ cavallo

export class Horse {
  root = new THREE.Group();
  body: THREE.Group;
  private neck: THREE.Group;
  private tail: THREE.Group;
  private legs: { top: THREE.Group; low: THREE.Group; phase: number; front: boolean }[] = [];
  private bags: THREE.Mesh;

  constructor() {
    const coat = 0x7a4425, dark = 0x2a1710, light = 0x93572f;
    const trunk = new Kit().cyl(0.36, 0.4, 1.15, coat, 0, 0, 0, Math.PI / 2, 0, 0, 10).ball(0.44, coat, 0, 0.02, -0.55, 0.92, 1, 0.95).ball(0.46, light, 0, 0.05, 0.55, 0.95, 1, 1)
      // sella, coperta, arcione
      .box(0.86, 0.06, 0.75, 0x9c2f24, 0, 0.36, 0.02).box(0.9, 0.3, 0.7, 0x9c2f24, 0, 0.2, 0.02).box(0.92, 0.05, 0.72, 0xe3b765, 0, 0.09, 0.02)
      .box(0.42, 0.12, 0.55, 0x3a2012, 0, 0.44, 0.02).box(0.4, 0.2, 0.1, 0x3a2012, 0, 0.52, 0.28).box(0.1, 0.2, 0.08, 0x3a2012, 0, 0.55, -0.24);
    this.body = pivot(this.root, 0, 1.22, 0, trunk.mesh());
    this.bags = new Kit().box(0.22, 0.34, 0.42, 0xc7a368, -0.5, 0.08, 0.6).box(0.22, 0.34, 0.42, 0xc7a368, 0.5, 0.08, 0.6).box(1, 0.06, 0.2, 0x4a2c18, 0, 0.43, 0.6).mesh();
    this.bags.visible = false;
    this.body.add(this.bags);
    this.neck = pivot(this.body, 0, 0.16, -0.75, new Kit()
      .cyl(0.17, 0.29, 0.95, coat, 0, 0.32, -0.24, -0.72, 0, 0, 8)
      .box(0.09, 0.95, 0.16, dark, 0, 0.45, -0.08, -0.72)
      .box(0.25, 0.3, 0.42, light, 0, 0.68, -0.62, 0.45).box(0.2, 0.22, 0.38, coat, 0, 0.5, -0.88, 0.5).box(0.21, 0.13, 0.12, dark, 0, 0.41, -1.05, 0.5)
      .box(0.05, 0.4, 0.02, 0xf0e2cc, 0, 0.66, -0.87, 1.0)
      .cone(0.06, 0.2, coat, -0.09, 0.93, -0.5, 0, 0, 0.15).cone(0.06, 0.2, coat, 0.09, 0.93, -0.5, 0, 0, -0.15)
      .box(0.27, 0.05, 0.4, 0x2a1710, 0, 0.62, -0.72, 0.45).box(0.03, 0.05, 0.05, 0x100a08, -0.13, 0.74, -0.68).box(0.03, 0.05, 0.05, 0x100a08, 0.13, 0.74, -0.68).mesh());
    this.tail = pivot(this.body, 0, 0.25, 0.95, new Kit().cyl(0.06, 0.14, 0.45, dark, 0, -0.08, 0.2, -1, 0, 0, 6).cone(0.14, 0.6, dark, 0, -0.36, 0.52, -2.5, 0, 0, 6).mesh());
    for (const [x, z, phase, front] of [[-0.22, -0.62, 0, true], [0.22, -0.62, 0.9, true], [-0.22, 0.66, 2.9, false], [0.22, 0.66, 3.7, false]] as const) {
      const low = pivot(new THREE.Group(), 0, -0.52, 0, new Kit().box(0.13, 0.5, 0.14, dark, 0, -0.24).box(0.17, 0.12, 0.2, 0x120c0a, 0, -0.5, -0.02).mesh());
      const top = pivot(this.body, x, -0.18, z, new Kit().box(0.2, 0.6, front ? 0.24 : 0.32, coat, 0, -0.24).mesh(), low);
      this.legs.push({ top, low, phase, front });
    }
  }

  load(n: number): void { this.bags.visible = n > 0; }

  pose(phase: number, power: number, air: number): void {
    this.body.position.y = 1.22 + Math.sin(phase + 0.6) * 0.09 * power;
    this.body.rotation.x = Math.sin(phase) * 0.09 * power + air * 0.16;
    this.neck.rotation.x = -Math.sin(phase + 0.5) * 0.16 * power - 0.12;
    this.tail.rotation.set(0.35 + Math.sin(phase * 1.02) * 0.2, Math.sin(phase * 0.5) * 0.25, 0);
    for (const l of this.legs) {
      const a = phase + l.phase, sw = Math.sin(a), lift = Math.max(0, Math.cos(a));
      l.top.rotation.x = (sw * 0.8 + 0.1) * power * (1 - air) + air * (l.front ? 1.1 : -0.8);
      l.low.rotation.x = (l.front ? -1 : -0.85) * lift * 1.35 * power * (1 - air) - air * (l.front ? 1.6 : 0.4);
    }
  }
}

// ------------------------------------------------------------------ treno

const WHEEL = 0x2a2422;

export function wheelGeometry(): THREE.BufferGeometry {
  const k = new Kit().add(new THREE.TorusGeometry(0.42, 0.07, 6, 16), WHEEL, 0, 0, 0, 0, Math.PI / 2).cyl(0.1, 0.1, 0.16, 0x8a2f22, 0, 0, 0, 0, 0, Math.PI / 2, 8);
  for (let i = 0; i < 4; i++) k.box(0.06, 0.8, 0.06, 0x8a2f22, 0, 0, 0, (i * Math.PI) / 4);
  return k.geometry();
}

function underframe(k: Kit, len: number): void {
  k.box(2.5, 0.28, len, 0x2f2522, 0, 0.95, -len / 2);
  for (const z of [2.6, len - 2.6]) {
    k.box(1.9, 0.3, 2.6, 0x201a19, 0, 0.62, -z);
    for (const x of [-0.95, 0.95]) k.box(0.12, 0.22, 2.4, 0x4c3a30, x, 0.55, -z);
  }
  k.box(0.3, 0.2, 2.6, 0x201a19, 0, 0.8, 0.2);
}

function railing(k: Kit, z: number): void {
  for (const x of [-1.3, 1.3]) for (let y = 1.3; y < ROOF; y += 0.42) k.box(0.06, 0.05, 0.36, 0x2f2522, x, y, z);
}

export function carMesh(c: CarLayout): THREE.Group {
  const g = new THREE.Group();
  const k = new Kit(), glow = new Kit();
  const L = CAR_LEN, mid = -L / 2;
  underframe(k, L);
  const H = ROOF - 1.1, cy = 1.1 + H / 2;
  if (c.kind === 'lumber') {
    k.box(2.8, 0.1, L, 0x6b4429, 0, 1.13, mid);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 5 - (row % 2); i++) {
      const x = (i - (4 - (row % 2)) / 2) * 0.56;
      k.cyl(0.28, 0.28, L - 0.7, [0xa86a3a, 0x94582d, 0xb97a45][(row + i) % 3]!, x, 1.45 + row * 0.47, mid, Math.PI / 2, 0, 0, 8);
    }
    for (let z = 1; z < L; z += 3.5) for (const x of [-1.42, 1.42]) k.box(0.12, 2, 0.16, 0x4a2d1b, x, 2.1, -z);
    k.box(2.9, 0.1, L, 0xb07a48, 0, ROOF - 0.05, mid);
    for (let z = 0.5; z < L; z += 1) k.box(2.94, 0.11, 0.05, 0x7b4f2c, 0, ROOF - 0.05, -z);
  } else {
    const base = { caboose: 0x9c2b22, box: 0x8a4a2a, coach: 0x2f5a4c, vault: 0x4c4f5e }[c.kind];
    const trim = { caboose: 0xe0b050, box: 0x5c2f1a, coach: 0xe0b050, vault: 0xd9a441 }[c.kind];
    k.box(2.6, H - 0.15, L - 0.5, base, 0, cy - 0.075, mid);
    k.box(2.72, 0.14, L - 0.4, trim, 0, 1.25, mid).box(2.72, 0.12, L - 0.4, trim, 0, ROOF - 0.32, mid);
    if (c.kind === 'box') {
      for (let z = 0.6; z < L; z += 0.75) k.box(2.66, H - 0.4, 0.06, 0x6f3a20, 0, cy, -z);
      k.box(2.74, 1.75, 3, 0x6b3a1f, 0, 2.15, mid).box(2.8, 0.12, 3.6, 0x2f2522, 0, 3.02, mid).box(2.78, 0.12, 3.2, 0x9b5b33, 0, 2.15, mid, 0.5);
    } else if (c.kind === 'vault') {
      for (let z = 1; z < L; z += 1.75) { k.box(2.68, H - 0.3, 0.14, 0x33353f, 0, cy, -z); for (const y of [1.6, 2.2, 2.8]) k.box(2.74, 0.09, 0.09, 0xd9a441, 0, y, -z); }
      for (const x of [-1.33, 1.33]) k.cyl(0.62, 0.62, 0.12, 0x8d92a3, x, 2.2, mid, 0, 0, Math.PI / 2, 18).cyl(0.2, 0.2, 0.2, 0xd9a441, x, 2.2, mid, 0, 0, Math.PI / 2, 10).box(0.16, 0.9, 0.07, 0xd9a441, x, 2.2, mid).box(0.16, 0.07, 0.9, 0xd9a441, x, 2.2, mid);
    } else {
      const step = c.kind === 'coach' ? 1.65 : 3;
      for (let z = 1.7; z < L - 1; z += step) { k.box(2.68, 1.05, 0.95, trim, 0, 2.3, -z); glow.box(2.72, 0.85, 0.75, 0xffc868, 0, 2.3, -z); }
    }
    // Tetto percorribile
    k.box(3, 0.16, L, 0x5a4a44, 0, ROOF - 0.12, mid).box(2.8, 0.06, L, 0x7a665a, 0, ROOF - 0.03, mid);
    for (let z = 0; z <= L; z += 2) k.box(2.9, 0.07, 0.08, 0x4a3b36, 0, ROOF - 0.02, -Math.min(Math.max(z, 0.05), L - 0.05));
  }
  // Bordi chiari: si leggono subito i salti tra un vagone e l'altro
  k.box(3.02, 0.08, 0.28, 0xf0d08a, 0, ROOF, -0.14).box(3.02, 0.08, 0.28, 0xf0d08a, 0, ROOF, -L + 0.14);
  railing(k, -0.02); railing(k, -L + 0.02);
  if (c.kind === 'caboose') { k.cyl(0.06, 0.06, 0.5, 0x2f2522, -1.1, 1.8, 0.1); glow.ball(0.13, 0xff4a2a, -1.1, 2.1, 0.12); }
  g.add(k.mesh());
  if (c.kind === 'coach' || c.kind === 'caboose') g.add(new THREE.Mesh(glow.geometry(), lit));

  for (const [x, z] of c.crates ?? []) {
    const r = CRATE.half * 2, h = CRATE.height;
    const b = new Kit().box(r, h, r, 0xa9713d, 0, h / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.13, h + 0.02, 0.13, 0x6b4123, sx * 0.56, h / 2, sz * 0.56);
    b.box(r + 0.03, 0.12, r + 0.03, 0x6b4123, 0, 0.08).box(r + 0.03, 0.12, r + 0.03, 0x6b4123, 0, h - 0.06);
    const m = b.mesh(); m.position.set(x, ROOF, -z); g.add(m);
  }
  for (const s of c.bars ?? []) {
    const b = new Kit().box(3.3, 0.3, 0.24, 0xe8c25a, 0, 1.26);
    for (let i = -3; i <= 3; i++) b.box(0.24, 0.31, 0.26, 0x7d1f17, i * 0.5, 1.26, 0, 0, 0, 0);
    for (const x of [-1.5, 1.5]) b.box(0.14, 1.5, 0.16, 0x4a2d1b, x, 0.75);
    const m = b.mesh(); m.position.set(0, ROOF, -s); g.add(m);
  }
  return g;
}

/** Tender + locomotiva; l'origine è l'inizio del tender. */
export function locomotive(): { group: THREE.Group; stack: THREE.Vector3; rods: THREE.Mesh[]; wheels: [number, number, number][] } {
  const g = new THREE.Group();
  const k = new Kit(), glow = new Kit();
  const red = 0x8f2620, iron = 0x27262b, brass = 0xe0ac44;
  // Tender
  k.box(2.4, 0.3, 6.6, 0x201a19, 0, 0.95, -3.4).box(2.6, 1.5, 6.2, 0x24352f, 0, 1.85, -3.4).box(2.7, 0.12, 6.3, brass, 0, 2.62, -3.4);
  for (let i = 0; i < 26; i++) k.ball(0.42, 0x17161a, Math.sin(i * 12.9) * 0.85, 2.7 + (i % 3) * 0.13, -1 - ((i * 2.37) % 5), 1, 0.8, 1);
  // Cabina
  k.box(2.5, 0.3, 13, 0x201a19, 0, 1.05, -14).box(2.7, 0.9, 3, red, 0, 1.7, -9).box(3.1, 0.16, 3.7, iron, 0, 3.95, -9, 0.03);
  for (const x of [-1.25, 1.25]) for (const z of [-7.6, -10.4]) k.box(0.14, 1.8, 0.14, red, x, 3, z);
  k.box(2.5, 1.7, 0.12, red, 0, 2.9, -10.45); glow.box(0.9, 0.7, 0.06, 0xff8a32, 0, 1.9, -7.46);
  // Caldaia
  k.cyl(0.95, 0.95, 8, iron, 0, 2.3, -14.3, Math.PI / 2, 0, 0, 16).cyl(1.02, 1.02, 1.3, 0x3a3940, 0, 2.3, -18.6, Math.PI / 2, 0, 0, 16);
  for (const z of [-11.2, -13.2, -15.2, -17.2]) k.cyl(0.98, 0.98, 0.14, brass, 0, 2.3, z, Math.PI / 2, 0, 0, 16);
  k.cyl(0.85, 0.85, 0.1, 0x55535c, 0, 2.3, -19.3, Math.PI / 2, 0, 0, 16);
  k.cyl(0.36, 0.42, 0.7, brass, 0, 3.4, -12.6).ball(0.38, brass, 0, 3.75, -12.6).cyl(0.36, 0.42, 0.6, red, 0, 3.4, -15).ball(0.36, brass, 0, 3.7, -15);
  k.cyl(0.26, 0.32, 1.3, iron, 0, 3.7, -18.4).cyl(0.72, 0.28, 0.85, iron, 0, 4.65, -18.4, 0, 0, 0, 12).cyl(0.74, 0.74, 0.12, brass, 0, 5.08, -18.4, 0, 0, 0, 12);
  k.box(0.6, 0.6, 0.5, red, 0, 3.55, -19.2); glow.cyl(0.24, 0.24, 0.08, 0xfff0b8, 0, 3.55, -19.48, Math.PI / 2, 0, 0, 12);
  // Cilindri e cacciabuoi
  for (const x of [-1.3, 1.3]) k.cyl(0.36, 0.36, 1.4, red, x, 1.05, -18.2, Math.PI / 2, 0, 0, 10).box(0.4, 0.08, 9, 0x4a2d1b, x, 1.7, -14.5);
  k.box(2.6, 0.35, 0.3, red, 0, 1, -20.6);
  for (let i = -5; i <= 5; i++) k.box(0.1, 0.1, 1.7 - Math.abs(i) * 0.1, red, i * 0.23, 0.55, -21.3 + Math.abs(i) * 0.1, 0.5, -i * 0.05);
  g.add(k.mesh(), new THREE.Mesh(glow.geometry(), lit));
  const rods = [-1.18, 1.18].map((x) => {
    const m = new Kit().box(0.09, 0.14, 5, 0xb9bcc6).mesh();
    m.position.set(x, 0.9, -14); g.add(m); return m;
  });
  const wheels: [number, number, number][] = [];
  for (const z of [1.4, 3.4, 5.4]) wheels.push([z, 0.5, 1]);
  for (const z of [11.6, 14, 16.4]) wheels.push([z, 0.9, 1.95]);
  for (const z of [18.8, 20]) wheels.push([z, 0.5, 1]);
  return { group: g, stack: new THREE.Vector3(0, 5.2, -18.4), rods, wheels };
}

export function sackMesh(): THREE.Group {
  const g = new THREE.Group();
  g.add(new Kit().ball(0.36, 0xd9b478, 0, 0.36, 0, 1, 1, 0.9).cyl(0.07, 0.16, 0.18, 0xb48f55, 0, 0.75).cone(0.17, 0.16, 0xd9b478, 0, 0.88, 0, Math.PI)
    .cyl(0.11, 0.11, 0.05, 0x7d2f22, 0, 0.7).add(new THREE.TorusGeometry(0.13, 0.035, 5, 12), 0x8a5f1c, 0, 0.4, 0.33).box(0.035, 0.36, 0.03, 0x8a5f1c, 0, 0.4, 0.34).mesh());
  // Monete che spuntano e brillano anche in ombra
  const c = new Kit();
  for (let i = 0; i < 6; i++) c.cyl(0.1, 0.1, 0.03, i % 2 ? 0xffd34d : 0xffb92e, Math.cos(i * 1.05) * 0.38, 0.04 + (i % 2) * 0.03, Math.sin(i * 1.05) * 0.38, 0.2 * i, 0, 0.1, 10);
  g.add(new THREE.Mesh(c.geometry(), lit));
  return g;
}

export function barrelMesh(): THREE.Mesh {
  return new Kit().cyl(0.4, 0.33, 0.5, 0x94552b, 0, 0.27).cyl(0.33, 0.4, 0.5, 0x94552b, 0, 0.75).cyl(0.42, 0.42, 0.08, 0x3a3940, 0, 0.5)
    .cyl(0.37, 0.36, 0.07, 0x3a3940, 0, 0.18).cyl(0.36, 0.37, 0.07, 0x3a3940, 0, 0.84).cyl(0.27, 0.27, 0.03, 0xc48a4d, 0, 1.0).mesh();
}

export function gantryMesh(): THREE.Mesh {
  const y = ROOF + 1.1;
  const k = new Kit().box(10.4, 0.34, 0.4, 0xe8c25a, 0, y + 0.17);
  for (let i = -8; i <= 8; i++) k.box(0.32, 0.35, 0.42, 0x8f2620, i * 0.6, y + 0.17);
  for (const x of [-4.9, 4.9]) k.cyl(0.2, 0.26, y + 1.4, 0x5c3a22, x, (y + 1.4) / 2, 0, 0, 0, 0, 7);
  k.box(10.2, 0.2, 0.24, 0x5c3a22, 0, y + 1.3);
  for (const x of [-2.6, 0, 2.6]) k.box(0.14, 1, 0.14, 0x5c3a22, x, y + 0.8);
  return k.mesh();
}

export function cactusGeometry(seed: number): THREE.BufferGeometry {
  const r = (n: number): number => { const v = Math.sin(seed * 91.7 + n * 47.3) * 9973; return v - Math.floor(v); };
  const k = new Kit(), g1 = 0x4f7a3f, g2 = 0x3f6535, h = 2.4 + r(1) * 1.8;
  k.cyl(0.26, 0.32, h, g1, 0, h / 2, 0, 0, 0, 0, 8).ball(0.26, g1, 0, h, 0);
  for (let i = 0; i < 4; i++) k.box(0.05, h, 0.68, g2, 0, h / 2, 0, 0, (i * Math.PI) / 4);
  const arms = 1 + Math.floor(r(2) * 3);
  for (let i = 0; i < arms; i++) {
    const a = r(3 + i) * 0.7 + i * Math.PI, y = h * (0.35 + r(6 + i) * 0.25), up = 0.7 + r(9 + i) * 0.8;
    const dx = Math.cos(a), dz = Math.sin(a);
    k.cyl(0.16, 0.16, 0.7, g1, dx * 0.42, y, dz * 0.42, 0, -a, Math.PI / 2, 7).ball(0.17, g1, dx * 0.76, y, dz * 0.76)
      .cyl(0.15, 0.17, up, g1, dx * 0.76, y + up / 2, dz * 0.76, 0, 0, 0, 7).ball(0.15, g1, dx * 0.76, y + up, dz * 0.76);
  }
  if (r(20) > 0.4) k.ball(0.12, 0xe0557a, 0.08, h + 0.24, 0);
  return k.geometry();
}

export function rockGeometry(seed: number, color = 0xa8583a): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.8, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.22 * Math.sin(x * 5 + seed * 3) * Math.cos(z * 4 + seed) + 0.12 * Math.sin(y * 7 + seed);
    p.setXYZ(i, x * n, Math.max(-0.2, y * n * 0.75), z * n);
  }
  g.computeVertexNormals();
  return new Kit().add(g, color, 0, 0.15).geometry();
}

