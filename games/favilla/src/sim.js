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
  if (m.via) return viaAt(m, m.s);
  if (m.R) { const a = (t / m.period + m.phase) * Math.PI * 2; return [m.cx + Math.cos(a) * m.R - m.w / 2, m.cy + Math.sin(a) * m.R]; }
  const k = 0.5 - 0.5 * Math.cos((t / m.period + m.phase) * Math.PI * 2);
  return [m.x0 + m.dx * k, m.y0 + m.dy * k];
};

// percorso morbido (Catmull-Rom) campionato a passo costante: lo segue il balenotto
const viaDi = pts => {
  const out = [], raw = []; let len = 0;
  for (let i = 0; i < pts.length - 1; i++) { const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]; for (let k = 0; k < 40; k++) { const t = k / 40; raw.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } }
  raw.push(pts[pts.length - 1]); out.push(raw[0]);
  for (let i = 1; i < raw.length; i++) { const a = raw[i - 1], b = raw[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let k = Math.ceil(len / VIA) * VIA; if (k === len) k += VIA; for (; k <= len + l; k += VIA) { const f = (k - len) / l; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } len += l; }
  return out;
};
const VIA = 0.25;
const viaAt = (m, s) => { const q = clamp(s / VIA, 0, m.via.length - 1.001), i = Math.floor(q), f = q - i, a = m.via[i], b = m.via[i + 1]; return [a[0] + (b[0] - a[0]) * f - m.w / 2, a[1] + (b[1] - a[1]) * f]; };
// liana: un pendolo che non perde mai il tempo. Ritorna la punta e la sua velocità
export const vineAt = (v, t) => { const o = Math.PI * 2 / v.period, f = o * t + v.phase * Math.PI * 2, q = v.amp * Math.sin(f), dq = v.amp * o * Math.cos(f); return [v.x + v.len * Math.sin(q), v.y - v.len * Math.cos(q), v.len * dq * Math.cos(q), v.len * dq * Math.sin(q), q]; };

// blocchi a tempo: due gruppi che si danno il cambio, con un attimo in cui ci sono entrambi
export const BLINK = 3.2;
export const blinkAt = (b, t) => (t / BLINK + b.group * 0.5) % 1;
// getti: spenti, poi avviso, poi fuoco. Ritorna 0, 1 o 2
export const jetAt = (j, t) => { const k = (t / j.period + j.phase) % 1; return k < 0.45 ? 0 : k < 0.62 ? 1 : 2; };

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
    md: powers.dash2 ? 2 : 1, grav: L.grav || 1, front: L.chase ? L.start[0] - 18 : null,
    solids: [...(L.g || []).map(([x, wd, t]) => ({ ...box(x, wd, t, 40), deep: true })), ...(L.b || []).map(([x, wd, t, h]) => box(x, wd, t, h)), ...(L.f || []).map(([x, wd, t, h = 1.1]) => box(x, wd, t, h))],
    walls: (L.w || []).map(([x, y, h]) => ({ ...box(x, 1.2, y + h, h), alive: true })),
    ones: (L.o || []).map(([x, wd, t]) => box(x, wd, t, 0.3)),
    blinks: (L.h || []).map(([x, wd, t, group]) => ({ ...box(x, wd, t, 0.3), group, on: true })),
    water: (L.q || []).map(([x, wd, y, h]) => ({ x, r: x + wd, top: y, bot: y - h })),
    jets: (L.j || []).map(([x, y, h, period = 2.6, phase = 0]) => ({ x, y, h, period, phase })),
    cannons: (L.a || []).map(([x, y, dx, dy]) => ({ x, y, dx, dy, t: 0 })),
    movers: [...(L.m || []).map(([x, wd, y, dx, dy, period, phase = 0]) => ({ x0: x, y0: y, w: wd, dx, dy, period, phase, x, top: y, px: x, py: y })),
      ...(L.r || []).flatMap(([cx, cy, R, n, period, wd = 2.4]) => Array.from({ length: n }, (_, i) => { const m = { cx, cy, R, period, phase: i / n, w: wd }; [m.x, m.top] = moverAt(m, 0); m.px = m.x; m.py = m.top; return m; }))],
    vines: (L.l || []).map(([x, y, len, amp = 0.8, period = 3, phase = 0]) => ({ x, y, len, amp, period, phase, t: 0 })),
    bells: (L.z || []).map(([x, y, g, T = 6]) => ({ x, y, g, T: Math.round(T * 60), t: 0 })),
    bridges: (L.u || []).map(([x, wd, t, g]) => ({ ...box(x, wd, t, 0.3), g, on: false, k: 0 })),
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
  if (L.ride) { const { v, w: wd, path } = L.ride, via = viaDi(path), m = { via, v, w: wd, s: 0, go: false }; [m.x, m.top] = viaAt(m, 0); m.px = m.x; m.py = m.top; w.movers.push(m); w.calf = w.movers.length - 1; }
  w.p = newPlayer(w.spawn);
  if (L.boss) w.boss = newBoss(L.boss === true ? 're' : L.boss);
  return w;
}
function newPlayer([x, y]) {
  return { x, y, vx: 0, vy: 0, face: 1, ground: true, lastG: 0, lastP: NEVER, jumps: 1, dash: 0, dashCd: 0, canDash: 1, glide: false,
    hp: 3, inv: 0, dead: 0, ride: null, held: false, dashHeld: false, wind: false, jumping: false, water: false, wall: 0, wallT: NEVER, lock: 0, vine: null, can: null, canT: 0, fly: 0 };
}

