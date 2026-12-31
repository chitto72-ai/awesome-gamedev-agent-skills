import * as THREE from 'three';
import { CARS, GUARD, HORSE, QUOTA, ROOF, ROOF_HALF, TRAIN_END, TRAIN_SPEED, carStart } from './config.ts';
import { solid } from './geo.ts';
import { Horse, Person, barrelMesh, cactusGeometry, carMesh, gantryMesh, locomotive, rockGeometry, sackMesh, wheelGeometry } from './models.ts';
import { Particles } from './particles.ts';
import type { Guard, Sim, SimEvent } from './sim.ts';
import { HAZE, World } from './world.ts';

const DUST = 0xe2a56c;
const damp = (k: number, dt: number): number => 1 - Math.exp(-k * dt);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

interface GuardView { p: Person; cone: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; line: THREE.Mesh; mark: THREE.Sprite; phase: number }

function badge(draw: (g: CanvasRenderingContext2D) => void): THREE.Sprite {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false }));
}
const glyph = (text: string, bg: string): THREE.Sprite => badge((g) => {
  g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fill();
  g.lineWidth = 8; g.strokeStyle = '#2a120a'; g.stroke();
  g.fillStyle = '#2a120a'; g.font = '900 84px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 68);
});

export class View {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1200);
  onHoof: (vol: number) => void = () => {};
  private scene = new THREE.Scene();
  private world = new World();
  private fx = new Particles();
  private outlaw = new Person('outlaw');
  private horse = new Horse();
  private train = new THREE.Group();
  private stack: THREE.Vector3;
  private rods: THREE.Mesh[];
  private wheels: THREE.InstancedMesh;
  private wheelAt: { x: number; y: number; z: number; r: number }[] = [];
  private sacks: THREE.Group[] = [];
  private barrels: THREE.Mesh[] = [];
  private guards: GuardView[] = [];
  private rocks: THREE.Mesh[] = [];
  private gantry = gantryMesh();
  private marker: THREE.Group;
  private markerMat = new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  private mountMark = badge((g) => { g.fillStyle = '#ffe9b0'; g.beginPath(); g.moveTo(64, 112); g.lineTo(18, 52); g.lineTo(46, 52); g.lineTo(46, 14); g.lineTo(82, 14); g.lineTo(82, 52); g.lineTo(110, 52); g.fill(); });
  private flash = new THREE.PointLight(0xffc060, 0, 14, 1.5);
  private camPos = new THREE.Vector3(12, 5, 10);
  private camLook = new THREE.Vector3(0, 2, -10);
  private trauma = 0;
  private gallop = 0;
  private hoofs = 0;
  private stride = 0;
  private t = 0;
  private crouch = 0;
  private air = 0;
  private quality = 0;
  private frameAvg = 1 / 60;
  private slow = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.scene.fog = new THREE.Fog(HAZE, 70, 470);
    this.scene.add(this.world.root, this.train, this.fx.points, this.outlaw.root, this.horse.root, this.gantry, this.flash, this.mountMark);

    CARS.forEach((c, i) => {
      const m = carMesh(c); m.position.z = -carStart(i); this.train.add(m);
      for (const z of [1.7, 3.5, 12.5, 14.3]) this.addWheels(carStart(i) + z, 0.46, 1);
    });
    const loco = locomotive();
    loco.group.position.z = -(TRAIN_END + 2);
    this.train.add(loco.group);
    this.stack = loco.stack.clone().add(loco.group.position);
    this.rods = loco.rods;
    for (const [z, y, d] of loco.wheels) this.addWheels(TRAIN_END + 2 + z, y, d);
    this.wheels = new THREE.InstancedMesh(wheelGeometry(), solid, this.wheelAt.length);
    this.wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.wheels.castShadow = true; this.wheels.frustumCulled = false;
    this.train.add(this.wheels);

    // Bersaglio di atterraggio: anello a terra + freccia sospesa
    this.marker = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 28), this.markerMat); ring.rotation.x = -Math.PI / 2;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.7, 4), this.markerMat); arrow.rotation.x = Math.PI; arrow.position.y = 1.9;
    this.marker.add(ring, arrow); this.scene.add(this.marker);
    this.mountMark.scale.setScalar(0.8);

    const rockGeo = [rockGeometry(11, 0xc06a44), cactusGeometry(5).scale(0.6, 0.5, 0.6), rockGeometry(14, 0x9c5136)];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(rockGeo[i % 3], solid); m.castShadow = true; m.visible = false; m.userData.kind = i % 3;
      this.rocks.push(m); this.scene.add(m);
    }
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  private addWheels(s: number, y: number, d: number): void {
    for (const x of [-0.98, 0.98]) this.wheelAt.push({ x, y, z: -s, r: d });
  }

  private resize(): void {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, [1.5, 1.15, 0.85, 0.6][this.quality]!));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.fx.mat.uniforms.h!.value = (this.renderer.domElement.height / 2) / Math.tan((this.camera.fov * Math.PI) / 360);
  }

  /** Se il frame medio resta sopra ~19 ms scende di un gradino di risoluzione. */
  private govern(real: number): void {
    this.frameAvg += (Math.min(real, 0.1) - this.frameAvg) * 0.04;
    this.slow = this.frameAvg > 0.019 ? this.slow + real : 0;
    if (this.slow > 1.5 && this.quality < 3) {
      this.quality++; this.slow = 0; this.frameAvg = 1 / 60;
      if (this.quality === 2) { this.world.sun.shadow.mapSize.set(1024, 1024); this.world.sun.shadow.map?.dispose(); this.world.sun.shadow.map = null; }
      this.resize();
    }
  }

  reset(sim: Sim): void {
    for (const o of [...this.sacks, ...this.barrels]) this.scene.remove(o);
    for (const g of this.guards) this.scene.remove(g.p.root, g.cone, g.line, g.mark);
    // Le geometrie si creano una volta sola e si riusano a ogni restart.
    if (this.sacks.length === 0) {
      this.sacks = sim.sacks.map(sackMesh);
      this.barrels = sim.barrels.map(barrelMesh);
      this.guards = sim.guards.map(() => {
        const cone = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }));
        cone.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.25, 0, -0.4, 0.25, 0, -0.4, ROOF_HALF, 0, -3, -ROOF_HALF, 0, -3, ROOF_HALF, 0, -GUARD.range, -ROOF_HALF, 0, -GUARD.range]), 3));
        cone.geometry.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]);
        cone.frustumCulled = false;
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 1).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xff3a20, fog: false, toneMapped: false }));
        return { p: new Person('guard'), cone, line, mark: glyph('!', '#ffcf3f'), phase: 0 };
      });
    }
    this.scene.add(...this.sacks, ...this.barrels);
    for (const g of this.guards) this.scene.add(g.p.root, g.cone, g.line, g.mark);
    this.fx.clear();
    this.trauma = 0; this.crouch = 0; this.air = 0;
    this.camGoal(sim, this.camPos, this.camLook);
    this.camPos.z += 6; this.camPos.y += 2;
  }

  private burst(n: number, x: number, y: number, s: number, color: number, spread: number, up: number, size: number, life: number, gravity = 0, drift = 0): void {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28), v = rand(0.3, 1) * spread;
      this.fx.emit(x, y, -s, Math.cos(a) * v, rand(0.2, 1) * up, Math.sin(a) * v + drift, { color, size: size * rand(0.6, 1.3), life: life * rand(0.6, 1.2), gravity, grow: gravity ? 0 : size * 1.4, alpha: gravity ? 1 : 0.5 });
    }
  }

  event(e: SimEvent): void {
    const shake = (v: number): void => { this.trauma = Math.min(1, this.trauma + v); };
    switch (e.type) {
      case 'leap': this.burst(16, e.x, 0.2, e.s, DUST, 3, 2.5, 0.8, 0.9, 0, 6); break;
      case 'land': this.burst(30, e.x, ROOF + 0.1, e.s, 0xf0c896, 5, 1.6, 0.55, 0.8, 0, 3); this.burst(16, e.x, ROOF + 0.2, e.s, 0xffc84a, 4, 5, 0.12, 0.6, 14); shake(0.55); break;
      case 'mounted': case 'hopland': this.burst(14, e.x, 0.2, e.s, DUST, 3, 2, 0.8, 0.8, 0, 8); shake(0.25); break;
      case 'touch': this.burst(8, e.x, ROOF + 0.1, e.s, 0xf0c896, 2, 0.8, 0.35, 0.5, 0, 3); shake(0.1); break;
      case 'slide': this.burst(10, e.x, ROOF + 0.1, e.s, 0xf0c896, 1.6, 0.8, 0.35, 0.5, 0, 4); break;
      case 'coin': this.burst(18, e.x, e.y, e.s, 0xffd34d, 2.6, 5.5, 0.17, 0.7, 13); shake(0.12); break;
      case 'quota': this.burst(40, e.x, e.y + 0.5, e.s, 0xffe08a, 4, 8, 0.2, 1.1, 12); break;
      case 'hurt': this.burst(14, e.x, e.y + 0.9, e.s, 0xff6a3a, 3, 3, 0.2, 0.5, 9); shake(0.6); break;
      case 'shot': {
        const z = e.s + (e.n ?? 1) * 1.1;
        this.burst(9, e.x, e.y, z, 0xffd070, 2.5, 2, 0.4, 0.12); this.burst(7, e.x, e.y, z, 0xd8cfc4, 1, 1, 0.5, 0.9, 0, 5);
        this.flash.position.set(e.x, e.y + 0.4, -z); this.flash.intensity = 60; shake(0.18); break;
      }
      case 'bonk': this.burst(12, e.x, e.y + 1, e.s, 0xffe08a, 2.5, 3, 0.2, 0.6, 7); shake(0.25); break;
      case 'break': this.burst(18, e.x, e.y, e.s, 0x94552b, 4, 5, 0.26, 0.8, 14); break;
      case 'fall': shake(0.4); break;
      case 'win': for (let i = 0; i < 3; i++) this.burst(30, e.x + rand(-2, 2), e.y + 1, e.s + 2, 0xffd34d, 5, 10, 0.2, 1.6, 10); break;
      default: break;
    }
  }

  private camGoal(sim: Sim, pos: THREE.Vector3, look: THREE.Vector3): void {
    const portrait = this.camera.aspect < 1 ? 1.4 : 1;
    if (sim.phase === 'won') { const a = this.t * 0.12; pos.set(sim.x + Math.sin(a + 0.6) * 9, 3.2, -sim.s + Math.cos(a + 0.6) * 9); look.set(sim.x - 2, 2.2, -sim.s - 3); return; }
    if (sim.phase === 'lost') { pos.set(sim.x * 0.6 + 7, 7.5, -sim.s + 13); look.set(sim.x * 0.5, 2.5, -sim.s - 6); return; }
    if (sim.phase === 'fall') { pos.set(sim.x + 2.5, ROOF + 5, -sim.s + 5); look.set(sim.x, sim.y, -sim.s); return; }
    if (sim.phase === 'board') { pos.set(sim.x + 4.6, 2.2, -sim.s + 4.8); look.set(sim.x - 0.6, sim.y + 0.7, -sim.s - 1.6); return; }
    if (sim.phase === 'ride' || sim.phase === 'mount') {
      const near = Math.max(0, 1 - (sim.hx - HORSE.minX) / 6);
      pos.set(sim.hx * 0.85 + 2.6 - near * 0.2, 4.1 + near * 0.6, -sim.s + 8.4 * portrait); look.set(sim.hx * 0.62 - 0.6, 2.5 + near * 0.5, -sim.s - 8); return;
    }
    pos.set(sim.x * 0.55 + 0.25, ROOF + 3.75, -sim.s + 6.6 * portrait); look.set(sim.x * 0.55, ROOF + 0.7, -sim.s - 6);
  }

  update(sim: Sim, real: number, paused: boolean): void {
    const dt = paused ? 0 : real * sim.scale;
    this.t += dt;
    const v = sim.dist;
    this.updateHorse(sim, dt);
    this.updateOutlaw(sim, dt);

    // Treno: leggero rollio, ruote, bielle, fumo
    const turn = v / 0.5, m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    this.wheelAt.forEach((w, i) => {
      e.set(-turn / w.r + i, 0, 0);
      this.wheels.setMatrixAt(i, m.compose(p.set(w.x, w.y, w.z), q.setFromEuler(e), sc.set(1, w.r, w.r)));
    });
    this.wheels.instanceMatrix.needsUpdate = true;
    for (const r of this.rods) { r.position.y = 0.9 + Math.cos(turn / 1.95) * 0.35; r.position.z = -14 + Math.sin(turn / 1.95) * 0.35; }
    this.train.position.y = Math.sin(this.t * 17) * 0.008;
    this.spray(dt * 26, () => this.fx.emit(this.stack.x + rand(-0.2, 0.2), this.stack.y, this.stack.z, rand(-0.6, 0.3), rand(3, 5), rand(8, 13), { color: [0x4a3c40, 0x6d5557, 0x8c6b62][Math.floor(rand(0, 3))]!, size: 1.5, life: 3.4, grow: 1.9, alpha: 0.5 }));
    const cs = -this.camera.position.z;
    this.spray(dt * 34, () => this.fx.emit(rand(0, 1) > 0.5 ? rand(1.2, 2.2) : rand(-2.2, -1.2), 0.2, -(cs + rand(0, 45)), rand(-1, 1), rand(0.5, 1.8), TRAIN_SPEED * 0.6, { color: DUST, size: 0.8, life: 1.2, grow: 1.6, alpha: 0.24 }));

    this.updateProps(sim, dt);

    // Camera
    const goal = new THREE.Vector3(), look = new THREE.Vector3();
    this.camGoal(sim, goal, look);
    const leap = sim.phase === 'board', k = leap ? 5.5 : sim.phase === 'ride' ? 6 : 5;
    if (!paused) {
      this.camPos.lerp(goal, damp(k, real)); this.camLook.lerp(look, damp(k * 1.5, real));
      this.trauma = Math.max(0, this.trauma - real * 1.5);
      const f = 62 + (leap ? 12 : sim.phase === 'ride' ? Math.max(0, sim.hvs) * 0.7 : 0) * (reduced ? 0 : 1);
      if (Math.abs(this.camera.fov - f) > 0.05) { this.camera.fov += (f - this.camera.fov) * damp(4, real); this.camera.updateProjectionMatrix(); }
    }
    const s = reduced ? 0 : this.trauma ** 2 * 0.38, T = this.t * 34;
    this.camera.position.set(this.camPos.x + Math.sin(T * 1.7) * s, this.camPos.y + Math.sin(T * 2.3) * s, this.camPos.z);
    this.camera.lookAt(this.camLook);
    this.camera.rotateZ(Math.sin(T * 1.1) * s * 0.06);

    this.flash.intensity *= Math.exp(-real * 22);
    this.fx.update(dt);
    this.world.update(sim.dist, this.camera.position, sim.gorge, this.outlaw.root.position);
    this.renderer.render(this.scene, this.camera);
    if (!paused) this.govern(real);
  }

  private spray(expected: number, f: () => void): void {
    let n = Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);
    while (n-- > 0) f();
  }

  private updateHorse(sim: Sim, dt: number): void {
    const h = this.horse, air = sim.hy > 0.05 ? 1 : 0;
    this.gallop += dt * (15.5 + sim.hvs * 0.35);
    h.pose(this.gallop, 1, air);
    h.root.position.set(sim.hx, sim.hy, -sim.hs);
    h.root.rotation.y += (-sim.hvx * 0.045 - h.root.rotation.y) * damp(9, dt);
    h.root.rotation.z = -sim.hvx * 0.018;
    h.load(sim.gold);
    // Tre zoccolate per falcata
    const beat = Math.floor((this.gallop / (Math.PI * 2)) * 4);
    if (beat !== this.hoofs) {
      this.hoofs = beat;
      if (beat % 4 !== 3 && !air) {
        this.onHoof(sim.onTrain ? 0.4 : 1);
        for (let i = 0; i < 4; i++) this.fx.emit(sim.hx + rand(-0.4, 0.4), 0.15, -sim.hs + rand(0, 1), rand(-1.2, 1.2), rand(0.8, 2.2), rand(7, 13), { color: DUST, size: 0.55, life: 0.9, grow: 1.9, alpha: 0.42 });
      }
    }
  }

  private updateOutlaw(sim: Sim, dt: number): void {
    const o = this.outlaw, leap = sim.phase === 'board' || sim.phase === 'mount';
    const walking = sim.phase === 'train' || sim.phase === 'fall' || (sim.phase === 'lost' && !sim.wasOnHorse);
    const sp = Math.hypot(sim.vs, sim.vx);
    this.stride += dt * sp * 2.1;
    this.crouch += ((sim.crouched ? 1 : 0) - this.crouch) * damp(20, dt);
    this.air += ((leap || (walking && !sim.grounded) ? 1 : 0) - this.air) * damp(16, dt);
    o.carry(sim.gold);
    o.root.position.set(sim.x, sim.y, -sim.s);
    o.root.rotation.set(0, 0, 0);
    o.root.visible = !(sim.invuln > 0 && sim.phase !== 'board' && sim.hp < 5 && Math.sin(this.t * 40) > 0.55 && !sim.over);
    if (walking || leap) {
      o.pose({ phase: this.stride, run: leap ? 0 : Math.min(1, sp / 5), crouch: this.crouch, air: this.air });
      if (sim.phase === 'lost') o.root.rotation.x = 1.4;
      if (sim.phase === 'board') {
        o.root.rotation.y = 0.7 * Math.sin(Math.PI * Math.min(1, sim.leapT / sim.leapDur));
        o.root.rotation.x = -0.35 * Math.sin((sim.leapT / sim.leapDur) * Math.PI);
      } else if (sim.phase === 'mount') o.root.rotation.y = -0.6;
      else if (sim.phase === 'fall') o.root.rotation.x = this.t * 5;
      else if (sp > 0.5 && !sim.stun) o.root.rotation.y = sim.vs < -1 ? Math.PI + Math.atan2(sim.vx, -sim.vs) : -Math.atan2(sim.vx, Math.max(2, sim.vs)) * 0.7;
    } else {
      o.pose({ phase: this.gallop, ride: true });
      o.root.position.y = sim.hy + HORSE.saddle + 0.03 + Math.sin(this.gallop + 0.6) * 0.09;
      o.root.rotation.y = this.horse.root.rotation.y;
      o.root.rotation.z = this.horse.root.rotation.z;
    }
  }

  private updateProps(sim: Sim, dt: number): void {
    sim.sacks.forEach((k, i) => {
      const g = this.sacks[i]!;
      g.visible = !k.taken;
      g.position.set(k.x, ROOF + 0.12 + Math.sin(this.t * 3 + i) * 0.08, -k.s); g.rotation.y = this.t * 1.6 + i;
    });
    sim.barrels.forEach((b, i) => {
      const m = this.barrels[i]!;
      m.visible = b.state !== 'gone';
      if (b.state === 'rolling') {
        // Sdraiato e in rotazione attorno all'asse trasversale
        m.position.set(b.x, b.y + 0.4, -b.s); m.rotation.set(-b.roll, 0, Math.PI / 2);
        m.position.x += 0.5;
      } else { m.position.set(b.x, b.y, -b.s); m.rotation.set(0, 0, 0); }
    });
    sim.guards.forEach((g, i) => this.updateGuard(sim, g, this.guards[i]!, dt));
    this.rocks.forEach((m) => { m.visible = false; });
    for (const r of sim.rocks) {
      const m = this.rocks.find((q) => !q.visible && q.userData.kind === r.kind);
      if (!m) continue;
      m.visible = !r.hit; m.position.set(r.x, 0, -r.s); m.scale.setScalar(r.kind === 1 ? 1.1 : 1.25);
    }
    this.gantry.visible = sim.gantry !== null;
    if (sim.gantry) this.gantry.position.z = -sim.gantry.s;

    const tgt = sim.target;
    this.marker.visible = tgt !== null && !sim.over;
    if (tgt) {
      const ok = sim.hx <= HORSE.boardX;
      this.marker.position.set(tgt.x, ROOF + 0.06, -tgt.s);
      this.marker.children[1]!.position.y = 1.9 + Math.sin(this.t * 7) * 0.22;
      this.marker.scale.setScalar(ok ? 1.25 + Math.sin(this.t * 12) * 0.08 : 0.9);
      this.markerMat.color.set(ok ? 0x9dff6a : 0xffd34d);
    }
    this.mountMark.visible = sim.phase === 'train' && sim.gold >= QUOTA;
    this.mountMark.position.set(sim.hx, 3.1 + Math.sin(this.t * 5) * 0.15, -sim.hs);
  }

  private updateGuard(sim: Sim, g: Guard, v: GuardView, dt: number): void {
    const moving = (g.state === 'patrol' && g.pause <= 0) || g.state === 'distracted';
    v.phase += dt * (moving ? 6 : 0);
    const stun = g.state === 'stunned' ? Math.min(1, Math.min((8 - g.t) * 5, g.t * 2)) : 0;
    // Anche le guardie si abbassano quando passa il portale
    const duck = sim.gantry && Math.abs(sim.gantry.s - g.s) < 7 ? 1 : 0;
    v.p.root.position.set(g.x, ROOF, -g.s);
    v.p.pose({ phase: v.phase, run: moving ? 0.45 : 0, aim: g.state === 'alert' ? 1 : 0, stun, crouch: duck * (1 - stun) });
    const want = g.face > 0 ? 0 : Math.PI;
    v.p.root.rotation.y += (want - v.p.root.rotation.y) * damp(12, dt);
    const seesNothing = stun > 0;
    v.cone.visible = !seesNothing && sim.onTrain;
    v.cone.position.set(g.x * 0, ROOF + 0.07, -g.s); v.cone.rotation.y = v.p.root.rotation.y;
    v.cone.material.color.set(g.state === 'alert' ? 0xff3a20 : g.state === 'distracted' ? 0x9fd0ff : 0xffd34d);
    v.cone.material.opacity = g.state === 'alert' ? 0.38 : 0.24;
    v.mark.visible = g.state === 'alert' || g.state === 'distracted';
    v.mark.position.set(g.x, ROOF + 2.5, -g.s); v.mark.scale.setScalar(0.62);
    v.mark.material.color.set(g.state === 'distracted' ? 0x9fd0ff : 0xffffff);
    v.line.visible = g.aiming;
    if (g.aiming) {
      v.line.position.set(g.x, ROOF + 1.35, -g.s);
      v.line.lookAt(g.x * 2 - g.aimX, ROOF + 1.7, -g.s * 2 + sim.s); // lookAt orienta +z: si punta dalla parte opposta
      v.line.scale.z = Math.max(1, Math.abs(sim.s - g.s));
    }
  }

  get stats(): { calls: number; tris: number; quality: number } { const r = this.renderer.info.render; return { calls: r.calls, tris: r.triangles, quality: this.quality }; }
}
