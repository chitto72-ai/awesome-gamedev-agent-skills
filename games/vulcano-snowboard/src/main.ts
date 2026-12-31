import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import './style.css';
import { GOAL, SLOPE } from './config';
import { snowRel, tangent, toWorldY } from './course';
import { clamp, damp, lerp } from './math';
import { Sim, type Controls, type GameEvent } from './sim';
import { Scenery, softTexture } from './scenery';
import { World } from './world';
import { Rider } from './rider';
import { Particles } from './particles';
import { Trail } from './trail';
import { Sound } from './audio';
import { Input } from './input';
import { Hud, fmt, loadBest, saveBest } from './hud';

type State = 'menu' | 'play' | 'pause' | 'dead' | 'won';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(66, 1, 0.3, 1800);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const scenery = new Scenery(scene);
const world = new World(scene);
const rider = new Rider();
const trail = new Trail();
const tex = softTexture();
const puffs = new Particles(900, false, tex);
const embers = new Particles(420, true, tex);
const blob = new THREE.Mesh(
  new THREE.CircleGeometry(0.8, 24).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x0b1030, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
);
blob.renderOrder = 2;
rider.root.scale.setScalar(1.15);
scene.add(rider.root, trail.mesh, puffs.points, embers.points, blob);

const sound = new Sound();
const hud = new Hud();
let best = loadBest();
let startBest = { ...best };

let state = 'menu' as State;
let sim = newSim();
let shake = 0, rage = 0, nextBoom = 8, clock = 0, deadFor = 0, wonFor = 0, tumbleT = 0, roll = 0, tilt = 0, side = 0;
let quality = 0;
let hints = [...sim.course.hints];
const camPos = new THREE.Vector3(), look = new THREE.Vector3(), focus = new THREE.Vector3();
const idle: Controls = { steer: 0, tuck: false, brake: false, jump: false, flip: 0 };

function newSim() {
  const seed = Number(params.get('seed')) || (Math.random() * 2 ** 31) | 0;
  const s = new Sim(seed);
  world.reset(s.course, best.dist);
  return s;
}

function showMenu() {
  hud.panel({
    title: 'Vulcano Snowboard',
    sub: `L'eruzione è iniziata: scendi per ${fmt(GOAL)} metri fino al rifugio. La lava non perdona.`,
    go: 'Scendi (Invio)', keys: true,
    stats: best.score ? [['Record punti', fmt(best.score)], ['Record distanza', `${fmt(best.dist)} m`]] : [],
  });
}

function start() {
  sound.start();
  startBest = { ...best };
  sim = newSim();
  hints = [...sim.course.hints];
  state = 'play';
  deadFor = wonFor = tumbleT = shake = roll = 0;
  trail.clear();
  puffs.clear();
  embers.clear();
  input.clear();
  hud.clearTransient();
  hud.panel(null);
  hud.show(true);
  placeCamera(0, true);
}

function pause(on: boolean) {
  if (on && state === 'play') {
    state = 'pause';
    sound.suspend();
    hud.panel({ title: 'Pausa', sub: 'Il vulcano ti aspetta.', go: 'Riprendi (P)', alt: 'Ricomincia (R)', keys: true });
  } else if (!on && state === 'pause') {
    state = 'play';
    sound.start();
    input.clear();
    hud.panel(null);
  }
}

function record() {
  const fresh = { score: sim.score > startBest.score, dist: sim.s > startBest.dist };
  best = { score: Math.max(best.score, Math.floor(sim.score)), dist: Math.max(best.dist, Math.floor(sim.s)) };
  saveBest(best);
  return fresh;
}

function results(): [string, string, boolean?][] {
  const f = record();
  return [
    ['Punti', fmt(sim.score), f.score],
    ['Distanza', `${fmt(sim.s)} m`, f.dist],
    ['Velocità massima', `${fmt(sim.topSpeed * 3.6)} km/h`],
    ['Miglior trick', fmt(sim.bestTrick)],
  ];
}