const over = (p, b, bot = b.bot, top = b.top) => p.x + P.hw > b.x && p.x - P.hw < b.r && p.y < top && p.y + P.h > bot;

function hurt(w, fromX, fatal) {
  const p = w.p;
  if (p.dead || (!fatal && p.inv > 0)) return;
  if (!w.calm) p.hp--; w.chain = 0;
  w.ev.push({ t: 'hurt', x: p.x, y: p.y + 0.5 });
  if (fatal || p.hp <= 0) { p.dead = 50; w.deaths++; w.ev.push({ t: 'die', x: p.x, y: p.y + 0.5 }); return; }
  p.inv = P.inv; p.vx = (p.x < fromX ? -1 : 1) * 9; p.vy = 9; p.dash = 0;
}
function bump(w, n = 1) { w.chain += n; w.chainT = 170; if (w.chain > w.best) w.best = w.chain; }
function rebound(w, held) { const p = w.p; p.vy = held ? P.bounceHold : P.bounce; p.jumping = false; p.jumps = 1; p.canDash = w.md; p.dash = 0; }
function kill(w, e, held, stomp) {
  e.alive = false; w.kills++; bump(w, 3); w.ev.push({ t: 'kill', x: e.x, y: e.y + 0.4, type: e.type });
  if (stomp) rebound(w, held); else { w.p.canDash = w.md; w.p.jumps = 1; }
}

