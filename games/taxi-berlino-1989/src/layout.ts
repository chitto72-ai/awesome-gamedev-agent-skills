// Geometria logica della città: strade, isolati, muro, grafo dei percorsi.
// x cresce verso est, z verso sud. Il muro corre nord-sud nella colonna centrale.

export const S = 44; // passo della griglia
export const HALF = 7; // mezza carreggiata
export const NX = 8;
export const NZ = 7;
export const WALL_COL = 3; // colonna di isolati occupata dalla striscia della morte
export const WALL_X = 9; // i due muri corrono a x = -9 e x = +9
export const CHECK_ROWS = [1, 3, 5];
export const GATE = { x: 0, z: -22 };

export const roadX = (i: number) => (i - 3.5) * S;
export const roadZ = (j: number) => (j - 3) * S;
export const MAX_X = roadX(NX - 1);
export const MAX_Z = roadZ(NZ - 1);

export interface V2 { x: number; z: number }
export interface Box { x0: number; x1: number; z0: number; z1: number; wall?: boolean }
export interface Puddle { x: number; z: number; rx: number; rz: number }

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const pick = <T>(a: readonly T[], r: () => number = Math.random): T => a[Math.floor(r() * a.length)];
export const angDiff = (a: number, b: number) => {
  const d = (a - b) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};

// ---- grafo -----------------------------------------------------------------
export const nodeId = (i: number, j: number) => j * NX + i;
export const nodePos = (n: number): V2 => ({ x: roadX(n % NX), z: roadZ(Math.floor(n / NX)) });

export class RoadGraph {
  wallOpen = false;

  linked(a: number, b: number): boolean {
    const ai = a % NX, aj = (a / NX) | 0, bi = b % NX, bj = (b / NX) | 0;
    if (Math.abs(ai - bi) + Math.abs(aj - bj) !== 1) return false;
    const crossesWall = aj === bj && Math.min(ai, bi) === WALL_COL;
    return !crossesWall || this.wallOpen || CHECK_ROWS.includes(aj);
  }

  neighbours(n: number): number[] {
    const i = n % NX, j = (n / NX) | 0, out: number[] = [];
    if (i > 0) out.push(n - 1);
    if (i < NX - 1) out.push(n + 1);
    if (j > 0) out.push(n - NX);
    if (j < NZ - 1) out.push(n + NX);
    return out.filter((m) => this.linked(n, m));
  }

  /** Il tratto di strada più vicino al punto, coi due incroci raggiungibili e la distanza da ciascuno. */
  locate(p: V2): { ends: { n: number; d: number }[]; key: string } {
    const i = clamp(Math.round(p.x / S + 3.5), 0, NX - 1);
    const j = clamp(Math.round(p.z / S + 3), 0, NZ - 1);
    const dv = Math.abs(p.x - roadX(i)), dh = Math.abs(p.z - roadZ(j));
    let a: number, b: number;
    if (dv < dh) {
      const j0 = clamp(Math.floor(p.z / S + 3), 0, NZ - 2);
      a = nodeId(i, j0); b = nodeId(i, j0 + 1);
    } else {
      const i0 = clamp(Math.floor(p.x / S + 3.5), 0, NX - 2);
      a = nodeId(i0, j); b = nodeId(i0 + 1, j);
    }
    const dist = (n: number) => { const q = nodePos(n); return Math.abs(p.x - q.x) + Math.abs(p.z - q.z); };
    let ends = [{ n: a, d: dist(a) }, { n: b, d: dist(b) }];
    if (!this.linked(a, b)) ends = [p.x < 0 ? ends[0] : ends[1]];
    return { ends, key: `${a}-${b}` };
  }
}

/** Percorso più breve verso una destinazione fissa, interrogabile da qualunque punto. */
export class Route {
  private dist = new Array<number>(NX * NZ).fill(Infinity);
  private next = new Array<number>(NX * NZ).fill(-1);
  private key: string;

  constructor(private graph: RoadGraph, readonly target: V2) {
    const loc = graph.locate(target);
    this.key = loc.key;
    for (const e of loc.ends) this.dist[e.n] = e.d;
    const done = new Set<number>();
    for (;;) {
      let best = -1;
      for (let n = 0; n < this.dist.length; n++)
        if (!done.has(n) && this.dist[n] < Infinity && (best < 0 || this.dist[n] < this.dist[best])) best = n;
      if (best < 0) break;
      done.add(best);
      for (const m of graph.neighbours(best))
        if (this.dist[best] + S < this.dist[m]) { this.dist[m] = this.dist[best] + S; this.next[m] = best; }
    }
  }

