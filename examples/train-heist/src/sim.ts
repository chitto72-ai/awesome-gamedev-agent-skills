// Simulazione pura: nessuna dipendenza da DOM, audio o Three.js.
import {
  BAR_BOTTOM, CAR_LEN, CAR_PITCH, CARS, CRATE, GUARD, HORSE, LOCO_FRONT, MAX_HP, QUOTA, ROOF, RUN_TIME,
  RUNNER, TRAIN_END, TRAIN_SPEED, WALK_HALF, carStart,
} from './config.ts';

export interface Controls {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  crouch: boolean;
  jump: boolean; // fronti di pressione, validi per un solo passo
  duck: boolean;
  kick: boolean;
}

export type Phase = 'ride' | 'board' | 'train' | 'mount' | 'fall' | 'won' | 'lost';
export type EventType =
  | 'leap' | 'land' | 'mount' | 'mounted' | 'hop' | 'hopland' | 'jump' | 'touch' | 'slide' | 'coin' | 'quota' | 'hurt'
  | 'spot' | 'aim' | 'shot' | 'kick' | 'bonk' | 'break' | 'warn' | 'fall' | 'win' | 'lose' | 'step';

export interface SimEvent { type: EventType; x: number; y: number; s: number; n?: number }
export interface Sack { x: number; s: number; taken: boolean }
export interface Crate { x: number; s: number }
export interface Barrel { x: number; y: number; s: number; vy: number; roll: number; state: 'idle' | 'rolling' | 'gone' }
export type GuardState = 'patrol' | 'alert' | 'distracted' | 'stunned';
export interface Guard {
  x: number; s: number; from: number; to: number; face: 1 | -1; pause: number;
  state: GuardState; t: number; lost: number; aiming: boolean; aimX: number; car: number;
}
export interface Rock { x: number; s: number; kind: number; hit: boolean }

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const approach = (v: number, to: number, step: number): number => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

export class Sim {
  phase: Phase = 'ride';
  time = RUN_TIME;
  hp = MAX_HP;
  gold = 0;
  dist = 0; // metri percorsi dal treno
  scale = 1; // rallentatore
  reason = '';

  // Giocatore
  x = 7.5; y = HORSE.saddle; s = 5;
  vx = 0; vy = 0; vs = 0;
  grounded = true;
  crouched = false;
  slideT = 0;
  invuln = 0;
  stun = 0;

  // Cavallo
  hx = 7.5; hy = 0; hs = 5; hvy = 0; hvx = 0; hvs = 0;

  // Salto assistito cavallo <-> treno
  leapT = 0; leapDur = 1;
  from = { x: 0, y: 0, s: 0 };
  to = { x: 0, y: 0, s: 0 };
  target: { x: number; s: number } | null = null;
  canMount = false;
  leaps = 0;

  sacks: Sack[] = [];
  crates: Crate[] = [];
  bars: number[] = [];
  barrels: Barrel[] = [];
  guards: Guard[] = [];
  rocks: Rock[] = [];
  gantry: { s: number; warned: boolean } | null = null;

  events: SimEvent[] = [];
  private gantryT = 9;
  private rockT = 1.2;
  private coyote = 0;
  private jumpBuf = 0;
  private freeze = 0;
  private stepD = 0;
  private rnd: () => number;

  constructor(rnd: () => number = Math.random) {
    this.rnd = rnd;
    CARS.forEach((c, i) => {
      const o = carStart(i);
      c.sacks.forEach(([x, s]) => this.sacks.push({ x, s: o + s, taken: false }));
      c.crates?.forEach(([x, s]) => this.crates.push({ x, s: o + s }));
      c.bars?.forEach((s) => this.bars.push(o + s));
      c.barrels?.forEach(([x, s]) => this.barrels.push({ x, y: ROOF, s: o + s, vy: 0, roll: 0, state: 'idle' }));
      c.guards?.forEach(([x, a, b]) => this.guards.push({
        x, s: o + b, from: o + a, to: o + b, face: 1, pause: 0.5, state: 'patrol', t: 0, lost: 0, aiming: false, aimX: 0, car: i,
      }));
    });
  }

