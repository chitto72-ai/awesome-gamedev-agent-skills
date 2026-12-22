// Simulazione pura del gioco: niente three.js, niente DOM. Passo fisso a 60 Hz.
// La usano sia il gioco sia il bot in tools/solve.mjs.
export const DT = 1 / 60;
const JUMP_H = 3.3, APEX = 0.36;
export const P = {
  run: 8.6, accG: 95, accA: 62, decG: 80, decA: 26,
  gUp: 2 * JUMP_H / APEX ** 2, v0: 2 * JUMP_H / APEX, v1: 16.2,
  fallMul: 1.65, maxFall: 21, glideFall: 2.6, cut: 0.45,
  coyote: 7, buffer: 8, dashT: 10, dashV: 24, dashCd: 14,
  hw: 0.32, h: 0.95, bounce: 15, bounceHold: 19.5, inv: 80,
};
const NEVER = -1e9;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const moverAt = (m, t) => {
  const k = 0.5 - 0.5 * Math.cos((t / m.period + m.phase) * Math.PI * 2);
  return [m.x0 + m.dx * k, m.y0 + m.dy * k];
};

export function expandNotes(specs) {
  const out = [];
  for (const [kind, ...a] of specs) {
    if (kind === 'line') { const [x, y, n, dx = 1.2, dy = 0] = a; for (let i = 0; i < n; i++) out.push([x + i * dx, y + i * dy]); }
    if (kind === 'arc') { const [x0, y, x1, peak, n] = a; for (let i = 0; i < n; i++) { const k = i / (n - 1); out.push([x0 + (x1 - x0) * k, y + peak * 4 * k * (1 - k)]); } }
    if (kind === 'ring') { const [x, y, r, n] = a; for (let i = 0; i < n; i++) out.push([x + r * Math.cos(i / n * 6.283), y + r * Math.sin(i / n * 6.283)]); }
  }
  return out;
}

export function makeWorld(L, powers) {
  const box = (x, w, top, h) => ({ x, r: x + w, top, bot: top - h, w });
  const w = {
    L, powers, tick: 0, ev: [], time: 0, done: false, notesGot: 0, deaths: 0, chain: 0, chainT: 0, best: 0, kills: 0,
    solids: [...(L.g || []).map(([x, wd, t]) => box(x, wd, t, 40)), ...(L.f || []).map(([x, wd, t, h = 1.1]) => box(x, wd, t, h))],
    walls: (L.w || []).map(([x, y, h]) => ({ ...box(x, 1.2, y + h, h), alive: true })),
    ones: (L.o || []).map(([x, wd, t]) => box(x, wd, t, 0.3)),
    movers: (L.m || []).map(([x, wd, y, dx, dy, period, phase = 0]) => ({ x0: x, y0: y, w: wd, dx, dy, period, phase, x, top: y, px: x, py: y })),
    crumbles: (L.c || []).map(([x, wd, t]) => ({ ...box(x, wd, t, 0.4), t: 0, gone: 0 })),
    springs: (L.s || []).map(([x, y, v = 27]) => ({ x, y, v, t: 0 })),
    enemies: (L.e || []).map(([type, x, y, range = 2, sp]) => ({ type, x0: x, y0: y, x, y, range, sp: sp || (type === 'riccio' ? 2.1 : 1.5), dir: -1, alive: true, ph: x * 0.7 })),
    thorns: (L.t || []).map(([x, wd, y]) => ({ x, r: x + wd, y })),
    checks: (L.k || []).map(([x, y]) => ({ x, y, on: false })),
    winds: (L.v || []).map(([x, wd, y, h, p = 1]) => ({ x, r: x + wd, y, top: y + h, p })),
    embers: (L.d || []).map(([x, y]) => ({ x, y, t: 0 })),
    notes: expandNotes(L.n || []).map(([x, y]) => ({ x, y, got: false })),
    stars: (L.star || []).map(([x, y]) => ({ x, y, got: false })),
    goal: L.goal ? { x: L.goal[0], y: L.goal[1] } : null, boss: null,
    p: null, spawn: [...L.start],
  };
  w.p = newPlayer(w.spawn);
  if (L.boss) w.boss = newBoss();
  return w;
}
function newPlayer([x, y]) {
  return { x, y, vx: 0, vy: 0, face: 1, ground: true, lastG: 0, lastP: NEVER, jumps: 1, dash: 0, dashCd: 0, canDash: true, glide: false,
    hp: 3, inv: 0, dead: 0, ride: null, held: false, dashHeld: false, wind: false, jumping: false };
}

