/**
 * Il percorso come pura funzione: altezze, fiumi di lava, rampe, ostacoli.
 * Nessuna dipendenza da Three.js: fisica e grafica leggono gli stessi dati.
 * Coordinate: x = destra, s = distanza a valle (z = -s), "rel" = quota sopra il pendio medio.
 */
import { GOAL, HALF_W, SLOPE } from './config';
import { clamp, makeRng, noise2, smooth, type Rng } from './math';

export const center = (s: number) =>
  (22 * Math.sin(s * 0.0041) + 10 * Math.sin(s * 0.0097)) * smooth(0, 220, s);

export const tangent = (s: number) => Math.atan((center(s + 2) - center(s - 2)) / 4);

/** Quota della neve (senza rampe) rispetto al pendio medio. */
export function snowRel(x: number, s: number) {
  const d = Math.abs(x - center(s));
  const over = Math.max(0, d - HALF_W);
  const bank = over < 14 ? over * over * 0.05 : 9.8 + (over - 14) * 1.4;
  const rolls = 0.55 * Math.sin(s * 0.05) + 0.35 * Math.sin(s * 0.023 + x * 0.09);
  const lumps = (noise2(x * 0.12, s * 0.12) - 0.5) * (0.35 + smooth(16, 40, d) * 7);
  return bank + rolls + lumps;
}

export const toWorldY = (rel: number, s: number) => rel - SLOPE * s;

export interface River {
  id: number;
  kind: 'long' | 'cross';
  from: number; // s0 per long, x0 per cross
  to: number;
  sMin: number;
  sMax: number;
  /** Centro del fiume lungo l'asse trasversale, dato il parametro longitudinale. */
  mid(t: number): number;
  /** Semilarghezza; <= 0 dove non c'è lava. */
  half(t: number): number;
}
export interface Ramp { id: number; x: number; s: number; w: number; len: number; h: number }
export interface Geyser { id: number; x: number; s: number; r: number; used: boolean }
export interface Gate { id: number; x: number; s: number; h: number; r: number; done: boolean }
export interface Boulder {
  id: number; x: number; s: number; r: number; moving: boolean; active: boolean;
  v: number; phase: number; drift: number; near: boolean; hit: boolean; roll: number;
}
export interface Hint { s: number; text: string }

/** Distanza con segno dalla riva: positiva dentro la lava. */
export function riverDepth(r: River, x: number, s: number) {
  const t = r.kind === 'long' ? s : x;
  const o = r.kind === 'long' ? x : s;
  const tc = clamp(t, r.from, r.to);
  const w = r.half(tc);
  const lateral = w - Math.abs(o - r.mid(tc));
  return t === tc ? (w <= 0 ? Math.min(lateral, -0.5) : lateral) : Math.min(lateral, -Math.abs(t - tc));
}

export function rampRel(r: Ramp, x: number, s: number) {
  const u = (s - r.s) / r.len;
  if (u < 0 || u > 1) return 0;
  const side = r.w / 2 - Math.abs(x - r.x);
  if (side <= 0) return 0;
  return r.h * Math.pow(u, 1.6) * smooth(0, 1.1, side);
}

type Section = 'slalom' | 'ramp' | 'geysers' | 'river' | 'boulders' | 'twin';

export class Course {
  rivers: River[] = [];
  ramps: Ramp[] = [];
  geysers: Geyser[] = [];
  gates: Gate[] = [];
  boulders: Boulder[] = [];
  hints: Hint[] = [];
  private rng: Rng;
  private cursor = 90;
  private count = 0;
  private last: Section | null = null;
  private nextId = 1;

  constructor(seed: number) {
    this.rng = makeRng(seed);
  }

  /** Genera sezioni finché il tracciato è pronto fino a `s`. */
  ensure(s: number) {
    while (this.cursor < s) this.section();
  }

  /** Rimuove ciò che è alle spalle del giocatore. */
  prune(s: number) {
    const b = s - 45;
    this.rivers = this.rivers.filter((r) => r.sMax > b);
    this.ramps = this.ramps.filter((r) => r.s + r.len > b);
    this.geysers = this.geysers.filter((r) => r.s > b);
    this.gates = this.gates.filter((r) => r.s > b);
    this.boulders = this.boulders.filter((r) => r.s > b);
  }

  ground(x: number, s: number) {
    let g = snowRel(x, s);
    for (const r of this.ramps) if (s >= r.s && s <= r.s + r.len) g += rampRel(r, x, s);
    return g;
  }

  /** Distanza con segno dalla lava più vicina (positiva = nella lava). */
  lava(x: number, s: number) {
    let best = -99;
    for (const r of this.rivers) {
      if (s < r.sMin - 30 || s > r.sMax + 30) continue;
      best = Math.max(best, riverDepth(r, x, s));
    }
    return best;
  }

  private range(a: number, b: number) { return a + (b - a) * this.rng(); }
  private sign() { return this.rng() < 0.5 ? -1 : 1; }

