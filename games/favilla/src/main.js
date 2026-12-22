import { View } from './view.js';
import { makeWorld, step, DT } from './sim.js';
import { LEVELS, POWERS } from './levels.js';
import { initAudio, play, sfx, toggleMute, duck } from './audio.js';
import models from '../build/models.min.glb';
import t0 from '../build/terrain0.min.glb'; import t1 from '../build/terrain1.min.glb'; import t2 from '../build/terrain2.min.glb'; import t3 from '../build/terrain3.min.glb';
import s1 from '../build/storia1.jpg'; import s2 from '../build/storia2.jpg'; import s3 from '../build/storia3.jpg'; import s4 from '../build/storia4.jpg';

const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const FX = document.documentElement, touch = matchMedia('(pointer: coarse)').matches; let dev = touch ? 'touch' : 'keys'; FX.dataset.dev = dev;
const setDev = d => { if (d !== dev) { dev = d; FX.dataset.dev = d; } };

// ---------------------------------------------------------------- salvataggio
const KEY = 'favilla-1'; let save = { done: 0, lv: {}, intro: false, end: false };
try { save = { ...save, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* niente memoria: si gioca lo stesso */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* idem */ } };
const dreams = () => LEVELS.reduce((n, L) => n + (save.lv[L.id]?.dreams || []).filter(Boolean).length, 0);

// ---------------------------------------------------------------- comandi
const K = {}, T = { x: 0, jump: false, dash: false }, map = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'j', KeyW: 'j', Space: 'j', KeyZ: 'j', KeyJ: 'j', KeyX: 'd', KeyK: 'd', ShiftLeft: 'd', ShiftRight: 'd', KeyC: 'd' };
let latchJ = false, latchD = false, padPrev = {};
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const k = map[e.code]; setDev('keys');
  if (k || /^(Enter|Escape|KeyP|KeyM|KeyR|ArrowDown)$/.test(e.code)) { if (!(e.target.tagName === 'BUTTON' && /Enter|Space/.test(e.code))) e.preventDefault(); } else return;
  if (k) { if (k === 'j' && !K.j) latchJ = true; if (k === 'd' && !K.d) latchD = true; K[k] = true; }
  if (!e.repeat && !(e.target.tagName === 'BUTTON' && /Enter|Space/.test(e.code))) command(e.code === 'Enter' || e.code === 'Space' ? 'ok' : e.code === 'Escape' || e.code === 'KeyP' ? 'pause' : e.code === 'KeyM' ? 'mute' : k === 'l' ? 'left' : k === 'r' ? 'right' : e.code === 'KeyR' ? 'retry' : '', e);
});
addEventListener('keyup', e => { const k = map[e.code]; if (k) K[k] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; T.x = 0; T.jump = T.dash = false; if (state === 'play') pause(true); });
function pad() {
  const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected); if (!g) return null; const b = i => !!g.buttons[i]?.pressed, ax = Math.abs(g.axes[0] || 0) > .25 ? g.axes[0] : 0;
  const s = { x: b(14) ? -1 : b(15) ? 1 : ax, jump: b(0) || b(1), dash: b(2) || b(3) || b(5) || b(7), start: b(9) }, E = (k, v) => { const r = v && !padPrev[k]; padPrev[k] = v; return r; };
  if (s.x || s.jump || s.dash || s.start) setDev('pad');
  if (E('j', s.jump)) { latchJ = true; if (state !== 'play') command('ok'); } if (E('d', s.dash)) latchD = true; if (E('s', s.start)) command('pause'); if (E('l', s.x < -.5) && state !== 'play') command('left'); if (E('r', s.x > .5) && state !== 'play') command('right'); return s;
}
const stick = $('#stick'), knob = $('#knob');
{ let id = null; const mv = e => { const r = stick.getBoundingClientRect(), d = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width * .32))); T.x = Math.abs(d) < .22 ? 0 : d > 0 ? 1 : -1; knob.style.transform = `translateX(${d * 34}px)`; }, end = e => { if (e.pointerId === id) { id = null; T.x = 0; knob.style.transform = ''; } };
  stick.addEventListener('pointerdown', e => { id = e.pointerId; stick.setPointerCapture(id); setDev('touch'); mv(e); }); stick.addEventListener('pointermove', e => e.pointerId === id && mv(e)); stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  for (const [q, k] of [['#bj', 'jump'], ['#bd', 'dash']]) { const b = $(q); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); T[k] = true; if (k === 'jump') latchJ = true; else latchD = true; b.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { T[k] = false; b.classList.remove('on'); }); }
  addEventListener('contextmenu', e => e.preventDefault()); }

