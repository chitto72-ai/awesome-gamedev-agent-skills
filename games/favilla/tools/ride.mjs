// Bot della cavalcata: a ogni decisione prova venti futuri, resta vicino al balenotto e raccoglie quel che può. Salva il percorso.
// uso: node tools/ride.mjs <indice livello>
import { writeFileSync, mkdirSync } from 'node:fs'; import { makeWorld, step } from '../src/sim.js'; import { LEVELS, POWERS } from '../src/levels.js';
const li = +(process.argv[2] || 15), L = LEVELS[li], w = makeWorld(L, POWERS(li)), route = []; let seed = 3, hits = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const clone = w => { const c = { ...w, ev: [], p: { ...w.p } }; for (const k of ['walls', 'crumbles', 'springs', 'enemies', 'checks', 'embers', 'notes', 'stars', 'movers']) c[k] = w[k].map(o => ({ ...o })); if (w.p.ride) c.p.ride = c.movers[w.movers.indexOf(w.p.ride)]; return c; };
const acts = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [1, 1, 0], [-1, 1, 0], [1, 0, 1], [1, 1, 1], [-1, 0, 1]]; step(w, { x: 0 });
while (!w.done && w.time < 150) {
  let best = -1e9, pick = acts[0];
  for (const a of acts) for (const b of [a, acts[0], acts[Math.floor(rnd() * 6)]]) {
    const c = clone(w); for (let i = 0; i < 48 && !c.p.dead; i++) { const q = i < 8 ? a : b; step(c, { x: q[0], jump: !!q[1] && i % 18 !== 17, dash: !!q[2] && i < 4 }); }
    const m = c.movers[c.calf], fine = m.s > (m.via.length - 14) / 4, tx = c.p.x < 16 && !m.go ? 99 : fine ? L.goal[0] : m.x + m.w / 2, ty = m.top;
    const s = (c.p.dead ? -400 : 0) + (c.p.hp - w.p.hp) * 80 + c.notesGot * 5 - Math.abs(c.p.x - tx) * 1.2 - (fine ? 0 : Math.max(0, ty - c.p.y) * 4) - (c.p.ground ? 0 : 1) + rnd() * .1; if (s > best) { best = s; pick = a; }
  }
  for (let i = 0; i < 8 && !w.done; i++) { const u = [pick[0], +(!!pick[1] && i % 18 !== 17), +(!!pick[2] && i < 4), 1], hp = w.p.hp; step(w, { x: u[0], jump: !!u[1], dash: !!u[2] }); if (w.p.hp < hp) hits++; w.ev = []; route.push(u); }
}
console.log(`${L.id}: ${w.done ? 'FINITO' : 'fermo a ' + w.p.x.toFixed(1)} in ${w.time.toFixed(1)}s, note ${w.notesGot}/${w.notes.length}, colpi ${hits}, cadute ${w.deaths}`);
if (w.done) { mkdirSync('/tmp/favilla', { recursive: true }); writeFileSync(`/tmp/favilla/route${li}.json`, JSON.stringify(route)); } process.exitCode = w.done ? 0 : 1;
