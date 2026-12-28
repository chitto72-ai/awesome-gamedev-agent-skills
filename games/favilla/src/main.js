import { View } from './view.js';
import { makeWorld, step, DT } from './sim.js';
import { LEVELS, POWERS, ACTS, actOf } from './levels.js';
import { t, setLang, getLang, miss } from './lingua.js';
import { initAudio, play, sfx, toggleMute, duck } from './audio.js';
import models from '../build/models.min.glb';
import t0 from '../build/terrain0.min.glb';
import t1 from '../build/terrain1.min.glb';
import t2 from '../build/terrain2.min.glb';
import t3 from '../build/terrain3.min.glb';
import t4 from '../build/terrain4.min.glb';
import t5 from '../build/terrain5.min.glb';
import t6 from '../build/terrain6.min.glb';
import t7 from '../build/terrain7.min.glb';
import t8 from '../build/terrain8.min.glb';
import t9 from '../build/terrain9.min.glb';
import t10 from '../build/terrain10.min.glb';
import t11 from '../build/terrain11.min.glb';
import t12 from '../build/terrain12.min.glb';
import t13 from '../build/terrain13.min.glb';
import t14 from '../build/terrain14.min.glb';
import t15 from '../build/terrain15.min.glb';
import t16 from '../build/terrain16.min.glb';
import s1 from '../build/storia1.jpg';
import s2 from '../build/storia2.jpg';
import s3 from '../build/storia3.jpg';
import s4 from '../build/storia4.jpg';
import s5 from '../build/storia5.jpg';
import s6 from '../build/storia6.jpg';
import s7 from '../build/storia7.jpg';
import s8 from '../build/storia8.jpg';
import s9 from '../build/storia9.jpg';
import s10 from '../build/storia10.jpg';
import s12 from '../build/storia12.jpg';
import s13 from '../build/storia13.jpg';
import s14 from '../build/storia14.jpg';
import s15 from '../build/storia15.jpg';

const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const FX = document.documentElement, touch = matchMedia('(pointer: coarse)').matches; let dev = touch ? 'touch' : 'keys'; FX.dataset.dev = dev;
const setDev = d => { if (d !== dev) { dev = d; FX.dataset.dev = d; } };

// ---------------------------------------------------------------- salvataggio
const KEY = 'favilla-1'; let save = { done: 0, lv: {}, intro: false, end: false, a1: false, a2: false, a3: false, calm: false, ghost: true, gfx: 'auto', flame: null, lang: null };
try { save = { ...save, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* niente memoria: si gioca lo stesso */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* idem */ } };
const dreams = () => LEVELS.reduce((n, L) => n + (save.lv[L.id]?.dreams || []).filter(Boolean).length, 0);

