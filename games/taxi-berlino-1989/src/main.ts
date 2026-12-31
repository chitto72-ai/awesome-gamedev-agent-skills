import * as THREE from 'three';
import { GOAL, Game } from './game';
import { $ } from './hud';
import './style.css';

const canvas = $<HTMLCanvasElement>('view');

function boot(): void {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch {
    $('lead').textContent = 'Il browser non riesce ad avviare WebGL. Attiva l’accelerazione hardware o prova un altro browser.';
    $('go').hidden = true; $('keys').hidden = true;
    return;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
  const game = new Game();

  // ---- schermo ----
  let ratio = Math.min(devicePixelRatio, 1.75);
  const resize = () => {
    renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
    game.camera.aspect = innerWidth / innerHeight;
    game.city.glowMat.uniforms.uScale.value = innerHeight * ratio * 0.9;
  };
  addEventListener('resize', resize); resize();

  // ---- comandi ----
  const down = new Set<string>(), GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const read = () => {
    const on = (...k: string[]) => (k.some((c) => down.has(c)) ? 1 : 0);
    game.input.gas = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    game.input.steer = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight');
    game.input.hand = !!on('Space');
  };
  const press = (code: string) => { down.add(code); read(); if (code === 'KeyH') game.horn(); };
  const release = (code: string) => { down.delete(code); read(); };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const menu = !$('screen').hidden;
    if (GAME_KEYS.includes(e.code) && !menu) e.preventDefault();
    if (e.repeat) return;
    if (menu && ['KeyW', 'ArrowUp'].includes(e.code) && game.mode !== 'won') primary();
    if (e.code === 'KeyP' || e.code === 'Escape') { if (game.mode === 'play') pause(); else if (game.mode === 'pause') primary(); }
    else if (e.code === 'KeyR' && game.mode !== 'title' && game.mode !== 'finale') start();
    else if (e.code === 'KeyM') game.hud.toast(game.sound.toggleMute() ? 'Audio spento' : 'Audio acceso');
    press(e.code);
  });
  addEventListener('keyup', (e) => release(e.code));
  const letGo = () => { down.clear(); read(); if (game.mode === 'play') pause(); };
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });

  const touch = matchMedia('(pointer: coarse)').matches;
  document.querySelectorAll<HTMLButtonElement>('#touch button').forEach((b) => {
    const k = b.dataset.k!;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); press(k); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { b.classList.remove('on'); release(k); });
  });
  addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- schermate ----
  const store = {
    get: () => { try { return Number(localStorage.getItem('taxi1989.best')) || 0; } catch { return 0; } },
    set: (v: number) => { try { localStorage.setItem('taxi1989.best', String(v)); } catch { /* memoria non disponibile: il record vale solo per questa partita */ } },
  };
  let best = store.get(), primary: () => void = () => {}, secondary: () => void = () => {};
  const show = (o: { title: string; lead: string; stats?: [string, string][]; keys?: boolean; go: string; act: () => void; alt?: string; altAct?: () => void }) => {
    $('title').textContent = o.title; $('lead').textContent = o.lead;
    $('stats').replaceChildren(...(o.stats ?? []).flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; return [a, b]; }));
    $('keys').hidden = !o.keys || touch; $('go').textContent = o.go; primary = o.act; $('alt').hidden = !o.alt; $('alt').textContent = o.alt ?? ''; secondary = o.altAct ?? (() => {});
    $('best').textContent = best ? `Miglior incasso: ${best} DM` : '';
    $('screen').hidden = false; $('touch').hidden = true; $('go').focus({ preventScroll: true });
  };
  const play = () => { $('screen').hidden = true; $('hud').hidden = false; $('touch').hidden = !touch; (document.activeElement as HTMLElement | null)?.blur(); game.sound.start(); };
  const start = () => { game.newShift(); play(); };
  const pause = () => { game.pause(true); show({ title: 'Pausa', lead: 'Il tassametro è fermo. La pioggia no.', keys: true, go: 'Riprendi', act: () => { game.pause(false); play(); }, alt: 'Nuovo turno', altAct: start }); };
  $('go').addEventListener('click', () => primary()); $('alt').addEventListener('click', () => secondary());

  game.onEnd = (won) => {
    const money = Math.round(game.money), record = money > best;
    if (record) { best = money; store.set(best); }
    const min = Math.floor(game.played / 60), sec = String(Math.floor(game.played % 60)).padStart(2, '0');
    const stats: [string, string][] = [['Incasso', `${money} DM${record ? ', record!' : ''}`], ['Consegne', String(game.done)], ['Passeggeri persi', String(game.lost)], ['Derapata più lunga', `${game.driftRecord.toFixed(1).replace('.', ',')} s`], ['Durata del turno', `${min}:${sec}`]];
    $('hud').hidden = true;
    if (won) show({ title: 'Il muro è caduto', lead: 'Sei consegne, una notte, e domattina in città ci sarà una strada sola. Qualcuno dirà che è stata la politica. Tu sai che è stato il taxi.', stats, go: 'Continua, turno infinito', act: () => { game.continueEndless(); play(); }, alt: 'Nuovo turno', altAct: start });
    else {
      const left = GOAL - game.done;
      show({ title: 'Tempo scaduto', lead: game.endless ? 'Il tassametro si è spento, la città no.' : `${left === 1 ? 'Mancava una consegna' : `Mancavano ${left} consegne`} all’alba. Il muro è ancora lì, e anche il tuo turno.`, stats, go: 'Riprova', act: start });
    }
  };
  show({ title: 'Taxi Berlino 1989', lead: 'Una notte, un muro, sei passeggeri impossibili. Ognuno vuole che guidi a modo suo: accontentalo e la mancia cresce. Arriva a sei consegne prima che scada il tempo.', keys: true, go: 'Accendi il motore', act: start });

  // ---- ciclo ----
  let last = performance.now(), avg = 16, slow = 0;
  const frame = (now: number) => {
    const raw = now - last; last = now;
    const dt = Math.min(0.1, raw / 1000), n = Math.max(1, Math.ceil(dt / (1 / 90)));
    for (let i = 0; i < n; i++) game.step(dt / n);
    if (game.mode === 'finale') $('hud').hidden = true;
    game.present(dt);
    renderer.render(game.scene, game.camera);
    // risoluzione adattiva: se i 60 FPS non reggono, meno pixel prima di meno fluidità
    if (raw < 200) { avg += (raw - avg) * 0.05; slow = avg > 19 ? slow + 1 : 0; if (slow > 90 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.85); slow = 0; resize(); } }
  };
  renderer.setAnimationLoop(frame);
  if (import.meta.env.DEV) Object.assign(window, { __taxi: { game, renderer, frame } }); // solo in sviluppo: usato dai test di guida automatica
}

boot();
