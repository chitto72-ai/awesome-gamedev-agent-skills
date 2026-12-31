/** Simulazione di gioco: fisica dello snowboard, collisioni, trick e punteggio. */
import { GOAL, HALF_W, MAX_OFF, PHYS as P, RULES } from './config';
import { Course, center, snowRel, tangent, toWorldY, type Boulder } from './course';
import { clamp, damp, lerp } from './math';

export interface Controls {
  steer: number; // -1 sinistra, +1 destra
  tuck: boolean;
  brake: boolean;
  jump: boolean; // vero solo nel frame della pressione
  flip: number; // richiesta di flip in aria: +1 avanti, -1 indietro
}

export type GameEvent =
  | { type: 'jump'; big: boolean }
  | { type: 'geyser'; x: number; s: number }
  | { type: 'land'; impact: number }
  | { type: 'trick'; name: string; points: number }
  | { type: 'sketchy' }
  | { type: 'gate'; streak: number; points: number; x: number; s: number; h: number }
  | { type: 'near'; points: number }
  | { type: 'carve'; points: number }
  | { type: 'hit'; lives: number }
  | { type: 'lavaDeath' }
  | { type: 'crashDeath' }
  | { type: 'goal' }
  | { type: 'multLost' };

const TAU = Math.PI * 2;

export class Sim {
  course: Course;
  x = 0;
  s = 0;
  rel = 0;
  vx = 0;
  vs = 9;
  vy = 0;
  heading = 0;
  turn = 0;
  grounded = true;
  spin = 0; // rotazione del corpo rispetto alla direzione di marcia
  flip = 0;
  slip = 0; // derapata laterale, per spruzzi e suono
  carve = 0;
  airTime = 0;
  bigAir = false;
  lives = RULES.lives;
  mult = 1;
  multLeft = 0;
  score = 0;
  streak = 0;
  invuln = 0;
  tumble = 0;
  dead = false;
  won = false;
  time = 0;
  lavaNear = -99;
  topSpeed = 0;
  bestTrick = 0;
  events: GameEvent[] = [];

  private carveDir = 0;
  private spun = 0;
  private flipped = 0;
  private overLava = false;

  constructor(seed: number) {
    this.course = new Course(seed);
    this.course.ensure(700);
    this.rel = this.course.ground(0, 0);
  }

  get speed() { return Math.hypot(this.vx, this.vs); }
  get worldY() { return toWorldY(this.rel, this.s); }
  get height() { return this.rel - this.course.ground(this.x, this.s); }

