import * as THREE from 'three';
import type { Game } from './game';
import { GOLD, ICE, RED, Telegraph } from './fx';
import { Baker, foodGeometries, lowPoly } from './models';
import { ARENA, BOSS, PLAYER } from './tuning';
import { angleTo, clamp, damp, pick, rand, turnTo } from './util';

/** Attacks are generators: every `yield` waits one step and returns its dt. */
type Script = Generator<void, void, number>;
type Attack = 'volley' | 'lob' | 'slam' | 'slap' | 'vacuum' | 'breath' | 'icicles' | 'tripleSlam';

const HOME = { x: 0, z: -4.4 };
const POOLS: Attack[][] = [[], ['volley', 'lob', 'slam'], ['vacuum', 'volley', 'slam', 'vacuum', 'lob'], ['breath', 'icicles', 'tripleSlam', 'vacuum', 'volley']];
const SLAP_HALF = 1.25;
const VACUUM_HALF = 0.72;
const BREATH_HALF = 0.27;
const BREATH_SWEEP = 1.05;

export class Boss {
  readonly pos = new THREE.Vector3();
  yaw = 0;
  hp: number = BOSS.hp;
  phase = 1;
  exposed = false;
  invulnerable = true;
  private y = 0;
  private script: Script | null = null;
  private last: Attack | null = null;
  private door = 0;
  private doorTarget = 0;
  private jaw = 0;
  private jawTarget = 0;
  private squash = 0;
  private squashTarget = 0;
  private tremble = 0;
  private flash = 0;
  private frost = 0;
  private tilt = 0;
  private wobble = 0;
  private time = 0;
  private dead = false;