  private gate(off: number, s: number, h = 0) {
    this.gates.push({ id: this.nextId++, x: center(s) + off, s, h, r: h > 0 ? 3.3 : 2.9, done: false });
  }
  private rock(off: number, s: number, r: number) {
    this.boulders.push({
      id: this.nextId++, x: center(s) + off, s, r, moving: false, active: true,
      v: 0, phase: 0, drift: 0, near: false, hit: false, roll: this.rng() * 6,
    });
  }
  private rolling(off: number, s: number, r: number, v: number) {
    this.boulders.push({
      id: this.nextId++, x: center(s) + off, s, r, moving: true, active: false,
      v, phase: this.rng() * 6.28, drift: this.range(5, 11), near: false, hit: false, roll: 0,
    });
  }
  private longRiver(a: number, b: number, off: number, w: number) {
    const ph = this.rng() * 6.28;
    this.rivers.push({
      id: this.nextId++, kind: 'long', from: a, to: b, sMin: a, sMax: b,
      mid: (s) => center(s) + off + 2.4 * Math.sin(s * 0.055 + ph),
      half: (s) => w * smooth(0, 26, s - a) * smooth(0, 18, b - s) * (1 + 0.18 * Math.sin(s * 0.21 + ph)),
    });
  }
  private crossRiver(s: number, w: number, bridge: number, bridgeHalf: number) {
    const c = center(s), ph = this.rng() * 6.28, slant = this.range(-0.12, 0.12);
    const bx = c + bridge;
    this.rivers.push({
      id: this.nextId++, kind: 'cross', from: c - 38, to: c + 38, sMin: s - 12, sMax: s + 12,
      mid: (x) => s + (x - c) * slant + 1.1 * Math.sin(x * 0.23 + ph),
      half: (x) => w * smooth(0, 4.5, Math.abs(x - bx) - bridgeHalf) * (1 + 0.15 * Math.sin(x * 0.5 + ph)),
    });
  }

  private pick(d: number): Section {
    const intro: Section[] = ['slalom', 'ramp', 'geysers', 'river', 'boulders'];
    if (this.count < intro.length) return intro[this.count];
    const pool: Section[] = ['slalom', 'ramp', 'ramp', 'geysers', 'river', 'boulders'];
    if (d > 0.3) pool.push('twin', 'boulders');
    if (d > 0.6) pool.push('twin', 'river');
    let p: Section;
    do p = pool[Math.floor(this.rng() * pool.length)]; while (p === this.last);
    return p;
  }

  private section() {
    const s = this.cursor;
    // Radura libera attorno al traguardo.
    if (s < GOAL + 70 && s + 175 > GOAL) {
      this.cursor = GOAL + 90;
      return;
    }
    const d = clamp(s / 6000, 0, 1);
    const kind = this.pick(d);
    const intro = this.count < 5;
    const side = this.sign();
    let len = 120;

    switch (kind) {
      case 'slalom': {
        if (intro) this.hints.push({ s: s - 70, text: 'A / D per curvare · attraversa le porte di ghiaccio' });
        for (let i = 0; i < 4; i++) {
          const k = i % 2 ? -side : side;
          this.gate(k * this.range(4, 8.5), s + i * 36);
          if (!intro) this.rock(-k * this.range(2, 11), s + i * 36 + this.range(-6, 14), this.range(0.8, 1.4));
        }
        len = 150;
        break;
      }
      case 'ramp': {
        if (intro) this.hints.push({ s: s - 65, text: 'SPAZIO sulla rampa per saltare la lava · in aria A/D ruota, W/S flip' });
        const off = side * this.range(2, 7);
        const ramp: Ramp = { id: this.nextId++, x: center(s + 10) + off, s: s + 10, w: intro ? 12 : 9, len: 10, h: 2.5 };
        this.ramps.push(ramp);
        this.crossRiver(s + 36, 3.2 + d * 2.2, -side * this.range(8, 11), 4.4 - d * 1.5);
        this.gate(off, s + 36, 4.6);
        if (d > 0.35 && this.rng() < 0.6) this.rock(-side * this.range(1, 13), s + 88, 1.2);
        len = 125;
        break;
      }
      case 'geysers': {
        if (intro) this.hints.push({ s: s - 60, text: 'I geyser ti lanciano: prendi gli anelli in volo!' });
        for (let i = 0; i < 3; i++) {
          const gs = s + 8 + i * 48;
          const off = (i % 2 ? -side : side) * this.range(2, 9);
          this.geysers.push({ id: this.nextId++, x: center(gs) + off, s: gs, r: 2.5, used: false });
          this.gate(off, gs + 26, 6.2);
          if (d > 0.25) this.rock(-Math.sign(off) * this.range(3, 11), gs + 12, this.range(1, 1.6));
        }
        len = 170;
        break;
      }
      case 'river': {
        if (intro) this.hints.push({ s: s - 45, text: 'Fiume di lava: scegli un lato. Toccarla è la fine' });
        const off = this.range(-4, 4);
        this.longRiver(s, s + 150, off, 2.6 + d * 1.8);
        for (let i = 0; i < 3; i++) this.gate(off + this.sign() * this.range(7.8, 9.5), s + 40 + i * 36);
        len = 175;
        break;
      }
      case 'boulders': {
        if (intro) this.hints.push({ s: s - 70, text: 'Massi in arrivo! Sfiorali per punti bonus' });
        const n = 4 + Math.round(d * 4);
        for (let i = 0; i < n; i++) {
          this.rolling(this.range(-14, 14), s + 10 + i * (105 / n), this.range(1.1, 1.9 + d * 0.5), this.range(8, 13));
        }
        this.gate(side * 5, s + 70);
        len = 145;
        break;
      }
      case 'twin': {
        this.longRiver(s, s + 140, -9.5, 2 + d);
        this.longRiver(s + 12, s + 150, 9.5, 2 + d);
        this.gate(this.range(-2, 2), s + 45);
        this.rock(this.range(-3.5, 3.5), s + 82, 1.1);
        this.gate(this.range(-2, 2), s + 118);
        len = 180;
        break;
      }
    }
    this.last = kind;
    this.count++;
    this.cursor = s + len + (1 - d) * 25;
  }
}
