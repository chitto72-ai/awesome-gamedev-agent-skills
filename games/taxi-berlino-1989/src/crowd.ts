import * as THREE from 'three';
import { Geo } from './geo';
import { makeTrabi } from './vehicles';
import type { City } from './city';
import { Box, GATE, NX, NZ, RoadGraph, S, V2, WALL_COL, angDiff, clamp, nodeId, nodePos, pick, roadX, roadZ } from './layout';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

/** Spinge un cerchio fuori dai muri; restituisce la normale dell'ultimo contatto. */
export function pushOut(p: V2, r: number, boxes: readonly Box[], hit?: (nx: number, nz: number) => void): void {
  for (const b of boxes) {
    if (p.x < b.x0 - r || p.x > b.x1 + r || p.z < b.z0 - r || p.z > b.z1 + r) continue;
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
    let dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), push: number;
    if (d >= r) continue;
    if (d < 1e-5) {
      const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], k = o.indexOf(Math.min(...o));
      dx = k === 0 ? -1 : k === 1 ? 1 : 0; dz = k === 2 ? -1 : k === 3 ? 1 : 0; push = o[k] + r;
    } else { dx /= d; dz /= d; push = r - d; }
    p.x += dx * push; p.z += dz * push;
    hit?.(dx, dz);
  }
}

export interface CarView { x: number; z: number; vx: number; vz: number; heading: number; speed: number }

// ---- pedoni --------------------------------------------------------------------
interface Ped {
  x: number; z: number; y: number; h: number; bi: number; bj: number; sx: number; sz: number;
  speed: number; mode: 'walk' | 'pose' | 'flee' | 'fly' | 'party'; t: number; vx: number; vz: number; vy: number; spin: number; roll: number; phase: number;
}
const PEDS = 46;

export class Pedestrians {
  private list: Ped[] = [];
  private coat: THREE.InstancedMesh; private rest: THREE.InstancedMesh;

  constructor(private city: City) {
    const coat = new Geo().cyl(0.22, 0.36, 0.95, 0, 0.5, 0, '#fff', 7).at(new THREE.ConeGeometry(0.85, 0.4, 8), 0.12, 2.3, 0, '#fff');
    const rest = new Geo().box(0.17, 0.55, 0.2, -0.12, 0, 0, '#191c20').box(0.17, 0.55, 0.2, 0.12, 0, 0, '#191c20').box(0.28, 0.3, 0.28, 0, 1.46, 0, '#d6a585').box(0.31, 0.12, 0.31, 0, 1.68, -0.02, '#33241c').cyl(0.02, 0.02, 1.1, 0.3, 1.1, 0.12, '#888', 4);
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.coat = new THREE.InstancedMesh(coat.build(), m, PEDS); this.rest = new THREE.InstancedMesh(rest.build(), m, PEDS);
    const c = new THREE.Color(), pal = ['#c8372d', '#e0a92e', '#2d7f94', '#8a4a86', '#5b8a4c', '#d9d2c0', '#d9683a', '#3b4f86'];
    for (let i = 0; i < PEDS; i++) this.coat.setColorAt(i, c.set(pal[i % pal.length]));
    this.coat.frustumCulled = this.rest.frustumCulled = false;
    city.reflect(this.coat); city.reflect(this.rest);
    this.reset();
  }

  private corner(p: Ped): V2 { return { x: roadX(p.bi) + S / 2 + p.sx * 13.2, z: roadZ(p.bj) + S / 2 + p.sz * 13.2 }; }

  reset(): void {
    this.list = Array.from({ length: PEDS }, (_, i) => {
      const cols = [0, 1, 2, 4, 5, 6];
      const p: Ped = {
        x: 0, z: 0, y: 0, h: 0, bi: cols[i % 6], bj: Math.floor(Math.random() * (NZ - 1)), sx: Math.random() < 0.5 ? -1 : 1, sz: Math.random() < 0.5 ? -1 : 1,
        speed: 1.1 + Math.random() * 0.9, mode: 'walk', t: 0, vx: 0, vz: 0, vy: 0, spin: 0, roll: 0, phase: Math.random() * 6,
      };
      const c = this.corner(p); p.x = c.x; p.z = c.z; this.nextCorner(p);
      const n = this.corner(p), k = Math.random(); p.x += (n.x - p.x) * k; p.z += (n.z - p.z) * k;
      return p;
    });
  }

  private nextCorner(p: Ped): void {
    const k = Math.random();
    if (k < 0.3) p.sx *= -1;
    else if (k < 0.6) p.sz *= -1;
    else if (k < 0.8) { const n = p.bi + p.sx; if (n >= 0 && n < NX - 1 && n !== WALL_COL) { p.bi = n; p.sx *= -1; } else p.sz *= -1; }
    else { const n = p.bj + p.sz; if (n >= 0 && n < NZ - 1) { p.bj = n; p.sz *= -1; } else p.sx *= -1; }
  }