// il fantasma del tuo tempo migliore: una posizione ogni 4 passi
const loadGhost = id => { try { return JSON.parse(localStorage.getItem('favilla-g-' + id)); } catch { return null; } }, saveGhost = (id, g) => { try { localStorage.setItem('favilla-g-' + id, JSON.stringify(g)); } catch { /* memoria piena: pazienza */ } };
const FLAMES = [{ n: 'Fuoco', at: 0, c: ['#ff5a1a', '#ffd84a', '#ff9a3a'] }, { n: 'Smeraldo', at: 5, c: ['#0fae5a', '#d8ff7a', '#7affa0'] }, { n: 'Arcobaleno', at: 9, c: 'arcobaleno' }, { n: 'Zaffiro', at: 16, c: ['#1f5aff', '#9af4ff', '#6ac8ff'] }, { n: 'Rosa di sogno', at: 23, c: ['#ff2a8a', '#ffd0f0', '#ff8ad0'] }, { n: 'Luce di luna', at: 30, c: ['#a890ff', '#ffffff', '#fff4c8'] }, { n: 'Alba', at: 39, c: ['#ff6a9a', '#fff4b8', '#a8f4ff'] }], TOT = LEVELS.filter(L => !L.boss).length * 3;
const flames = () => FLAMES.filter(f => dreams() >= f.at), flame = () => { const F = flames(); return F.find(f => f.n === save.flame) || F[F.length - 1]; }, dress = () => view.flame(flame().c);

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
let state = 'load', act = 0, rec = [], ghost = null, view, W, li = 0, sel = 0, acc = 0, prev = { x: 0, y: 0 }, last = 0, slow = 0, colpo = 0, colpo0 = 1, doneT = 0, hinted = new Set(), storyI = 0, storyA = [], storyEnd = null, busy = false;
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
  wall: { keys: 'Nuovo potere! Premi contro un muro per scivolare, poi SPAZIO: salto a parete', touch: 'Nuovo potere! Premi contro un muro per scivolare, poi ⤒: salto a parete', pad: 'Nuovo potere! Premi contro un muro per scivolare, poi A: salto a parete' },
  cannon: { all: 'Salta dentro il soffione: prende fiato e ti spara lontano' },
  swim: { keys: 'Nell’acqua SPAZIO ti fa nuotare, quante volte vuoi. Le meduse fanno da trampolino', touch: 'Nell’acqua ⤒ ti fa nuotare, quante volte vuoi. Le meduse fanno da trampolino', pad: 'Nell’acqua A ti fa nuotare, quante volte vuoi. Le meduse fanno da trampolino' },
  blink: { all: 'Tic e Tac si danno il cambio: salta quando il prossimo si accende' },
  dash2: { all: 'Nuovo potere! Due Scatti di Fiamma prima di toccare terra' },
  ice: { all: 'Il ghiaccio scivola: frena in anticipo, o usalo per prendere velocità' },
  jet: { all: 'La bocca brilla prima di sputare fuoco: passa quando si spegne' },
  lava: { all: 'Il metallo fuso non perdona. Le ruote girano sempre uguali: prendi il ritmo' },
  chase: { all: 'Mezzanotte ti insegue. Corri, e non voltarti!' },
  moon: { all: 'Quassù pesi la metà: salti altissimi e cadute lente' },
  sveglia: { all: 'Schiva ingranaggi, anelli e lancette. Poi suona le campane: scatto o salto in testa' },
  vine: { all: 'Salta verso il fiore della liana e ti ci aggrappi. Salta ancora quando sale: ti porti via lo slancio' },
  bell: { all: 'Tocca un fiore-campana: accende i ponti di luce. Ma solo per poco!' },
  ride: { all: 'Salta in groppa al Balenotto: ti aspetta, poi vola' },
  eco: { all: 'L’Eco rifà la tua strada un attimo dopo. Tocca una nota, poi fai passare lei' },
  mezzanotte: { all: 'Le ombre si annunciano prima di colpire. Accendi tutti i lumi insieme!' },
};
const say = k => { const o = TXT[k]; if (!o) return; const h = $('#hint'); h.textContent = t(o[dev] || o.all); h.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => h.classList.remove('on'), 5200); };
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
const mute = () => { const m = toggleMute(); for (const b of document.querySelectorAll('.mute')) { b.setAttribute('aria-pressed', m); b.textContent = t(m ? 'Audio spento' : 'Audio acceso'); } muted = m; };
let muted = false;
function language(l) { setLang(l); if (save.intro) $('#start').textContent = t('Continua'); if (muted) for (const b of document.querySelectorAll('.mute')) b.textContent = t('Audio spento'); const b = $('#lang'); b.textContent = l === 'it' ? 'English' : 'Italiano'; b.lang = l === 'it' ? 'en' : 'it'; }
const mapSong = a => play(['map', 'map2', 'map3', 'map4'][a], a ? 3 : 1 + save.done);
function toTitle() { if (state !== 'title') wipe(() => { state = 'title'; if (view.act) view.buildMap(0); sel = Math.min(save.done, 3); view.hx = view.nodes[sel][0]; show('title'); mapSong(0); }); }
const INTRO = [
  ['intro', [[s1, 'Nel cielo di Altrove vola Nonna Balena. Porta sul dorso isole, case e boschi, e canta da sempre la stessa ninna nanna. È il suo canto a tenerla in volo.'], [s2, 'Ma lassù Re Sbadiglio non dorme da mille anni. Una notte, pazzo di sonno, rubò la canzone e ne sparse le note nel vento.'], [s3, 'La balena tacque e cominciò a cadere. Nell’ultimo lampione ancora acceso, una scintilla aprì gli occhi. Si chiamava Favilla.']]],
  ['a1', [[s5, 'Ma chi non dorme da mille anni ha mille anni di sogni arretrati. Appena il Re chiuse gli occhi, uscirono tutti insieme e riempirono il cielo.'], [s6, 'Là dentro si erano persi tre ricordi felici: una merenda, una gita al mare, un’ora senza fretta. «Riportameli», mormorò il Re nel sonno. E Favilla saltò nel sogno.']]],
  ['a2', [[s7, 'Coi ricordi tornò anche la verità. Non era stata l’insonnia a rubargli le notti. Era stata lei: Mezzanotte, il silenzio tra una nota e l’altra.'], [s8, 'Nessuno l’aveva mai cantata, nessuno la ricordava. «Se per me non c’è posto nella canzone», disse, «allora niente più canzone». E spense la Luna.']]],
  ['a3', [[s12, 'Quella notte la ninna nanna, adesso che aveva anche il suo silenzio, arrivò più lontano del solito. E proprio nella pausa, da sotto le nuvole, una vocina stonata rispose.'], [s13, 'Nonna Balena la riconobbe subito: era la voce del suo piccolo, perduto in una tempesta tanti anni fa. «Vado io», disse Favilla. E si tuffò oltre il bordo del cielo.']]],
];
function start() { initAudio(); sfx({ t: 'ok' }); mapSong(actOf(Math.min(save.done, LEVELS.length - 1))); toMap(); }
function story(p, end) { wipe(() => { state = 'story'; storyA = p; storyEnd = () => { if (state === 'story') end(); }; storyI = -1; show('story'); nextPanel(); }); }
function nextPanel() { storyI++; if (storyI >= storyA.length) return storyEnd(); sfx({ t: 'ui' }); const [src, it] = storyA[storyI], tx = t(it), im = $('#panel'); im.classList.remove('go'); im.src = src; im.alt = tx; void im.offsetWidth; im.classList.add('go'); const p = $('#caption'); p.replaceChildren(...tx.split(' ').map((w, i) => { const s = el('span', '', w + ' '); s.style.animationDelay = i * 45 + 'ms'; return s; })); $('#dots').textContent = t('{0} di {1}', storyI + 1, storyA.length); }
const unlocked = i => i <= save.done;
// alla mappa, passando per il prologo dell'atto se è la prima volta
function toMap(i) {
  const to = Math.min(i ?? save.done, LEVELS.length - 1), a = actOf(to), [k, p] = INTRO[a];
  if (!save[k]) { mapSong(a); return story(p, () => { save[k] = true; store(); toMap(i); }); }
  wipe(() => openMap(to, i === undefined && to > ACTS[a].from ? to - 1 : to));
}
function openMap(to, from = to) { state = 'map'; act = actOf(to); view.buildMap(act); dress(); sel = to; view.hx = view.nodes[from - ACTS[act].from][0]; mapSong(act); cards(); pick(sel, true); show('map'); }
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const BOSS = { re: ['Re Sbadiglio', 'Affronta il Re', 'Canta! Raccogli le note d’oro', 'Dorme…'], sveglia: ['La Gran Sveglia', 'Affronta la Sveglia', 'Suona le campane!', 'Si è scaricata…'], mezzanotte: ['Mezzanotte', 'Affronta Mezzanotte', 'Accendi tutti i lumi!', 'Ascolta…'], eco: ['L’Eco', 'Affronta l’Eco', 'Tocca le note, poi falle toccare all’Eco', 'Canta con te…'] }, bossOf = L => L.boss && BOSS[L.boss === true ? 're' : L.boss];
function cards() {
  const A = ACTS[act]; $('#acts').replaceChildren(...ACTS.map((a, k) => { const b = el('button', 'act' + (k === act ? ' on' : ''), ['I', 'II', 'III', 'IV'][k]); b.disabled = !unlocked(a.from); b.setAttribute('aria-label', `${t(a.sub)}: ${t(unlocked(a.from) ? a.name : 'ancora chiuso')}`); b.addEventListener('click', () => { if (k !== act) toMap(Math.min(save.done, a.to)); }); return b; }));
  $('#cards').replaceChildren(...LEVELS.map((L, i) => { if (i < A.from || i > A.to) return null; const b = el('button', 'card'), d = save.lv[L.id], o = unlocked(i); b.disabled = !o; b.dataset.i = i; b.append(el('small', '', t(L.sub)), el('b', '', t(o ? L.name : 'Ancora lontano'))); const r = el('span', 'row'); if (!L.boss) for (let k = 0; k < 3; k++) r.append(el('i', 'dream' + (d?.dreams?.[k] ? ' got' : ''))); if (d) { r.append(el('em', '', fmt(d.time))); r.append(el('strong', 'rk', d.rank)); } b.append(r); b.addEventListener('click', () => sel === i ? enter(i) : pick(i)); return b; }).filter(Boolean));
  const n = dreams(), nx = FLAMES.find(f => f.at > n); $('#mname').textContent = t(A.name); $('#dreams').textContent = t('Sogni: {0} di {1}', n, TOT) + (nx ? t('. A {0}: fiamma {1}', nx.at, t(nx.n)) : ''); $('#flame').textContent = t('Fiamma: {0}', t(flame().n)); $('#flame').hidden = flames().length < 2;
}
function pick(i, q) {
  if (i < 0 || i >= LEVELS.length || !unlocked(i)) return; if (actOf(i) !== act) return toMap(i); if (!q) sfx({ t: 'ui' }); sel = i;
  for (const b of document.querySelectorAll('.card')) { const on = +b.dataset.i === i; b.classList.toggle('sel', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } $('#go').textContent = t(bossOf(LEVELS[i])?.[1] || 'Entra');
}
const opts = () => { $('#calm').textContent = t('Modalità serena: {0}', t(save.calm ? 'sì' : 'no')); $('#calm').setAttribute('aria-pressed', save.calm); $('#ghost').textContent = t('Fantasma: {0}', t(save.ghost ? 'sì' : 'no')); $('#ghost').setAttribute('aria-pressed', save.ghost); $('#calmtx').hidden = !save.calm; $('#gfx').textContent = t('Grafica: {0}', t(save.gfx)); };
const GFX = ['auto', 'alta', 'leggera'];
function enter(i) {
  sfx({ t: 'ok' }); wipe(() => {
    li = i; const L = LEVELS[i]; W = makeWorld(L, POWERS(L.boss ? i : Math.max(save.done, i))); W.calm = W.eased = save.calm; rec = []; ghost = !L.boss && save.ghost ? loadGhost(L.id) : null; view.buildLevel(L, i, W); dress(); state = 'play'; acc = 0; doneT = 0; slow = 0; colpo = 0; hinted.clear(); prev = { x: W.p.x, y: W.p.y }; latchJ = latchD = false; T.jump = T.dash = false; shown = {};
    $('#bd').style.visibility = W.powers.dash ? '' : 'hidden'; $('#hint').classList.remove('on'); $('#bossbar').hidden = !L.boss; if (W.boss) $('#bossbar div').replaceChildren(...Array.from({ length: W.boss.n }, () => el('i'))); $('#counts').hidden = !!L.boss; $('#ds').replaceChildren(...W.stars.map(() => el('i', 'dream')));
    const c = $('#card'); c.replaceChildren(el('small', '', t(L.sub)), el('b', '', t(L.name))); c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); play(L.theme, 3); duck(false); show('none'); if (L.boss) setTimeout(() => say(L.boss === true ? 'boss' : L.boss), 1600);
  });
}
function pause(v) { if (v && state === 'play' && !W.done) { state = 'pause'; duck(true); opts(); show('pause'); $('#resume').focus({ preventScroll: true }); } else if (!v && state === 'pause') { state = 'play'; duck(false); show('none'); latchJ = latchD = false; } }
const NEWS = { 0: 'Hai imparato lo Scatto di Fiamma. Provalo anche nei prati: i tempi crollano.', 1: 'Hai imparato la Planata. Tieni premuto il salto per galleggiare.', 2: 'La canzone è intera. Manca solo chi deve ascoltarla.', 4: 'Il Re si lecca i baffi nel sonno. Il prossimo ricordo sa di sale.', 5: 'Il mare è tornato al suo posto. Senti questo ticchettio?', 6: 'Manca solo il cuore del sogno. E fa un gran baccano.', 8: 'Una luce si riaccende sulla Luna. Sotto il ghiaccio, qualcosa brucia.', 9: 'Le stelle nuove sono pronte. Ma Mezzanotte ti ha vista.', 10: 'L’hai seminata! La Luna è a un salto.', 11: 'Quattro luci accese. Resta il buio più fondo.', 13: 'Laggiù qualcuno canticchia. La vocina è più vicina.', 14: 'La grotta ripete tutto, un attimo dopo. Qualcuno ascolta.', 15: 'Il Balenotto è salvo, ma muto: la sua voce ce l’ha l’Eco.' };
function results() {
  const L = LEVELS[li], n = W.notes.length, got = W.notesGot, pc = n ? got / n : 1, tm = Math.max(0, Math.min(1, 1.6 - W.time / L.par * .6)), ds = W.stars.map(s => s.got), sc = L.boss ? 100 - W.deaths * 12 - Math.max(0, W.time - L.par) * .2 : pc * 50 + tm * 25 + Math.min(1, W.best / 40) * 25 - W.deaths * 4, rank = sc >= 92 && !W.eased ? 'S' : sc >= 76 ? 'A' : sc >= 55 ? 'B' : 'C';
  const before = flames().length, old = save.lv[L.id], O = 'CBAS', first = save.done <= li; save.lv[L.id] = { time: old ? Math.min(old.time, W.time) : W.time, rank: old && O.indexOf(old.rank) > O.indexOf(rank) ? old.rank : rank, dreams: ds.map((d, i) => d || !!old?.dreams?.[i]), notes: Math.max(old?.notes || 0, got) }; save.done = Math.max(save.done, li + 1); store();
  const rival = loadGhost(L.id); if (!L.boss && !bot && (!rival || W.time < rival.t)) saveGhost(L.id, { t: W.time, p: rec }); const fresh = flames().length > before && flames().at(-1);
  if (L.boss) {
    state = 'res'; doneT = -9; play('end', 3);
    if (li === 3) return story([[s4, 'Re Sbadiglio chiuse gli occhi, e russò così piano che le nuvole si fermarono ad ascoltare. Nonna Balena riprese quota, cantando. E Favilla, per la prima volta, si concesse un sogno.']], () => toMap(first ? undefined : 3));
    if (li === 7) return toMap(first ? undefined : 7);
    if (li === 12) return story([[s9, 'Favilla smise di cantare e restò in ascolto. Sentì Mezzanotte respirare. «Senza il silenzio tra una nota e l’altra», le disse, «non c’è canzone».'], [s10, 'Da quella notte la ninna nanna ha una pausa in più, lunga un respiro. È lei. E quando la senti, la Luna si accende, la balena vola, e il Re, finalmente, russa.']], () => { save.end = true; store(); toMap(first ? undefined : 12); });
    return story([[s14, 'L’Eco non era cattiva. Non aveva mai avuto una voce sua, e per non restare sola si teneva stretta quella degli altri. «Cantiamo insieme», disse Favilla. «Tu, un passo dopo di me.»'], [s15, 'Due voci, una che parte e una che la rincorre: si chiama canone. Nonna Balena riabbracciò il suo Balenotto. E da allora, quando canti al cielo, il cielo ti risponde.']], () => { view.famiglia = true; const n = dreams(); $('#fin').textContent = n >= TOT ? t('Hai ritrovato ogni sogno: la tua fiamma ora è luce d’alba.') : t('Ti mancano {0} sogni nascosti: ognuno avvicina una nuova fiamma.', TOT - n); wipe(() => { state = 'end'; view.buildMap(0); dress(); sel = 3; view.hx = view.nodes[3][0]; mapSong(0); show('end'); }); });
  }
  state = 'res'; doneT = 0; $('#rname').textContent = t(L.sub.replace(/strofa|ricordo|luce|richiamo/, m => m + (/ricordo|richiamo/.test(m) ? ' è tuo' : ' è tua'))); const rr = $('#rank'); rr.textContent = rank; rr.className = 'rk-' + rank; void rr.offsetWidth; rr.classList.add('pop');
  $('#rstat').replaceChildren(...[['Note', t('{0} di {1}', got, n)], ['Tempo', fmt(W.time) + (old && W.time < old.time ? t(' record!') : '')], ['Catena', `×${W.best}`], ['Cadute', W.deaths]].map(([a, b]) => { const d = el('div'); d.append(el('span', '', t(a)), el('b', '', String(b))); return d; })); $('#rd').replaceChildren(...ds.map(d => el('i', 'dream big' + (d ? ' got' : ''))));
  $('#rnew').textContent = fresh ? t('Nuova fiamma: {0}! La scegli dalla mappa.', t(fresh.n)) : t(first ? NEWS[li] : rank === 'S' ? 'Perfetta. Nonna Balena sorride.' : W.eased ? 'Con la modalità serena il voto più alto è A.' : rival && W.time < rival.t ? 'Hai battuto il tuo fantasma. Ora ne corre uno più veloce.' : 'Per la S: raccogli tutto, corri e non spezzare la catena.'); show('res'); $('#rgo').focus({ preventScroll: true });
}