  /** Avanza di dt, suddividendo in passi brevi per non attraversare gli ostacoli. */
  update(dt: number, c: Controls) {
    if (this.dead) return;
    const n = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < n && !this.dead; i++) this.step(dt / n, i ? { ...c, jump: false } : c);
    this.course.ensure(this.s + 700);
    this.course.prune(this.s);
  }

  private step(dt: number, c: Controls) {
    this.time += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.tumble = Math.max(0, this.tumble - dt);
    const prevS = this.s;

    if (this.grounded) this.ride(dt, c);
    else this.fly(dt, c);

    this.x += this.vx * dt;
    this.s += this.vs * dt;
    const mid = center(this.s);
    if (Math.abs(this.x - mid) > MAX_OFF) {
      this.x = mid + Math.sign(this.x - mid) * MAX_OFF;
      this.vx *= 0.8;
    }

    this.vertical(dt, c);
    this.collide(prevS, dt);

    const v = this.speed;
    this.topSpeed = Math.max(this.topSpeed, v);
    this.score += (this.s - prevS) * (v / 25) * this.mult;
    if (this.mult > 1 && this.grounded) {
      this.multLeft -= dt;
      if (this.multLeft <= 0) {
        this.mult--;
        this.multLeft = this.mult > 1 ? RULES.multTime * 0.5 : 0;
      }
    }
    if (!this.won && prevS < GOAL && this.s >= GOAL) {
      this.won = true;
      this.score += 5000;
      this.events.push({ type: 'goal' });
    }
  }

  private ride(dt: number, c: Controls) {
    const v = this.speed;
    const control = this.tumble > 0 ? 0.35 : 1;
    const tan = tangent(this.s);
    let rate = c.steer * lerp(P.turnSlow, P.turnFast, clamp(v / 40, 0, 1)) * control;
    if (c.brake) rate *= 1.25;
    if (!c.steer) rate = (tan - this.heading) * 1.7;
    this.turn += (rate - this.turn) * damp(9, dt);
    this.heading = clamp(this.heading + this.turn * dt, tan - P.maxHeading, tan + P.maxHeading);

    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    let f = this.vx * sin + this.vs * cos;
    let r = this.vx * cos - this.vs * sin;

    // Gravità lungo il pendio, più la spinta delle sponde verso il centro.
    const grad = (snowRel(this.x + 0.4, this.s) - snowRel(this.x - 0.4, this.s)) / 0.8;
    const ax = -11 * grad;
    const boost = 1 + clamp(this.s / 9000, 0, 0.35);
    const as = P.downhill * boost;
    f += (ax * sin + as * cos) * dt;
    r += (ax * cos - as * sin) * dt * 0.3;

    // La lamina morde: la derapata si trasforma in gran parte in velocità.
    const lost = r * damp(c.brake ? 3 : P.grip, dt);
    const energy = r * r - (r - lost) * (r - lost);
    r -= lost;
    this.slip = r;
    if (!c.brake) f = Math.sqrt(f * f + P.slipReturn * energy);
    if (c.tuck) f += P.tuck * boost * dt;
    f -= (c.tuck ? P.tuckDrag : P.drag) * f * Math.abs(f) * dt;
    if (c.brake) f = Math.max(Math.min(f, 5), f - P.brake * dt);
    f = Math.max(f, P.minSpeed);

    // Carving: caricare la curva e poi cambiare lamina regala uno scatto.
    if (c.steer && c.steer === this.carveDir) {
      this.carve = Math.min(1, this.carve + dt * 1.15 * clamp(v / 22, 0, 1.3));
    } else {
      if (this.carve > 0.55) {
        f += 3.2 * this.carve;
        const pts = Math.round(40 * this.carve) * this.mult;
        this.score += pts;
        this.events.push({ type: 'carve', points: pts });
      }
      this.carve = 0;
      this.carveDir = c.steer;
    }

    this.vx = f * sin + r * cos;
    this.vs = f * cos - r * sin;
  }

  private fly(dt: number, c: Controls) {
    this.airTime += dt;
    this.slip = 0;
    this.carve = 0;
    this.vx += c.steer * 7 * dt;
    this.heading += (Math.atan2(this.vx, this.vs) - this.heading) * damp(4, dt);
    this.turn *= 1 - damp(3, dt);
    if (this.airTime > 0.12 && this.bigAir) {
      if (c.steer) {
        this.spin += c.steer * P.spinRate * dt;
        this.spun += c.steer * P.spinRate * dt;
      } else {
        const target = Math.round(this.spin / Math.PI) * Math.PI;
        const d = (target - this.spin) * damp(7, dt);
        this.spin += d;
        this.spun += d;
      }
      if (c.flip) {
        this.flip += c.flip * P.flipRate * dt;
        this.flipped += c.flip * P.flipRate * dt;
      } else {
        const target = Math.round(this.flip / TAU) * TAU;
        const d = clamp(target - this.flip, -4.2 * dt, 4.2 * dt);
        this.flip += d;
        this.flipped += d;
      }
    }
    const l = this.course.lava(this.x, this.s);
    if (l > 0) this.overLava = true;
  }

  private takeOff(vy: number, big: boolean) {
    this.grounded = false;
    this.vy = vy;
    this.airTime = 0;
    this.bigAir = big;
    this.spun = 0;
    this.flipped = 0;
    this.overLava = false;
  }

  private vertical(dt: number, c: Controls) {
    const g = this.course.ground(this.x, this.s);
    if (this.grounded) {
      const onRamp = this.course.ramps.some(
        (r) => Math.abs(this.x - r.x) < r.w / 2 && this.s > r.s + 1 && this.s < r.s + r.len + 1.2,
      );
      const vy = clamp((g - this.rel) / dt, -12, P.maxLaunch);
      const lip = g < this.rel - 0.5;
      if (c.jump) {
        this.takeOff((onRamp ? Math.max(this.vy, 4) + P.rampPop : 0) + P.ollie, onRamp);
        this.events.push({ type: 'jump', big: onRamp });
      } else if (lip) {
        this.takeOff(this.vy, this.vy > 4);
        this.events.push({ type: 'jump', big: this.vy > 4 });
      } else {
        this.vy = vy;
        this.rel = g;
        return;
      }
    }
    this.vy -= P.gravity * dt;
    this.rel += this.vy * dt;
    // Uno slancio appena iniziato su una rampa non deve essere annullato dalla rampa stessa.
    if (this.rel <= g) {
      if (this.airTime < 0.08) this.rel = g + 0.01;
      else this.land(g);
    }
  }

  private land(g: number) {
    const impact = -this.vy;
    this.rel = g;
    this.vy = 0;
    this.grounded = true;
    this.events.push({ type: 'land', impact });
    const flipErr = Math.abs(this.flip - Math.round(this.flip / TAU) * TAU);
    const spinErr = Math.abs(this.spin - Math.round(this.spin / Math.PI) * Math.PI);
    const halves = Math.round(Math.abs(this.spun) / Math.PI);
    const flips = Math.round(Math.abs(this.flipped) / TAU);
    const back = this.flipped < 0;
    this.spin = Math.round(this.spin / Math.PI) * Math.PI;
    this.flip = 0;
    if (this.bigAir && flipErr > 1.35) {
      this.damage();
      return;
    }
    if (this.bigAir && spinErr > 1.15) {
      this.vx *= 0.75;
      this.vs *= 0.75;
      this.loseMult();
      this.events.push({ type: 'sketchy' });
      return;
    }
    const names: string[] = [];
    let base = 0, gain = 0;
    if (flips) {
      names.push(`${flips > 1 ? `${flips}× ` : ''}${back ? 'BACKFLIP' : 'FRONTFLIP'}`);
      base += flips * 350;
      gain += flips;
    }
    if (halves) {
      names.push(`${halves * 180}°`);
      base += halves * 120;
      gain += 1;
    }
    if (this.overLava && this.course.lava(this.x, this.s) < 0) {
      names.push('SOPRA LA LAVA');
      base += 200;
      gain += 1;
    }
    if (!names.length && this.airTime > 0.9) names.push('GRANDE SALTO');
    if (names.length) {
      base += Math.round(this.airTime * 60);
      this.addMult(gain);
      const points = base * this.mult;
      this.score += points;
      this.bestTrick = Math.max(this.bestTrick, points);
      this.events.push({ type: 'trick', name: names.join(' + '), points });
      if (gain) {
        const k = 1 + 1.5 / Math.max(this.speed, 8);
        this.vx *= k;
        this.vs *= k;
      }
    }
  }

  private addMult(n: number) {
    this.mult = Math.min(RULES.maxMult, this.mult + n);
    if (this.mult > 1) this.multLeft = RULES.multTime;
  }

  private loseMult() {
    if (this.mult > 1) this.events.push({ type: 'multLost' });
    this.mult = 1;
    this.multLeft = 0;
  }

  private damage() {
    if (this.invuln > 0) return;
    this.lives--;
    this.invuln = RULES.invulnerable;
    this.tumble = 0.7;
    this.loseMult();
    this.streak = 0;
    this.vx *= 0.35;
    this.vs *= 0.35;
    if (this.lives <= 0) {
      this.dead = true;
      this.events.push({ type: 'crashDeath' });
    } else {
      this.events.push({ type: 'hit', lives: this.lives });
    }
  }

  private collide(prevS: number, dt: number) {
    const { course } = this;
    this.lavaNear = course.lava(this.x, this.s);
    const h = this.rel - course.ground(this.x, this.s);
    if (this.lavaNear > 0.35 && h < 0.12) {
      this.dead = true;
      this.events.push({ type: 'lavaDeath' });
      return;
    }

    for (const g of course.geysers) {
      if (!g.used && h < 1 && Math.hypot(this.x - g.x, this.s - g.s) < g.r) {
        g.used = true;
        this.takeOff(P.geyser, true);
        this.rel += 0.05;
        this.events.push({ type: 'geyser', x: g.x, s: g.s });
      }
    }

    for (const g of course.gates) {
      if (g.done || g.s > this.s) continue;
      g.done = true;
      if (g.s < prevS - 0.01) continue;
      const gy = snowRel(g.x, g.s) + g.h;
      const dy = this.rel + 0.9 - gy;
      const inside = g.h > 0
        ? Math.hypot(this.x - g.x, dy) < g.r + 0.5
        : Math.abs(this.x - g.x) < g.r && dy < 5;
      if (inside) {
        this.streak++;
        if (g.h > 0 || this.streak % 3 === 0) this.addMult(1);
        else if (this.mult > 1) this.multLeft = RULES.multTime;
        const points = (g.h > 0 ? 250 : 100 + Math.min(this.streak, 10) * 15) * this.mult;
        this.score += points;
        this.vs += 1.6;
        this.events.push({ type: 'gate', streak: this.streak, points, x: g.x, s: g.s, h: g.h });
      } else {
        this.streak = 0;
      }
    }

    for (const b of course.boulders) this.boulder(b, dt);
  }

  private boulder(b: Boulder, dt: number) {
    if (b.moving) {
      if (!b.active) {
        if (b.s - this.s > 125) return;
        b.active = true;
      }
      b.phase += dt * 0.9;
      const c = center(b.s);
      const lateral = Math.cos(b.phase) * b.drift;
      b.s += b.v * dt;
      b.x = clamp(b.x + (lateral + tangent(b.s) * b.v) * dt, c - HALF_W - 2, c + HALF_W + 2);
      b.roll += (b.v / b.r) * dt;
    }
    const dx = this.x - b.x, ds = this.s - b.s;
    if (Math.abs(ds) > 6) return;
    const dy = this.rel + 0.8 - (snowRel(b.x, b.s) + b.r * 0.8);
    const dist = Math.hypot(dx, ds, dy);
    if (!b.hit && dist < b.r + 0.55) {
      b.hit = true;
      this.damage();
    } else if (!b.hit && !b.near && dist < b.r + 2 && ds > 0) {
      b.near = true;
      if (this.invuln > 0) return;
      const points = 75 * this.mult;
      this.score += points;
      if (this.mult > 1) this.multLeft = RULES.multTime;
      this.events.push({ type: 'near', points });
    }
  }
}

