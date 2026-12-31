import './style.css';
import { Hud } from './hud.ts';
import { Input } from './input.ts';
import { Sim, type SimEvent } from './sim.ts';
import { Sound } from './audio.ts';
import { View } from './view.ts';
import { RUN_TIME } from './config.ts';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
let mode: 'title' | 'play' | 'pause' = 'title';
let sim = new Sim();
let endT = 0;
let view: View;

try {
  view = new View($('game') as HTMLCanvasElement);
} catch (err) {
  $('title').hidden = true;
  $('nogl').hidden = false;
  throw err;
}
const hud = new Hud(), input = new Input(), sound = new Sound();
view.onHoof = (v) => { if (mode === 'play') sound.hoof(v); };
view.reset(sim);

function restart(): void {
  sim = new Sim();
  input.clear(); view.reset(sim); hud.reset(); hud.pause(false);
  sound.start(); sound.suspend(false); sound.whistle(true);
  endT = 0; mode = 'play';
}
function pause(on: boolean): void {
  if (mode === 'title' || sim.over) return;
  mode = on ? 'pause' : 'play';
  input.clear(); hud.pause(on); sound.suspend(on);
}
function toggleMute(): void {
  sound.setMuted(!sound.muted);
  $('mute').textContent = sound.muted ? 'Audio spento' : 'Audio acceso';
  $('mute').setAttribute('aria-pressed', String(sound.muted));
}
async function fullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) { await document.exitFullscreen(); return; }
    await document.documentElement.requestFullscreen();
    // A schermo intero Chrome ed Edge possono catturare anche Ctrl+W.
    await (navigator as Navigator & { keyboard?: { lock(keys: string[]): Promise<void> } }).keyboard?.lock(['KeyW', 'ControlLeft', 'ControlRight']);
  } catch { /* non supportato: il gioco resta in finestra */ }
}

input.onKey = (code) => {
  if (code === 'KeyR') restart();
  else if (code === 'KeyM') toggleMute();
  else if (code === 'KeyF') void fullscreen();
  else if (code === 'KeyP' || code === 'Escape') pause(mode === 'play');
  else if (mode === 'title' && (code === 'Space' || code === 'Enter')) restart();
  else if (mode === 'pause' && (code === 'Space' || code === 'Enter')) pause(false);
};
for (const id of ['play', 'again']) $(id).addEventListener('click', (e) => { (e.currentTarget as HTMLElement).blur(); restart(); });
$('resume').addEventListener('click', () => pause(false));
$('mute').addEventListener('click', (e) => { toggleMute(); (e.currentTarget as HTMLElement).blur(); });
$('full').addEventListener('click', (e) => { void fullscreen(); (e.currentTarget as HTMLElement).blur(); });
addEventListener('blur', () => pause(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
// Ctrl (abbassati) + W (corri) chiuderebbe la scheda: durante la partita si chiede conferma.
addEventListener('beforeunload', (e) => { if (mode === 'play' && !sim.over) e.preventDefault(); });

function handle(e: SimEvent): void {
  view.event(e);
  switch (e.type) {
    case 'leap': sound.leap(); break;
    case 'land': sound.land(); hud.say(sim.leaps === 1 ? 'Sul treno!' : `Salto numero ${sim.leaps}!`, 'good', 1.3); break;
    case 'mount': case 'jump': case 'hop': sound.jump(); break;
    case 'mounted': case 'hopland': case 'touch': sound.touch(); break;
    case 'step': sound.step(); break;
    case 'slide': sound.slide(); break;
    case 'coin': sound.coin(e.n ?? 0); hud.pop(); break;
    case 'quota': sound.quota(); hud.say('Bottino sufficiente: torna a cavallo!', 'good', 2.6); break;
    case 'hurt': sound.hurt(); hud.flash(); break;
    case 'spot': sound.spot(); break;
    case 'aim': sound.cock(); break;
    case 'shot': sound.shot(); break;
    case 'kick': sound.kick(); break;
    case 'bonk': sound.crack(); hud.say('Guardia fuori gioco!', 'good', 1.2); break;
    case 'break': sound.crack(); break;
    case 'warn': sound.warn(); hud.say('Giù la testa!', 'danger', 1.3); break;
    case 'fall': sound.fall(); break;
    case 'win': sound.win(); break;
    case 'lose': sound.lose(); break;
  }
}

let last = performance.now();
let warned = 0;
view.renderer.setAnimationLoop(() => {
  const now = performance.now();
  const real = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (mode === 'play') {
    const n = Math.max(1, Math.ceil(real / (1 / 90)));
    const c = input.read();
    for (let i = 0; i < n; i++) { sim.step(real / n, c); c.jump = c.duck = c.kick = false; }
    for (const e of sim.events) handle(e);
    sim.events.length = 0;
    if (!sim.over) {
      const mark = [30, 10].find((t) => sim.time <= t && sim.time > t - 1);
      if (mark && warned !== mark) { warned = mark; sound.whistle(true); hud.say(`Ponte tra ${mark} secondi`, 'danger', 2); }
    }
    if (sim.time > 31) warned = 0;
    hud.update(sim, real);
    if (sim.over && endT < 1.3 && (endT += real) >= 1.3) hud.end(sim);
  } else if (mode === 'title') {
    // Anteprima viva dietro al titolo: il mondo scorre, il tempo no.
    sim.dist += 22 * real;
  }
  view.update(sim, real, mode === 'pause');
  const near = Math.max(0, 1 - Math.abs(sim.x) / 14);
  sound.update(real, near, sim.phase === 'board' ? 1 : 0.4, sim.time < 30 ? 1 : 0.3 * (1 - sim.time / RUN_TIME), mode === 'play' && !sim.over);
});

// Sola lettura, per i test automatici nel browser.
Object.defineProperty(window, '__heist', { get: () => ({ mode, phase: sim.phase, x: sim.x, s: sim.s, y: sim.y, hx: sim.hx, hp: sim.hp, gold: sim.gold, time: sim.time, leaps: sim.leaps, reason: sim.reason, crouched: sim.crouched, sim, ...view.stats }) });