// ---------------------------------------------------------------- HUD
let shown = {};
const put = (k, v, f) => { if (shown[k] !== v) { shown[k] = v; f(v); } };
function hud() {
  put('hp', W.p.dead ? 0 : W.p.hp, v => document.querySelectorAll('#hp i').forEach((h, i) => h.classList.toggle('off', i >= v)));
  put('n', W.notesGot, v => { $('#nn').textContent = `${v}/${W.notes.length}`; const e = $('#notes'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); });
  put('t', Math.floor(W.time), () => { $('#time').textContent = fmt(W.time).split('.')[0]; });
  put('ds', W.stars.filter(s => s.got).length, () => [...$('#ds').children].forEach((d, i) => d.classList.toggle('got', W.stars[i].got)));
  put('ch', W.chain, v => { const c = $('#chain'); c.classList.toggle('on', v > 2); if (v > 2) { c.firstElementChild.textContent = '×' + v; c.lastElementChild.textContent = t(v >= 40 ? 'Leggenda!' : v >= 25 ? 'Magnifico!' : v >= 12 ? 'Che melodia!' : 'Catena'); c.style.setProperty('--h', Math.max(0, 48 - v)); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } });
  if (W.chain > 2) $('#chain').style.setProperty('--p', W.chainT / 170);
  if (W.boss) { put('ph', W.boss.phase, v => document.querySelectorAll('#bossbar i').forEach((h, i) => h.classList.toggle('got', i < v))); put('bs', (B => W.boss.asleep ? B[3] : W.boss.state !== 'verse' ? B[0] : /mezzanotte|eco/.test(W.boss.kind) && W.boss.phase === 3 ? 'Ora canta. Con lei' : B[2])(BOSS[W.boss.kind]), v => { $('#bs').textContent = t(v); }); }
}
function handle(e) {
  view.event(e); sfx(e, W.chain);
  const k = { kill: .11, smash: .12, bell: .12, star: .2, hurt: .16, slam: .06 }[e.t]; if (k > colpo) colpo = colpo0 = k;
  if (e.t === 'goal') { slow = 1; duck(true); } if (e.t === 'asleep') { slow = 1; play('end', 3); }
  if (navigator.vibrate && dev === 'touch' && /hurt|slam|smash|star|shoot|bell/.test(e.t)) try { navigator.vibrate(35); } catch { /* */ }
}
function shadeAt(a = 0) { if (!ghost || !save.ghost || W.done) return null; const q = Math.max(0, W.tick - 1 + a) / 4, i = Math.floor(q) * 2, p = ghost.p; if (i + 3 >= p.length) return null; const f = q % 1; return Math.abs(p[i + 2] - p[i]) > 60 ? [p[i] / 20, p[i + 1] / 20, 1] : [(p[i] + (p[i + 2] - p[i]) * f) / 20, (p[i + 1] + (p[i + 3] - p[i + 1]) * f) / 20, p[i + 2] < p[i] ? -1 : 1]; }
// Tutto ciò che la fisica muove si disegna tra un passo e il successivo: ricorda() prima del passo, sfuma() prima del disegno
const CHIAVI = ['x', 'y', 'r', 'l', 'rot', 'a'], tieni = []; let mossi = [];
function ricorda() {
  const b = W.boss; mossi = [...W.enemies]; if (b) { mossi.push(b.hand, b.beam); for (const k of ['gears', 'rings', 'cols', 'lances', 'bubbles', 'pillows', 'waves', 'notes', 'echi']) if (b[k]) mossi.push(...b[k]); }
  for (const o of mossi) if (o) for (const k of CHIAVI) if (typeof o[k] === 'number') o['_' + k] = o[k]; W._time = W.time; W._front = W.front;
}
function sfuma(a) {
  tieni.length = 0; const f = (o, k) => { const p = o['_' + k], v = o[k]; if (p === undefined || p === v || Math.abs(v - p) > 3) return; tieni.push(o, k, v); o[k] = p + (v - p) * a; };
  for (const o of mossi) if (o) for (const k of CHIAVI) f(o, k); if (W.time !== undefined) f(W, 'time'); if (W.front !== undefined) f(W, 'front');
}
const rimetti = () => { for (let i = 0; i < tieni.length; i += 3) tieni[i][tieni[i + 1]] = tieni[i + 2]; };
// il battito dello schermo: i fotogrammi arrivano a intervalli tremolanti, ma si vedono a passo costante
const polso = { a: [], per: 1 / 60, deriva: 0 };
function battito(raw) {
  const P = polso; if (raw > .1) { P.deriva = 0; return .1; } P.a.push(raw); if (P.a.length > 40) { const q = [...P.a].sort((x, y) => x - y); P.per = q[14]; P.a = P.a.slice(-20); }
  const k = Math.round(raw / P.per); if (k < 1 || k > 4 || P.per < .003 || Math.abs(raw - k * P.per) > P.per * .35) { P.deriva *= .8; return raw; }
  P.deriva += raw - k * P.per; const c = P.deriva * .08; P.deriva -= c; return k * P.per + c;
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000 || .016; last = now; tick(battito(raw)); if (!document.hidden) view.adapt(raw);
}
function tick(dt) {
  const gp = pad();
  if (state === 'play') {
    // colpo: un istante di rallentatore che si scioglie, al posto del fermo immagine
    slow = Math.max(0, slow - dt * .9); const q = colpo / colpo0; colpo = Math.max(0, colpo - dt); acc += dt * (slow > 0 ? .35 : 1) * (colpo > 0 ? 1 - .92 * q * (2 - q) : 1); let n = 0;
    while (acc >= DT && n++ < 6) {
      acc -= DT; ricorda();
      prev = { x: W.p.x, y: W.p.y }; const x = (K.r ? 1 : 0) - (K.l ? 1 : 0) || T.x || gp?.x || 0;
      const inp = bot ? bot(W) : { x, jump: !!(K.j || T.jump || gp?.jump || latchJ), dash: !!(K.d || T.dash || gp?.dash || latchD) }; latchJ = latchD = false;
      if (!W.done && W.tick % 4 === 0) rec.push(Math.round(W.p.x * 20), Math.round(W.p.y * 20)); step(W, inp); if (Math.hypot(W.p.x - prev.x, W.p.y - prev.y) > 3) prev = { x: W.p.x, y: W.p.y }; const ev = W.ev; W.ev = []; ev.forEach(handle);
    }
    if (n >= 6) acc = 0;
    for (const [x, y, k] of W.L.signs || []) if (k && !hinted.has(k) && Math.abs(W.p.x - x) < 2.5 && Math.abs(W.p.y - y) < 6) { hinted.add(k); say(k); }
    hud(); const a = acc / DT; sfuma(a); view.frame(W, prev, a, dt, shadeAt(a)); rimetti();
    if (W.done && (doneT += dt) > (W.boss ? .2 : 2.6)) results();
  } else if (state === 'pause') view.render(0); else if (state === 'res') { doneT += dt; view.frame(W, W.p, 1, dt); }
  else if (state === 'title' || state === 'map' || state === 'end') view.mapFrame(state === 'map' ? 'map' : 'title', state === 'map' ? sel - ACTS[act].from : sel, save.done - (state === 'map' ? ACTS[act].from : 0), dt);
}
let bot = null;