const over = (p, b, bot = b.bot, top = b.top) => p.x + P.hw > b.x && p.x - P.hw < b.r && p.y < top && p.y + P.h > bot;

function hurt(w, fromX, fatal) {
  const p = w.p;
  if (p.dead || (!fatal && p.inv > 0)) return;
  p.hp--; w.chain = 0;
  w.ev.push({ t: 'hurt', x: p.x, y: p.y + 0.5 });
  if (fatal || p.hp <= 0) { p.dead = 50; w.deaths++; w.ev.push({ t: 'die', x: p.x, y: p.y + 0.5 }); return; }
  p.inv = P.inv; p.vx = (p.x < fromX ? -1 : 1) * 9; p.vy = 9; p.dash = 0;
}
function bump(w, n = 1) { w.chain += n; w.chainT = 170; if (w.chain > w.best) w.best = w.chain; }
function rebound(w, held) { const p = w.p; p.vy = held ? P.bounceHold : P.bounce; p.jumping = false; p.jumps = 1; p.canDash = true; p.dash = 0; }
function kill(w, e, held, stomp) {
  e.alive = false; w.kills++; bump(w, 3); w.ev.push({ t: 'kill', x: e.x, y: e.y + 0.4, type: e.type });
  if (stomp) rebound(w, held); else { w.p.canDash = true; w.p.jumps = 1; }
}