  get over(): boolean { return this.phase === 'won' || this.phase === 'lost'; }
  get onTrain(): boolean { return this.phase === 'train' || this.phase === 'fall'; }
  get gorge(): number { return LOCO_FRONT + this.time * TRAIN_SPEED - this.overrun; }
  overrun = 0;

  private emit(type: EventType, x = this.x, y = this.y, s = this.s, n?: number): void {
    this.events.push({ type, x, y, s, n });
  }

  /** Avanza di `real` secondi reali; il rallentatore si applica a tutto il mondo. */
  step(real: number, c: Controls): void {
    if (this.freeze > 0) { this.freeze -= real; if (c.jump) this.jumpBuf = RUNNER.buffer; return; }
    const goal = this.phase === 'board' ? this.boardScale() : this.phase === 'mount' ? 0.6 : 1;
    this.scale = approach(this.scale, goal, real * 5);
    const dt = real * this.scale;

    this.dist += TRAIN_SPEED * dt;
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.over) { this.epilogue(dt); this.world(dt); return; }

    this.time = Math.max(0, this.time - dt);
    if (this.time === 0) { this.lose('Il treno ha raggiunto il ponte'); return; }

    if (c.jump) this.jumpBuf = this.phase === 'ride' ? 0.6 : RUNNER.buffer;
    else this.jumpBuf = Math.max(0, this.jumpBuf - dt);