// inp: { x: -1..1, jump: bool, dash: bool }
export function step(w, inp) {
  w.tick++; w.time += DT;
  const p = w.p, t = w.time;
  for (const m of w.movers) { m.px = m.x; m.py = m.top; if (m.via) { if (p.ride === m) m.go = true; if (m.go && !p.dead && p.x > m.x - 9 && m.s < (m.via.length - 1.01) * VIA) m.s += m.v * DT; } [m.x, m.top] = moverAt(m, t); }
  for (const c of w.crumbles) {
    if (c.gone > 0) { if (--c.gone === 0) c.t = 0; } else if (c.t > 0 && ++c.t > 32) { c.gone = 170; c.t = 0; w.ev.push({ t: 'crumble', x: c.x + c.w / 2, y: c.top }); }
  }
  for (const b of w.blinks) b.on = blinkAt(b, t) < 0.56;
  for (const v of w.vines) if (v.t > 0) v.t--;
  if (w.bells.length) { for (const b of w.bells) if (b.t > 0 && --b.t === 0) w.ev.push({ t: 'unlit', x: b.x, y: b.y }); for (const u of w.bridges) { u.k = 0; for (const b of w.bells) if (b.g === u.g) u.k = Math.max(u.k, b.t); u.on = u.k > 0; } }
  for (const c of w.cannons) if (c.t > 0) c.t--;
  if (w.front !== null && !w.done && !p.dead) { w.front = Math.max(w.front + w.L.chase.v * DT, p.x - w.L.chase.max); if (p.x < w.front) hurt(w, p.x, true); }
  for (const s of w.springs) if (s.t > 0) s.t--;
  for (const e of w.embers) if (e.t > 0) e.t--;
  for (const e of w.enemies) if (e.alive) {
    if (e.type === 'medusa') { e.y = e.y0 + Math.sin(t * 1.5 + e.ph) * e.range; }
    else if (e.type === 'palla') { e.x = e.x0 + Math.sin(t * 0.8 + e.ph) * e.range; e.y = e.y0 + Math.sin(t * 1.7 + e.ph) * 0.7; e.dir = Math.cos(t * 0.8 + e.ph) > 0 ? 1 : -1; }
    else if (e.type === 'saltino') { const k = (t * 0.85 + e.ph) % 1; e.y = e.y0 + (k < 0.6 ? Math.sin(k / 0.6 * Math.PI) * 2 : 0); if (k < 0.6) { e.x += e.dir * 2.4 * DT; if (e.x < e.x0 - e.range) e.dir = 1; if (e.x > e.x0 + e.range) e.dir = -1; } }
    else if (e.type === 'ombra') { const dx = p.x - e.x, dy = p.y + 0.2 - e.y, d = Math.hypot(dx, dy) + 0.01, hunt = d < 7.5 && Math.abs(e.x - e.x0) < e.range + 4, tx = hunt ? dx / d : clamp(e.x0 - e.x, -1, 1), ty = hunt ? dy / d : clamp(e.y0 - e.y, -1, 1); e.x += tx * 2.3 * DT; e.y += ty * 1.7 * DT; if (Math.abs(tx) > 0.1) e.dir = tx > 0 ? 1 : -1; e.hunt = hunt; }
    else if (e.type === 'falena') { e.x = e.x0 + Math.sin(t * 1.1 + e.ph) * e.range; e.y = e.y0 + Math.sin(t * 2.3 + e.ph) * 0.5; e.dir = Math.cos(t * 1.1 + e.ph) > 0 ? 1 : -1; }
    else { e.x += e.dir * e.sp * DT; if (e.x < e.x0 - e.range) e.dir = 1; if (e.x > e.x0 + e.range) e.dir = -1; }
  }
  if (w.chainT > 0 && --w.chainT === 0) w.chain = 0;
  if (w.boss) BOSSES[w.boss.kind](w);

  if (p.dead > 0) {
    if (--p.dead === 0) { const f = p.face; w.p = newPlayer(w.spawn); w.p.face = f; w.p.inv = 60; if (w.L.ride) calfTo(w, w.spawn); if (w.front !== null) w.front = w.spawn[0] - 18; w.ev.push({ t: 'respawn', x: w.p.x, y: w.p.y }); if (w.boss) bossRetry(w); }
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

  // --- liana: ti ci aggrappi al volo, salti e ti porti via lo slancio
  if (p.vine) {
    const v = p.vine, [x, y, vx, vy] = vineAt(v, t); p.x = x; p.y = y - 0.95; p.vx = vx; p.vy = vy; p.ground = false; p.ride = null; p.jumps = 1; p.canDash = w.md; p.dashCd = 0;
    if (jp || dp || p.y < w.L.kill) { p.vine = null; v.t = 36; p.lastP = NEVER; p.vx = clamp(vx * 1.25 + inp.x * 3.4, -14, 14); p.vy = jp ? 14.2 + clamp(vy, 0, 7) * 0.8 : 0; p.jumping = false; w.ev.push({ t: 'lascia', x, y }); if (!dp) { interact(w, inp, t); return; } } else { interact(w, inp, t); return; }
  }
  // --- soffione: ti risucchia, prende fiato, ti spara
  if (p.can) {
    p.x = p.can.x; p.y = p.can.y - 0.5; p.vx = p.vy = 0; p.ground = false; p.ride = null;
    if (--p.canT <= 0) { const c = p.can, d = Math.hypot(c.dx, c.dy); p.can = null; c.t = 40; p.vx = c.dx / d * 27; p.vy = c.dy / d * 27; p.fly = Math.round(d / 27 * 60); p.jumps = 1; p.canDash = w.md; if (c.dx) p.face = c.dx > 0 ? 1 : -1; w.ev.push({ t: 'shoot', x: c.x, y: c.y, dx: c.dx / d, dy: c.dy / d }); }
    return;
  }
  if (p.fly > 0) { p.fly--; if (dp || (jp && p.fly < 20)) p.fly = 0; if (p.fly === 0) { p.vx = clamp(p.vx, -11, 11); p.vy = Math.min(p.vy, 9); } }
  if (p.lock > 0) { p.lock--; inp = { ...inp, x: Math.sign(p.vx) }; }
  p.water = false; for (const q of w.water) if (p.x > q.x && p.x < q.r && p.y + 0.5 < q.top && p.y + 0.5 > q.bot) { p.water = true; p.surf = q.top - p.y - 0.5; }
  if (p.water && !p.wasWater) w.ev.push({ t: 'splash', x: p.x, y: p.y + 0.5 }); p.wasWater = p.water;
  if (p.water && !p.dash) { p.canDash = w.md; p.jumps = 1; }

  // --- scatto
  if (dp && w.powers.dash && p.canDash && !p.dashCd) {
    p.dash = P.dashT; p.canDash = p.ground ? w.md : p.canDash - 1; p.dashCd = P.dashCd + P.dashT; p.vy = 0; p.jumping = false;
    w.ev.push({ t: 'dash', x: p.x, y: p.y + 0.5, d: p.face });
  }
  if (p.dash > 0) {
    p.dash--; p.vx = p.face * P.dashV; p.vy = 0;
    if (p.dash === 0) p.vx = p.face * P.run;
  } else if (!p.fly) {
    const target = inp.x * P.run * (p.water ? 0.78 : 1), turning = Math.sign(target) !== Math.sign(p.vx) || Math.abs(target) < Math.abs(p.vx);
    const ice = w.L.ice && p.ground && !p.ride, a = (ice ? (inp.x ? 24 : 7) : p.ground ? (turning ? P.decG : P.accG) : (inp.x ? P.accA : P.decA)) * DT;
    p.vx += clamp(target - p.vx, -a, a);
  }
  // --- salto: coyote + buffer, doppio salto, taglio
  if (w.tick - p.lastP <= P.buffer && w.tick - p.lastG <= P.coyote) {
    p.vy = P.v0 * (w.grav < 1 ? 0.88 : 1); p.lastP = p.lastG = NEVER; p.ground = false; p.ride = null; p.jumping = true; p.dash = 0;
    if (!inp.jump) p.vy *= P.cut;
    w.ev.push({ t: 'jump', x: p.x, y: p.y });
  } else if (jp && p.water) {
    p.vy = p.surf < 1.1 ? 16.5 : 9.5; p.lastP = NEVER; p.jumping = p.surf < 1.1; p.dash = 0; w.ev.push({ t: 'swim', x: p.x, y: p.y });
  } else if (w.powers.wall && w.tick - p.lastP <= P.buffer && w.tick - p.wallT <= 6 && w.tick - p.lastG > P.coyote) {
    p.vy = 16.4; p.vx = -p.wall * 9.5; p.face = -p.wall; p.lock = 9; p.lastP = NEVER; p.wallT = NEVER; p.jumps = 1; p.dash = 0; p.jumping = true; w.ev.push({ t: 'walljump', x: p.x + p.wall * 0.3, y: p.y + 0.3, d: p.wall });
  } else if (jp && p.jumps > 0 && w.tick - p.lastG > P.coyote) {
    p.vy = P.v1; p.jumps--; p.lastP = NEVER; p.jumping = true; p.dash = 0;
    w.ev.push({ t: 'jump2', x: p.x, y: p.y });
  } else if (jr && p.vy > 0 && p.jumping) { p.vy *= P.cut; p.jumping = false; }

  // --- gravità, planata, vento
  p.wind = false; p.glide = false;
  if (!p.dash && !p.fly) {
    let g = p.vy > 0 ? P.gUp : P.gUp * P.fallMul;
    g *= w.grav; if (p.water) g *= 0.3;
    if (inp.jump && Math.abs(p.vy) < 3) g *= 0.55;
    p.vy -= g * DT;
    let cap = p.water ? 4.6 : P.maxFall;
    p.slide = w.powers.wall && !p.water && p.vy < 0 && w.tick - p.wallT <= 2 && p.wall === Math.sign(inp.x); if (p.slide) cap = 3.4;
    if (w.powers.glide && inp.jump && p.vy < 0 && !p.ground && !p.water && !p.slide) { p.glide = true; cap = P.glideFall; }
    if (p.vy < -cap) p.vy = Math.min(-cap, p.vy + (p.glide || p.slide || p.water ? 130 : 0) * DT);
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
    if (p.dash > 0) { b.alive = false; bump(w, 2); p.canDash = w.md; w.ev.push({ t: 'smash', x: b.x + 0.6, y: (b.top + b.bot) / 2, h: b.top - b.bot }); } else hitX(p, b);
  }
  if (w.powers.wall && !p.ground) for (const b of solids) if (p.y < b.top - 0.25 && p.y + 0.6 > b.bot && (!b.deep || p.y > b.top - 5)) {
    if (Math.abs(p.x + P.hw - b.x) < 0.05) { p.wall = 1; p.wallT = w.tick; } else if (Math.abs(p.x - P.hw - b.r) < 0.05) { p.wall = -1; p.wallT = w.tick; }
  }
  if (w.L.min !== undefined) p.x = clamp(p.x, w.L.min, w.L.max);

  // --- moto verticale
  const py = p.y, was = p.ground, vy0 = p.vy; p.y += p.vy * DT; p.ground = false; p.ride = null;
  const land = (top, o) => { p.y = top; p.vy = 0; p.ground = true; if (o && o.px !== undefined) p.ride = o; if (o && o.t === 0 && o.gone === 0) { o.t = 1; w.ev.push({ t: 'crack', x: o.x + o.w / 2, y: o.top }); } };
  for (const b of solids.concat(w.walls)) if (b.alive !== false && over(p, b)) {
    if (p.vy <= 0 && py >= b.top - 0.35) land(b.top);
    else if (p.vy > 0) { // correzione dell'angolo: scivola oltre lo spigolo se manca poco
      const l = p.x + P.hw - b.x, r = b.r - (p.x - P.hw);
      if (l < 0.35) p.x = b.x - P.hw - 0.001; else if (r < 0.35) p.x = b.r + P.hw + 0.001; else { p.y = b.bot - P.h; p.vy = 0; p.fly = 0; }
    }
  }
  if (p.vy <= 0 && !p.dash) {
    const on = (b, prevTop) => p.x + P.hw > b.x && p.x - P.hw < (b.r ?? b.x + b.w) && py >= prevTop - 0.12 && p.y <= b.top;
    for (const b of w.ones) if (on(b, b.top)) land(b.top);
    for (const b of w.blinks) if (b.on && on(b, b.top)) land(b.top); for (const b of w.bridges) if (b.on && on(b, b.top)) land(b.top);
    for (const c of w.crumbles) if (!c.gone && on(c, c.top)) land(c.top, c);
    for (const m of w.movers) if (on(m, Math.max(m.py, m.top))) land(m.top, m);
  } else if (p.dash) for (const m of [...w.ones, ...w.movers, ...w.crumbles, ...w.blinks, ...w.bridges]) if (!m.gone && m.on !== false && Math.abs(p.y - m.top) < 0.05 && p.x + P.hw > m.x && p.x - P.hw < (m.r ?? m.x + m.w)) land(m.top, m);
  if (p.ground) { p.lastG = w.tick; p.jumps = 1; p.canDash = w.md; p.fly = 0; if (!was) w.ev.push({ t: 'land', x: p.x, y: p.y, v: -vy0 }); }

  interact(w, inp, t);
}
// tutto ciò che si tocca
function interact(w, inp, t) {
  const p = w.p;
  const cx = p.x, cy = p.y + 0.5, near = (o, r) => (o.x - cx) ** 2 + (o.y - cy) ** 2 < r * r;
  for (const s of w.springs) if (p.vy <= 0.1 && Math.abs(p.x - s.x) < 0.95 && p.y < s.y + 0.85 && p.y > s.y - 0.2) {
    p.vy = s.v; p.y = s.y + 0.85; p.ground = false; p.lastG = NEVER; p.jumps = 1; p.canDash = w.md; p.jumping = false; p.dash = 0; p.fly = 0; s.t = 24; w.ev.push({ t: 'spring', x: s.x, y: s.y + 0.8 });
  }
  for (const e of w.embers) if (!e.t && near(e, 0.95) && (p.canDash < w.md || p.jumps < 1)) { e.t = 150; p.canDash = w.md; p.dashCd = 0; p.jumps = 1; bump(w); w.ev.push({ t: 'ember', x: e.x, y: e.y }); }
  for (const c of w.cannons) if (!c.t && near(c, 0.95)) { p.can = c; p.canT = 24; p.fly = 0; p.dash = 0; c.t = 999; w.ev.push({ t: 'load', x: c.x, y: c.y }); }
  if (!p.vine && !p.ground && !p.can) for (const v of w.vines) if (!v.t) { const [x, y] = vineAt(v, t); if ((x - cx) ** 2 + (y - cy) ** 2 < 1.1) { p.vine = v; p.dash = 0; p.fly = 0; p.glide = false; bump(w); w.ev.push({ t: 'liana', x, y }); break; } }
  for (const b of w.bells) if (b.t < b.T - 30 && near(b, 1.05)) { if (!b.t) bump(w); b.t = b.T; w.ev.push({ t: 'lume', x: b.x, y: b.y }); }
  for (const j of w.jets) if (Math.abs(j.x - p.x) < 0.62 && p.y < j.y + j.h && p.y + P.h > j.y && jetAt(j, t) === 2) hurt(w, j.x, false);
  for (const n of w.notes) if (!n.got && near(n, 0.95)) { n.got = true; w.notesGot++; bump(w); w.ev.push({ t: 'note', x: n.x, y: n.y }); }
  w.stars.forEach((s, i) => { if (!s.got && near(s, 1)) { s.got = true; bump(w, 5); w.ev.push({ t: 'star', x: s.x, y: s.y, i }); } });
  for (const k of w.checks) if (!k.on && Math.abs(k.x - p.x) < 0.9 && Math.abs(k.y - p.y) < 2.5) { k.on = true; w.spawn = [k.x, k.y]; if (p.hp < 3) p.hp++; w.ev.push({ t: 'check', x: k.x, y: k.y }); }
  for (const h of w.thorns) if (p.x + 0.2 > h.x && p.x - 0.2 < h.r && p.y < h.y + 0.55 && p.y > h.y - 0.6) hurt(w, p.x + p.vx, false);
  for (const e of w.enemies) if (e.alive && Math.abs(e.x - p.x) < 0.78 && p.y < e.y + 0.95 && p.y + P.h > e.y) {
    if (p.dash > 0 || p.dashCd > P.dashCd - 3) kill(w, e, inp.jump, false);
    else if (e.type !== 'riccio' && e.type !== 'palla' && p.vy < 0 && p.y > e.y + 0.3) kill(w, e, inp.jump || e.type === 'medusa', true);
    else hurt(w, e.x, false);
  }
  if (w.goal && !w.done && Math.abs(w.goal.x - p.x) < 1.2 && Math.abs(w.goal.y - p.y) < 2) { w.done = true; w.ev.push({ t: 'goal', x: w.goal.x, y: w.goal.y }); }
  if (p.y < (w.L.fall ? w.spawn[1] - w.L.fall : w.L.kill)) hurt(w, p.x, true);
}
const calfTo = (w, [x, y]) => { const m = w.movers[w.calf]; let best = 1e9; m.via.forEach((q, i) => { const d = Math.hypot(q[0] - x, q[1] - y); if (d < best) { best = d; m.s = i * VIA; } }); m.go = false; [m.x, m.top] = viaAt(m, m.s); m.px = m.x; m.py = m.top; };
function hitX(p, b) {
  if (p.x < (b.x + b.r) / 2) p.x = b.x - P.hw - 1e-4; else p.x = b.r + P.hw + 1e-4;
  p.vx = 0; p.fly = 0; if (p.dash) p.dash = 1;
}

// ---------------------------------------------------------------- Re Sbadiglio
// Non si colpisce mai: si schivano i suoi capricci e si canta. Tre strofe e dorme.
const VERSES = [
  [[-9, 1], [-5.5, 1], [-7.5, 4.4], [7.5, 4.4], [5.5, 1], [9, 1]],
  [[-9.5, 4.4], [-6, 7], [0, 6.9], [6, 7], [9.5, 4.4], [0, 1], [3, 9]],
  [[-10, 1], [-7.5, 5.5], [-3, 8.4], [0, 1], [3, 8.4], [7.5, 5.5], [10, 1], [0, 9.6]],
];
const PLAN = [['slam', 'bubbles', 'slam'], ['pillows', 'slam', 'yawn', 'slam'], ['yawn', 'pillows', 'slam', 'bubbles', 'slam']];
function newBoss(kind) { return { kind, n: kind === 'mezzanotte' || kind === 'eco' ? 4 : 3, tr: [], echi: [], gears: [], rings: [], beam: null, cols: [], lances: [], phase: 0, state: 'intro', t: 0, i: 0, hand: { x: 0, y: 11, side: 1, hit: false }, waves: [], bubbles: [], pillows: [], notes: [], push: 0, sleep: 0, asleep: false, count: 0, seed: 7 }; }
function bossRetry(w) { const b = w.boss; if (b.asleep) return; Object.assign(b, { state: 'intro', t: 40, i: 0, waves: [], bubbles: [], pillows: [], notes: [], gears: [], rings: [], cols: [], lances: [], beam: null, push: 0, count: 0, tr: [], echi: [] }); }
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
  hazards(w);
}
// pericoli comuni a tutti i boss: onde, bolle, cuscini, ingranaggi, anelli, lancette, colonne, lame
function hazards(w) {
  const b = w.boss, p = w.p, k = b.phase;
  for (const v of b.waves) { v.x += v.d * (8.2 + k * 0.8) * DT; v.l++; if (Math.abs(p.x - v.x) < 0.55 && p.y < 0.75) hurt(w, v.x); }
  b.waves = b.waves.filter(v => Math.abs(v.x) < 14 && v.l < 200);
  for (const u of b.bubbles) {
    u.l++; const dx = p.x - u.x, dy = p.y + 0.5 - u.y, d = Math.hypot(dx, dy) + 0.01, s = 2.5 + k * 0.4;
    u.x += (dx / d * s + Math.sin(w.time * 3 + u.ph) * 1.2) * DT; u.y += (dy / d * s + Math.cos(w.time * 2.4 + u.ph)) * DT;
    if (d < 0.95) {
      if (p.dash > 0 || (p.vy < 0 && p.y > u.y)) { u.l = 999; bump(w); w.ev.push({ t: 'pop', x: u.x, y: u.y }); if (!p.dash) rebound(w, p.held); else p.canDash = w.md; } else { hurt(w, u.x); u.l = 999; w.ev.push({ t: 'pop', x: u.x, y: u.y }); }
    }
  }
  b.bubbles = b.bubbles.filter(u => u.l < 420);
  for (const q of b.pillows) { q.l++; if (q.l > 42) { q.y -= 15 * DT; q.rot += 0.05; } if (Math.abs(p.x - q.x) < 0.95 && Math.abs(p.y + 0.5 - q.y) < 0.95) { hurt(w, q.x); q.y = -9; } if (q.y < 0.3 && q.y > -8) { q.y = -9; w.ev.push({ t: 'puff', x: q.x, y: 0.2 }); } }
  b.pillows = b.pillows.filter(q => q.y > -8);
  for (const g of b.gears) { g.l++; g.x += g.d * (6.6 + k) * DT; g.y = g.hop ? Math.abs(Math.sin(g.l * 0.055)) * 2.6 : 0; if (Math.abs(p.x - g.x) < 0.95 && p.y < g.y + 1.3 && p.y + 0.9 > g.y + 0.1) hurt(w, g.x); }
  b.gears = b.gears.filter(g => Math.abs(g.x) < 14.5);
  for (const r of b.rings) { r.r += (5.6 + k * 0.5) * DT; const d = Math.hypot(p.x - r.x, p.y + 0.5 - r.y); if (Math.abs(d - r.r) < 0.5 && !p.dash) hurt(w, r.x); }
  b.rings = b.rings.filter(r => r.r < 17);
  if (b.beam) { const m = b.beam; m.l++; if (m.l > 60) { m.a += m.w * DT; for (const a of m.two ? [m.a, m.a + 2.4] : [m.a]) { const c = Math.cos(a), q = Math.sin(a), dx = p.x, dy = p.y + 0.45 - 4.6, u = dx * c + dy * q; if (u > 1 && u < 13.5 && Math.abs(dy * c - dx * q) < 0.5 && !p.dash) hurt(w, p.x - q); } } }
  for (const c of b.cols) { c.l++; if (c.l > 48 && c.l < 76 && Math.abs(p.x - c.x) < 0.95 && p.y < 4.7) hurt(w, c.x); if (c.l === 48) w.ev.push({ t: 'spike', x: c.x, y: 0 }); }
  b.cols = b.cols.filter(c => c.l < 88);
  for (const c of b.lances) { c.l++; if (c.l > 58 && c.l < 78 && Math.abs(p.y + 0.45 - c.y) < 0.75) hurt(w, p.x - c.d); if (c.l === 58) w.ev.push({ t: 'lance', x: 0, y: c.y }); }
  b.lances = b.lances.filter(c => c.l < 88);
}
const clearHaz = b => Object.assign(b, { waves: [], bubbles: [], pillows: [], gears: [], rings: [], cols: [], lances: [], beam: null, push: 0 });
// struttura comune: attacchi in fila, poi bersagli da toccare; finiti i bersagli si passa di fase
function runBoss(w, plan, acts, targets, idle) {
  const b = w.boss, k = b.phase; b.t++;
  if (b.asleep) { b.sleep = Math.min(1, b.sleep + 0.006); if (b.t === 260 && !w.done) { w.done = true; w.ev.push({ t: 'win' }); } return; }
  const go = s => { b.state = s; b.t = 0; b.count = 0; b.beam = null; w.ev.push({ t: 'boss', s }); };
  const next = () => { if (b.i >= plan[k].length) { b.i = 0; b.notes = targets(k); go('verse'); } else go(plan[k][b.i++]); };
  if (b.state === 'intro') { if (b.t > 140) next(); }
  else if (b.state === 'verse') {
    idle(b, k); const p = w.p;
    for (const n of b.notes) {
      if (n.lit > 0) { n.lit--; if (!n.lit) { n.got = false; w.ev.push({ t: 'unlit', x: n.x, y: n.y }); } }
      if (n.k === 'eco') { // la tocchi tu, poi deve toccarla anche l'eco
        if (!n.me && Math.hypot(n.x - p.x, n.y - p.y - 0.5) < 1.15) { n.me = true; w.ev.push({ t: 'eco1', x: n.x, y: n.y }); }
        if (n.me && !n.got && b.echi.some(e => Math.hypot(n.x - e.x, n.y - e.y - 0.5) < 1.2)) { n.got = true; bump(w, 2); w.ev.push({ t: 'eco2', x: n.x, y: n.y, gold: true }); }
        continue;
      }
      if (!n.got && (n.x - p.x) ** 2 + (n.y - p.y - 0.5) ** 2 < 1.35 && (n.k !== 'bell' || p.dash > 0 || p.dashCd > P.dashCd - 4 || p.vy < -2)) { n.got = true; if (n.k === 'lamp') n.lit = 600 - k * 30; if (n.k === 'bell') { if (p.dash) p.canDash = w.md; else rebound(w, p.held); } bump(w, 2); w.ev.push({ t: n.k || 'note', x: n.x, y: n.y, gold: true }); }
    }
    if (b.notes.every(n => n.got)) { clearHaz(b); b.notes = []; b.phase++; b.i = 0; w.ev.push({ t: 'verse', n: b.phase }); if (p.hp < 3) p.hp++; if (b.phase >= b.n) { b.asleep = true; b.t = 0; w.ev.push({ t: 'asleep' }); return; } go('intro'); }
    else if (b.t > 1100) { b.notes = []; next(); }
  } else if (acts[b.state](b, k, w.p, w)) next();
  hazards(w);
}
const GEAR = (b, every, hop) => { if (b.t % every === 8) { const d = b.count++ % 2 ? 1 : -1; b.gears.push({ x: -14 * d, y: 0, d, l: 0, hop: hop && b.count % 2 === 0 }); } };
function stepSveglia(w) {
  const bell = a => a.map(([x, y]) => ({ x, y, got: false, k: 'bell' }));
  runBoss(w, [['gears', 'beam'], ['rings', 'gears', 'beam'], ['beam', 'gears', 'rings', 'beam']], {
    gears: (b, k) => { if (b.t < 220) GEAR(b, 74 - k * 8, k > 0); return b.t > 330; },
    beam: (b, k) => { if (!b.beam) b.beam = { a: 1.57, w: (b.i % 2 ? -1 : 1) * (0.6 + k * 0.08), l: 0, two: k === 2 }; return b.t > 420; },
    rings: (b, k) => { if (b.t % (116 - k * 10) === 10 && b.t < 300) { b.rings.push({ x: 0, y: 5.2, r: 0.5 }); w.ev.push({ t: 'ring', x: 0, y: 5.2 }); } return b.t > 420; },
  }, k => bell([[[-7.5, 5], [7.5, 5]], [[-7.5, 5], [7.5, 5], [0, 7.6]], [[-10, 1.4], [10, 1.4], [-7.5, 7.2], [7.5, 7.2]]][k]), (b, k) => GEAR(b, 240 - k * 25, false));
}
function stepMezzanotte(w) {
  const lamp = a => a.map(([x, y]) => ({ x, y, got: false, k: 'lamp', lit: 0 })), COL = (b, p, every) => { if (b.t % every === 6) { b.cols.push({ x: clamp(p.x + p.vx * 0.25, -12, 12), l: 0 }); if (b.phase > 0) b.cols.push({ x: (rnd(b) - 0.5) * 22, l: 0 }); w.ev.push({ t: 'warn', x: p.x, y: 0 }); } };
  runBoss(w, [['columns', 'orbs'], ['lances', 'columns', 'orbs'], ['columns', 'lances', 'rings', 'columns'], ['lances', 'columns', 'rings']], {
    columns: (b, k, p) => { if (b.t < 230) COL(b, p, 52 - k * 4); return b.t > 330; },
    orbs: (b, k) => { if (b.t % (34 - k * 3) === 5 && b.t < 140) { b.bubbles.push({ x: (rnd(b) - 0.5) * 10, y: 9, l: 0, ph: rnd(b) * 6 }); w.ev.push({ t: 'bubble', x: 0, y: 8 }); } return b.t > 280; },
    lances: (b, k, p) => { if (b.t % (84 - k * 6) === 8 && b.t < 320) { const y = p.y > 4.8 ? 6.3 : p.y > 2 ? 3.8 : 0.5; b.lances.push({ y, l: 0, d: b.count++ % 2 ? 1 : -1 }); w.ev.push({ t: 'warn', x: 0, y }); } return b.t > 400; },
    rings: (b, k) => { if (b.t % (100 - k * 6) === 10 && b.t < 260) { b.rings.push({ x: 0, y: 8, r: 0.5 }); w.ev.push({ t: 'ring', x: 0, y: 8 }); } return b.t > 400; },
  }, k => k === 3 ? VERSES[2].map(([x, y]) => ({ x, y, got: false })) : lamp([[[-7.5, 4.6], [0, 7], [7.5, 4.6]], [[-10.5, 1.3], [-7.5, 5], [7.5, 5], [10.5, 1.3]], [[-10.5, 1.3], [-7.5, 5.4], [0, 8.2], [7.5, 5.4], [10.5, 1.3]]][k]), (b, k) => COL(b, w.p, 170 - k * 20));
}
// L'Eco: rifà la tua strada qualche passo indietro. Se ti fermi si ferma; se torni sui tuoi passi, le finisci addosso.
export const ECO = 74;
function stepEco(w) {
  const b = w.boss, p = w.p, k = b.phase, amici = k === 3 || b.asleep;
  if (!p.dead && !b.asleep) { const q = b.tr[b.tr.length - 1]; if (!q || Math.hypot(p.x - q[0], p.y - q[1]) > 0.02) b.tr.push([p.x, p.y, p.face]); if (b.tr.length > 260) b.tr.shift(); }
  const quanti = k >= 2 ? 2 : 1; b.echi = b.echi.slice(0, quanti);
  for (let i = 0; i < quanti; i++) { const q = b.tr[b.tr.length - 1 - ECO * (i + 1)]; if (!q) { b.echi.length = i; break; } const e = b.echi[i] || (b.echi[i] = { x: q[0], y: q[1], l: 0 }); e.dx = q[0] - e.x; e.x = q[0]; e.y = q[1]; e.face = q[2]; e.l++;
    if (!amici && e.l > 24 && !p.dash && Math.abs(p.x - e.x) < 0.62 && Math.abs(p.y - e.y) < 0.8) hurt(w, e.x); }
  const due = a => a.map(([x, y]) => ({ x, y, got: false, me: false, k: 'eco' }));
  const goccia = (b, p, ogni) => { if (b.t % ogni === 5) b.pillows.push({ x: clamp(rnd(b) < 0.55 ? p.x + (rnd(b) - 0.5) * 3 : (rnd(b) - 0.5) * 23, -11.5, 11.5), y: 15, l: 0, rot: 0 }); };
  runBoss(w, [['gocce', 'rings'], ['lances', 'gocce', 'rings'], ['gocce', 'lances', 'rings'], []], {
    gocce: (b, k, p) => { if (b.t < 220) goccia(b, p, 30 - k * 4); return b.t > 310; },
    rings: (b, k) => { if (b.t % (112 - k * 10) === 10 && b.t < 280) { b.rings.push({ x: 0, y: 6, r: 0.5 }); w.ev.push({ t: 'ring', x: 0, y: 6 }); } return b.t > 410; },
    lances: (b, k, p) => { if (b.t % (92 - k * 8) === 8 && b.t < 300) { const y = p.y > 4.8 ? 6.3 : p.y > 2 ? 3.8 : 0.5; b.lances.push({ y, l: 0, d: b.count++ % 2 ? 1 : -1 }); w.ev.push({ t: 'warn', x: 0, y }); } return b.t > 390; },
  }, k => k === 3 ? VERSES[2].map(([x, y]) => ({ x, y, got: false })) : due([[[-8, 4.8], [0, 7.2], [8, 4.8]], [[-10.5, 1.3], [-7.5, 5.2], [7.5, 5.2], [10.5, 1.3]], [[-10.5, 1.3], [-7.5, 5.4], [0, 8], [7.5, 5.4], [10.5, 1.3]]][k]), (b, k) => { if (k < 3) goccia(b, w.p, 120 - k * 20); });
  if (b.phase !== k) { b.tr = []; b.echi = []; }
}
const BOSSES = { eco: stepEco,  re: stepBoss, sveglia: stepSveglia, mezzanotte: stepMezzanotte };
