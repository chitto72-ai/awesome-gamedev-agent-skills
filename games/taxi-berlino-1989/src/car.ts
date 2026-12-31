import * as THREE from 'three';
import type { City } from './city';
import { pushOut } from './crowd';
import { angDiff, clamp, lerp } from './layout';
import { makeTaxi } from './vehicles';

export interface Controls { gas: number; steer: number; hand: boolean }
export const VMAX = 27;

/** Fisica arcade: velocità nel mondo, aderenza laterale che cala con freno a mano e pozzanghere. */
export class Taxi {
  readonly model = makeTaxi();
  readonly shadowTwin: THREE.Object3D;
  x = 0; z = 0; vx = 0; vz = 0; heading = 0; yaw = 0; y = 0;
  speed = 0; slip = 0; inPuddle = false; onKerb = false; accLong = 0; accLat = 0;
  private roll = 0; private pitch = 0; private vRoll = 0; private vPitch = 0; private wheel = 0; private steer = 0; private bump = 0;

  constructor(private city: City) {
    city.group.add(this.model.root);
    this.shadowTwin = this.model.root.clone();
    this.shadowTwin.traverse((o) => { o.renderOrder = -1; });
    city.mirror.add(this.shadowTwin);
    const lamp = new THREE.SpotLight('#ffe9b8', 130, 52, 0.52, 0.65, 1.25);
    lamp.position.set(0, 1.1, 2.3); lamp.target.position.set(0, -0.6, 14);
    this.model.root.add(lamp, lamp.target);
  }

  place(x: number, z: number, heading: number): void {
    Object.assign(this, { x, z, heading, vx: 0, vz: 0, yaw: 0, speed: 0, slip: 0, y: 0, roll: 0, pitch: 0, vRoll: 0, vPitch: 0, inPuddle: false, onKerb: false });
    this.pose(0, false);
  }

  get kmh(): number { return Math.hypot(this.vx, this.vz) * 3.6; }

  /** Restituisce la forza dell'urto più violento del passo (m/s), 0 se nessuno. */
  update(dt: number, c: Controls): number {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    let v = this.vx * fx + this.vz * fz, lat = this.vx * fz - this.vz * fx;
    const v0 = v, wet = this.city.inPuddle(this.x, this.z);
    this.inPuddle = wet;

    if (c.gas > 0) v += (v < 0 ? 30 : 14.5 * (1 - Math.max(0, v / VMAX) ** 1.6)) * c.gas * dt;
    else if (c.gas < 0) v += v > 0.4 ? Math.max(-27 * dt, -v) : v > -8 ? -11 * dt : 0;
    else v -= clamp(v, -1, 1) * 2.6 * dt;
    if (c.hand) v -= clamp(v, -1, 1) * 8.5 * dt;
    if (wet) v -= v * 0.5 * dt;
    if (this.onKerb) v -= v * 0.28 * dt;

    this.steer += clamp(c.steer - this.steer, -7 * dt, 7 * dt);
    const grip01 = clamp(v / 5.5, -1, 1);
    const want = this.steer * grip01 * lerp(2.35, 1.5, clamp(Math.abs(v) / VMAX, 0, 1)) * (c.hand && Math.abs(v) > 5 ? 1.55 : 1);
    this.yaw += (want - this.yaw) * Math.min(1, dt * (c.hand ? 6 : 10));
    this.heading += this.yaw * dt;

    // la velocità resta nel mondo mentre il muso gira: da qui nasce la derapata
    const wx = fx * v + fz * lat, wz = fz * v - fx * lat, gx = Math.sin(this.heading), gz = Math.cos(this.heading);
    let nv = wx * gx + wz * gz, nl = wx * gz - wz * gx;
    const keep = Math.exp(-dt * (wet ? 1.6 : c.hand ? 1.5 : 7.5)), lost = Math.abs(nl) * (1 - keep);
    nl *= keep; if (!c.hand) nv += Math.sign(nv) * lost * 0.45;
    this.slip = Math.abs(nl);
    this.vx = gx * nv + gz * nl; this.vz = gz * nv - gx * nl;
    this.x += this.vx * dt; this.z += this.vz * dt;

    let hit = 0;
    for (const o of [1.4, 0, -1.35]) {
      const q = { x: this.x + gx * o, z: this.z + gz * o }, ox = q.x, oz = q.z;
      pushOut(q, 1.0, this.city.boxes, (nx, nz) => { hit = Math.max(hit, this.bounce(nx, nz, o)); });
      this.x += q.x - ox; this.z += q.z - oz;
    }
    this.speed = this.vx * gx + this.vz * gz;
    this.accLong = lerp(this.accLong, clamp((this.speed - v0) / dt, -40, 25), 0.2);
    this.accLat = lerp(this.accLat, this.yaw * this.speed, 0.2);

    const gy = this.city.groundAt(this.x, this.z), kerb = gy > 0;
    if (kerb !== this.onKerb) { this.onKerb = kerb; this.bump = Math.min(1, Math.abs(this.speed) / 14); this.vPitch += this.bump * 1.3; }
    this.y += (gy - this.y) * Math.min(1, dt * 16);
    this.pose(dt, c.gas < 0 || c.hand);
    return hit;
  }

  /** Annulla la velocità entrante lungo la normale e fa ruotare il muso. */
  bounce(nx: number, nz: number, arm: number, restitution = 0.25): number {
    const vn = this.vx * nx + this.vz * nz;
    if (vn >= 0) return 0;
    this.vx -= nx * vn * (1 + restitution); this.vz -= nz * vn * (1 + restitution);
    const ox = Math.sin(this.heading) * arm, oz = Math.cos(this.heading) * arm;
    this.yaw += clamp((oz * nx - ox * nz) * -vn * 0.16, -2.5, 2.5);
    this.vRoll += clamp(vn * 0.08, -1, 1); this.vPitch -= vn * 0.05;
    return -vn;
  }

  private pose(dt: number, brake: boolean): void {
    const m = this.model;
    if (dt > 0) {
      this.vRoll += ((-this.accLat * 0.0045 - this.roll) * 110 - this.vRoll * 11) * dt; this.roll += this.vRoll * dt;
      this.vPitch += ((-this.accLong * 0.0035 - this.pitch) * 110 - this.vPitch * 11) * dt; this.pitch += this.vPitch * dt;
      this.wheel += (this.speed / 0.36) * dt;
    }
    m.root.position.set(this.x, this.y, this.z); m.root.rotation.y = this.heading;
    m.body.rotation.set(clamp(this.pitch, -0.14, 0.14), 0, clamp(this.roll, -0.16, 0.16));
    for (const w of m.wheels) w.rotation.x = this.wheel;
    for (const f of m.front) f.rotation.y = this.steer * 0.5;
    m.tail.color.set(brake ? '#ff3a26' : '#8a1410');
    this.shadowTwin.position.copy(m.root.position); this.shadowTwin.rotation.copy(m.root.rotation);
  }

  /** Quanto il muso è girato rispetto alla direzione di marcia. */
  get driftAngle(): number { return this.kmh < 15 || this.speed < 0 ? 0 : Math.abs(angDiff(Math.atan2(this.vx, this.vz), this.heading)); }
}
