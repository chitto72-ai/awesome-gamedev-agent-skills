import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR_LEN, CARS, HORSE, MAX_HP, QUOTA, ROOF, RUN_TIME, TOTAL_SACKS, TRAIN_END, carStart } from '../src/config.ts';
import { Sim, type Controls } from '../src/sim.ts';

const DT = 1 / 120;
const none = (): Controls => ({ left: false, right: false, up: false, down: false, crouch: false, jump: false, duck: false, kick: false });
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const until = (sim: Sim, done: () => boolean, input: () => Partial<Controls>, max = 30): void => {
  for (let t = 0; t < max && !done(); t += DT) sim.step(DT, { ...none(), ...input() });
  assert.ok(done(), `condizione non raggiunta: fase ${sim.phase}, s ${sim.s.toFixed(1)}, hp ${sim.hp}, ${sim.reason}`);
};
const board = (sim: Sim): void => {
  until(sim, () => sim.phase === 'train', () => ({ left: sim.phase === 'ride', jump: sim.phase === 'ride' && sim.hx < HORSE.boardX }));
};

/** Gioca con gli stessi comandi di una persona. */
function bot(sim: Sim, goal: number): Controls {
  const c = none();
  if (sim.phase === 'ride') {
    if (sim.gold >= goal) {
      c.right = true;
      c.jump = sim.hy === 0 && sim.rocks.some((r) => Math.abs(r.x - sim.hx) < 2.2 && r.s - sim.hs > 0 && r.s - sim.hs < 6);
    } else { c.left = true; c.jump = sim.hx < HORSE.boardX; }
    return c;
  }
  if (sim.phase !== 'train') return c;
  if (sim.gold >= goal) { c.right = true; c.jump = sim.x > 0.8; return c; }
  c.up = true;
  const car = sim.carAt(sim.s);
  if (car >= 0 && carStart(car) + CAR_LEN - sim.s < 0.6 && sim.grounded) c.jump = true;
  if (sim.bars.some((b) => b > sim.s && b - sim.s < 1.6)) { c.duck = !sim.crouched; c.crouch = true; }
  if (sim.gantry && sim.gantry.s > sim.s && sim.gantry.s - sim.s < 9) { c.duck = !sim.crouched; c.crouch = true; }
  if (sim.nearBarrel()) c.kick = true;
  const guard = sim.guards.find((g) => g.state !== 'stunned' && g.s > sim.s - 0.8 && g.s - sim.s < 5);
  const crate = sim.crates.find((b) => b.s > sim.s - 0.9 && b.s - sim.s < 2.5);
  const sack = sim.sacks.find((k) => !k.taken && k.s > sim.s - 0.5 && k.s - sim.s < 4);
  let x = sack?.x ?? 0;
  if (guard) x = guard.x > 0 ? -1.2 : 1.2;
  if (crate) x = crate.x > 0 ? -1.2 : 1.2;
  if (sim.x < x - 0.1) c.right = true;
  if (sim.x > x + 0.1) c.left = true;
  if (sim.guards.some((g) => g.aiming && sim.sees(g) && g.t < 0.2)) { c.duck = !sim.crouched; }
  return c;
}

test('il salto dal cavallo riesce da qualunque punto lungo il treno', () => {
  for (let s = 0; s <= TRAIN_END; s += 0.5) {
    const sim = new Sim(seeded(1));
    sim.hs = s; sim.hx = 5;
    sim.step(DT, { ...none(), jump: true });
    assert.equal(sim.phase, 'board', `niente salto a s=${s}`);
    until(sim, () => sim.phase === 'train', () => ({}), 5);
    assert.ok(sim.carAt(sim.s) >= 0 && sim.y === ROOF && sim.hp === MAX_HP);
  }
});

test('Spazio premuto un attimo prima dell’allineamento viene ricordato', () => {
  const sim = new Sim(seeded(1));
  sim.hx = 6.8;
  sim.step(DT, { ...none(), left: true, jump: true });
  assert.equal(sim.phase, 'ride');
  until(sim, () => sim.phase === 'board', () => ({ left: true }), 0.6);
});

test('si può salire e scendere molte volte di seguito', () => {
  const sim = new Sim(seeded(2));
  for (let i = 0; i < 6; i++) {
    board(sim);
    until(sim, () => sim.phase === 'ride', () => ({ right: true, jump: sim.x > 0.8 }), 5);
  }
  assert.equal(sim.leaps, 6);
  assert.equal(sim.hp, MAX_HP);
});

test('una partita si vince con la quota, e anche raccogliendo quasi tutto', () => {
  for (const goal of [QUOTA, TOTAL_SACKS - 3]) {
    let wins = 0, spent = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const sim = new Sim(seeded(seed));
      for (let t = 0; t < RUN_TIME * 1.5 && !sim.over; t += DT) sim.step(DT, bot(sim, goal));
      if (sim.phase === 'won') { wins++; spent += RUN_TIME - sim.time; assert.ok(sim.gold >= QUOTA && sim.time > 0); }
    }
    console.log(`bot, obiettivo ${goal} sacchi: ${wins}/40 vittorie, ${(spent / wins).toFixed(0)} s in media`);
    assert.ok(wins >= 20, `solo ${wins}/40 vittorie`);
  }
});

test('senza quota non si fugge; il tempo scaduto è sconfitta', () => {
  const sim = new Sim(seeded(3));
  sim.hp = 1e9;
  until(sim, () => sim.over, () => ({ right: true }), RUN_TIME * 2);
  assert.equal(sim.phase, 'lost');
  assert.match(sim.reason, /ponte/);
});

test('camminare nel vuoto tra i vagoni è sconfitta, saltare no', () => {
  const fall = new Sim(seeded(4));
  board(fall);
  fall.bars.length = 0;
  until(fall, () => fall.over, () => ({ up: true }), 15);
  assert.match(fall.reason, /caduto/);

  const jump = new Sim(seeded(4));
  board(jump);
  jump.bars.length = 0;
  until(jump, () => jump.carAt(jump.s) === 1, () => ({ up: true, jump: CAR_LEN - jump.s < 0.7 }), 15);
  assert.equal(jump.phase, 'train');
});

test('le travi feriscono in piedi e si passano scivolando', () => {
  for (const duck of [false, true]) {
    const sim = new Sim(seeded(5));
    board(sim);
    sim.invuln = 0;
    const bar = sim.bars[0]!;
    until(sim, () => sim.s > bar + 0.5 || sim.hp < MAX_HP, () => ({ up: true, duck: duck && bar - sim.s < 1.8 && !sim.crouched }), 10);
    assert.equal(sim.hp, duck ? MAX_HP : MAX_HP - 1);
  }
});

test('un barile stordisce la guardia sul vagone', () => {
  const sim = new Sim(seeded(6));
  sim.hs = carStart(1) + 1; sim.hx = 5;
  board(sim);
  until(sim, () => sim.nearBarrel() !== null, () => ({ up: sim.s < sim.barrels[0]!.s - 1, down: sim.s > sim.barrels[0]!.s }), 5);
  sim.step(DT, { ...none(), kick: true });
  assert.equal(sim.guards[0]!.state, 'distracted');
  until(sim, () => sim.guards[0]!.state === 'stunned', () => ({}), 4);
});

test('il livello è coerente: niente oggetti fuori dai tetti', () => {
  for (const car of CARS) {
    for (const [, s] of [...car.sacks, ...(car.crates ?? []), ...(car.barrels ?? [])]) assert.ok(s > 0.5 && s < CAR_LEN - 0.5);
  }
  assert.ok(TOTAL_SACKS >= QUOTA + 4);
});