// inp: { x: -1..1, jump: bool, dash: bool }
export function step(w, inp) {
  w.tick++; w.time += DT;
  const p = w.p, t = w.time;
  for (const m of w.movers) { m.px = m.x; m.py = m.top; [m.x, m.top] = moverAt(m, t); }
  for (const c of w.crumbles) {
    if (c.gone > 0) { if (--c.gone === 0) c.t = 0; } else if (c.t > 0 && ++c.t > 32) { c.gone = 170; c.t = 0; w.ev.push({ t: 'crumble', x: c.x + c.w / 2, y: c.top }); }
  }
  for (const s of w.springs) if (s.t > 0) s.t--;
  for (const e of w.embers) if (e.t > 0) e.t--;
  for (const e of w.enemies) if (e.alive) {
    if (e.type === 'falena') { e.x = e.x0 + Math.sin(t * 1.1 + e.ph) * e.range; e.y = e.y0 + Math.sin(t * 2.3 + e.ph) * 0.5; e.dir = Math.cos(t * 1.1 + e.ph) > 0 ? 1 : -1; }
    else { e.x += e.dir * e.sp * DT; if (e.x < e.x0 - e.range) e.dir = 1; if (e.x > e.x0 + e.range) e.dir = -1; }
  }
  if (w.chainT > 0 && --w.chainT === 0) w.chain = 0;
  if (w.boss) stepBoss(w);

  if (p.dead > 0) {
    if (--p.dead === 0) { const f = p.face; w.p = newPlayer(w.spawn); w.p.face = f; w.p.inv = 60; w.ev.push({ t: 'respawn', x: w.p.x, y: w.p.y }); if (w.boss) bossRetry(w); }
    return;
  }
  if (w.done) inp = { x: 0, jump: false, dash: false };
  if (p.inv > 0) p.inv--;

  // --- ingressi
  const jp = inp.jump && !p.held, jr = !inp.jump && p.held; p.held = inp.jump;
  const dp = inp.dash && !p.dashHeld; p.dashHeld = inp.dash;
  if (jp) p.lastP = w.tick;
  if (Math.abs(inp.x) > 0.2) p.face = inp.x > 0 ? 1 : -1;
  if (p.dashCd > 0) p.dashCd--;
  if (p.ride) { p.x += p.ride.x - p.ride.px; p.y = p.ride.top; }

  // --- scatto
  if (dp && w.powers.dash && p.canDash && !p.dashCd) {
    p.dash = P.dashT; p.canDash = p.ground; p.dashCd = P.dashCd + P.dashT; p.vy = 0; p.jumping = false;
    w.ev.push({ t: 'dash', x: p.x, y: p.y + 0.5, d: p.face });
  }
  if (p.dash > 0) {
    p.dash--; p.vx = p.face * P.dashV; p.vy = 0;
    if (p.dash === 0) p.vx = p.face * P.run;
  } else {
    const target = inp.x * P.run, turning = Math.sign(target) !== Math.sign(p.vx) || Math.abs(target) < Math.abs(p.vx);
    const a = (p.ground ? (turning ? P.decG : P.accG) : (inp.x ? P.accA : P.decA)) * DT;
    p.vx += clamp(target - p.vx, -a, a);
  }
  // --- salto: coyote + buffer, doppio salto, taglio
  if (w.tick - p.lastP <= P.buffer && w.tick - p.lastG <= P.coyote) {
    p.vy = P.v0; p.lastP = p.lastG = NEVER; p.ground = false; p.ride = null; p.jumping = true; p.dash = 0;
    if (!inp.jump) p.vy *= P.cut;
    w.ev.push({ t: 'jump', x: p.x, y: p.y });
  } else if (jp && p.jumps > 0 && w.tick - p.lastG > P.coyote) {
    p.vy = P.v1; p.jumps--; p.lastP = NEVER; p.jumping = true; p.dash = 0;
    w.ev.push({ t: 'jump2', x: p.x, y: p.y });
  } else if (jr && p.vy > 0 && p.jumping) { p.vy *= P.cut; p.jumping = false; }

  // --- gravità, planata, vento
  p.wind = false; p.glide = false;
  if (!p.dash) {
    let g = p.vy > 0 ? P.gUp : P.gUp * P.fallMul;
    if (inp.jump && Math.abs(p.vy) < 3) g *= 0.55;
    p.vy -= g * DT;
    let cap = P.maxFall;
    if (w.powers.glide && inp.jump && p.vy < 0 && !p.ground) { p.glide = true; cap = P.glideFall; }
    if (p.vy < -cap) p.vy = Math.min(-cap, p.vy + (p.glide ? 130 : 0) * DT);
    for (const v of w.winds) if (p.x > v.x && p.x < v.r && p.y > v.y - 0.5 && p.y < v.top) {
      p.wind = true;
      if (p.glide || (w.powers.glide && inp.jump)) { p.vy = Math.min(p.vy + (P.gUp + 60) * DT, 11 * v.p); p.glide = true; }
    }
  }
  if (w.boss && w.boss.push) p.vx += w.boss.push * DT * (p.ground ? 1 : 0.6);

  // --- moto orizzontale
  const solids = w.solids;
  p.x += p.vx * DT;
  for (const b of solids) if (over(p, b)) hitX(p, b);
  for (const b of w.walls) if (b.alive && over(p, b)) {
    if (p.dash > 0) { b.alive = false; bump(w, 2); p.canDash = true; w.ev.push({ t: 'smash', x: b.x + 0.6, y: (b.top + b.bot) / 2, h: b.top - b.bot }); } else hitX(p, b);
  }
  if (w.L.min !== undefined) p.x = clamp(p.x, w.L.min, w.L.max);

  // --- moto verticale
  const py = p.y, was = p.ground, vy0 = p.vy; p.y += p.vy * DT; p.ground = false; p.ride = null;
  const land = (top, o) => { p.y = top; p.vy = 0; p.ground = true; if (o && o.px !== undefined) p.ride = o; if (o && o.t === 0 && o.gone === 0) { o.t = 1; w.ev.push({ t: 'crack', x: o.x + o.w / 2, y: o.top }); } };
  for (const b of solids.concat(w.walls)) if (b.alive !== false && over(p, b)) {
    if (p.vy <= 0 && py >= b.top - 0.35) land(b.top);
    else if (p.vy > 0) { // correzione dell'angolo: scivola oltre lo spigolo se manca poco
      const l = p.x + P.hw - b.x, r = b.r - (p.x - P.hw);
      if (l < 0.35) p.x = b.x - P.hw - 0.001; else if (r < 0.35) p.x = b.r + P.hw + 0.001; else { p.y = b.bot - P.h; p.vy = 0; }
    }
  }
  if (p.vy <= 0 && !p.dash) {
    const on = (b, prevTop) => p.x + P.hw > b.x && p.x - P.hw < (b.r ?? b.x + b.w) && py >= prevTop - 0.12 && p.y <= b.top;
    for (const b of w.ones) if (on(b, b.top)) land(b.top);
    for (const c of w.crumbles) if (!c.gone && on(c, c.top)) land(c.top, c);
    for (const m of w.movers) if (on(m, Math.max(m.py, m.top))) land(m.top, m);
  } else if (p.dash) for (const m of [...w.ones, ...w.movers, ...w.crumbles]) if (!m.gone && Math.abs(p.y - m.top) < 0.05 && p.x + P.hw > m.x && p.x - P.hw < (m.r ?? m.x + m.w)) land(m.top, m);
  if (p.ground) { p.lastG = w.tick; p.jumps = 1; p.canDash = true; if (!was) w.ev.push({ t: 'land', x: p.x, y: p.y, v: -vy0 }); }

  // --- interazioni
  const cx = p.x, cy = p.y + 0.5, near = (o, r) => (o.x - cx) ** 2 + (o.y - cy) ** 2 < r * r;
  for (const s of w.springs) if (p.vy <= 0.1 && Math.abs(p.x - s.x) < 0.95 && p.y < s.y + 0.85 && p.y > s.y - 0.2) {
    p.vy = s.v; p.y = s.y + 0.85; p.ground = false; p.lastG = NEVER; p.jumps = 1; p.canDash = true; p.jumping = false; p.dash = 0; s.t = 24; w.ev.push({ t: 'spring', x: s.x, y: s.y + 0.8 });
  }
  for (const e of w.embers) if (!e.t && near(e, 0.95) && (!p.canDash || p.jumps < 1)) { e.t = 150; p.canDash = true; p.dashCd = 0; p.jumps = 1; bump(w); w.ev.push({ t: 'ember', x: e.x, y: e.y }); }
  for (const n of w.notes) if (!n.got && near(n, 0.95)) { n.got = true; w.notesGot++; bump(w); w.ev.push({ t: 'note', x: n.x, y: n.y }); }
  w.stars.forEach((s, i) => { if (!s.got && near(s, 1)) { s.got = true; bump(w, 5); w.ev.push({ t: 'star', x: s.x, y: s.y, i }); } });
  for (const k of w.checks) if (!k.on && Math.abs(k.x - p.x) < 0.9 && Math.abs(k.y - p.y) < 2.5) { k.on = true; w.spawn = [k.x, k.y]; if (p.hp < 3) p.hp++; w.ev.push({ t: 'check', x: k.x, y: k.y }); }
  for (const h of w.thorns) if (p.x + 0.2 > h.x && p.x - 0.2 < h.r && p.y < h.y + 0.55 && p.y > h.y - 0.6) hurt(w, p.x + p.vx, false);
  for (const e of w.enemies) if (e.alive && Math.abs(e.x - p.x) < 0.78 && p.y < e.y + 0.95 && p.y + P.h > e.y) {
    if (p.dash > 0 || p.dashCd > P.dashCd - 3) kill(w, e, inp.jump, false);
    else if (e.type !== 'riccio' && p.vy < 0 && p.y > e.y + 0.3) kill(w, e, inp.jump, true);
    else hurt(w, e.x, false);
  }
  if (w.goal && !w.done && Math.abs(w.goal.x - p.x) < 1.2 && Math.abs(w.goal.y - p.y) < 2) { w.done = true; w.ev.push({ t: 'goal', x: w.goal.x, y: w.goal.y }); }
  if (p.y < w.L.kill) hurt(w, p.x, true);
}
function hitX(p, b) {
  if (p.x < (b.x + b.r) / 2) p.x = b.x - P.hw - 1e-4; else p.x = b.r + P.hw + 1e-4;
  p.vx = 0; if (p.dash) p.dash = 1;
}