// ---------------------------------------------------------------- stato
let state = 'load', view, W, li = 0, sel = 0, acc = 0, prev = { x: 0, y: 0 }, last = 0, slow = 0, freeze = 0, doneT = 0, hinted = new Set(), storyI = 0, storyA = [], storyEnd = null, busy = false;
const TXT = {
  move: { keys: 'Corri con ← → oppure A D', touch: 'Trascina a sinistra per correre', pad: 'Corri con la levetta' },
  jump: { keys: 'SPAZIO per saltare. Tienilo premuto per salire di più', touch: 'Tocca ⤒ per saltare. Tieni premuto per salire di più', pad: 'A per saltare. Tieni premuto per salire di più' },
  double: { keys: 'In aria premi ancora SPAZIO: doppio salto!', touch: 'In aria tocca ancora ⤒: doppio salto!', pad: 'In aria premi ancora A: doppio salto!' },
  stomp: { all: 'I Sonnolini si svegliano solo con un bel salto in testa' },
  dash: { keys: 'Nuovo potere! X o MAIUSC: Scatto di Fiamma, anche in aria', touch: 'Nuovo potere! Tocca la fiamma: scatto, anche in aria', pad: 'Nuovo potere! X: Scatto di Fiamma, anche in aria' },
  smash: { all: 'Lo scatto manda in frantumi i cristalli e abbatte le Sveglie spinose' },
  ember: { all: 'Tocca una brace in volo: ricarica scatto e doppio salto' },
  glide: { keys: 'Nuovo potere! Tieni premuto SPAZIO in caduta per planare', touch: 'Nuovo potere! Tieni premuto ⤒ in caduta per planare', pad: 'Nuovo potere! Tieni premuto A in caduta per planare' },
  wind: { all: 'Plana dentro le correnti dorate: ti portano su' },
  boss: { all: 'Il Re è solo stanco. Schiva i capricci, poi canta le note d’oro' },
};
const say = k => { const o = TXT[k]; if (!o) return; const h = $('#hint'); h.textContent = o[dev] || o.all; h.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => h.classList.remove('on'), 5200); };
const show = id => { document.activeElement?.blur?.(); for (const s of document.querySelectorAll('.scr')) s.classList.toggle('on', s.id === id); $('#hud').classList.toggle('on', state === 'play' || state === 'pause'); $('#touch').classList.toggle('on', state === 'play'); };
async function wipe(fn) { if (busy) return; busy = true; const w = $('#wipe'); w.classList.add('on'); await new Promise(r => setTimeout(r, 430)); fn(); await new Promise(r => setTimeout(r, 120)); w.classList.remove('on'); busy = false; }