  /** Clacson: chi sta davanti scappa di lato. Restituisce quanti si sono spostati. */
  scare(car: CarView): number {
    let n = 0;
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    for (const p of this.list) {
      const dx = p.x - car.x, dz = p.z - car.z, along = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (p.mode === 'fly' || p.mode === 'party' || along < -4 || along > 30 || Math.abs(side) > 9) continue;
      const s = side >= 0 ? 1 : -1;
      p.mode = 'flee'; p.t = 1.3 + Math.random() * 0.5; p.vx = fz * s * 6.5; p.vz = -fx * s * 6.5; n++;
    }
    return n;
  }

  celebrate(): void {
    this.list.forEach((p, i) => {
      const west = i % 2 ? 1 : -1;
      p.mode = 'party'; p.x = west * (12 + Math.random() * 7); p.z = GATE.z + (Math.random() - 0.5) * 30; p.h = -west * 1.57; p.y = p.roll = 0;
    });
  }
  disperse(): void { for (const p of this.list) if (p.mode === 'party') { p.mode = 'walk'; p.bi = p.x < 0 ? WALL_COL - 1 : WALL_COL + 1; p.sx = p.x < 0 ? 1 : -1; p.bj = 2; } }

  update(dt: number, t: number, car: CarView, onHit: (p: V2) => void): void {
    this.list.forEach((p, i) => {
      if (p.mode === 'walk') {
        const c = this.corner(p), dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz);
        if (d < 0.5) this.nextCorner(p);
        else {
          p.h += angDiff(Math.atan2(dx, dz), p.h) * Math.min(1, dt * 8);
          p.x += (dx / d) * p.speed * dt; p.z += (dz / d) * p.speed * dt;
          // ogni tanto qualcuno si ferma in mezzo alla strada a guardare la pioggia
          if (this.city.groundAt(p.x, p.z) === 0 && Math.random() < dt * 0.35) { p.mode = 'pose'; p.t = 3 + Math.random() * 6; }
        }
      } else if (p.mode === 'pose') { p.h += dt * 0.8; if ((p.t -= dt) < 0) p.mode = 'walk'; }
      else if (p.mode === 'flee') {
        p.x += p.vx * dt; p.z += p.vz * dt; p.h = Math.atan2(p.vx, p.vz); pushOut(p, 0.4, this.city.boxes);
        if ((p.t -= dt) < 0) p.mode = 'walk';
      } else if (p.mode === 'fly') {
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= 16 * dt; p.roll += p.spin * dt; pushOut(p, 0.4, this.city.boxes);
        if (p.y <= 0) { p.y = 0; p.vy = 0; p.vx *= 1 - Math.min(1, dt * 6); p.vz *= 1 - Math.min(1, dt * 6); p.roll = Math.PI / 2; p.spin = 0; if ((p.t -= dt) < 0) { p.mode = 'walk'; p.roll = 0; } }
      } else p.y = Math.abs(Math.sin(t * 6 + p.phase)) * 0.6;

      if (p.mode !== 'fly' && p.mode !== 'party') {
        p.y = this.city.groundAt(p.x, p.z);
        const dx = p.x - car.x, dz = p.z - car.z, fx = Math.sin(car.heading), fz = Math.cos(car.heading);
        const a = dx * fx + dz * fz, s = dx * fz - dz * fx;
        if (Math.abs(a) < 2.7 && Math.abs(s) < 1.25) {
          if (Math.abs(car.speed) > 3) {
            // cade, rotola, si rialza offeso
            p.mode = 'fly'; p.t = 1.6; p.vx = car.vx * 0.7 + fz * Math.sign(s) * 4; p.vz = car.vz * 0.7 - fx * Math.sign(s) * 4; p.vy = 3 + Math.abs(car.speed) * 0.22; p.spin = 9; p.y = 0.2;
            onHit(p);
          } else { p.x += fz * Math.sign(s) * dt * 4; p.z -= fx * Math.sign(s) * dt * 4; }
        }
      }
      const walking = p.mode === 'walk' || p.mode === 'flee', bob = walking ? Math.abs(Math.sin(t * (p.mode === 'flee' ? 16 : 7) + p.phase)) * 0.08 : 0;
      M.compose(P.set(p.x, p.y + bob, p.z), Q.setFromEuler(E.set(p.roll, p.h, walking ? Math.sin(t * 7 + p.phase) * 0.06 : 0, 'YXZ')), ONE);
      this.coat.setMatrixAt(i, M); this.rest.setMatrixAt(i, M);
    });
    this.coat.instanceMatrix.needsUpdate = this.rest.instanceMatrix.needsUpdate = true;
  }
}

// ---- traffico ------------------------------------------------------------------
interface Npc { x: number; z: number; h: number; v: number; from: number; to: number; tx: number; tz: number; exit: boolean; kx: number; kz: number; stun: number; block: number }
const NPCS = 16, LANE = 3.3;

export class Traffic {
  private list: Npc[] = [];
  private meshes: THREE.InstancedMesh[];