function showDead(lava: boolean) {
  const missing = startBest.score - sim.score;
  hud.panel({
    title: lava ? 'Nella lava!' : 'Tavola distrutta',
    sub: missing > 0 ? `Ti mancavano ${fmt(missing + 1)} punti al record. Riprova!`
      : sim.won ? 'Rifugio raggiunto e record tuo. Fin dove arrivi?' : 'Nuovo record! Riesci a fare meglio?',
    go: 'Ancora (R)', keys: false, stats: results(),
  });
}

function resumeEndless() {
  if (state !== 'won') return;
  state = 'play';
  input.clear();
  hud.panel(null);
  hud.pop('DISCESA INFINITA', 'gold');
}

const primary = () => {
  if (state === 'pause') pause(false);
  else if (state === 'won') resumeEndless();
  else start();
};
hud.go.addEventListener('click', primary);
hud.alt.addEventListener('click', start);

const input = new Input((code) => {
  if (code === 'KeyR') { if (state !== 'menu') start(); return true; }
  if (code === 'KeyM') { hud.pop(sound.toggleMute() ? 'Audio spento' : 'Audio acceso', 'small'); return true; }
  if (code === 'KeyP' || code === 'Escape') { pause(state === 'play'); return true; }
  if (code === 'Enter' || code === 'NumpadEnter') {
    if (state === 'play') return true;
    if (document.activeElement === hud.alt) return false;
    if (state !== 'dead' || deadFor > 1) primary();
    return true;
  }
  return false;
});
addEventListener('blur', () => pause(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// ---------- Effetti ----------
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function snowBurst(n: number, power: number) {
  const y = sim.worldY;
  for (let i = 0; i < n; i++) {
    const a = rnd(0, 6.28), p = rnd(0.3, 1) * power;
    puffs.spawn(sim.x + rnd(-0.4, 0.4), y + 0.1, -sim.s + rnd(-0.5, 0.5),
      Math.cos(a) * p + sim.vx * 0.55, rnd(0.4, 1) * power * 0.7, Math.sin(a) * p - sim.vs * 0.6,
      rnd(0.4, 0.9), rnd(0.35, 0.8), 0.86, 0.88, 0.98, 0.75, 9, 1.4, 1.6);
  }
}

function lavaBurst(n: number) {
  for (let i = 0; i < n; i++) {
    embers.spawn(sim.x + rnd(-0.6, 0.6), sim.worldY + 0.2, -sim.s + rnd(-0.6, 0.6),
      rnd(-5, 5), rnd(3, 13), rnd(-5, 5), rnd(0.7, 1.7), rnd(0.2, 0.6), 3.4, 0.8, 0.1, 1, 15, 0.3, -0.5);
    if (i % 3 === 0) {
      puffs.spawn(sim.x + rnd(-1, 1), sim.worldY + 0.4, -sim.s + rnd(-1, 1), rnd(-1, 1), rnd(2, 5), rnd(-1, 1),
        rnd(1.2, 2.6), rnd(1, 2), 0.3, 0.24, 0.28, 0.55, -1, 0.8, 2);
    }
  }
}

function onEvent(e: GameEvent) {
  switch (e.type) {
    case 'jump':
      sound.jump(e.big);
      snowBurst(e.big ? 26 : 12, e.big ? 5 : 3);
      break;
    case 'geyser': {
      sound.geyser();
      hud.pop('GEYSER!', 'ice');
      shake = Math.max(shake, 0.5);
      const y = toWorldY(snowRel(e.x, e.s), e.s);
      for (let i = 0; i < 70; i++) {
        puffs.spawn(e.x + rnd(-1.2, 1.2), y + rnd(0, 2), -e.s + rnd(-1.2, 1.2), rnd(-2.4, 2.4), rnd(8, 24), rnd(-2.4, 2.4),
          rnd(0.7, 1.5), rnd(0.7, 1.4), 0.72, 0.9, 0.98, 0.5, 11, 0.9, 2.2);
      }
      break;
    }
    case 'land':
      if (e.impact > 4) {
        sound.land(e.impact);
        snowBurst(Math.min(60, 8 + e.impact * 3), 2 + e.impact * 0.3);
        shake = Math.max(shake, Math.min(0.7, e.impact * 0.035));
      }
      break;
    case 'trick':
      sound.trick(sim.mult);
      hud.pop(e.name, 'gold');
      hud.pop(`+${fmt(e.points)}`, 'small');
      break;
    case 'sketchy': hud.pop('Atterraggio storto', 'bad'); break;
    case 'gate':
      sound.gate(e.streak);
      world.popGate(e.s);
      hud.pop(`+${fmt(e.points)}${e.streak > 1 ? `  ·  ${e.streak} porte di fila` : ''}`, 'ice small');
      for (let i = 0; i < 22; i++) {
        const a = rnd(0, 6.28), hot = e.h > 0;
        embers.spawn(e.x + Math.cos(a) * 2.6, sim.worldY + 1.4 + Math.sin(a) * 2.4, -e.s, Math.cos(a) * 4 + sim.vx * 0.7, Math.sin(a) * 4, -sim.vs * 0.8,
          rnd(0.4, 0.9), rnd(0.12, 0.3), hot ? 2.4 : 0.5, 1.6, hot ? 0.4 : 2.4, 1, 4, 0.5);
      }
      break;
    case 'near': sound.near(); hud.pop(`Sfiorato! +${fmt(e.points)}`, 'small'); break;
    case 'carve': sound.carveBoost(); snowBurst(8, 3); break;
    case 'hit':
      sound.hit();
      hud.flash('#ff7a4a', 0.4);
      hud.pop(e.lives === 1 ? 'Ultima tavola!' : 'Che botta!', 'bad');
      snowBurst(50, 6);
      shake = 1;
      break;
    case 'multLost': break;
    case 'goal':
      state = 'won';
      sound.win();
      hud.flash('#fff2c8', 0.5);
      hud.panel({
        title: 'Sei salvo!', sub: `Rifugio raggiunto in ${fmt(sim.time)} secondi, bonus +5.000. La montagna però continua: quanto lontano arrivi?`,
        go: 'Continua (Invio)', alt: 'Nuova discesa (R)', keys: false, stats: results(),
      });
      break;
    case 'lavaDeath':
      sound.sizzle();
      hud.flash('#ff4a10', 0.7);
      lavaBurst(110);
      shake = 0.9;
      state = 'dead';
      break;
    case 'crashDeath':
      sound.hit();
      hud.flash('#ff7a4a', 0.6);
      snowBurst(90, 8);
      shake = 1.2;
      state = 'dead';
      break;
  }
}

function ambientFx(dt: number) {
  const sp = sim.speed, { course } = sim;
  if (sim.grounded && !sim.dead) {
    // Spruzzo di neve dalla lamina: cresce con derapata e frenata.
    const edge = Math.abs(sim.slip) * 0.4 + Math.abs(sim.turn) * sp * 0.035 + (lastC.brake ? sp * 0.12 : 0);
    let n = (edge * 32 + sp * 0.4) * dt * (quality > 1 ? 0.5 : 1);
    n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    const out = -Math.sign(sim.turn || 1), cos = Math.cos(sim.heading), sin = Math.sin(sim.heading);
    for (let i = 0; i < n; i++) {
      const l = rnd(-0.8, 0.8), k = rnd(0.4, 1) * (1.5 + edge * 1.5);
      puffs.spawn(sim.x + sin * l + cos * out * 0.25, sim.worldY + 0.1, -sim.s - cos * l + sin * out * 0.25,
        cos * out * k + sim.vx * 0.6, rnd(0.5, 1) * (0.8 + edge * 0.8), sin * out * k - sim.vs * 0.62,
        rnd(0.35, 0.85), rnd(0.25, 0.6), 0.88, 0.9, 1, 0.62, 8, 1.2, 1.8);
    }
  }
  // Scintille e fumo dalla lava vicina.
  for (const r of course.rivers) {
    if (r.sMin > sim.s + 90 || r.sMax < sim.s - 8 || Math.random() > dt * 34) continue;
    const t = r.kind === 'long' ? rnd(Math.max(r.from, sim.s - 5), Math.min(r.to, sim.s + 80)) : rnd(r.from, r.to);
    const w = r.half(t);
    if (w < 0.4) continue;
    const o = r.mid(t) + rnd(-w, w), x = r.kind === 'long' ? o : t, s = r.kind === 'long' ? t : o;
    const y = toWorldY(snowRel(x, s), s) + 0.2;
    embers.spawn(x, y, -s, rnd(-1, 1), rnd(2, 6), rnd(-1, 1), rnd(0.8, 1.8), rnd(0.1, 0.24), 3.2, 0.9, 0.15, 1, 1.5, 0.4);
    if (Math.random() < 0.45) puffs.spawn(x, y, -s, rnd(-0.6, 0.6) + 1, rnd(1.5, 3), 0, rnd(1.8, 3.2), rnd(1.4, 2.6), 0.24, 0.19, 0.25, 0.3, -0.4, 0.5, 2.2);
  }
  for (const g of course.geysers) {
    if (g.s > sim.s + 170 || Math.random() > dt * 26) continue;
    const y = toWorldY(snowRel(g.x, g.s), g.s);
    puffs.spawn(g.x + rnd(-0.8, 0.8), y + 0.2, -g.s + rnd(-0.8, 0.8), rnd(-0.5, 0.5), rnd(5, 11), 0, rnd(0.8, 1.6), rnd(0.8, 1.4), 0.66, 0.86, 0.94, 0.4, 3, 0.9, 2);
  }
  for (const b of course.boulders) {
    if (!b.moving || !b.active || b.s > sim.s + 110 || Math.random() > dt * 22) continue;
    const y = toWorldY(snowRel(b.x, b.s), b.s);
    puffs.spawn(b.x + rnd(-1, 1), y + 0.3, -b.s, rnd(-1, 1), rnd(1, 3), 0, rnd(0.6, 1.2), rnd(0.8, 1.5), 0.7, 0.68, 0.78, 0.45, 1, 0.8, 1.8);
  }
  // Cenere incandescente nell'aria.
  if (Math.random() < dt * (10 + rage * 40)) {
    embers.spawn(camera.position.x + rnd(-22, 22), camera.position.y + rnd(0, 9), camera.position.z - rnd(12, 55), rnd(0, 3), rnd(-2.2, -0.5), rnd(-4, 0), rnd(2, 4), rnd(0.06, 0.15), 3, 0.8, 0.15, 0.9);
  }
}

// ---------- Camera ----------
let camH = 0, camLift = 0;
function placeCamera(dt: number, snap = false) {
  const ground = sim.course.ground(sim.x, sim.s);
  const air = sim.rel - ground;
  const dir = Math.atan2(sim.vx, sim.vs) * 0.55;
  const k = snap ? 1 : damp(5, dt);
  camH += (dir - camH) * k;
  camLift += (clamp(air, 0, 8) - camLift) * (snap ? 1 : damp(6, dt));
  const sp = clamp((sim.speed - 12) / 32, 0, 1);
  const back = lerp(6.6, 8.2, sp) + camLift * 0.35;
  const cx = sim.x - Math.sin(camH) * back, cs = sim.s - Math.cos(camH) * back;
  const smoothRel = snowRel(sim.x, sim.s) + camLift;
  let cy = toWorldY(smoothRel + 3.3, cs);
  cy = Math.max(cy, toWorldY(sim.course.ground(cx, cs) + 1.1, cs));
  camPos.set(cx, cy, -cs);
  look.set(sim.x + Math.sin(camH) * 11, toWorldY(smoothRel + 1.5, sim.s + 11), -(sim.s + Math.cos(camH) * 11));
  if (state === 'menu') {
    const a = Math.sin(clock * 0.16) * 0.35 - 0.12;
    camPos.set(sim.x + Math.sin(a) * 6.2, sim.worldY + 2.5, -sim.s + Math.cos(a) * 6.2);
    look.set(sim.x - 2.6, sim.worldY + 0.5, -sim.s - 6);
  }
  camera.position.copy(camPos);
  if (shake > 0.01) {
    const q = shake * shake * 0.5;
    camera.position.x += Math.sin(clock * 71) * q;
    camera.position.y += Math.sin(clock * 83 + 2) * q;
  }
  camera.lookAt(look);
  roll += ((sim.grounded ? -sim.turn * 0.045 : 0) - roll) * (snap ? 1 : damp(5, dt));
  camera.rotateZ(roll);
  const fov = (state === 'menu' ? 55 : lerp(62, 86, sp)) + (camera.aspect < 1 ? 14 : 0);
  camera.fov = snap ? fov : lerp(camera.fov, fov, damp(3, dt));
  camera.updateProjectionMatrix();
}

// ---------- Ciclo ----------
let lastC: Controls = idle;
function tick(dt: number, controls?: Controls) {
  clock += dt;
  nextBoom -= dt;
  if (nextBoom <= 0) {
    nextBoom = rnd(14, 26);
    rage = 1;
    sound.boom();
    shake = Math.max(shake, 0.42);
  }
  rage *= Math.exp(-dt * 0.45);
  shake *= Math.exp(-dt * 4.2);

  if (state === 'play') {
    lastC = controls ?? input.read(sim.grounded);
    sim.update(dt, lastC);
    for (const e of sim.events) onEvent(e);
    sim.events.length = 0;
    while (hints.length && sim.s >= hints[0].s) hud.hint(hints.shift()!.text);
    hud.update(sim, startBest, dt);
  } else if (state === 'dead') {
    const before = deadFor;
    deadFor += dt;
    const lava = sim.lavaNear > 0.35 && sim.lives > 0;
    if (lava && deadFor < 1.4 && Math.random() < dt * 40) lavaBurst(4);
    if (before < 1.05 && deadFor >= 1.05) showDead(lava);
  } else if (state === 'won') {
    wonFor += dt;
    if (Math.random() < dt * 30) {
      embers.spawn(sim.x + rnd(-8, 8), sim.worldY + rnd(3, 8), -sim.s - rnd(1, 12), rnd(-1, 1), rnd(-1, 1), 0, rnd(1, 2), rnd(0.15, 0.35), rnd(0.4, 2.4), 1.4, rnd(0.3, 2.4), 1, 2);
    }
  }

  const moving = state === 'play';
  const g0 = sim.course.ground(sim.x, sim.s);
  const gs = (sim.course.ground(sim.x, sim.s + 0.5) - sim.course.ground(sim.x, sim.s - 0.5)) - SLOPE;
  const gx = snowRel(sim.x + 0.5, sim.s) - snowRel(sim.x - 0.5, sim.s);
  const kt = damp(sim.grounded ? 14 : 3, dt);
  tilt += ((sim.grounded ? Math.atan(clamp(gs, -0.8, 0.6)) : Math.atan2(sim.vy, sim.speed) * 0.35 - 0.25) - tilt) * kt;
  side += ((sim.grounded ? Math.atan(clamp(gx, -1, 1)) : 0) - side) * kt;
  tumbleT = sim.tumble > 0 && moving ? sim.tumble / 0.7 : 0;

  if (state === 'dead') {
    if (sim.lives > 0) rider.sink(dt);
    else rider.visible = Math.floor(deadFor * 14) % 2 === 0 && deadFor < 0.8;
  } else if (state !== 'pause') {
    rider.visible = !(sim.invuln > 0 && sim.tumble <= 0 && Math.floor(clock * 14) % 2 === 0);
    rider.update(dt, {
      x: sim.x, y: sim.worldY, z: -sim.s, pitch: tilt, side,
      heading: sim.heading, spin: sim.spin, flip: sim.flip,
      lean: clamp(sim.turn * 0.75, -1.2, 1.2),
      tuck: moving && lastC.tuck && sim.grounded ? 1 : 0,
      air: sim.grounded ? 0 : sim.bigAir ? 1 : 0.4,
      brake: moving && lastC.brake && sim.grounded ? 1 : 0,
      tumble: tumbleT * 0.7,
    });
  }
  if (moving) {
    if (sim.grounded) {
      const w = 0.3 + clamp(Math.abs(sim.turn) * 0.3 + (lastC.brake ? 0.7 : 0), 0, 0.9);
      trail.add(sim.x, sim.worldY + 0.05, -sim.s, w, 0.25 + clamp(Math.abs(sim.turn) * 0.22, 0, 0.3));
    } else trail.lift();
  }
  blob.visible = !sim.grounded && !sim.dead;
  if (blob.visible) {
    blob.position.set(sim.x, toWorldY(g0 + 0.07, sim.s), -sim.s);
    blob.rotation.set(Math.atan(gs), 0, Math.atan(clamp(gx, -1, 1)));
    blob.scale.setScalar(1 + (sim.rel - g0) * 0.09);
  }

  if (state !== 'pause') {
    ambientFx(dt);
    const scale = (renderer.domElement.height / 2) / Math.tan((camera.fov * Math.PI) / 360);
    puffs.update(dt, scale);
    embers.update(dt, scale);
    placeCamera(dt);
    world.update(dt, sim.s);
    focus.set(sim.x, toWorldY(g0, sim.s), -sim.s);
    focus.z -= 8;
    scenery.update(dt, camera, focus, rage, renderer.getPixelRatio());
  }
  sound.update(moving, state === 'menu' ? 8 : sim.speed, sim.slip + (lastC.brake ? 4 : 0) + sim.turn * 2, sim.lavaNear, !sim.grounded, rage, clock);
}

// Qualità adattiva: se i 60 FPS non reggono, riduce prima la risoluzione, poi ombre e bloom.
function applyQuality() {
  const pr = [Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.3), 1, 0.75][quality];
  renderer.setPixelRatio(pr);
  composer.setPixelRatio(pr);
  if (quality >= 2) scenery.sun.castShadow = false;
  bloom.enabled = quality < 3;
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / Math.max(1, innerHeight);
}
addEventListener('resize', resize);
applyQuality();
resize();

const locked = params.has('quality');
if (locked) {
  quality = clamp(Number(params.get('quality')) || 0, 0, 3);
  applyQuality();
}
let last = performance.now(), acc = 0, frames = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  tick(Math.min(raw, 0.05));
  composer.render();
  if (state !== 'pause' && raw < 0.25) {
    acc += raw;
    frames++;
    if (frames >= 90) {
      if (!locked && acc / frames > 1 / 52 && quality < 3) {
        quality++;
        applyQuality();
      }
      acc = frames = 0;
    }
  }
}

sim.heading = tangent(0);
hud.show(false);
showMenu();
placeCamera(0, true);
requestAnimationFrame(frame);

// Con ?debug i test automatici possono leggere lo stato e avanzare la simulazione.
if (params.has('debug')) {
  Object.assign(window, { game: { get sim() { return sim; }, get state() { return state; }, get quality() { return quality; }, tick, start, renderer, render: () => composer.render() } });
}