function command(c, e) {
  if (!c || busy) return; if (c === 'mute') return mute();
  if (state === 'title' && c === 'ok') start();
  else if (state === 'story' && (c === 'ok' || c === 'right')) nextPanel(); else if (state === 'story' && c === 'pause') storyEnd();
  else if (state === 'map') { if (c === 'left') pick(sel - 1); if (c === 'right') pick(sel + 1); if (c === 'ok' && e?.target?.tagName !== 'BUTTON') enter(sel); if (c === 'pause') toTitle(); }
  else if (state === 'play') { if (c === 'pause') pause(true); }
  else if (state === 'pause') { if (c === 'pause' || (c === 'ok' && e?.target?.tagName !== 'BUTTON')) pause(false); if (c === 'retry') enter(li); }
  else if (state === 'res' && c === 'ok' && e?.target?.tagName !== 'BUTTON' && doneT > .8) toMap(); else if (state === 'res' && c === 'retry') enter(li);
}
const mute = () => { const m = toggleMute(); for (const b of document.querySelectorAll('.mute')) { b.setAttribute('aria-pressed', m); b.textContent = m ? 'Audio spento' : 'Audio acceso'; } };
function toTitle() { if (state !== 'title') wipe(() => { state = 'title'; show('title'); play('map', 1 + save.done); }); }
function start() { initAudio(); sfx({ t: 'ok' }); play('map', 1 + save.done); if (!save.intro) story([[s1, 'Nel cielo di Altrove vola Nonna Balena. Porta sul dorso isole, case e boschi, e canta da sempre la stessa ninna nanna. È il suo canto a tenerla in volo.'], [s2, 'Ma lassù Re Sbadiglio non dorme da mille anni. Una notte, pazzo di sonno, rubò la canzone e ne sparse le note nel vento.'], [s3, 'La balena tacque e cominciò a cadere. Nell’ultimo lampione ancora acceso, una scintilla aprì gli occhi. Si chiamava Favilla.']], () => { save.intro = true; store(); toMap(); }); else toMap(); }
function story(p, end) { wipe(() => { state = 'story'; storyA = p; storyEnd = () => { if (state === 'story') end(); }; storyI = -1; show('story'); nextPanel(); }); }
function nextPanel() { storyI++; if (storyI >= storyA.length) return storyEnd(); sfx({ t: 'ui' }); const [src, tx] = storyA[storyI], im = $('#panel'); im.classList.remove('go'); im.src = src; im.alt = tx; void im.offsetWidth; im.classList.add('go'); const p = $('#caption'); p.replaceChildren(...tx.split(' ').map((w, i) => { const s = el('span', '', w + ' '); s.style.animationDelay = i * 45 + 'ms'; return s; })); $('#dots').textContent = `${storyI + 1} di ${storyA.length}`; }
const unlocked = i => i <= save.done;
function toMap(i) { wipe(() => { state = 'map'; view.buildMap(); view.rainbow(dreams() >= 9); sel = i ?? Math.min(save.done, 3); view.hx = view.nodes[Math.max(0, sel - (i === undefined && sel > 0 ? 1 : 0))][0]; play('map', 1 + save.done); cards(); pick(sel, true); show('map'); }); }
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
function cards() {
  $('#cards').replaceChildren(...LEVELS.map((L, i) => { const b = el('button', 'card'), d = save.lv[L.id], o = unlocked(i); b.disabled = !o; b.dataset.i = i; b.append(el('small', '', L.sub), el('b', '', o ? L.name : 'Ancora lontano')); const r = el('span', 'row'); if (!L.boss) for (let k = 0; k < 3; k++) r.append(el('i', 'dream' + (d?.dreams?.[k] ? ' got' : ''))); if (d) { r.append(el('em', '', fmt(d.time))); r.append(el('strong', 'rk', d.rank)); } b.append(r); b.addEventListener('click', () => sel === i ? enter(i) : pick(i)); return b; }));
  const n = dreams(); $('#dreams').textContent = n >= 9 ? 'Tutti i 9 sogni ritrovati: fiamma arcobaleno!' : `Sogni nascosti: ${n} di 9`; $('#verses').textContent = save.done >= 4 ? 'Nonna Balena canta di nuovo' : `Strofe ritrovate: ${Math.min(3, save.done)} di 3`;
}
function pick(i, q) { i = Math.max(0, Math.min(3, i)); if (!unlocked(i)) return; if (!q) sfx({ t: 'ui' }); sel = i; for (const b of document.querySelectorAll('.card')) { const on = +b.dataset.i === i; b.classList.toggle('sel', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } $('#go').textContent = i === 3 ? 'Affronta il Re' : 'Entra'; }
function enter(i) {
  sfx({ t: 'ok' }); wipe(() => {
    li = i; const L = LEVELS[i]; W = makeWorld(L, POWERS(L.boss ? 3 : Math.max(save.done, i))); view.buildLevel(L, i, W); view.rainbow(dreams() >= 9); state = 'play'; acc = 0; doneT = 0; slow = 0; freeze = 0; hinted.clear(); prev = { x: W.p.x, y: W.p.y }; latchJ = latchD = false; T.jump = T.dash = false; shown = {};
    $('#bd').style.visibility = W.powers.dash ? '' : 'hidden'; $('#hint').classList.remove('on'); $('#bossbar').hidden = !L.boss; $('#counts').hidden = !!L.boss; $('#ds').replaceChildren(...W.stars.map(() => el('i', 'dream')));
    const c = $('#card'); c.replaceChildren(el('small', '', L.sub), el('b', '', L.name)); c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); play(L.theme, 3); duck(false); show('none'); if (L.boss) setTimeout(() => say('boss'), 1600);
  });
}
function pause(v) { if (v && state === 'play' && !W.done) { state = 'pause'; duck(true); show('pause'); $('#resume').focus({ preventScroll: true }); } else if (!v && state === 'pause') { state = 'play'; duck(false); show('none'); latchJ = latchD = false; } }
function results() {
  const L = LEVELS[li], n = W.notes.length, got = W.notesGot, pc = n ? got / n : 1, tm = Math.max(0, Math.min(1, 1.6 - W.time / L.par * .6)), ds = W.stars.map(s => s.got), sc = L.boss ? 100 - W.deaths * 12 - Math.max(0, W.time - L.par) * .2 : pc * 50 + tm * 25 + Math.min(1, W.best / 40) * 25 - W.deaths * 4, rank = sc >= 92 ? 'S' : sc >= 76 ? 'A' : sc >= 55 ? 'B' : 'C';
  const old = save.lv[L.id], O = 'CBAS', first = save.done <= li; save.lv[L.id] = { time: old ? Math.min(old.time, W.time) : W.time, rank: old && O.indexOf(old.rank) > O.indexOf(rank) ? old.rank : rank, dreams: ds.map((d, i) => d || !!old?.dreams?.[i]), notes: Math.max(old?.notes || 0, got) }; save.done = Math.max(save.done, li + 1); store();
  if (L.boss) { state = 'res'; doneT = -9; play('end', 3); return story([[s4, 'Re Sbadiglio chiuse gli occhi, e russò così piano che le nuvole si fermarono ad ascoltare. Nonna Balena riprese quota, cantando. E Favilla, per la prima volta, si concesse un sogno.']], () => { save.end = true; store(); $('#fin').textContent = dreams() >= 9 ? 'Hai ritrovato ogni sogno di Altrove.' : `Ti mancano ${9 - dreams()} sogni nascosti: ritrovali tutti e la tua fiamma cambierà colore.`; wipe(() => { state = 'end'; view.buildMap(); sel = 3; view.hx = view.nodes[3][0]; show('end'); }); }); }
  state = 'res'; doneT = 0; $('#rname').textContent = L.sub.replace('strofa', 'strofa è tua'); const rr = $('#rank'); rr.textContent = rank; rr.className = 'rk-' + rank; void rr.offsetWidth; rr.classList.add('pop');
  $('#rstat').replaceChildren(...[['Note', `${got} di ${n}`], ['Tempo', fmt(W.time) + (old && W.time < old.time ? ' record!' : '')], ['Catena', `×${W.best}`], ['Cadute', W.deaths]].map(([a, b]) => { const d = el('div'); d.append(el('span', '', a), el('b', '', String(b))); return d; })); $('#rd').replaceChildren(...ds.map(d => el('i', 'dream big' + (d ? ' got' : ''))));
  $('#rnew').textContent = first ? ['Hai imparato lo Scatto di Fiamma. Provalo anche nei prati: i tempi crollano.', 'Hai imparato la Planata. Tieni premuto il salto per galleggiare.', 'La canzone è intera. Manca solo chi deve ascoltarla.'][li] : rank === 'S' ? 'Perfetta. Nonna Balena sorride.' : 'Per la S: raccogli tutto, corri e non spezzare la catena.'; show('res'); $('#rgo').focus({ preventScroll: true });
}