(async () => {
  language(save.lang || getLang());
  try { view = new View($('#c')); } catch (e) { $('#loadmsg').textContent = t('Questo gioco ha bisogno di WebGL 2. Prova con un browser aggiornato o attiva l’accelerazione grafica.'); return; }
  await view.load({ models, terrain: [t0, t1, t2, t3, t4, t5, t6, t7, t8, t9, t10, t11, t12, t13, t14, t15, t16] }); addEventListener('resize', () => view.resize());
  const on = (q, f) => $(q).addEventListener('click', f); on('#start', start); on('#lang', () => { save.lang = getLang() === 'it' ? 'en' : 'it'; language(save.lang); store(); }); on('#next', nextPanel); on('#skip', () => storyEnd()); on('#go', () => enter(sel)); on('#resume', () => pause(false)); on('#again', () => enter(li)); on('#tomap', () => { duck(false); toMap(li); }); on('#rgo', () => { duck(false); toMap(); }); on('#rre', () => enter(li)); on('#bp', () => pause(true)); on('#endmap', () => toMap(16)); on('#calm', () => { save.calm = !save.calm; W.calm = save.calm; if (save.calm) W.eased = true; store(); opts(); }); on('#gfx', () => { save.gfx = GFX[(GFX.indexOf(save.gfx) + 1) % 3]; view.quality(save.gfx); store(); opts(); }); on('#ghost', () => { save.ghost = !save.ghost; if (save.ghost && !W.L.boss) ghost ||= loadGhost(W.L.id); store(); opts(); }); on('#flame', () => { const F = flames(); save.flame = F[(F.indexOf(flame()) + 1) % F.length].n; store(); dress(); sfx({ t: 'ember' }); $('#flame').textContent = t('Fiamma: {0}', t(flame().n)); }); on('#back', toTitle); for (const b of document.querySelectorAll('.mute')) b.addEventListener('click', mute);
  if (GFX.includes(save.gfx)) view.mode = save.gfx; else save.gfx = 'auto'; view.resize(); view.famiglia = save.done > 16; view.buildMap(0); dress(); sel = Math.min(save.done, 3); view.hx = view.nodes[sel][0]; state = 'title'; show('title'); $('#start').focus({ preventScroll: true });
  // appigli per i test automatici (tools/shots.cjs)
  globalThis.favilla = { get W() { return W; }, get state() { return state; }, view, save, tick, enter, toMap, step, bot: f => { bot = f; }, miss, language, play, manual() { loopOn = false; }, results };
  if (loopOn) requestAnimationFrame(n => { last = n; loop(n); });
})();
let loopOn = !new URLSearchParams(location.search).has('test');
