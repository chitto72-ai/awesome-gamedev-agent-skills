import * as THREE from 'three';
import { rand } from './config';

const MAX = 260;
interface Bit { life: number; p: THREE.Vector3; v: THREE.Vector3; spin: number; size: number; g: number }

/** Piume, chicchi e tuorli: un'unica InstancedMesh riciclata. */
export class Particles {
  private readonly mesh: THREE.InstancedMesh;
  private readonly bits: Bit[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.06, 0.13), new THREE.MeshLambertMaterial(), MAX);
    this.mesh.frustumCulled = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX; i++) {
      this.bits.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), spin: 0, size: 1, g: 9 });
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.color.set(0xffffff));
    }
    scene.add(this.mesh);
  }

  burst(at: THREE.Vector3, count: number, colors: number[], power = 5, gravity = 9): void {
    for (let i = 0; i < count; i++) {
      this.cursor = (this.cursor + 1) % MAX;
      const b = this.bits[this.cursor];
      const a = rand(0, Math.PI * 2);
      b.life = rand(0.6, 1.4);
      b.p.copy(at).y += 0.6;
      b.v.set(Math.cos(a) * rand(0.2, 1) * power, rand(0.4, 1.2) * power, Math.sin(a) * rand(0.2, 1) * power);
      b.spin = rand(-9, 9);
      b.size = rand(0.7, 1.6);
      b.g = gravity;
      this.mesh.setColorAt(this.cursor, this.color.set(colors[i % colors.length]));
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    for (let i = 0; i < MAX; i++) {
      const b = this.bits[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      b.v.y -= b.g * dt;
      b.v.multiplyScalar(Math.exp(-1.2 * dt));
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.06) { b.p.y = 0.06; b.v.set(0, 0, 0); }
      this.dummy.position.copy(b.p);
      this.dummy.rotation.set(b.life * b.spin, b.life * 3, b.life * b.spin * 0.6);
      this.dummy.scale.setScalar(b.life <= 0 ? 0 : b.size * Math.min(1, b.life * 3));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