// ---------------------------------------------------------------- HUD
let shown = {};
const put = (k, v, f) => { if (shown[k] !== v) { shown[k] = v; f(v); } };
function hud() {
  put('hp', W.p.dead ? 0 : W.p.hp, v => document.querySelectorAll('#hp i').forEach((h, i) => h.classList.toggle('off', i >= v)));
  put('n', W.notesGot, v => { $('#nn').textContent = `${v}/${W.notes.length}`; const e = $('#notes'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); });
  put('t', Math.floor(W.time), () => { $('#time').textContent = fmt(W.time).split('.')[0]; });
  put('ds', W.stars.filter(s => s.got).length, () => [...$('#ds').children].forEach((d, i) => d.classList.toggle('got', W.stars[i].got)));
  put('ch', W.chain, v => { const c = $('#chain'); c.classList.toggle('on', v > 2); if (v > 2) { c.firstElementChild.textContent = '×' + v; c.lastElementChild.textContent = v >= 40 ? 'Leggenda!' : v >= 25 ? 'Magnifico!' : v >= 12 ? 'Che melodia!' : 'Catena'; c.style.setProperty('--h', Math.max(0, 48 - v)); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } });
  if (W.chain > 2) $('#chain').style.setProperty('--p', W.chainT / 170);
  if (W.boss) { put('ph', W.boss.phase, v => document.querySelectorAll('#bossbar i').forEach((h, i) => h.classList.toggle('got', i < v))); put('bs', W.boss.asleep ? 'Dorme…' : W.boss.state === 'verse' ? 'Canta! Raccogli le note d’oro' : 'Re Sbadiglio', v => { $('#bs').textContent = v; }); }
}
function handle(e) {
  view.event(e); sfx(e, W.chain);
  if (e.t === 'kill' || e.t === 'smash') freeze = 4; if (e.t === 'star') freeze = 7; if (e.t === 'hurt') freeze = 5; if (e.t === 'slam') freeze = 2;
  if (e.t === 'goal') { slow = 1; duck(true); } if (e.t === 'asleep') { slow = 1; play('end', 3); }
  if (navigator.vibrate && dev === 'touch' && /hurt|slam|smash|star/.test(e.t)) try { navigator.vibrate(35); } catch { /* */ }
}
function loop(now) {
  requestAnimationFrame(loop); let dt = Math.min(.1, (now - last) / 1000 || .016); last = now; tick(dt);
}
function tick(dt) {
  const gp = pad();
  if (state === 'play') {
    slow = Math.max(0, slow - dt * .9); acc += dt * (slow > 0 ? .35 : 1); let n = 0;
    while (acc >= DT && n++ < 6) {
      acc -= DT; if (freeze > 0) { freeze--; continue; }
      prev = { x: W.p.x, y: W.p.y }; const x = (K.r ? 1 : 0) - (K.l ? 1 : 0) || T.x || gp?.x || 0;
      const inp = bot ? bot(W) : { x, jump: !!(K.j || T.jump || gp?.jump || latchJ), dash: !!(K.d || T.dash || gp?.dash || latchD) }; latchJ = latchD = false;
      step(W, inp); if (Math.hypot(W.p.x - prev.x, W.p.y - prev.y) > 3) prev = { x: W.p.x, y: W.p.y }; const ev = W.ev; W.ev = []; ev.forEach(handle);
    }
    if (n >= 6) acc = 0;
    for (const [x, y, k] of W.L.signs || []) if (k && !hinted.has(k) && Math.abs(W.p.x - x) < 2.5 && Math.abs(W.p.y - y) < 6) { hinted.add(k); say(k); }
    hud(); view.frame(W, prev, freeze > 0 ? 1 : acc / DT, dt);
    if (W.done && (doneT += dt) > (W.boss ? .2 : 2.6)) results();
  } else if (state === 'pause') view.render(0); else if (state === 'res') { doneT += dt; view.frame(W, W.p, 1, dt); }
  else if (state === 'title' || state === 'map' || state === 'end') view.mapFrame(state === 'map' ? 'map' : 'title', sel, save.done, dt);
}
let bot = null;

