import * as THREE from 'three';
import { clamp, damp, lerp } from './math';

const UP = new THREE.Vector3(0, 1, 0);

export interface Pose {
  x: number; y: number; z: number;
  pitch: number; // inclinazione del terreno verso valle
  side: number; // inclinazione laterale del terreno
  heading: number; spin: number; flip: number;
  lean: number; tuck: number; air: number; tumble: number; brake: number;
}

/** Snowboarder articolato fatto di primitive: arti orientati fra due punti a ogni frame. */
export class Rider {
  readonly root = new THREE.Group();
  private yaw = new THREE.Group();
  private flipG = new THREE.Group();
  private roll = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private limbs: Record<string, THREE.Mesh> = {};
  private scarf: THREE.Mesh[] = [];
  private p = { lean: 0, tuck: 0, air: 0, brake: 0, t: 0 };

  constructor() {
    const mat = (c: number, r = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const jacket = mat(0x12a5b8), pants = mat(0x23263c), glove = mat(0xf4d03a), boot = mat(0x17171f);
    const add = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      g.add(o);
      return o;
    };
    this.root.add(this.yaw);
    this.yaw.add(this.flipG);
    this.flipG.position.y = 0.9;
    this.flipG.add(this.roll);
    this.roll.position.y = -0.9;

    // Tavola: lunga lungo z con punte rialzate.
    const bg = new THREE.BoxGeometry(0.42, 0.05, 2.0, 4, 1, 24);
    const p = bg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = Math.abs(p.getZ(i));
      const tip = clamp((t - 0.72) / 0.28, 0, 1);
      p.setX(i, p.getX(i) * Math.sqrt(1 - tip * tip * 0.85) * (0.86 + 0.14 * clamp(t / 0.7, 0, 1)));
      p.setY(i, p.getY(i) + tip * tip * 0.17 + 0.05);
    }
    bg.computeVertexNormals();
    add(this.roll, bg, new THREE.MeshStandardMaterial({ color: 0xff5a2a, roughness: 0.35, emissive: 0x5a1400 }));
    const stripe = add(this.roll, new THREE.BoxGeometry(0.12, 0.012, 1.3), mat(0xfff2d8), 0, 0.082, 0);
    stripe.castShadow = false;
    for (const z of [-0.36, 0.36]) add(this.roll, new THREE.BoxGeometry(0.4, 0.2, 0.2), boot, 0.02, 0.18, z);

    this.roll.add(this.body);
    add(this.body, new THREE.CapsuleGeometry(0.23, 0.36, 6, 14), jacket, 0, 0.3, 0).scale.set(0.85, 1, 1.05);
    add(this.body, new THREE.SphereGeometry(0.21, 14, 10), pants, 0, -0.02, 0);
    add(this.body, new THREE.BoxGeometry(0.2, 0.4, 0.34), mat(0x0c3b55), -0.24, 0.34, 0);
    this.body.add(this.head);
    this.head.position.y = 0.78;
    add(this.head, new THREE.SphereGeometry(0.19, 18, 14), mat(0xf6f1e6, 0.35)).scale.set(1, 1.05, 1.12);
    add(this.head, new THREE.SphereGeometry(0.15, 14, 10), mat(0xd89a74), 0, -0.05, -0.07);
    const visor = add(this.head, new THREE.SphereGeometry(0.185, 16, 8, 0, Math.PI, 1.15, 0.62), new THREE.MeshStandardMaterial({
      color: 0xffa23a, roughness: 0.12, metalness: 0.7, emissive: 0x7a2600, side: THREE.DoubleSide,
    }), 0, 0, -0.035);
    visor.rotation.y = Math.PI;

