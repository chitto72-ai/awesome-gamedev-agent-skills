import * as THREE from 'three';
import { clamp, rand } from './util';

const MAX = 1400;
export const RED = 0xff4a32;
export const GOLD = 0xffc53d;
export const ICE = 0x9fe4ff;

/** One pooled Points cloud for every spark, snowflake and puff in the game. */
class Particles {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private max = new Float32Array(MAX).fill(1);
  private grav = new Float32Array(MAX);
  private base = new Float32Array(MAX);
  private grow = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private next = 0;
  private tmp = new THREE.Color();
  private mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { scale: { value: 600 } },
    vertexShader: `attribute vec4 tint; attribute float size; uniform float scale; varying vec4 vTint;
      void main(){ vTint=tint; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(160.,size*scale/-mv.z); }`,
    fragmentShader: `varying vec4 vTint; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,d)*vTint.a; if(a<.01) discard; gl_FragColor=vec4(vTint.rgb,a);
      #include <colorspace_fragment>
      }`,
  });

  constructor() {
    const g = new THREE.BufferGeometry();
    for (const [name, arr, n] of [['position', this.pos, 3], ['tint', this.col, 4], ['size', this.size, 1]] as const)
      g.setAttribute(name, new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
  setScale(v: number) {
    this.mat.uniforms.scale.value = v;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, size: number, life: number, gravity = 0, grow = 0, alpha = 1) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.tmp.set(color);
    this.col.set([this.tmp.r, this.tmp.g, this.tmp.b, alpha], i * 4);
    this.alpha[i] = alpha;
    this.base[i] = this.size[i] = size;
    this.life[i] = this.max[i] = life;
    this.grav[i] = gravity;
    this.grow[i] = grow;
  }
  update(dt: number) {
    const drag = Math.exp(-1.6 * dt);
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      const k = Math.max(0, this.life[i] / this.max[i]);
      this.vel[j] *= drag;
      this.vel[j + 2] *= drag;
      this.vel[j + 1] -= this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.pos[j + 1] < 0.05 && this.grav[i] > 0) {
        this.pos[j + 1] = 0.05;
        this.vel[j + 1] *= -0.35;
      }
      this.size[i] = this.life[i] <= 0 ? 0 : this.base[i] + this.grow[i] * (1 - k);
      this.col[i * 4 + 3] = this.alpha[i] * k;
    }
    for (const a of ['position', 'tint', 'size']) this.points.geometry.getAttribute(a).needsUpdate = true;
  }
  clear() {
    this.life.fill(0);
    this.size.fill(0);
  }
}

/** Floor warning: the outline is the danger area, the fill reaches it when the hit lands. */
export class Telegraph {
  readonly group = new THREE.Group();
  private outline: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private fill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(scene: THREE.Object3D, halfAngle = Math.PI) {
    const start = -Math.PI / 2 - halfAngle;
    const mat = (opacity: number) => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, toneMapped: false });
    const seg = Math.max(10, Math.round(halfAngle * 16));
    const border = new THREE.RingGeometry(0.955, 1, seg, 1, start, halfAngle * 2);
    this.outline = new THREE.Mesh(border, mat(0.95));
    this.fill = new THREE.Mesh(new THREE.CircleGeometry(1, seg, start, halfAngle * 2), mat(0.34));
    this.group.add(this.outline, this.fill);
    if (halfAngle < 3) {
      // The base tint shows the full sector, since its straight sides have no border.
      this.group.add(new THREE.Mesh(this.fill.geometry, this.base));
    }
    for (const m of this.group.children) {
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 3;
    }
    this.group.position.y = 0.06;
    this.group.visible = false;
    scene.add(this.group);
  }
  private base = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false });

  show(x: number, z: number, radius: number, color: number, progress: number, yaw = 0) {
    this.group.visible = true;
    this.group.position.set(x, 0.06, z);
    this.group.rotation.y = yaw;
    this.group.scale.setScalar(radius);
    this.outline.material.color.set(color);
    this.fill.material.color.set(color);
    this.base.color.set(color);
    this.fill.scale.setScalar(clamp(progress, 0.001, 1));
  }
  hide() {
    this.group.visible = false;
  }
}

export class Fx {
  readonly particles = new Particles();
  trauma = 0;
  private pops: HTMLElement[] = [];
  private popNext = 0;
  private v = new THREE.Vector3();

  constructor(scene: THREE.Scene, private camera: THREE.Camera, private layer: HTMLElement) {
    scene.add(this.particles.points);
    for (let i = 0; i < 14; i++) {
      const el = document.createElement('span');
      layer.append(el);
      this.pops.push(el);
    }
  }
  shake(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }
  burst(x: number, y: number, z: number, color: number, n: number, speed: number, size = 0.22, life = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(0.3, 1) * speed;
      this.particles.emit(x, y, z, Math.cos(a) * s, rand(0.1, 0.9) * speed, Math.sin(a) * s, color, rand(0.5, 1) * size, rand(0.5, 1) * life, 12);
    }
  }
  /** Flat ring of cold dust, used by landings and shockwaves. */
  dust(x: number, z: number, radius: number, n: number, speed: number, color = 0x8fb8d8) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1);
      const c = Math.cos(a);
      const s = Math.sin(a);
      this.particles.emit(x + c * radius, 0.25, z + s * radius, c * speed, rand(0.2, 1.4), s * speed, color, rand(0.5, 1), rand(0.4, 0.8), 0, 1.1, 0.28);
    }
  }
  mist(x: number, y: number, z: number, vx: number, vz: number, size = 0.8, life = 1.1, alpha = 0.16) {
    this.particles.emit(x, y, z, vx + rand(-0.4, 0.4), rand(-0.5, 0.2), vz + rand(-0.4, 0.4), ICE, size, life, 0, size * 1.4, alpha);
  }
  pop(text: string, x: number, y: number, z: number, cls: string) {
    this.v.set(x + rand(-0.4, 0.4), y, z).project(this.camera);
    const el = this.pops[this.popNext];
    this.popNext = (this.popNext + 1) % this.pops.length;
    el.textContent = text;
    el.className = cls;
    el.style.left = `${(this.v.x * 0.5 + 0.5) * this.layer.clientWidth}px`;
    el.style.top = `${(0.5 - this.v.y * 0.5) * this.layer.clientHeight}px`;
    el.getAnimations().forEach((a) => a.cancel());
    el.animate(
      [
        { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
        { transform: 'translate(-50%,-90%) scale(1.15)', opacity: 1, offset: 0.18 },
        { transform: 'translate(-50%,-130%) scale(1)', opacity: 1, offset: 0.65 },
        { transform: 'translate(-50%,-190%) scale(.95)', opacity: 0 },
      ],
      { duration: 850, easing: 'ease-out', fill: 'both' },
    );
  }
  update(dt: number) {
    this.particles.update(dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
  }
  reset() {
    this.particles.clear();
    this.trauma = 0;
    for (const p of this.pops) p.className = p.textContent = '';
  }
}
