import * as THREE from 'three';
import type { Game } from './game';
import { ICE } from './fx';
import { Baker, lowPoly } from './models';
import { ARENA, PLAYER as P } from './tuning';
import { angleTo, clamp, damp, easeOut, lerp, turnTo } from './util';

export type HitResult = 'ignored' | 'dodged' | 'parried' | 'blocked' | 'hit';
type State = 'free' | 'attack' | 'dodge' | 'hurt' | 'dead' | 'win';

export class Player {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = Math.PI;
  hp: number = P.hp;
  stamina: number = P.stamina;
  state: State = 'free';
  crit = 0;
  private t = 0;
  private combo = 0;
  private struck = false;
  private comboGrace = 0;
  private regenWait = 0;
  private invuln = 0;
  private parryT = 0;
  private parryCd = 0;
  private stance = 0;
  private dodgeDir = new THREE.Vector2();
  private perfected = false;
  private walk = 0;
  private ghostT = 0;

  private root = new THREE.Group();
  private body = new THREE.Group();
  private panPivot = new THREE.Group();
  private feet: THREE.Mesh[] = [];
  private pan: THREE.Mesh;
  private panMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.4, metalness: 0.35 });
  private skin = lowPoly.clone();
  private trail: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private trailT = 0;
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(private game: Game, scene: THREE.Scene) {
    const torso = new Baker()
      .cyl(0.3, 0.42, 0.62, 0xf4f1e8, [0, 0.62, 0], undefined, 9)
      .cyl(0.44, 0.42, 0.14, 0xdcd6c8, [0, 0.34, 0], undefined, 9)
      .cyl(0.27, 0.32, 0.13, 0xd23c2a, [0, 0.95, 0], undefined, 9)
      .ball(0.31, 0xf0b48c, [0, 1.2, 0])
      .ball(0.07, 0xe08e6d, [0, 1.17, 0.31])
      .box(0.2, 0.07, 0.08, 0x3a2418, [0.11, 1.08, 0.29], [0, 0, -0.25])
      .box(0.2, 0.07, 0.08, 0x3a2418, [-0.11, 1.08, 0.29], [0, 0, 0.25])
      .ball(0.045, 0x15181d, [0.12, 1.27, 0.27])
      .ball(0.045, 0x15181d, [-0.12, 1.27, 0.27])
      .cyl(0.29, 0.27, 0.22, 0xffffff, [0, 1.46, 0], undefined, 10)
      .ball(0.25, 0xffffff, [0.14, 1.68, 0.05])
      .ball(0.25, 0xffffff, [-0.15, 1.68, 0.03])
      .ball(0.27, 0xffffff, [0, 1.72, -0.12])
      .ball(0.045, 0x2b3a4a, [0.09, 0.72, 0.36])
      .ball(0.045, 0x2b3a4a, [0.09, 0.55, 0.4])
      .ball(0.13, 0xf4f1e8, [0.4, 0.74, 0.05])
      .ball(0.11, 0xf0b48c, [0.46, 0.55, 0.12])
      .mesh(this.skin);
    this.body.add(torso);
    for (const x of [-0.17, 0.17]) {
      const f = new Baker().round(0.24, 0.2, 0.4, 0.06, 0x2a2f38, [0, 0.1, 0.05]).mesh();
      f.position.x = x;
      this.feet.push(f);
      this.root.add(f);
    }
    this.pan = new Baker()
      .ball(0.13, 0xf0b48c, [0, 0, 0.4])
      .box(0.09, 0.09, 0.62, 0x7a4a2c, [0, 0, 0.6])
      .cyl(0.42, 0.36, 0.13, 0x59636d, [0, 0, 1.25], undefined, 14)
      .cyl(0.35, 0.35, 0.05, 0x23292f, [0, 0.06, 1.25], undefined, 14)
      .mesh(this.panMat);
    this.panPivot.position.set(0, 0.75, 0);
    this.panPivot.add(this.pan);
    this.body.add(this.panPivot);
    this.root.add(this.body);
    this.root.scale.setScalar(1.12);

    // Drawn after the fridge and only where hidden, so the chef never disappears behind it.
    const xray = new THREE.MeshBasicMaterial({ color: 0xffd98a, depthFunc: THREE.GreaterDepth, depthWrite: false });
    for (const src of [torso, this.pan]) {
      const m = new THREE.Mesh(src.geometry, xray);
      m.renderOrder = 1;
      src.renderOrder = 2;
      src.add(m);
    }

    this.trail = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.85, 20, 1, -Math.PI / 2 - 1.3, 2.6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.trail.position.y = 0.8;
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.66, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }),
    );
    this.ring.renderOrder = 4;
    scene.add(this.root, this.trail, this.ring);
  }

  reset() {
    this.pos.set(0, 0, 4.6);
    this.vel.set(0, 0, 0);
    this.yaw = Math.PI;
    this.hp = P.hp;
    this.stamina = P.stamina;
    this.state = 'free';
    this.t = this.combo = this.comboGrace = this.regenWait = this.invuln = this.crit = 0;
    this.parryT = this.parryCd = this.stance = this.trailT = 0;
    this.body.rotation.set(0, 0, 0);
    this.body.position.y = 0;
    this.skin.emissive.setScalar(0);
  }

  get alive() {
    return this.state !== 'dead';
  }
  get blocking() {
    return this.state === 'free' && this.stance > 0;
  }
  celebrate() {
    this.state = 'win';
    this.t = 0;
  }

  private spend(cost: number) {
    if (this.stamina < Math.min(cost, 8)) {
      this.game.hud.noStamina();
      return false;
    }
    this.stamina = Math.max(0, this.stamina - cost);
    this.regenWait = P.staminaDelay;
    return true;
  }

  update(dt: number) {
    const { input, world, audio } = this.game;
    this.t += dt;
    this.invuln -= dt;
    this.parryT -= dt;
    this.parryCd -= dt;
    this.stance -= dt;
    this.comboGrace -= dt;
    this.crit -= dt;
    this.regenWait -= dt;
    const active = this.state !== 'dead' && this.state !== 'win';
    if (active && this.regenWait <= 0) this.stamina = Math.min(P.stamina, this.stamina + P.staminaRegen * (this.blocking ? 0.35 : 1) * dt);

    if (active) this.tryActions();

    const ice = world.isIce(this.pos.x, this.pos.z);
    let wantX = 0;
    let wantZ = 0;
    let grip: number = ice ? P.iceGrip : P.grip;
    if (this.state === 'free') {
      const l = Math.hypot(input.moveX, input.moveZ) || 1;
      const s = this.blocking ? P.blockSpeed : P.speed;
      wantX = (input.moveX / l) * s;
      wantZ = (input.moveZ / l) * s;
      this.yaw = turnTo(this.yaw, this.aimYaw(), 18 * dt);
    } else if (this.state === 'dodge') {
      const k = Math.min(1, this.t / P.dodge.time);
      const s = P.dodge.speed * (1 - k) ** 1.2 + 3;
      wantX = this.dodgeDir.x * s;
      wantZ = this.dodgeDir.y * s;
      grip = 60;
      this.ghostT -= dt;
      if (this.ghostT <= 0) {
        this.ghostT = 0.025;
        this.game.fx.particles.emit(this.pos.x, 0.8, this.pos.z, 0, 0.3, 0, this.perfected ? 0xffd36b : ICE, 1.1, 0.28, 0, -0.5, 0.32);
      }
      if (k >= 1) this.enter('free');
    } else if (this.state === 'attack') {
      this.updateAttack(dt);
      grip = ice ? 2.5 : 9;
    } else if (this.state === 'hurt') {
      grip = ice ? 1.5 : 7;
      if (this.t > 0.26) this.enter('free');
    }
    this.vel.x = damp(this.vel.x, wantX, grip, dt);
    this.vel.z = damp(this.vel.z, wantZ, grip, dt);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.game.boss.pushOut(this.pos, P.radius);
    this.pos.x = clamp(this.pos.x, ARENA.minX, ARENA.maxX);
    this.pos.z = clamp(this.pos.z, ARENA.minZ, ARENA.maxZ);

    if (this.state === 'dodge' && ice && Math.random() < 0.5) this.game.fx.burst(this.pos.x, 0.1, this.pos.z, 0xd8f4ff, 1, 2, 0.12, 0.3);
    if (this.crit > 0 && active && Math.random() < 0.35) this.game.fx.particles.emit(this.pos.x, 1, this.pos.z, 0, 1.6, 0, 0xffc53d, 0.28, 0.4);
    this.animate(dt, wantX, wantZ);
    if (this.state === 'win' && this.t - dt < 0.6 && this.t >= 0.6) audio.hit(true);
  }

  private aimYaw() {
    const a = this.game.input.aim;
    return Math.atan2(a.x - this.pos.x, a.z - this.pos.z);
  }
  private enter(s: State) {
    this.state = s;
    this.t = 0;
  }

  private tryActions() {
    const { input, audio } = this.game;
    const free = this.state === 'free';
    const canCancel = this.state === 'attack' && (this.struck || this.t < 0.07);
    if (input.peek('dodge') && (free || canCancel)) {
      input.take('dodge');
      if (this.spend(P.dodge.cost)) {
        const mx = input.moveX;
        const mz = input.moveZ;
        const l = Math.hypot(mx, mz);
        // With no direction held the roll goes backwards, away from the aim.
        const yaw = this.aimYaw();
        this.dodgeDir.set(l ? mx / l : -Math.sin(yaw), l ? mz / l : -Math.cos(yaw));
        this.perfected = false;
        this.stance = this.parryT = 0;
        this.enter('dodge');
        audio.dodge();
        this.game.fx.dust(this.pos.x, this.pos.z, 0.2, 7, 2.2);
        return;
      }
    }
    if (input.peek('parry') && (free || canCancel) && this.parryCd <= 0) {
      input.take('parry');
      if (!free) this.enter('free');
      this.parryT = P.parry.window;
      this.parryCd = P.parry.cooldown;
      this.stance = P.parry.stance;
      audio.swing(false);
    }
    if (this.state === 'free' && input.blocking) this.stance = Math.max(this.stance, 0.05);

    const step = P.combo[this.combo];
    const chained = this.state === 'attack' && this.struck && this.t > step.hit + 0.12;
    if ((input.peek('attack') || input.attackHeld) && !this.blocking && (this.state === 'free' || chained)) {
      input.take('attack');
      const next = (chained || this.comboGrace > 0) && this.combo < 2 ? this.combo + 1 : 0;
      if (!this.spend(P.combo[next].cost)) {
        input.attackHeld = false;
        return;
      }
      this.combo = next;
      this.struck = false;
      this.yaw = this.aimYaw();
      this.enter('attack');
      const lunge = next === 2 ? 6.5 : 4.6;
      this.vel.x = this.vel.x * 0.4 + Math.sin(this.yaw) * lunge;
      this.vel.z = this.vel.z * 0.4 + Math.cos(this.yaw) * lunge;
      audio.swing(next === 2);
    }
  }

  private updateAttack(dt: number) {
    const step = P.combo[this.combo];
    if (!this.struck) this.yaw = turnTo(this.yaw, this.aimYaw(), 9 * dt);
    if (!this.struck && this.t >= step.hit) {
      this.struck = true;
      this.trailT = 0.16;
      this.trail.rotation.y = this.yaw;
      this.trail.position.set(this.pos.x, this.combo === 2 ? 0.5 : 0.85, this.pos.z);
      this.game.hazards.swat(this.pos, this.yaw, P.reach);
      this.game.boss.trySwing(this.pos, this.yaw, step.damage * (this.crit > 0 ? P.critBonus : 1), this.combo === 2, this.crit > 0);
    }
    if (this.t >= step.time) {
      this.comboGrace = this.combo === 2 ? 0 : 0.28;
      this.enter('free');
    }
  }
  heal(amount: number) {
    this.hp = Math.min(P.hp, this.hp + amount);
    this.game.fx.pop(`Spuntino +${amount}`, this.pos.x, 2.6, this.pos.z, 'heal');
    this.game.fx.burst(this.pos.x, 0.6, this.pos.z, 0x8fe08a, 16, 4, 0.3, 0.9);
    this.game.audio.heal();
  }
  /** A charged hit is spent only when it connects. */
  spendCrit() {
    this.crit = 0;
  }

  /** Single entry point for all damage; decides between dodge, parry, block and hit. */
  hit(damage: number, sx: number, sz: number, parryable: boolean, push = 6): HitResult {
    if (!this.alive || this.state === 'win') return 'ignored';
    const { fx, audio } = this.game;
    if (this.state === 'dodge' && this.t < P.dodge.iframes) {
      if (this.t < P.dodge.perfect && !this.perfected) {
        this.perfected = true;
        this.crit = P.critTime;
        this.stamina = Math.min(P.stamina, this.stamina + 30);
        this.game.slowmo(0.28, 0.38);
        this.game.stats.perfect++;
        audio.perfect();
        fx.pop('Schivata perfetta', this.pos.x, 2.4, this.pos.z, 'perfect');
        fx.dust(this.pos.x, this.pos.z, 0.4, 16, 5, 0xffd36b);
      }
      return 'dodged';
    }
    if (this.invuln > 0) return 'ignored';
    const dx = this.pos.x - sx;
    const dz = this.pos.z - sz;
    const d = Math.hypot(dx, dz) || 1;
    const facing = Math.abs(angleTo(this.yaw, Math.atan2(-dx, -dz))) < 1.6;
    if (this.stance > 0 && this.state === 'free' && facing) {
      if (parryable && this.parryT > 0) {
        this.parryCd = 0;
        this.stamina = Math.min(P.stamina, this.stamina + 25);
        this.game.stats.parries++;
        this.game.hitstop(0.09);
        fx.shake(0.3);
        audio.parry();
        fx.burst(this.pos.x - (dx / d) * 0.8, 1, this.pos.z - (dz / d) * 0.8, 0xffd36b, 18, 7);
        fx.pop('Parata!', this.pos.x, 2.4, this.pos.z, 'perfect');
        return 'parried';
      }
      this.stamina -= damage * 1.2;
      this.regenWait = P.staminaDelay * 1.6;
      if (this.stamina > 0) {
        this.hp = Math.max(1, this.hp - damage * P.blockTaken);
        this.invuln = 0.3;
        this.vel.x = (dx / d) * push * 0.6;
        this.vel.z = (dz / d) * push * 0.6;
        audio.block();
        fx.shake(0.18);
        fx.burst(this.pos.x - (dx / d) * 0.7, 1, this.pos.z - (dz / d) * 0.7, 0xc9d8e2, 7, 4);
        return 'blocked';
      }
      this.stamina = 0;
      fx.pop('Guardia rotta', this.pos.x, 2.4, this.pos.z, 'hurt');
    }
    this.hp -= damage;
    this.invuln = P.hurtInvulnerable;
    this.vel.x = (dx / d) * push;
    this.vel.z = (dz / d) * push;
    this.crit = this.stance = 0;
    audio.hurt();
    fx.shake(0.45);
    fx.burst(this.pos.x, 1, this.pos.z, 0xff6a4a, 12, 5);
    fx.pop(`-${Math.round(damage)}`, this.pos.x, 2.3, this.pos.z, 'hurt');
    this.game.hud.damageFlash();
    this.game.hitstop(0.07);
    this.enter(this.hp <= 0 ? 'dead' : 'hurt');
    if (this.hp <= 0) {
      this.hp = 0;
      this.game.lose();
    }
    return 'hit';
  }

  private animate(dt: number, wantX: number, wantZ: number) {
    const moving = Math.hypot(wantX, wantZ) > 0.5 && this.state === 'free';
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.walk += dt * (moving ? 15 : 0);
    const stride = moving ? Math.sin(this.walk) : 0;
    this.feet[0].position.z = stride * 0.26;
    this.feet[1].position.z = -stride * 0.26;
    this.feet[0].position.y = moving ? Math.max(0, Math.cos(this.walk)) * 0.14 : 0;
    this.feet[1].position.y = moving ? Math.max(0, -Math.cos(this.walk)) * 0.14 : 0;

    const b = this.body;
    b.position.y = moving ? Math.abs(stride) * 0.07 : Math.sin(performance.now() / 420) * 0.015;
    let px = 0.12;
    let py = -1.05;
    let roll = 0;
    let lean = moving ? 0.1 : 0;
    b.rotation.y = 0;
    b.scale.set(1, 1, 1);
    if (this.state === 'attack') {
      const s = P.combo[this.combo];
      const w = clamp(this.t / s.hit, 0, 1);
      const f = easeOut(clamp((this.t - s.hit * 0.7) / 0.13, 0, 1));
      if (this.combo === 2) {
        py = 0;
        px = lerp(lerp(0.1, -2.3, w), 0.42, f);
        lean = lerp(-0.25 * w, 0.42, f);
      } else {
        const dir = this.combo === 0 ? 1 : -1;
        py = lerp(-1.9, 1.7, f) * dir;
        px = 0;
        b.rotation.y = lerp(-0.5, 0.5, f) * dir;
        lean = 0.15;
      }
    } else if (this.blocking) {
      px = -0.95;
      py = 0;
      lean = -0.08;
    } else if (this.state === 'dodge') {
      const k = clamp(this.t / P.dodge.time, 0, 1);
      const local = Math.atan2(this.dodgeDir.x, this.dodgeDir.y) - this.yaw;
      // Full forward roll relative to the travel direction
      const spin = easeOut(k) * Math.PI * 2;
      lean = Math.cos(local) * spin;
      roll = -Math.sin(local) * spin;
      b.position.y = Math.sin(k * Math.PI) * 0.55;
      b.scale.set(1.08, 0.82, 1.08);
    } else if (this.state === 'hurt') {
      lean = -0.45;
    } else if (this.state === 'dead') {
      lean = -Math.min(1, this.t * 3) * 1.5;
      b.position.y = 0.2;
    } else if (this.state === 'win') {
      px = -1.5;
      py = -0.3;
      b.position.y = Math.abs(Math.sin(this.t * 6)) * 0.35;
      this.yaw = turnTo(this.yaw, 0, 6 * dt);
    }
    b.rotation.x = lean;
    b.rotation.z = roll;
    this.panPivot.rotation.set(px, py, 0, 'YXZ');

    const flash = this.state === 'hurt' || (this.invuln > 0 && Math.sin(this.invuln * 45) > 0.2 && this.alive);
    this.skin.emissive.setHex(flash ? 0xaa2a18 : 0);
    this.panMat.emissive.setHex(this.parryT > 0 || this.crit > 0 ? 0xc07a10 : 0);

    this.trailT = Math.max(0, this.trailT - dt);
    this.trail.visible = this.trailT > 0;
    this.trail.material.opacity = (this.trailT / 0.16) * 0.55;
    this.trail.material.color.set(this.crit > 0 ? 0xffc53d : 0xdff2ff);
    this.trail.scale.setScalar(1.25 - (this.trailT / 0.16) * 0.2);
    this.ring.position.set(this.pos.x, 0.07, this.pos.z);
    this.ring.material.color.set(this.crit > 0 ? 0xffc53d : 0xffffff);
    this.ring.visible = this.alive;
  }
}
