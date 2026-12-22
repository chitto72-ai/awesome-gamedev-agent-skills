// Dimostra che ogni livello si finisce: esplora la fisica vera (nemici compresi) e salva i comandi trovati.
// uso: node tools/solve.mjs <indice livello> [secondi]
import { writeFileSync, mkdirSync } from 'node:fs';
import { makeWorld, step, moverAt } from '../src/sim.js';
import { LEVELS, POWERS } from '../src/levels.js';
const li = +process.argv[2] || 0, limit = (+process.argv[3] || 45) * 1000, L = LEVELS[li];
const dyn = ['walls', 'crumbles', 'springs', 'enemies', 'checks', 'embers', 'notes', 'stars'];
const clone = w => {
  const c = { ...w, ev: [], spawn: [...w.spawn], p: { ...w.p } };
  for (const k of dyn) c[k] = w[k].map(o => ({ ...o }));
  c.movers = w.movers.map(o => ({ ...o }));
  if (w.p.ride) c.p.ride = c.movers[w.movers.indexOf(w.p.ride)];
  return c;
};
const acts = [[1, 0, 0], [1, 1, 0], [1, 0, 1], [0, 0, 0], [0, 1, 0], [-1, 0, 0], [-1, 1, 0], [-1, 0, 1], [1, 1, 1]];
const key = w => { const p = w.p; return [Math.round(p.x * 1.4), Math.round(p.y * 1.4), p.jumps, +p.canDash, +p.ground, Math.sign(Math.round(p.vy / 6)), w.movers.length ? Math.floor(w.time) % 5 : 0].join(); };
let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const root = makeWorld(L, POWERS(li)); step(root, { x: 0 });
const nodes = [{ w: root, par: -1, a: null, n: 0 }], seen = new Set([key(root)]), got = new Set(), stars = new Set();
let win = -1, far = 0; const t0 = Date.now();
// caselle di 2 unità lungo x: si sceglie quasi sempre vicino al fronte, a volte ovunque per le note mancanti
const cols = new Map(), put = i => { const c = Math.floor(nodes[i].w.p.x / 2); cols.has(c) || cols.set(c, []); cols.get(c).push(i); };
put(0);
while (Date.now() - t0 < limit) {
  const ks = [...cols.keys()].sort((x, y) => y - x);
  const col = cols.get(win < 0 && rnd() < 0.85 ? ks[Math.min(ks.length - 1, Math.floor(-Math.log(rnd()) * 4))] : ks[Math.floor(rnd() * ks.length)]);
  let best = null, bi = -1;
  for (let k = 0; k < 8; k++) { const i = col[Math.floor(rnd() * col.length)], s = -nodes[i].n + rnd(); if (best === null || s > best) { best = s; bi = i; } }
  const N = nodes[bi]; N.n++;
  const a = acts[Math.floor(rnd() * acts.length)], len = 3 + Math.floor(rnd() * 10);
  const w = clone(N.w); let ok = true;
  for (let i = 0; i < len; i++) { step(w, { x: a[0], jump: !!a[1], dash: !!a[2] }); if (w.p.dead || w.p.hp < 3) { ok = false; break; } }
  if (!ok) continue;
  w.notes.forEach((n, i) => n.got && got.add(i)); w.stars.forEach((n, i) => n.got && stars.add(i));
  far = Math.max(far, w.p.x);
  const kk = key(w);
  if (seen.has(kk) && !w.done) continue;
  seen.add(kk); nodes.push({ w, par: bi, a: [...a, len], n: 0 }); put(nodes.length - 1);
  if (w.done && win < 0) win = nodes.length - 1;
  if (win >= 0 && got.size === root.notes.length && stars.size === root.stars.length) break;
}
const path = []; for (let i = win; i > 0; i = nodes[i].par) path.unshift(nodes[i].a);
const miss = root.notes.map((n, i) => got.has(i) ? null : `${n.x.toFixed(1)},${n.y.toFixed(1)}`).filter(Boolean);
console.log(`${L.id}: ${win >= 0 ? 'FINIBILE' : 'NON FINITO, x max ' + far.toFixed(1)} | tempo bot ${win >= 0 ? nodes[win].w.time.toFixed(1) : '-'}s | note ${got.size}/${root.notes.length} | sogni ${[...stars].sort()} | nodi ${nodes.length}`);
if (miss.length) console.log('  note mai prese:', miss.join('  '));
mkdirSync('/tmp/favilla', { recursive: true });
if (win >= 0) writeFileSync(`/tmp/favilla/route${li}.json`, JSON.stringify(path));
process.exitCode = win >= 0 ? 0 : 1;