  private root = new THREE.Group();
  private model = new THREE.Group();
  private doors: THREE.Group[] = [];
  private lids: THREE.Mesh[] = [];
  private drawer = new THREE.Group();
  private spikes: THREE.Mesh;
  private core: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private enamel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.08, flatShading: true });
  private eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb52e, toneMapped: false });
  private light = new THREE.PointLight(ICE, 0, 17, 1.4);
  private aim: Telegraph;
  private slap: Telegraph;
  private cone: Telegraph;
  private breath: Telegraph;
  private sweep: Telegraph;

  constructor(private game: Game, scene: THREE.Scene) {
    const cream = 0xf1ead8;
    const chrome = 0xb9c6cf;
    const shell = new Baker()
      .round(3.4, 5, 0.3, 0.1, cream, [0, 2.8, -1.05])
      .round(0.28, 5, 2.3, 0.1, cream, [-1.58, 2.8, -0.05])
      .round(0.28, 5, 2.3, 0.1, cream, [1.58, 2.8, -0.05])
      .round(3.44, 0.36, 2.36, 0.14, cream, [0, 5.2, -0.05])
      .round(3.4, 0.3, 2.3, 0.1, cream, [0, 0.45, -0.05])
      .box(3.1, 0.16, 2, 0xcfd9dc, [0, 1.6, -0.05])
      .box(3.46, 0.1, 2.4, chrome, [0, 4.98, -0.05]);
    for (const x of [-1.2, 1.2]) for (const z of [-0.8, 0.7]) shell.cyl(0.2, 0.26, 0.36, 0x39444c, [x, 0.18, z]);
    this.model.add(shell.mesh(this.enamel));

    // Interior: lit back wall, wire shelves, leftovers
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 3.3), new THREE.MeshBasicMaterial({ color: 0x6fb6dc }));
    back.position.set(0, 3.3, -0.88);
    const [peas, , drum, , pizza] = foodGeometries();
    const inside = new Baker();
    for (const y of [2.4, 4.1]) inside.box(2.9, 0.07, 1.5, 0xdff4fb, [0, y, -0.15]);
    for (const x of [-1.05, 1.05]) inside.box(0.8, 0.07, 1.5, 0xdff4fb, [x, 3.25, -0.15]);
    inside.cyl(0.2, 0.2, 0.7, 0xf3f3ee, [-1.1, 2.75, 0.1]).cyl(0.16, 0.2, 0.75, 0x64a35c, [1.1, 3.65, 0.1]).cyl(0.22, 0.22, 0.45, 0xd8492f, [-1.05, 3.5, 0]).round(0.5, 0.35, 0.5, 0.08, 0xe7b541, [1.05, 2.62, 0]);
    this.model.add(back, inside.mesh(lowPoly, false));
    for (const [g, x, y, s] of [[peas, 1, 4.5, 0.7], [drum, -1, 4.4, 0.6], [pizza, -0.95, 2, 0.6]] as const) {
      const m = new THREE.Mesh(g, lowPoly);
      m.position.set(x, y, 0);
      m.scale.setScalar(s);
      this.model.add(m);
    }
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), new THREE.MeshBasicMaterial({ color: 0xff5a3c, toneMapped: false }));
    this.core.position.set(0, 3.15, 0.25);
    this.model.add(this.core);

    // French doors carry the eyes
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(s * 1.7, 0, 1.12);
      const door = new Baker()
        .round(1.68, 3.4, 0.34, 0.12, cream, [-s * 0.85, 3.35, 0.12])
        .round(0.14, 1.25, 0.16, 0.05, chrome, [-s * 1.52, 2.65, 0.42])
        .cyl(0.47, 0.47, 0.1, 0x26323b, [-s * 0.86, 3.95, 0.3], [Math.PI / 2, 0, 0], 16)
        .round(0.42, 0.3, 0.05, 0.03, s < 0 ? 0xe3573f : 0x4f9bb8, [-s * 0.55, 2.35, 0.31], [0, 0, 0.18 * s])
        .cyl(0.13, 0.13, 0.07, 0xe9b53a, [-s * 0.4, 2.95, 0.31], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 3; i++) door.box(1.3, 0.3, 0.3, 0xdff4fb, [-s * 0.85, 2.2 + i, -0.16]);
      hinge.add(door.mesh(this.enamel));
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 16).rotateX(Math.PI / 2), this.eyeMat);
      eye.position.set(-s * 0.86, 3.95, 0.34);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.06), new THREE.MeshBasicMaterial({ color: 0x1c0d08 }));
      pupil.position.set(-s * 0.8, 3.92, 0.4);
      const lid = new Baker().round(1.08, 0.44, 0.24, 0.08, 0xd8cfb8, [0, 0, 0]).mesh(this.enamel);
      lid.position.set(-s * 0.86, 4.32, 0.42);
      this.lids.push(lid);
      hinge.add(eye, pupil, lid);
      this.doors.push(hinge);
      this.model.add(hinge);
    }

    // Freezer drawer is the jaw
    const jaw = new Baker().round(3.36, 0.95, 0.34, 0.12, cream, [0, 1.02, 0.12]).round(1.5, 0.13, 0.16, 0.05, chrome, [0, 0.82, 0.42]).box(3, 0.3, 1.6, 0xcfd9dc, [0, 0.72, -0.7]);
    for (let i = 0; i < 8; i++) {
      jaw.add(new THREE.ConeGeometry(0.17, 0.42, 5), 0xe8f8ff, [-1.4 + i * 0.4, 1.66, 0.14]);
    }
    this.drawer.add(jaw.mesh(this.enamel));
    this.drawer.position.z = 1.12;
    this.model.add(this.drawer);

    const sp = new Baker();
    const spots = [[-1.3, 5.3, 0.4, 1.3, 0.3], [-0.7, 5.4, -0.3, 2, 0.1], [0.1, 5.4, 0.2, 1.5, -0.05], [0.8, 5.4, -0.4, 2.2, -0.15], [1.35, 5.3, 0.3, 1.4, -0.35], [-1.8, 4.2, 0, 1.2, 1.3], [1.8, 3.9, -0.2, 1.3, -1.3], [-1.8, 2.6, -0.3, 1, 1.4], [1.8, 2.3, 0.1, 1, -1.4]];
    spots.forEach(([x, y, z, h, r], i) => sp.add(new THREE.ConeGeometry(0.33, h, 5), i % 2 ? 0x9fdcff : 0xd9f4ff, [x - Math.sin(r) * h * 0.4, y + Math.cos(r) * h * 0.4, z], [0, i, r]));
    this.spikes = sp.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.15, emissive: 0x2a78a8, emissiveIntensity: 0.5 }));
    this.model.add(this.spikes);

    this.light.position.set(0, 2.8, 3);
    this.root.add(this.model, this.light);
    scene.add(this.root);

    this.aim = new Telegraph(scene);
    this.slap = new Telegraph(scene, SLAP_HALF);
    this.cone = new Telegraph(scene, VACUUM_HALF);
    this.breath = new Telegraph(scene, BREATH_HALF);
    this.sweep = new Telegraph(scene, BREATH_SWEEP + BREATH_HALF);
  }

  reset() {
    this.pos.set(HOME.x, 0, HOME.z);
    this.yaw = this.y = 0;
    this.hp = BOSS.hp;
    this.phase = 1;
    this.last = null;
    this.dead = false;
    this.door = this.jaw = this.squash = this.tremble = this.flash = this.frost = this.tilt = this.wobble = 0;
    this.script = null;
    this.calm();
    this.invulnerable = true;
    this.eyeMat.color.set(0xffb52e);
  }
  begin() {
    this.run(this.intro());
  }

  /** Drops whatever the boss was doing, including its warnings and sounds. */
  private calm() {
    for (const t of [this.aim, this.slap, this.cone, this.breath, this.sweep]) t.hide();
    this.doorTarget = this.jawTarget = this.squashTarget = this.tremble = 0;
    this.exposed = false;
    this.game.audio.wind(0);
  }
  private run(s: Script) {
    this.calm();
    this.script = s;
  }

  update(dt: number) {
    this.time += dt;
    this.script?.next(dt);
    this.animate(dt);
  }

  // ---------------------------------------------------------------- helpers

  private get dist() {
    return Math.hypot(this.game.player.pos.x - this.pos.x, this.game.player.pos.z - this.pos.z);
  }
  private get toPlayer() {
    return Math.atan2(this.game.player.pos.x - this.pos.x, this.game.player.pos.z - this.pos.z);
  }
  private inSector(half: number, range: number, yaw = this.yaw) {
    return this.dist < range && Math.abs(angleTo(yaw, this.toPlayer)) < half;
  }
  private front(d: number) {
    return [this.pos.x + Math.sin(this.yaw) * d, this.pos.z + Math.cos(this.yaw) * d] as const;
  }
  private *wait(t: number, turn = 0): Script {
    while (t > 0) {
      const dt = yield;
      t -= dt;
      if (turn) this.yaw = turnTo(this.yaw, this.toPlayer, turn * dt);
    }
  }
  private *settle(): Script {
    while (this.y > 0) this.y = Math.max(0, this.y - 16 * (yield));
  }

  // ---------------------------------------------------------------- brain

  private *intro(): Script {
    yield* this.wait(0.5, 3);
    yield* this.roar(0.7);
    this.invulnerable = false;
    yield* this.brain();
  }
  private *brain(): Script {
    for (;;) {
      yield* this.shuffle(BOSS.rest[this.phase]);
      let next: Attack;
      if (this.dist < 3.5 && this.last !== 'slap' && Math.random() < 0.55) next = 'slap';
      else next = pick(POOLS[this.phase].filter((a) => a !== this.last));
      this.last = next;
      yield* this.perform(next);
    }
  }
  private *perform(a: Attack): Script {
    switch (a) {
      case 'volley': return yield* this.volley();
      case 'lob': return yield* this.lob();
      case 'slam': return yield* this.slam(1);
      case 'tripleSlam': return yield* this.slam(3);
      case 'slap': return yield* this.doSlap();
      case 'vacuum': return yield* this.vacuum();
      case 'breath': return yield* this.frostBreath();
      case 'icicles': return yield* this.icicles();
    }
  }
  /** Waddles towards the player between attacks. */
  private *shuffle(t: number): Script {
    while (t > 0) {
      const dt = yield;
      t -= dt;
      this.yaw = turnTo(this.yaw, this.toPlayer, 2.6 * dt);
      if (this.dist > 4) {
        this.pos.x += Math.sin(this.yaw) * 1.7 * dt;
        this.pos.z += Math.cos(this.yaw) * 1.7 * dt;
        this.wobble = 1;
      }
    }
  }
  /** Punish window: doors ajar, glowing core, bonus damage. */
  private *tired(t: number): Script {
    this.exposed = true;
    this.doorTarget = 0.72;
    this.jawTarget = 0.4;
    this.squashTarget = 0.1;
    yield* this.wait(t);
    this.exposed = false;
    this.doorTarget = this.jawTarget = this.squashTarget = 0;
    yield* this.wait(0.2);
  }
  private *stunned(): Script {
    yield* this.settle();
    this.game.fx.pop('Stordito: colpisci!', this.pos.x, 5.4, this.pos.z, 'perfect');
    this.tremble = 0.5;
    yield* this.tired(2.6);
    this.tremble = 0;
    yield* this.brain();
  }
  private *roar(t: number): Script {
    const { audio, fx } = this.game;
    audio.roar();
    this.doorTarget = 0.6;
    this.jawTarget = 1;
    this.tremble = 1;
    fx.shake(0.5);
    for (let i = 0; i < 26; i++) {
      const [x, z] = this.front(1.6);
      const a = this.yaw + rand(-0.8, 0.8);
      fx.mist(x, rand(1, 3.5), z, Math.sin(a) * 7, Math.cos(a) * 7, 1);
    }
    yield* this.wait(t);
    this.tremble = this.doorTarget = this.jawTarget = 0;
  }

  // ---------------------------------------------------------------- attacks

  private *volley(): Script {
    const { audio, hazards, player } = this.game;
    const shots = [0, 3, 4, 5][this.phase];
    this.jawTarget = 0.7;
    this.tremble = 0.35;
    audio.creak();
    yield* this.wait(0.55, 5);
    this.tremble = 0;
    for (let i = 0; i < shots; i++) {
      audio.warn(true);
      this.squashTarget = 0.12;
      yield* this.wait(this.phase === 3 ? 0.24 : 0.32, 6);
      this.squashTarget = -0.06;
      const [x, z] = this.front(1.9);
      const speed = [0, 12, 13.5, 15][this.phase];
      const lead = (this.dist / speed) * [0, 0.1, 0.4, 0.5][this.phase];
      hazards.shoot(x, z, Math.atan2(player.pos.x + player.vel.x * lead - x, player.pos.z + player.vel.z * lead - z), speed);
      audio.throwFood();
      this.doorTarget = 0.35;
      yield* this.wait(0.15, 6);
      this.doorTarget = 0;
    }
    this.squashTarget = 0;
    yield* this.tired(1.1);
  }

  private *lob(): Script {
    const { audio, hazards, player } = this.game;
    this.doorTarget = 0.5;
    this.squashTarget = 0.16;
    audio.creak();
    yield* this.wait(0.6, 4);
    audio.warn(false);
    const n = this.phase === 1 ? 5 : 8;
    for (let i = 0; i < n; i++) {
      // Every other item is aimed, the rest cut off the exits.
      const spread = i % 2 ? 3.4 : 0.4;
      const [x, z] = this.front(0.8);
      hazards.lob(x, 4.4, z, player.pos.x + rand(-spread, spread), player.pos.z + rand(-spread, spread), 1.05);
      audio.throwFood();
      this.squashTarget = i % 2 ? 0.12 : -0.08;
      yield* this.wait(0.2, 4);
    }
    yield* this.wait(0.55);
    yield* this.tired(1.2);
  }

  private *slam(jumps: number): Script {
    const { audio, fx, hazards, player } = this.game;
    const R = 2.9;
    for (let j = 0; j < jumps; j++) {
      const follow = j ? 0.36 : 0.72;
      const air = 0.5;
      const total = follow + 0.16 + air;
      let t = 0;
      let tx = this.pos.x;
      let tz = this.pos.z;
      audio.warn(false);
      this.squashTarget = 0.3;
      while (t < follow) {
        t += yield;
        this.yaw = turnTo(this.yaw, this.toPlayer, 0.12);
        tx = clamp(player.pos.x, -7.6, 7.6);
        tz = clamp(player.pos.z, -4.6, 5.4);
        this.aim.show(tx, tz, R, RED, t / total);
      }
      // Target is locked from here on: that is the cue to leave the circle.
      while (t < follow + 0.16) {
        t += yield;
        this.aim.show(tx, tz, R, RED, t / total);
      }
      const sx = this.pos.x;
      const sz = this.pos.z;
      this.squashTarget = -0.14;
      audio.dodge();
      fx.dust(sx, sz, 1.6, 14, 4);
      let a = 0;
      while (a < air) {
        const dt = yield;
        a += dt;
        t += dt;
        const k = clamp(a / air, 0, 1);
        this.pos.x = sx + (tx - sx) * k;
        this.pos.z = sz + (tz - sz) * k;
        this.y = Math.sin(k * Math.PI) * 4.6;
        this.aim.show(tx, tz, R, RED, t / total);
      }
      this.y = 0;
      this.aim.hide();
      this.squash = 0.34;
      this.squashTarget = 0;
      audio.slam();
      fx.shake(0.65);
      fx.dust(tx, tz, 1.8, 30, 8);
      fx.burst(tx, 0.4, tz, 0xbfe3f5, 18, 7);
      if (this.dist < R + 0.1) player.hit(BOSS.damage.slam, tx, tz, false, 13);
      if (this.phase > 1) hazards.shockwave(tx, tz, 8.5);
      yield* this.wait(j < jumps - 1 ? 0.22 : 0.15);
    }
    yield* this.tired(1.7);
  }

  private *doSlap(): Script {
    const { audio, fx, player } = this.game;
    const range = 4.1;
    const time = this.phase === 3 ? 0.52 : 0.64;
    audio.warn(true);
    this.squashTarget = 0.1;
    this.tremble = 0.4;
    let t = 0;
    while (t < time) {
      const dt = yield;
      t += dt;
      if (t < time * 0.6) this.yaw = turnTo(this.yaw, this.toPlayer, 4 * dt);
      this.slap.show(this.pos.x, this.pos.z, range, GOLD, t / time, this.yaw);
    }
    this.slap.hide();
    this.tremble = 0;
    this.doorTarget = 1;
    this.door = 0.7;
    this.squashTarget = 0;
    audio.snap();
    fx.shake(0.3);
    const [x, z] = this.front(2.2);
    fx.dust(x, z, 0.6, 14, 6);
    if (this.inSector(SLAP_HALF, range) && player.hit(BOSS.damage.bite, this.pos.x, this.pos.z, true, 11) === 'parried') return this.run(this.stunned());
    yield* this.wait(0.3);
    yield* this.tired(0.9);
  }

  /** Doors open and drag everything in. The core is exposed, but the snap at the end hurts. */
  private *vacuum(): Script {
    const { audio, fx, player } = this.game;
    const range = 15;
    audio.creak();
    audio.warn(false);
    this.doorTarget = 0.45;
    this.tremble = 0.5;
    let t = 0;
    while (t < 0.8) {
      const dt = yield;
      t += dt;
      this.yaw = turnTo(this.yaw, this.toPlayer, 3 * dt);
      this.cone.show(this.pos.x, this.pos.z, range, ICE, 1 - t / 0.8, this.yaw);
    }
    audio.roar();
    this.doorTarget = 1;
    this.jawTarget = 1;
    this.exposed = true;
    t = 0;
    const time = this.phase === 3 ? 2.4 : 2.9;
    while (t < time) {
      const dt = yield;
      t += dt;
      audio.wind(0.5, 480 + Math.sin(t * 9) * 160);
      fx.trauma = Math.max(fx.trauma, 0.16);
      this.yaw = turnTo(this.yaw, this.toPlayer, 0.55 * dt);
      this.cone.show(this.pos.x, this.pos.z, range, ICE, 1 - ((t * 1.6) % 1), this.yaw);
      if (this.inSector(VACUUM_HALF, range)) {
        const pull = clamp(6.6 - this.dist * 0.2, 4, 5.6) * (this.game.world.isIce(player.pos.x, player.pos.z) ? 0.8 : 1);
        const a = this.toPlayer;
        player.pos.x -= Math.sin(a) * pull * dt;
        player.pos.z -= Math.cos(a) * pull * dt;
      }
      for (let i = 0; i < 3; i++) {
        const a = this.yaw + rand(-VACUUM_HALF, VACUUM_HALF);
        const d = rand(4, 11);
        const v = d * 2.1;
        fx.particles.emit(this.pos.x + Math.sin(a) * d, rand(0.2, 3), this.pos.z + Math.cos(a) * d, -Math.sin(a) * v, rand(0, 1.5), -Math.cos(a) * v, i ? 0xbfe9ff : 0xffe2a8, rand(0.15, 0.4), 0.55);
      }
    }
    audio.wind(0);
    this.cone.hide();
    // The snap: gold means it can be parried
    audio.warn(true);
    this.tremble = 0.8;
    const snapRange = 4.2;
    t = 0;
    while (t < 0.5) {
      t += yield;
      this.slap.show(this.pos.x, this.pos.z, snapRange, GOLD, t / 0.5, this.yaw);
    }
    this.slap.hide();
    this.tremble = 0;
    this.exposed = false;
    this.doorTarget = this.jawTarget = this.door = 0;
    this.squash = -0.12;
    audio.snap();
    fx.shake(0.5);
    const [x, z] = this.front(2);
    fx.dust(x, z, 0.4, 18, 7);
    if (this.inSector(SLAP_HALF, snapRange) && player.hit(BOSS.damage.snap, this.pos.x, this.pos.z, true, 14) === 'parried') return this.run(this.stunned());
    yield* this.wait(0.35);
    yield* this.tired(1.3);
  }

  private *frostBreath(): Script {
    const { audio, fx, player } = this.game;
    const range = 13;
    const side = Math.random() < 0.5 ? -1 : 1;
    let centre = this.toPlayer;
    this.jawTarget = 1;
    this.tremble = 0.4;
    audio.warn(false);
    let t = 0;
    while (t < 0.95) {
      const dt = yield;
      t += dt;
      if (t < 0.5) centre = this.toPlayer;
      this.yaw = turnTo(this.yaw, centre - side * BREATH_SWEEP, 5 * dt);
      this.sweep.show(this.pos.x, this.pos.z, range, RED, 0.001, centre);
      this.breath.show(this.pos.x, this.pos.z, range, RED, t / 0.95, centre - side * BREATH_SWEEP);
      audio.wind(t * 0.2, 1500);
    }
    this.tremble = 0.2;
    t = 0;
    const time = 1.75;
    while (t < time) {
      const dt = yield;
      t += dt;
      this.yaw = centre + side * BREATH_SWEEP * ((t / time) * 2 - 1);
      this.breath.show(this.pos.x, this.pos.z, range, RED, 1, this.yaw);
      audio.wind(0.5, 2300);
      fx.trauma = Math.max(fx.trauma, 0.2);
      const [x, z] = this.front(1.7);
      for (let i = 0; i < 6; i++) {
        const a = this.yaw + rand(-BREATH_HALF, BREATH_HALF) * 0.8;
        const v = rand(26, 40);
        fx.particles.emit(x, rand(0.7, 1.5), z, Math.sin(a) * v, rand(-0.5, 0.8), Math.cos(a) * v, i % 2 ? ICE : 0xffffff, rand(0.25, 0.6), 0.36, 0, 1.3, 0.17);
      }
      if (this.inSector(BREATH_HALF, range)) player.hit(BOSS.damage.breath, this.pos.x, this.pos.z, false, 5);
    }
    audio.wind(0);
    this.breath.hide();
    this.sweep.hide();
    this.tremble = this.jawTarget = 0;
    yield* this.tired(1.6);
  }

  private *icicles(): Script {
    const { audio, fx, hazards, player } = this.game;
    this.squashTarget = 0.2;
    audio.warn(false);
    yield* this.wait(0.45, 3);
    this.squash = -0.2;
    this.squashTarget = 0;
    audio.slam();
    fx.shake(0.5);
    for (let i = 0; i < 13; i++) {
      const s = i % 3 ? 5 : 0.5;
      hazards.icicle(player.pos.x + player.vel.x * 0.35 + rand(-s, s), player.pos.z + player.vel.z * 0.35 + rand(-s, s), 0.95);
      yield* this.wait(0.17, 2);
    }
    yield* this.wait(0.5);
    yield* this.tired(1.5);
  }

  // ---------------------------------------------------------------- phases

  private *toPhase(n: number): Script {
    const { audio, fx, hud, world, hazards, player } = this.game;
    this.invulnerable = true;
    this.phase = n;
    hazards.clear();
    player.heal(PLAYER.phaseHeal);
    yield* this.settle();
    hud.phase(n);
    if (n === 2) {
      this.eyeMat.color.set(0xff7a1f);
      yield* this.roar(1.5);
    } else {
      this.tremble = 1;
      this.squashTarget = 0.25;
      audio.freeze();
      yield* this.wait(0.7);
      this.eyeMat.color.set(0xff2e4d);
      this.squashTarget = 0;
      world.freeze(this.pos.x, this.pos.z);
      fx.dust(this.pos.x, this.pos.z, 1.5, 50, 12, 0xd6f5ff);
      yield* this.roar(1.5);
    }
    this.invulnerable = false;
    this.last = null;
    // Open each phase with its signature move so the new rule is seen at once.
    yield* this.wait(0.3, 4);
    this.last = n === 2 ? 'vacuum' : 'breath';
    yield* this.perform(this.last);
    yield* this.brain();
  }

  private *die(): Script {
    const { audio, fx } = this.game;
    this.tremble = 1;
    yield* this.settle();
    audio.roar();
    for (let i = 0; i < 7; i++) {
      fx.burst(this.pos.x + rand(-1.5, 1.5), rand(1, 4.5), this.pos.z + rand(0, 1.4), pick([0xffc53d, 0xcdeeff, 0xff6a4a]), 14, 7, 0.35);
      audio.hit(i % 2 === 0);
      fx.shake(0.25);
      yield* this.wait(0.15);
    }
    this.doorTarget = 1.15;
    this.jawTarget = 1.2;
    this.tremble = 0;
    let v = 0;
    while (this.tilt < Math.PI / 2) {
      const dt = yield;
      v += 7 * dt;
      this.tilt = Math.min(Math.PI / 2, this.tilt + v * dt);
    }
    audio.slam();
    fx.shake(1);
    fx.dust(this.pos.x, this.pos.z - 1.5, 2, 40, 9);
    for (const c of [0x3f9b4b, 0xe8486a, 0xd99a4e, 0xffc53d, 0xcdeeff]) fx.burst(this.pos.x, 1.5, this.pos.z, c, 16, 9, 0.4, 1.4);
    for (;;) yield;
  }

  // ---------------------------------------------------------------- combat

  pushOut(p: THREE.Vector3, r: number) {
    if (this.y > 1.2 || this.dead) return;
    const dx = p.x - this.pos.x;
    const dz = p.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const min = BOSS.radius + r;
    if (d >= min) return;
    const nx = d > 0.01 ? dx / d : 0;
    const nz = d > 0.01 ? dz / d : 1;
    p.x = this.pos.x + nx * min;
    p.z = this.pos.z + nz * min;
    // Pinned against a cabinet: slide sideways instead of overlapping the fridge.
    if (p.z < ARENA.minZ || p.z > ARENA.maxZ) p.x += (nx >= 0 ? 1 : -1) * 0.2;
    if (p.x < ARENA.minX || p.x > ARENA.maxX) p.z += (nz >= 0 ? 1 : -1) * 0.2;
  }

  trySwing(p: THREE.Vector3, yaw: number, damage: number, heavy: boolean, crit: boolean) {
    const dx = this.pos.x - p.x;
    const dz = this.pos.z - p.z;
    const d = Math.hypot(dx, dz);
    if (this.y > 1.5 || d - BOSS.radius > PLAYER.reach || Math.abs(angleTo(yaw, Math.atan2(dx, dz))) > PLAYER.arc) return;
    const k = Math.min(1, BOSS.radius / d);
    if (this.takeDamage(damage, this.pos.x - dx * k, 1.4, this.pos.z - dz * k, heavy, crit) && crit) this.game.player.spendCrit();
  }

  takeDamage(damage: number, x: number, y: number, z: number, heavy: boolean, crit: boolean) {
    const { audio, fx, hud } = this.game;
    if (this.dead) return false;
    if (this.invulnerable) {
      audio.block();
      fx.burst(x, y, z, 0xc9d8e2, 6, 4);
      return false;
    }
    const weak = this.exposed;
    const dealt = Math.round(damage * (weak ? BOSS.exposedBonus : 1));
    const floor = this.phase === 1 ? BOSS.hp * BOSS.phase2 : this.phase === 2 ? BOSS.hp * BOSS.phase3 : 0;
    this.hp = Math.max(floor, this.hp - dealt);
    this.flash = 1;
    this.squash += heavy ? 0.09 : 0.04;
    audio.hit(heavy || crit);
    this.game.hitstop(heavy || crit ? 0.085 : 0.04);
    fx.shake(heavy || crit ? 0.3 : 0.13);
    fx.burst(x, y, z, weak || crit ? 0xffc53d : 0xfff2d8, heavy ? 18 : 10, heavy ? 8 : 6);
    fx.pop(String(dealt), x, y + 1.6, z, crit || weak ? 'crit' : 'dmg');
    hud.bossHit();
    if (this.hp > floor) return true;
    if (this.phase < 3) {
      this.game.hitstop(0.14);
      this.run(this.toPhase(this.phase + 1));
    } else {
      this.dead = true;
      this.run(this.die());
      this.game.win();
    }
    return true;
  }

  // ---------------------------------------------------------------- looks

  private animate(dt: number) {
    const { fx } = this.game;
    this.door = damp(this.door, this.doorTarget, 15, dt);
    this.jaw = damp(this.jaw, this.jawTarget, 13, dt);
    this.squash = damp(this.squash, this.squashTarget, 12, dt);
    this.flash = Math.max(0, this.flash - dt * 9);
    this.frost = damp(this.frost, this.phase === 3 ? 1 : 0, 2.2, dt);
    this.wobble = Math.max(0, this.wobble - dt * 5);

    this.root.position.set(this.pos.x, 0, this.pos.z);
    this.root.rotation.y = this.yaw;
    const m = this.model;
    const shake = this.tremble * 0.07;
    m.position.set(rand(-shake, shake), this.y + Math.abs(Math.sin(this.time * 9)) * 0.12 * this.wobble, rand(-shake, shake));
    const s = this.squash;
    m.scale.set(1 + s * 0.45, 1 - s, 1 + s * 0.45);
    m.rotation.x = -this.tilt;
    m.rotation.z = Math.sin(this.time * 9) * 0.06 * this.wobble + (this.exposed ? Math.sin(this.time * 5) * 0.03 : 0);
    if (this.tilt) m.position.y += Math.sin(this.tilt) * 1.2;

    this.doors[0].rotation.y = -this.door * 1.95;
    this.doors[1].rotation.y = this.door * 1.95;
    this.drawer.position.z = 1.12 + this.jaw * 0.85;
    const droop = this.exposed ? 0.28 : 0;
    this.lids.forEach((l, i) => {
      l.rotation.z = (i ? 1 : -1) * (this.exposed ? -0.12 : 0.34);
      l.position.y = damp(l.position.y, 4.32 - droop, 12, dt);
    });
    this.spikes.visible = this.frost > 0.02;
    this.spikes.scale.setScalar(Math.max(0.01, this.frost));
    this.spikes.position.y = (1 - this.frost) * 2.8;
    this.enamel.color.setRGB(1 - this.frost * 0.52, 1 - this.frost * 0.22, 1);
    this.enamel.emissive.setRGB(this.flash * 0.7, this.flash * 0.62, this.flash * 0.5 + this.frost * 0.05);
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 12);
    this.core.scale.setScalar(0.85 + pulse * 0.25);
    this.core.rotation.y += dt * 2;
    this.core.material.color.setHex(this.exposed ? 0xffb02e : 0xff4a32);
    this.light.intensity = this.dead && this.tilt >= 1.5 ? 8 : 15 + this.door * 48 + this.frost * 10;
    this.light.position.y = 2.8 + this.y;

    if (Math.random() < 0.25 + this.door * 0.6 + this.frost * 0.3) {
      const [x, z] = this.front(1.5);
      const side = rand(-1.3, 1.3);
      fx.mist(x + Math.cos(this.yaw) * side, rand(0.4, 1.8) + this.y, z - Math.sin(this.yaw) * side, Math.sin(this.yaw) * 1.4, Math.cos(this.yaw) * 1.4);
    }
  }
}