// ---------------------------------------------------------------- Re Sbadiglio
// Non si colpisce mai: si schivano i suoi capricci e si canta. Tre strofe e dorme.
const VERSES = [
  [[-9, 1], [-5.5, 1], [-7.5, 4.4], [7.5, 4.4], [5.5, 1], [9, 1]],
  [[-9.5, 4.4], [-6, 7], [0, 6.9], [6, 7], [9.5, 4.4], [0, 1], [3, 9]],
  [[-10, 1], [-7.5, 5.5], [-3, 8.4], [0, 1], [3, 8.4], [7.5, 5.5], [10, 1], [0, 9.6]],
];
const PLAN = [['slam', 'bubbles', 'slam'], ['pillows', 'slam', 'yawn', 'slam'], ['yawn', 'pillows', 'slam', 'bubbles', 'slam']];
function newBoss() { return { phase: 0, state: 'intro', t: 0, i: 0, hand: { x: 0, y: 11, side: 1, hit: false }, waves: [], bubbles: [], pillows: [], notes: [], push: 0, sleep: 0, asleep: false, count: 0, seed: 7 }; }
function bossRetry(w) { const b = w.boss; if (b.asleep) return; Object.assign(b, { state: 'intro', t: 40, i: 0, waves: [], bubbles: [], pillows: [], notes: [], push: 0, count: 0 }); }
function rnd(b) { b.seed = (b.seed * 16807) % 2147483647; return b.seed / 2147483647; }
function stepBoss(w) {
  const b = w.boss, p = w.p, k = b.phase;
  b.t++;
  const go = s => { b.state = s; b.t = 0; b.count = 0; b.push = 0; w.ev.push({ t: 'boss', s }); };
  const next = () => { if (b.i >= PLAN[k].length) { b.i = 0; spawnVerse(); go('verse'); } else go(PLAN[k][b.i++]); };
  const spawnVerse = () => { b.notes = VERSES[k].map(([x, y]) => ({ x, y, got: false })); };
  const H = b.hand;
  if (b.asleep) { b.sleep = Math.min(1, b.sleep + 0.006); if (b.t === 260 && !w.done) { w.done = true; w.ev.push({ t: 'win' }); } return; }
  const rest = () => { H.y += (9 - H.y) * 0.06; };
  if (b.state === 'intro') { rest(); if (b.t > 150) next(); }
  else if (b.state === 'slam') {
    const aim = 62 - k * 10, fall = aim + 20, times = 2 + k;
    const c = b.t;
    if (c < aim) { H.x += clamp(p.x - H.x, -0.32, 0.32); H.y += (7.5 - H.y) * 0.12; H.hit = false; }
    else if (c < fall) H.y += 0.05;
    else if (c < fall + 9) { H.y = Math.max(0, H.y - 1.05); if (Math.abs(p.x - H.x) < 1.75 && p.y < H.y + 2 && p.y + 0.9 > H.y) hurt(w, H.x); }
    else if (!H.hit) { H.hit = true; H.y = 0; b.waves.push({ x: H.x, d: 1, l: 0 }, { x: H.x, d: -1, l: 0 }); w.ev.push({ t: 'slam', x: H.x, y: 0 }); }
    else if (c > fall + 34) { b.count++; if (b.count >= times) next(); else { b.t = 0; H.side *= -1; } }
  } else if (b.state === 'bubbles') {
    rest();
    if (b.t % (30 - k * 5) === 5 && b.t < 150) { b.bubbles.push({ x: (rnd(b) - 0.5) * 6, y: 6.5, l: 0, ph: rnd(b) * 6 }); w.ev.push({ t: 'bubble', x: 0, y: 6 }); }
    if (b.t > 260) next();
  } else if (b.state === 'pillows') {
    rest();
    if (b.t % (26 - k * 5) === 5 && b.t < 200) b.pillows.push({ x: clamp(rnd(b) < 0.5 ? p.x + (rnd(b) - 0.5) * 3 : (rnd(b) - 0.5) * 23, -11.5, 11.5), y: 15, l: 0, rot: rnd(b) * 6 });
    if (b.t > 280) next();
  } else if (b.state === 'yawn') {
    rest();
    const d = b.i % 2 ? 1 : -1;
    b.push = b.t > 45 && b.t < 210 ? d * 38 : 0;
    if (b.t > 50 && b.t % 34 === 0 && b.t < 200) b.waves.push({ x: -13.5 * d, d, l: 0 });
    if (b.t > 230) next();
  } else if (b.state === 'verse') {
    rest();
    if (b.t % (150 - k * 30) === 60) b.bubbles.push({ x: (rnd(b) - 0.5) * 8, y: 6.5, l: 0, ph: rnd(b) * 6 });
    for (const n of b.notes) if (!n.got && (n.x - p.x) ** 2 + (n.y - p.y - 0.5) ** 2 < 1.1) { n.got = true; bump(w, 2); w.ev.push({ t: 'note', x: n.x, y: n.y, gold: true }); }
    if (b.notes.every(n => n.got)) {
      b.notes = []; b.bubbles = []; b.waves = []; b.phase++; b.i = 0; w.ev.push({ t: 'verse', n: b.phase }); if (p.hp < 3) p.hp++;
      if (b.phase >= 3) { b.asleep = true; b.t = 0; b.push = 0; w.ev.push({ t: 'asleep' }); return; }
      go('intro');
    } else if (b.t > 900) { b.notes = []; next(); }
  }
  for (const v of b.waves) { v.x += v.d * (8.2 + k * 0.8) * DT; v.l++; if (Math.abs(p.x - v.x) < 0.55 && p.y < 0.75) hurt(w, v.x); }
  b.waves = b.waves.filter(v => Math.abs(v.x) < 14 && v.l < 200);
  for (const u of b.bubbles) {
    u.l++; const dx = p.x - u.x, dy = p.y + 0.5 - u.y, d = Math.hypot(dx, dy) + 0.01, s = 2.5 + k * 0.4;
    u.x += (dx / d * s + Math.sin(w.time * 3 + u.ph) * 1.2) * DT; u.y += (dy / d * s + Math.cos(w.time * 2.4 + u.ph)) * DT;
    if (d < 0.95) {
      if (p.dash > 0 || (p.vy < 0 && p.y > u.y)) { u.l = 999; bump(w); w.ev.push({ t: 'pop', x: u.x, y: u.y }); if (!p.dash) rebound(w, p.held); else p.canDash = true; } else { hurt(w, u.x); u.l = 999; w.ev.push({ t: 'pop', x: u.x, y: u.y }); }
    }
  }
  b.bubbles = b.bubbles.filter(u => u.l < 420);
  for (const q of b.pillows) { q.l++; if (q.l > 42) { q.y -= 15 * DT; q.rot += 0.05; } if (Math.abs(p.x - q.x) < 0.95 && Math.abs(p.y + 0.5 - q.y) < 0.95) { hurt(w, q.x); q.y = -9; } if (q.y < 0.3 && q.y > -8) { q.y = -9; w.ev.push({ t: 'puff', x: q.x, y: 0.2 }); } }
  b.pillows = b.pillows.filter(q => q.y > -8);
}