    switch (this.phase) {
      case 'ride': this.ride(dt, c); break;
      case 'board':
      case 'mount': this.leap(dt); break;
      case 'train': this.run(dt, c); break;
      case 'fall': this.falling(dt); break;
    }
    if (this.onTrain || this.phase === 'board') this.horseFollows(dt);
    this.world(dt);
  }

  private boardScale(): number {
    const u = this.leapT / this.leapDur;
    return u > 0.18 && u < 0.72 ? 0.38 : 1;
  }

  // ---------------------------------------------------------------- cavallo

  private ride(dt: number, c: Controls): void {
    const want = c.up ? HORSE.ahead : c.down ? -HORSE.back : 0;
    this.hvs = approach(this.hvs, want, dt * 22);
    this.hvx = approach(this.hvx, ((c.right ? 1 : 0) - (c.left ? 1 : 0)) * HORSE.lateral, dt * 34);
    this.hs = clamp(this.hs + this.hvs * dt, -9, TRAIN_END + 6);
    this.hx = Math.max(HORSE.minX, this.hx + this.hvx * dt);
    if (this.gold < QUOTA) this.hx = Math.min(this.hx, 13);

    if (this.hy > 0 || this.hvy > 0) {
      this.hvy -= HORSE.gravity * dt;
      this.hy += this.hvy * dt;
      if (this.hy <= 0) { this.hy = 0; this.hvy = 0; this.emit('hopland', this.hx, 0, this.hs); }
    }
    this.x = this.hx; this.y = this.hy + HORSE.saddle; this.s = this.hs;

    this.target = this.hx < HORSE.bufferX ? this.landing(this.hs) : null;
    if (this.jumpBuf > 0) {
      if (this.hx <= HORSE.boardX && this.target) {
        this.jumpBuf = 0;
        this.leaps++;
        this.startLeap('board', { x: this.target.x, y: ROOF, s: this.target.s }, 1.05);
        this.emit('leap');
        return;
      }
      // Lontano dal treno, Spazio fa saltare il cavallo sopra gli ostacoli.
      if (this.hx > HORSE.bufferX && this.hy === 0) {
        this.jumpBuf = 0; this.hvy = HORSE.hop; this.hy = 0.01; this.emit('hop', this.hx, 0, this.hs);
      }
    }

    for (const r of this.rocks) {
      if (!r.hit && Math.abs(r.x - this.hx) < 1.05 && Math.abs(r.s - this.hs) < 1.2 && this.hy < 0.75) {
        r.hit = true;
        this.hvs = -7;
        this.hurt('Il cavallo è crollato');
        if (this.over) return;
      }
    }
    if (this.gold >= QUOTA && this.hx >= HORSE.escapeX) {
      this.phase = 'won';
      this.reason = 'Sei sparito nel canyon con il bottino';
      this.emit('win');
    }
  }

  private horseFollows(dt: number): void {
    const k = 1 - Math.exp(-dt * 5);
    this.hs += clamp(this.s + (this.phase === 'train' ? 2.6 : 0) - this.hs, -14, 14) * k;
    this.hx += (HORSE.followX - this.hx) * k;
    this.hy = Math.max(0, this.hy - dt * 4);
    this.hvy = 0; this.hvx = 0; this.hvs = 0;
  }

  /** Punto di atterraggio libero più vicino: il salto dal cavallo non fallisce mai. */
  landing(s: number): { x: number; s: number } | null {
    if (s < -4 || s > TRAIN_END + 4) return null;
    for (let d = 0; d < 14; d += 0.5) {
      for (const q of [s + 1 + d, s + 1 - d]) if (this.free(q)) return { x: 0.35, s: q };
    }
    return null;
  }

  private free(q: number): boolean {
    const i = this.carAt(q);
    if (i < 0 || q < carStart(i) + 1 || q > carStart(i) + CAR_LEN - 1.5) return false;
    return !this.bars.some((b) => Math.abs(b - q) < 1.3)
      && !this.crates.some((b) => Math.abs(b.s - q) < 1.4)
      && !this.barrels.some((b) => b.state === 'idle' && Math.abs(b.s - q) < 1)
      && !this.guards.some((g) => g.state !== 'stunned' && Math.abs(g.s - q) < 3);
  }

  private startLeap(phase: 'board' | 'mount', to: { x: number; y: number; s: number }, dur: number): void {
    this.phase = phase;
    this.from = { x: this.x, y: this.y, s: this.s };
    this.to = to; this.leapT = 0; this.leapDur = dur;
    this.crouched = false; this.target = null; this.canMount = false;
  }

  private leap(dt: number): void {
    this.leapT = Math.min(this.leapDur, this.leapT + dt);
    const u = this.leapT / this.leapDur;
    const boarding = this.phase === 'board';
    if (!boarding) { this.to.s = this.hs; this.to.x = this.hx; }
    const arc = 4 * u * (1 - u) * (boarding ? 2.7 : 1.5);
    this.x = this.from.x + (this.to.x - this.from.x) * u;
    this.y = this.from.y + (this.to.y - this.from.y) * u + arc;
    this.s = this.from.s + (this.to.s - this.from.s) * u;
    if (u < 1) return;
    this.vx = this.vy = this.vs = 0;
    this.jumpBuf = 0;
    if (boarding) {
      this.phase = 'train'; this.grounded = true; this.coyote = RUNNER.coyote;
      this.invuln = Math.max(this.invuln, 1);
      this.gantryT = Math.max(this.gantryT, 4);
      this.emit('land');
    } else {
      this.phase = 'ride'; this.hvx = 0; this.hvs = 0;
      this.rockT = 1; this.rocks.length = 0;
      this.emit('mounted');
    }
  }

  // ---------------------------------------------------------------- treno

  carAt(s: number): number {
    const i = Math.floor(s / CAR_PITCH);
    return i >= 0 && i < CARS.length && s - i * CAR_PITCH <= CAR_LEN ? i : -1;
  }

  private floorAt(x: number, s: number): number {
    if (this.carAt(s) < 0) return -Infinity;
    for (const c of this.crates) {
      if (Math.abs(c.x - x) < CRATE.half + 0.2 && Math.abs(c.s - s) < CRATE.half + 0.2 && this.y >= ROOF + CRATE.height - 0.25) return ROOF + CRATE.height;
    }
    return ROOF;
  }

  private run(dt: number, c: Controls): void {
    this.stun = Math.max(0, this.stun - dt);
    const free = this.stun <= 0;

    // Un tocco avvia la scivolata; tenendo premuto si resta bassi.
    if (free && c.duck && !this.crouched) { this.crouched = true; this.slideT = 0.6; this.emit('slide'); }
    this.slideT = Math.max(0, this.slideT - dt);
    const underBar = this.bars.some((b) => Math.abs(b - this.s) < 0.75);
    if (this.crouched && this.slideT <= 0 && !c.crouch && !underBar) this.crouched = false;

    if (free) {
      const dir = (c.up ? 1 : 0) - (c.down ? 1 : 0);
      let v = dir > 0 ? RUNNER.speed : dir < 0 ? -RUNNER.back : 0;
      if (this.crouched && this.grounded) {
        v = this.slideT > 0 && dir >= 0 ? Math.max(RUNNER.crouch, RUNNER.slide * (this.slideT / 0.6)) : dir * RUNNER.crouch;
      }
      this.vs = approach(this.vs, v, dt * (this.grounded ? 55 : 26));
      this.vx = approach(this.vx, ((c.right ? 1 : 0) - (c.left ? 1 : 0)) * RUNNER.lateral, dt * 45);
    } else {
      this.vs = approach(this.vs, 0, dt * 14); this.vx = approach(this.vx, 0, dt * 20);
    }

    // Risalita sul cavallo dal bordo destro.
    this.canMount = this.x > 0.75 && free;
    if (this.canMount && c.right && this.jumpBuf > 0) {
      this.jumpBuf = 0;
      this.startLeap('mount', { x: this.hx, y: HORSE.saddle, s: this.hs }, 0.75);
      this.emit('mount');
      return;
    }

    if (this.jumpBuf > 0 && this.coyote > 0 && free) {
      this.jumpBuf = 0; this.coyote = 0;
      this.vy = RUNNER.jump; this.grounded = false; this.crouched = false; this.slideT = 0;
      this.emit('jump');
    }

    const ps = this.s;
    let nx = clamp(this.x + this.vx * dt, -WALK_HALF, WALK_HALF);
    let ns = clamp(this.s + this.vs * dt, 0.4, TRAIN_END - 0.4);
    // Casse: bloccano se non sei abbastanza in alto.
    for (const b of this.crates) {
      const r = CRATE.half + 0.25;
      if (this.y > ROOF + CRATE.height - 0.25) continue;
      if (Math.abs(b.x - nx) < r && Math.abs(b.s - ns) < r) {
        if (Math.abs(b.s - ps) >= r - 1e-6) ns = ps; else nx = this.x;
      }
    }
    // Travi fisse: solo abbassati.
    const top = this.y - ROOF + (this.crouched ? RUNNER.low : RUNNER.tall);
    if (top > BAR_BOTTOM) {
      for (const b of this.bars) {
        if (Math.abs(ns - b) < 0.35) {
          const side = ps < b ? -1 : 1;
          ns = b + side * 0.36;
          if (Math.abs(this.vs) > 2 && this.invuln <= 0) {
            this.vs = side * 5; this.stun = 0.25; this.hurt('La trave ti ha messo al tappeto');
          } else this.vs = 0;
          if (this.over) return;
        }
      }
    }
    this.x = nx; this.s = ns;

    // Verticale
    const floor = this.floorAt(this.x, this.s);
    if (this.grounded && this.y > floor + 0.02) this.grounded = false;
    if (this.grounded) this.coyote = RUNNER.coyote;
    else {
      this.coyote = Math.max(0, this.coyote - dt);
      this.vy -= RUNNER.gravity * dt;
      this.y += this.vy * dt;
      // Aggancio al bordo: un salto corto di poco viene perdonato.
      const lip = floor > -Infinity && this.vy < 0 && this.y < ROOF && this.y > ROOF - 1.1;
      if (this.vy <= 0 && (lip || this.y <= floor)) {
        this.y = floor; this.vy = 0; this.grounded = true; this.coyote = RUNNER.coyote; this.emit('touch');
      } else if (this.y < ROOF - 1.1) {
        this.phase = 'fall'; this.emit('fall'); return;
      }
    }

    if (this.grounded && !this.crouched) {
      this.stepD += Math.hypot(this.vs, this.vx) * dt;
      if (this.stepD > 1.5) { this.stepD = 0; this.emit('step'); }
    }

    for (const k of this.sacks) {
      if (!k.taken && Math.abs(k.s - this.s) < 1.15 && Math.abs(k.x - this.x) < 1.15 && this.y < ROOF + 1.6) {
        k.taken = true; this.gold++;
        this.emit('coin', k.x, ROOF + 0.6, k.s, this.gold);
        if (this.gold === QUOTA) this.emit('quota');
      }
    }

    if (c.kick) this.kick();
  }

  nearBarrel(): Barrel | null {
    if (this.phase !== 'train') return null;
    return this.barrels.find((b) => b.state === 'idle' && Math.abs(b.x - this.x) < 1.5 && b.s - this.s > -0.7 && b.s - this.s < 2) ?? null;
  }

  private kick(): void {
    const b = this.nearBarrel();
    if (!b) return;
    b.state = 'rolling';
    this.emit('kick', b.x, ROOF, b.s);
    const car = this.carAt(b.s);
    for (const g of this.guards) {
      if (g.car === car && g.state !== 'stunned') {
        g.state = 'distracted'; g.t = 4.5; g.face = 1; g.aiming = false;
      }
    }
  }

  private falling(dt: number): void {
    this.vy -= RUNNER.gravity * dt;
    this.y = Math.max(0.3, this.y + this.vy * dt);
    this.s -= dt * 6;
    if (this.y <= 0.3) this.lose('Sei caduto tra i vagoni');
  }

  // ---------------------------------------------------------------- mondo

  private world(dt: number): void {
    for (const b of this.barrels) {
      if (b.state !== 'rolling') continue;
      b.s += 8.5 * dt; b.roll += (8.5 / 0.4) * dt;
      const g = this.guards.find((q) => q.state !== 'stunned' && q.s > b.s - 0.6 && q.s - b.s < 9 && q.car === this.carAt(b.s));
      if (g) {
        b.x = approach(b.x, g.x, dt * 2.5);
        if (Math.abs(g.s - b.s) < 0.75 && Math.abs(g.x - b.x) < 0.8) {
          g.state = 'stunned'; g.t = 8; g.aiming = false; b.state = 'gone';
          this.emit('bonk', g.x, ROOF + 0.6, g.s); this.emit('break', b.x, ROOF + 0.4, b.s);
          continue;
        }
      }
      if (this.carAt(b.s) < 0) {
        b.vy -= 18 * dt; b.y += b.vy * dt;
        if (b.y < 0.3) { b.state = 'gone'; this.emit('break', b.x, 0.4, b.s); }
      }
    }
    if (!this.over) for (const g of this.guards) this.guard(g, dt);
    this.gantries(dt);
    this.lane(dt);
  }

  sees(g: Guard): boolean {
    if (this.phase !== 'train') return false;
    const d = (this.s - g.s) * g.face;
    if (d < -0.3 || d > (this.crouched ? GUARD.crouchRange : GUARD.range)) return false;
    if (!this.crouched) return true;
    // Accovacciati dietro una cassa si è invisibili.
    return !this.crates.some((c) => (c.s - g.s) * g.face > 0 && (this.s - c.s) * g.face > 0 && Math.abs(c.x - this.x) < CRATE.half + 0.35);
  }

  private guard(g: Guard, dt: number): void {
    if (g.state === 'stunned') {
      g.t -= dt;
      if (g.t <= 0) { g.state = 'patrol'; g.pause = 0.8; }
      return;
    }
    if (this.phase === 'train' && Math.abs(g.s - this.s) < 0.75 && Math.abs(g.x - this.x) < 0.75 && this.y < ROOF + 1.5 && this.invuln <= 0) {
      const side = this.s < g.s ? -1 : 1;
      this.vs = side * 7; this.stun = 0.3; g.face = side as 1 | -1;
      this.hurt('Le guardie ti hanno preso');
      if (this.over) return;
    }
    if (g.state === 'distracted') {
      g.t -= dt;
      g.s = Math.min(g.to, g.s + GUARD.walk * dt);
      if (g.t <= 0) { g.state = 'patrol'; g.pause = 0.6; }
      return;
    }
    const seen = this.sees(g);
    if (g.state === 'patrol') {
      if (seen) { g.state = 'alert'; g.t = GUARD.spot; g.lost = 0; this.emit('spot', g.x, ROOF + 2.2, g.s); return; }
      if (g.pause > 0) {
        g.pause -= dt;
        if (g.pause <= 0) g.face = g.s >= g.to - 0.01 ? -1 : g.s <= g.from + 0.01 ? 1 : g.face;
        return;
      }
      g.s = clamp(g.s + g.face * GUARD.walk * dt, g.from, g.to);
      if (g.s === g.from || g.s === g.to) g.pause = 1.3;
      return;
    }
    // Allerta: mira bloccata per GUARD.aim secondi, poi fuoco.
    g.lost = seen ? 0 : g.lost + dt;
    if (g.lost > 1.5) { g.state = 'patrol'; g.aiming = false; g.pause = 0.4; return; }
    g.t -= dt;
    if (g.t > 0) return;
    if (!g.aiming) {
      if (!seen) return;
      g.aiming = true; g.aimX = this.x; g.t = GUARD.aim; this.emit('aim', g.x, ROOF + 1.3, g.s);
    } else {
      g.aiming = false; g.t = GUARD.reload;
      this.emit('shot', g.x, ROOF + 1.35, g.s, g.face);
      const dodged = this.crouched || this.y > ROOF + 0.6 || Math.abs(this.x - g.aimX) > GUARD.dodge;
      if (seen && !dodged && this.invuln <= 0) this.hurt('Le guardie ti hanno colpito');
    }
  }

  private gantries(dt: number): void {
    if (this.gantry) {
      const before = this.gantry.s;
      this.gantry.s -= TRAIN_SPEED * dt;
      const eta = (this.gantry.s - this.s) / TRAIN_SPEED;
      if (!this.gantry.warned && eta < 1.7 && this.phase === 'train') { this.gantry.warned = true; this.emit('warn'); }
      if (this.phase === 'train' && before > this.s && this.gantry.s <= this.s) {
        const top = this.y - ROOF + (this.crouched ? RUNNER.low : RUNNER.tall);
        if (top > BAR_BOTTOM && this.invuln <= 0) { this.vs = -3; this.stun = 0.3; this.hurt('Il portale ti ha travolto'); }
      }
      if (this.gantry.s < this.s - 40) this.gantry = null;
    } else if (this.phase === 'train') {
      this.gantryT -= dt;
      if (this.gantryT <= 0 && this.time > 14) {
        this.gantryT = 9 + this.rnd() * 6;
        this.gantry = { s: this.s + 130, warned: false };
      }
    }
  }

  private lane(dt: number): void {
    for (const r of this.rocks) r.s -= TRAIN_SPEED * dt;
    this.rocks = this.rocks.filter((r) => r.s > this.hs - 30);
    if (this.phase !== 'ride') return;
    this.rockT -= dt;
    if (this.rockT > 0) return;
    this.rockT = 0.9 + this.rnd() * 0.8;
    // La corsia accanto al treno resta sempre libera per il salto.
    this.rocks.push({ x: 7 + this.rnd() * 8.5, s: this.hs + 95, kind: Math.floor(this.rnd() * 3), hit: false });
  }

  private hurt(reason: string): void {
    if (this.invuln > 0) return;
    this.hp--; this.invuln = 1.3; this.freeze = 0.06;
    this.emit('hurt');
    if (this.hp <= 0) this.lose(reason);
  }

  private lose(reason: string): void {
    this.wasOnHorse = this.phase === 'ride' || this.phase === 'mount';
    this.phase = 'lost'; this.reason = reason; this.scale = 1;
    this.emit('lose');
  }
  wasOnHorse = false;

  private epilogue(dt: number): void {
    if (this.time === 0) this.overrun += TRAIN_SPEED * dt;
    // Il cavallo si ferma: nel sistema del treno resta indietro.
    if (this.phase === 'lost' && !this.wasOnHorse) this.hs -= TRAIN_SPEED * dt;
    if (this.phase === 'won') {
      this.hx += (this.hx < 21 ? 5 : 0) * dt; this.hs -= 3 * dt;
      this.x = this.hx; this.s = this.hs; this.y = HORSE.saddle; this.hy = 0;
    } else if (this.wasOnHorse) {
      this.hs -= TRAIN_SPEED * dt; this.hy = Math.max(0, this.hy - 6 * dt);
      this.x = this.hx; this.s = this.hs; this.y = this.hy + HORSE.saddle;
    } else if (this.carAt(this.s) >= 0 && this.y > ROOF - 1) this.y = Math.max(ROOF, this.y - 6 * dt);
    else this.s -= TRAIN_SPEED * dt;
  }
}