  constructor(private city: City, private graph: RoadGraph) {
    const g = makeTrabi();
    const paint = new THREE.InstancedMesh(g.paint, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), NPCS);
    const c = new THREE.Color(), pal = ['#9fc4c9', '#d8cfae', '#7f9c7a', '#c98f6b', '#dedfd8', '#6d8fb0'];
    for (let i = 0; i < NPCS; i++) paint.setColorAt(i, c.set(pal[i % pal.length]));
    this.meshes = [paint, new THREE.InstancedMesh(g.dark, new THREE.MeshLambertMaterial({ vertexColors: true }), NPCS), new THREE.InstancedMesh(g.glow, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), NPCS)];
    for (const m of this.meshes) { m.frustumCulled = false; city.reflect(m); }
    this.reset();
  }

  reset(): void {
    this.list = Array.from({ length: NPCS }, (_, i) => {
      const a = nodeId(i < NPCS / 2 ? i % 3 : 5 + (i % 3), i % NZ), n: Npc = { x: 0, z: 0, h: 0, v: 0, from: a, to: pick(this.graph.neighbours(a)), tx: 0, tz: 0, exit: false, kx: 0, kz: 0, stun: 0, block: 0 };
      this.aim(n, 0.25); n.x = n.tx; n.z = n.tz; this.aim(n, 1); n.h = Math.atan2(n.tx - n.x, n.tz - n.z);
      return n;
    });
  }

  private aim(n: Npc, end: number): void {
    const a = nodePos(n.from), b = nodePos(n.to), dx = Math.sign(b.x - a.x), dz = Math.sign(b.z - a.z);
    const k = end === 1 ? S - 5 : end === 0 ? 5 : S * end;
    n.tx = a.x + dx * k - dz * LANE; n.tz = a.z + dz * k + dx * LANE; n.exit = end === 1;
  }

  update(dt: number, car: CarView, onHit: (nx: number, nz: number, power: number) => void): void {
    this.list.forEach((n, i) => {
      if (n.stun > 0) {
        n.stun -= dt; n.x += n.kx * dt; n.z += n.kz * dt; const f = Math.exp(-dt * 2.5); n.kx *= f; n.kz *= f; n.h += n.kx * dt * 0.12; n.v = 0;
      } else {
        const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz);
        if (d < 1.2) {
          if (n.exit) { const back = n.from, o = this.graph.neighbours(n.to).filter((m) => m !== back && Math.abs(nodePos(m).x - nodePos(n.to).x) + Math.abs(nodePos(m).z - nodePos(n.to).z) > 0 && !(nodePos(m).x * nodePos(n.to).x < 0)); n.from = n.to; n.to = o.length ? pick(o) : back; this.aim(n, 0); }
          else this.aim(n, 1);
        }
        const fx = Math.sin(n.h), fz = Math.cos(n.h);
        const ahead = (q: V2, l: number) => { const ax = q.x - n.x, az = q.z - n.z, a = ax * fx + az * fz; return a > 0 && a < l && Math.abs(ax * fz - az * fx) < 1.7; };
        let stop = ahead(car, 9);
        for (let k = 0; k < NPCS && !stop; k++) if (k !== i) stop = ahead(this.list[k], 6.5);
        n.block = stop ? n.block + dt : 0;
        const goal = stop && n.block < 4 ? 0 : 8.5;
        n.v += clamp(goal - n.v, -16 * dt, 5 * dt);
        n.h += clamp(angDiff(Math.atan2(dx, dz), n.h), -2.4 * dt, 2.4 * dt) * Math.min(1, n.v / 3);
        n.x += Math.sin(n.h) * n.v * dt; n.z += Math.cos(n.h) * n.v * dt;
      }
      pushOut(n, 0.95, this.city.boxes);
      // urto col taxi: due cerchi per ciascuna auto
      const cx = Math.sin(car.heading), cz = Math.cos(car.heading), nx = Math.sin(n.h), nz = Math.cos(n.h);
      for (const a of [-1.3, 1.3]) for (const b of [-0.95, 0.95]) {
        const dx = n.x + nx * b - car.x - cx * a, dz = n.z + nz * b - car.z - cz * a, d = Math.hypot(dx, dz);
        if (d > 1.85 || d < 1e-4) continue;
        const ux = dx / d, uz = dz / d, rel = (car.vx - Math.sin(n.h) * n.v - n.kx) * ux + (car.vz - Math.cos(n.h) * n.v - n.kz) * uz;
        n.x += ux * (1.85 - d); n.z += uz * (1.85 - d);
        if (rel > 0.5) { n.kx = ux * rel * 0.8; n.kz = uz * rel * 0.8; n.stun = 1.2; onHit(-ux, -uz, rel); }
      }
      M.compose(P.set(n.x, this.city.groundAt(n.x, n.z), n.z), Q.setFromEuler(E.set(0, n.h, 0)), ONE);
      for (const m of this.meshes) m.setMatrixAt(i, M);
    });
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  get positions(): readonly V2[] { return this.list; }
}

