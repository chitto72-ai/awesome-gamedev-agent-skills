// Dimostra che ogni livello si finisce: esplora la fisica vera (nemici compresi) e salva i comandi trovati.
// uso: node tools/solve.mjs <indice livello> [secondi] [x y]   (con x y esplora solo i dintorni, senza salvare)
import { writeFileSync, mkdirSync } from 'node:fs';
import { makeWorld, step, moverAt } from '../src/sim.js';
import { LEVELS, POWERS } from '../src/levels.js';
const li = +process.argv[2] || 0, limit = (+process.argv[3] || 45) * 1000, L = LEVELS[li];
const dyn = ['walls', 'crumbles', 'springs', 'enemies', 'checks', 'embers', 'notes', 'stars', 'blinks', 'cannons', 'vines', 'bells', 'bridges'];
const clone = w => {
  const c = { ...w, ev: [], spawn: [...w.spawn], p: { ...w.p } };
  for (const k of dyn) c[k] = w[k].map(o => ({ ...o }));
  c.movers = w.movers.map(o => ({ ...o }));
  if (w.p.ride) c.p.ride = c.movers[w.movers.indexOf(w.p.ride)];
  if (w.p.can) c.p.can = c.cannons[w.cannons.indexOf(w.p.can)];
  if (w.p.vine) c.p.vine = c.vines[w.vines.indexOf(w.p.vine)];
  return c;
};
const acts = [[1, 0, 0], [1, 1, 0], [1, 0, 1], [0, 0, 0], [0, 1, 0], [-1, 0, 0], [-1, 1, 0], [-1, 0, 1], [1, 1, 1]];
const key = w => { const p = w.p; return [Math.round(p.x * 1.4), Math.round(p.y * 1.4), p.jumps, +p.canDash, +p.ground, Math.sign(Math.round(p.vy / 6)), w.movers.length || w.blinks.length || w.vines.length ? Math.floor(w.time) % 5 : 0, +!!p.can, p.vine ? w.vines.indexOf(p.vine) : -1, w.bridges.reduce((s, b) => s + b.on, 0)].join(); };
let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const from = process.argv[5] ? [+process.argv[4], +process.argv[5]] : null;
const root = makeWorld(L, POWERS(li)); if (from) { [root.p.x, root.p.y] = from; root.spawn = [...from]; const m = root.movers[root.calf]; if (m) m.via.forEach((q, i) => { if (Math.hypot(q[0] - from[0], q[1] - from[1]) < Math.hypot(m.via[Math.round(m.s * 4)][0] - from[0], m.via[Math.round(m.s * 4)][1] - from[1])) m.s = i / 4; }); if (root.front !== null) root.front = from[0] - 18; } step(root, { x: 0 });
const nodes = [{ w: root, par: -1, a: null, n: 0 }], seen = new Set([key(root)]), got = new Set(), stars = new Set();
let win = -1, far = 0; const t0 = Date.now();
// caselle di 2 unità lungo x: si sceglie quasi sempre vicino al fronte, a volte ovunque per le note mancanti
const cols = new Map(), put = i => { const c = Math.floor((L.tall ? nodes[i].w.p.y : nodes[i].w.p.x) / 2); cols.has(c) || cols.set(c, []); cols.get(c).push(i); };
put(0);
while (Date.now() - t0 < limit) {
  const ks = [...cols.keys()].sort((x, y) => y - x);
  const col = cols.get(!from && win < 0 && rnd() < (L.ride ? 0.94 : 0.85) ? ks[Math.min(ks.length - 1, Math.floor(-Math.log(rnd()) * 4))] : ks[Math.floor(rnd() * ks.length)]);
  let best = null, bi = -1;
  for (let k = 0; k < 8; k++) { const i = col[Math.floor(rnd() * col.length)], s = -nodes[i].n + rnd(); if (best === null || s > best) { best = s; bi = i; } }
  const N = nodes[bi]; N.n++;
  const a = L.ride && rnd() < 0.3 ? acts[3] : acts[Math.floor(rnd() * acts.length)], len = 3 + Math.floor(rnd() * 10);
  const w = clone(N.w); let ok = true;
  for (let i = 0; i < len; i++) { step(w, { x: a[0], jump: !!a[1], dash: !!a[2] }); if (w.p.dead || w.p.hp < 3 || (from && Math.hypot(w.p.x - from[0], w.p.y - from[1]) > 34)) { ok = false; break; } }
  if (!ok) continue;
  w.notes.forEach((n, i) => n.got && got.add(i)); w.stars.forEach((n, i) => n.got && stars.add(i));
  far = Math.max(far, L.tall ? w.p.y : w.p.x);
  const kk = key(w);
  if (seen.has(kk) && !w.done) continue;
  seen.add(kk); nodes.push({ w, par: bi, a: [...a, len], n: 0 }); put(nodes.length - 1);
  if (w.done && win < 0) win = nodes.length - 1;
  if (win >= 0 && got.size === root.notes.length && stars.size === root.stars.length) break;
}
if (from) { console.log(`${L.id} da ${from}: note ${[...got].map(i => root.notes[i].x.toFixed(1) + ',' + root.notes[i].y.toFixed(1)).join(' ')} | sogni ${[...stars].sort()}`); process.exit(0); }
const path = []; for (let i = win; i > 0; i = nodes[i].par) path.unshift(nodes[i].a);
const miss = root.notes.map((n, i) => got.has(i) ? null : `${n.x.toFixed(1)},${n.y.toFixed(1)}`).filter(Boolean);
console.log(`${L.id}: ${win >= 0 ? 'FINIBILE' : 'NON FINITO, x max ' + far.toFixed(1)} | tempo bot ${win >= 0 ? nodes[win].w.time.toFixed(1) : '-'}s | note ${got.size}/${root.notes.length} | sogni ${[...stars].sort()} | nodi ${nodes.length}`);
if (miss.length) console.log('  note mai prese:', miss.join('  '));
mkdirSync('/tmp/favilla', { recursive: true });
if (win >= 0) writeFileSync(`/tmp/favilla/route${li}.json`, JSON.stringify(path));
process.exitCode = win >= 0 ? 0 : 1;