(async () => {
  try { view = new View($('#c')); } catch (e) { $('#loadmsg').textContent = 'Questo gioco ha bisogno di WebGL 2. Prova con un browser aggiornato o attiva l’accelerazione grafica.'; return; }
  await view.load({ models, terrain: [t0, t1, t2, t3] }); addEventListener('resize', () => view.resize());
  const on = (q, f) => $(q).addEventListener('click', f); on('#start', start); on('#next', nextPanel); on('#skip', () => storyEnd()); on('#go', () => enter(sel)); on('#resume', () => pause(false)); on('#again', () => enter(li)); on('#tomap', () => { duck(false); toMap(li); }); on('#rgo', () => { duck(false); toMap(); }); on('#rre', () => enter(li)); on('#bp', () => pause(true)); on('#endmap', () => toMap(3)); on('#back', toTitle); for (const b of document.querySelectorAll('.mute')) b.addEventListener('click', mute);
  view.buildMap(); view.rainbow(dreams() >= 9); sel = Math.min(save.done, 3); view.hx = view.nodes[sel][0]; if (save.intro) $('#start').textContent = 'Continua'; state = 'title'; show('title'); $('#start').focus({ preventScroll: true });
  // appigli per i test automatici (tools/shots.cjs)
  globalThis.favilla = { get W() { return W; }, get state() { return state; }, view, save, tick, enter, toMap, step, bot: f => { bot = f; }, manual() { loopOn = false; }, results };
  if (loopOn) requestAnimationFrame(n => { last = n; loop(n); });
})();
let loopOn = !new URLSearchParams(location.search).has('test');
