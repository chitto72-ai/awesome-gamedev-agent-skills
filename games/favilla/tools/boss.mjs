// Bot del boss: a ogni decisione simula nove futuri e sceglie il migliore. Con "errore" sbaglia apposta, per tarare la difficoltà.
import { writeFileSync, mkdirSync } from 'node:fs'; import { makeWorld, step } from '../src/sim.js'; import { LEVELS, POWERS } from '../src/levels.js';
const clone = w => ({ ...w, ev: [], spawn: w.spawn, p: { ...w.p, ride: null }, boss: { ...w.boss, hand: { ...w.boss.hand }, waves: w.boss.waves.map(o => ({ ...o })), bubbles: w.boss.bubbles.map(o => ({ ...o })), pillows: w.boss.pillows.map(o => ({ ...o })), notes: w.boss.notes.map(o => ({ ...o })), gears: w.boss.gears.map(o => ({ ...o })), rings: w.boss.rings.map(o => ({ ...o })), cols: w.boss.cols.map(o => ({ ...o })), lances: w.boss.lances.map(o => ({ ...o })), tr: w.boss.tr.slice(), echi: w.boss.echi.map(o => ({ ...o })), beam: w.boss.beam && { ...w.boss.beam } } });
const acts = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [1, 1, 0], [-1, 1, 0], [0, 1, 0], [1, 0, 1], [-1, 0, 1], [1, 1, 1], [-1, 1, 1]];
export function fight(li, err, seed0 = 3) {
  let seed = seed0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, w = makeWorld(LEVELS[li], POWERS(li)), route = []; let hits = 0;
  step(w, { x: 0 });
  while (!w.done && w.time < 400) {
    let best = -1e9, pick = acts[0];
    if (rnd() < err) pick = acts[Math.floor(rnd() * acts.length)];
    else for (const a of acts) for (const b of [a, acts[Math.floor(rnd() * 6)]]) { // un'azione ora, un'altra dopo
      const c = clone(w), g0 = w.boss.notes.filter(n => n.got).length; for (let i = 0; i < 44; i++) { const q = i < 7 ? a : b; step(c, { x: q[0], jump: !!q[1] && (i % 16 !== 15), dash: !!q[2] && i < 4 }); if (c.p.dead) break; }
      const left = c.boss.notes.filter(n => !n.got), near = left.length ? Math.min(...left.map(n => Math.hypot(n.x - c.p.x, n.y - c.p.y - .5))) : Math.abs(c.p.x) * .3;
      const s = -(w.p.hp - c.p.hp) * 60 - (c.p.dead ? 200 : 0) + (c.boss.phase - w.boss.phase) * 100 + (c.boss.notes.filter(n => n.got).length - g0) * 12 - near + rnd() * .1; if (s > best) { best = s; pick = a; }
    }
    for (let i = 0; i < 7 && !w.done; i++) { const u = { x: pick[0], jump: !!pick[1], dash: !!pick[2] && i < 4 }, hp = w.p.hp; step(w, u); if (w.p.hp < hp) hits++; w.ev = []; route.push([u.x, +u.jump, +u.dash, 1]); }
  }
  return { w, route, hits };
}
if (process.argv[1].endsWith('boss.mjs')) { const li = +(process.argv[2] || 3), err = +(process.argv[3] || 0), { w, route, hits } = fight(li, err); console.log(`boss ${li}, errore ${err}: ${w.done ? 'ADDORMENTATO' : 'fase ' + w.boss.phase} in ${w.time.toFixed(0)}s, colpi subiti ${hits}, cadute ${w.deaths}`); if (!err && w.done) { mkdirSync('/tmp/favilla', { recursive: true }); writeFileSync(`/tmp/favilla/route${li}.json`, JSON.stringify(route)); } process.exitCode = w.done ? 0 : 1; }