    const limb = (name: string, r: number, m: THREE.Material) => {
      const o = add(this.roll, new THREE.CapsuleGeometry(r, 1, 4, 8), m);
      this.limbs[name] = o;
    };
    for (const s of ['F', 'B']) {
      limb(`thigh${s}`, 0.115, pants);
      limb(`shin${s}`, 0.1, pants);
      limb(`arm${s}`, 0.085, jacket);
      limb(`fore${s}`, 0.075, jacket);
      this.limbs[`hand${s}`] = add(this.roll, new THREE.SphereGeometry(0.095, 10, 8), glove);
    }
    for (let i = 0; i < 5; i++) {
      this.scarf.push(add(this.body, new THREE.BoxGeometry(0.15 - i * 0.012, 0.035, 0.2), mat(0xff3b3b)));
    }
  }

  private place(name: string, a: THREE.Vector3, b: THREE.Vector3) {
    const m = this.limbs[name], d = b.clone().sub(a), l = d.length();
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(UP, d.divideScalar(l || 1));
    m.scale.set(1, l / 1.12, 1);
  }

  /** Giunto intermedio (ginocchio o gomito) spinto nella direzione `dir`. */
  private joint(a: THREE.Vector3, b: THREE.Vector3, len: number, dir: THREE.Vector3) {
    const h = Math.sqrt(Math.max(0.0004, (len * len) / 4 - a.distanceToSquared(b) / 4));
    return a.clone().add(b).multiplyScalar(0.5).addScaledVector(dir, h);
  }

  update(dt: number, o: Pose) {
    const s = this.p, k = damp(9, dt);
    s.t += dt;
    s.lean = lerp(s.lean, o.lean, k);
    s.tuck = lerp(s.tuck, o.tuck, k);
    s.air = lerp(s.air, o.air, damp(7, dt));
    s.brake = lerp(s.brake, o.brake, k);
    this.root.position.set(o.x, o.y, o.z);
    this.root.rotation.set(o.pitch, 0, o.side);
    this.yaw.rotation.y = -(o.heading + o.spin) - s.brake * 1.1;
    this.flipG.rotation.x = -o.flip - o.tumble * 9;
    this.roll.rotation.z = -s.lean * 0.75;
    this.roll.rotation.x = -s.air * 0.1;

    const crouch = 0.2 + s.tuck * 0.24 + Math.abs(s.lean) * 0.12 + s.air * 0.16;
    const hip = new THREE.Vector3(-0.07 - s.tuck * 0.06, 0.98 - crouch, 0.04);
    this.body.position.copy(hip);
    this.body.rotation.set(-0.12 - s.tuck * 0.62, 0, -0.2 - s.tuck * 0.12 + s.lean * 0.35, 'YXZ');
    this.head.rotation.set(0.05 + s.tuck * 0.55, 0, 0.15 - s.lean * 0.2);
    this.body.updateMatrix();

    const knee = new THREE.Vector3(1, 0.1, 0).normalize();
    const bob = Math.sin(s.t * 5) * 0.03;
    for (const [n, z] of [['F', -1], ['B', 1]] as const) {
      const foot = new THREE.Vector3(0.02, 0.24, z * 0.36);
      const h = new THREE.Vector3(hip.x, hip.y, hip.z + z * 0.1);
      const kn = this.joint(h, foot, 0.86, knee.clone().setZ(z * 0.35).normalize());
      this.place(`thigh${n}`, h, kn);
      this.place(`shin${n}`, kn, foot);
      const sh = new THREE.Vector3(0, 0.5, z * 0.22).applyMatrix4(this.body.matrix);
      const rest = new THREE.Vector3(0.2 + s.lean * 0.25, hip.y + 0.26 + bob - s.lean * z * 0.1, z * 0.74);
      const tuck = new THREE.Vector3(0.18, hip.y + 0.12, z > 0 ? 0.42 : -0.62);
      // In aria la mano posteriore afferra la lamina, l'altra si alza.
      const air = z > 0 ? new THREE.Vector3(0.24, 0.14, 0.02) : new THREE.Vector3(-0.15, hip.y + 0.95, -0.7);
      const hand = rest.lerp(tuck, s.tuck * (1 - s.air)).lerp(air, s.air * 0.9);
      const el = this.joint(sh, hand, 0.68, new THREE.Vector3(-0.35, -0.8, z * 0.3).normalize());
      this.place(`arm${n}`, sh, el);
      this.place(`fore${n}`, el, hand);
      this.limbs[`hand${n}`].position.copy(hand);
    }
    this.scarf.forEach((m, i) => {
      const w = Math.sin(s.t * 13 - i * 0.9) * 0.035 * (i + 1);
      m.position.set(-0.05 + w * 0.6, 0.6 + w, 0.18 + i * 0.17);
      m.rotation.set(w * 2.5, w, 0);
    });
  }

  /** Affondamento nella lava. */
  sink(dt: number) {
    this.root.position.y -= dt * 0.9;
    this.flipG.rotation.x += dt * 0.5;
  }

  set visible(v: boolean) { this.root.visible = v; }
}