  /** Punti da percorrere, dal primo incrocio alla destinazione, e lunghezza totale. */
  from(p: V2): { points: V2[]; length: number } {
    const loc = this.graph.locate(p);
    if (loc.key === this.key)
      return { points: [this.target], length: Math.abs(p.x - this.target.x) + Math.abs(p.z - this.target.z) };
    let best = loc.ends[0];
    for (const e of loc.ends) if (e.d + this.dist[e.n] < best.d + this.dist[best.n]) best = e;
    const points: V2[] = [];
    let n = best.n;
    if (best.d < 8) n = this.next[n]; // siamo già all'incrocio: punta al tratto dopo
    while (n >= 0) { points.push(nodePos(n)); n = this.next[n]; }
    points.push(this.target);
    return { points, length: best.d + this.dist[best.n] };
  }
}

// ---- fermate -----------------------------------------------------------------
export interface Stop { x: number; z: number; curb: V2; east: boolean; name: string }

const WEST = ['Bahnhof Zoo', 'Ku’damm', 'Kreuzberg', 'Paris Bar', 'SO36', 'Tempelhof', 'Schöneberg', 'KaDeWe', 'Hansaviertel',
  'Wedding', 'Neukölln', 'Dschungel Disko', 'Philharmonie', 'Tiergarten', 'Moabit', 'Winterfeldtplatz', 'Kottbusser Tor', 'Savignyplatz'];
const EAST = ['Alexanderplatz', 'Karl-Marx-Allee', 'Prenzlauer Berg', 'Kino International', 'Palast der Republik', 'Pankow',
  'Café Moskau', 'Ostbahnhof', 'Friedrichshain', 'Lichtenberg', 'Volksbühne', 'Museumsinsel', 'Treptow', 'Köpenick', 'Marzahn',
  'Schönhauser Allee', 'Weißensee', 'Gethsemanekirche'];

export function makeStops(r: () => number): Stop[] {
  const out: Stop[] = [];
  const add = (x: number, z: number, nx: number, nz: number) =>
    out.push({ x: x + nx * 4.4, z: z + nz * 4.4, curb: { x: x + nx * 8.6, z: z + nz * 8.6 }, east: x > 0, name: '' });
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ - 1; j++) {
      const side = i === WALL_COL ? -1 : i === WALL_COL + 1 ? 1 : r() < 0.5 ? -1 : 1;
      add(roadX(i), roadZ(j) + S / 2, side, 0);
    }
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX - 1; i++) if (i !== WALL_COL) add(roadX(i) + S / 2, roadZ(j), 0, r() < 0.5 ? -1 : 1);
  let w = 0, e = 0;
  const w0 = Math.floor(r() * WEST.length), e0 = Math.floor(r() * EAST.length);
  // passo coprimo con 18 per sparpagliare i nomi: due fermate vicine non si chiamano mai uguale
  for (const s of out) s.name = s.east ? EAST[(e0 + 7 * e++) % EAST.length] : WEST[(w0 + 7 * w++) % WEST.length];
  return out;
}

/** Al massimo una pozzanghera per tratto, sempre su un solo lato: si può sempre schivare. */
export function makePuddles(r: () => number): Puddle[] {
  const out: Puddle[] = [];
  const along = () => (r() < 0.5 ? 0.17 + r() * 0.16 : 0.67 + r() * 0.16) * S;
  const off = () => (r() < 0.5 ? -1 : 1) * (2.6 + r() * 1.2);
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ - 1; j++)
      if (r() < 0.8) out.push({ x: roadX(i) + off(), z: roadZ(j) + along(), rx: 2.1 + r() * 0.8, rz: 2.6 + r() * 2 });
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX - 1; i++)
      if (i !== WALL_COL && r() < 0.8) out.push({ x: roadX(i) + along(), z: roadZ(j) + off(), rx: 2.6 + r() * 2, rz: 2.1 + r() * 0.8 });
  return out;
}
