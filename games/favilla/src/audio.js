// Musica e suoni sintetizzati al volo con WebAudio. Ogni nota raccolta canta la nota seguente della ninna nanna.
let ac, out, wet, musicBus, sfxBus, muted = false, timer = null, song = null, nextT = 0, beat = 0, mel = 0, melT = 0, layers = 3, noiseBuf;
const hz = m => 440 * 2 ** ((m - 69) / 12);
// [semitoni dalla tonica, battiti in 3/4]
const LULL = [[7, 2], [4, 1], [7, 2], [4, 1], [9, 1], [7, 1], [4, 1], [2, 3], [4, 2], [7, 1], [12, 2], [9, 1], [7, 1], [4, 1], [2, 1], [0, 3],
  [9, 2], [12, 1], [14, 2], [12, 1], [9, 1], [7, 1], [4, 1], [7, 3], [4, 2], [7, 1], [12, 2], [9, 1], [7, 1], [2, 1], [4, 1], [0, 3]];
const MA = [0, 4, 7], MI = [0, 3, 7], ch = (r, q) => q.map(i => r + i);
const SONGS = { // tonalità, bpm, battiti per misura, accordi, stile
  map: { key: 60, bpm: 88, n: 3, ch: [ch(0, MA), ch(0, MA), ch(5, MA), ch(7, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(0, MA)], lull: true, style: 'waltz' },
  meadow: { key: 62, bpm: 122, n: 4, ch: [ch(0, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(0, MA), ch(4, MI), ch(5, MA), ch(7, MA)], style: 'skip', lead: [[0, 7], [1, 9], [1.5, 7], [2.5, 4], [4, 9], [5, 12], [6, 9], [8, 9], [9, 12], [9.5, 14], [10.5, 12], [12, 14], [13, 11], [14, 7], [16, 16], [17, 14], [17.5, 12], [18.5, 7], [20, 11], [21, 7], [22, 4], [24, 9], [25, 7], [25.5, 9], [26.5, 12], [28, 11], [29, 14], [30, 7]] },
  forest: { key: 57, bpm: 104, n: 4, ch: [ch(0, MI), ch(8, MA), ch(3, MA), ch(10, MA), ch(0, MI), ch(5, MI), ch(8, MA), ch(7, MA)], style: 'mystic', lead: [[0, 12], [1.5, 15], [3, 14], [4, 12], [6, 8], [8, 10], [9.5, 15], [11, 19], [12, 17], [14, 14], [16, 12], [17.5, 15], [19, 19], [20, 20], [22, 17], [24, 15], [25.5, 12], [27, 8], [28, 11], [30, 14]] },
  castle: { key: 65, bpm: 156, n: 3, ch: [ch(0, MA), ch(4, MI), ch(5, MA), ch(7, MA), ch(9, MI), ch(2, MI), ch(5, MA), ch(7, MA)], style: 'waltz', lead: [[0, 12], [2, 16], [3, 19], [5, 16], [6, 17], [8, 21], [9, 19], [12, 21], [14, 16], [15, 14], [17, 17], [18, 21], [20, 17], [21, 19], [22, 17], [23, 14]] },
  boss: { key: 55, bpm: 138, n: 4, ch: [ch(0, MI), ch(0, MI), ch(8, MA), ch(7, MA), ch(0, MI), ch(3, MA), ch(5, MI), ch(7, MA)], style: 'march', lead: [[0, 12], [.75, 12], [1.5, 15], [3, 14], [4, 12], [6, 7], [8, 20], [9.5, 19], [11, 15], [12, 14], [14, 11], [16, 12], [17.5, 15], [19, 19], [20, 22], [22, 19], [24, 17], [25.5, 20], [27, 17], [28, 19], [30, 11]] },
  candy: { key: 64, bpm: 132, n: 4, ch: [ch(0, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(0, MA), ch(4, MI), ch(5, MA), ch(7, MA)], style: 'skip', lead: [[0, 12], [.5, 11], [1, 12], [2, 7], [3, 4], [4, 9], [4.5, 12], [5, 16], [6, 12], [7, 9], [8, 17], [9, 16], [9.5, 14], [10, 12], [11, 9], [12, 14], [13, 11], [14, 7], [15, 11], [16, 12], [16.5, 14], [17, 16], [18, 19], [19, 16], [20, 19], [21, 16], [22, 11], [23, 14], [24, 12], [24.5, 9], [25, 12], [26, 17], [27, 14], [28, 11], [29, 14], [30, 12]] },
  sea: { key: 58, bpm: 96, n: 3, ch: [ch(0, MA), ch(7, MA), ch(9, MI), ch(5, MA), ch(0, MA), ch(5, MA), ch(7, MA), ch(0, MA)], style: 'waltz', lead: [[0, 7], [2, 9], [3, 11], [5, 14], [6, 12], [8, 16], [9, 17], [10.5, 16], [11, 12], [12, 16], [14, 12], [15, 9], [17, 12], [18, 14], [19, 11], [20, 7], [21, 12]] },
  clock: { key: 62, bpm: 112, n: 4, minor: true, ch: [ch(0, MI), ch(8, MA), ch(3, MA), ch(10, MA), ch(0, MI), ch(5, MI), ch(7, MA), ch(0, MI)], style: 'tick', lead: [[0, 12], [.5, 12], [1, 15], [2, 14], [3, 12], [4, 8], [5, 12], [6, 15], [7, 12], [8, 19], [8.5, 19], [9, 15], [10, 10], [11, 15], [12, 17], [13, 14], [14, 10], [15, 14], [16, 15], [17, 19], [18, 24], [19, 19], [20, 20], [21, 17], [22, 12], [23, 8], [24, 11], [24.5, 14], [25, 19], [26, 17], [27, 14], [28, 12], [30, 7], [31, 12]] },
  clockboss: { key: 57, bpm: 150, n: 4, minor: true, tick: true, ch: [ch(0, MI), ch(8, MA), ch(5, MI), ch(7, MA), ch(0, MI), ch(3, MA), ch(8, MA), ch(7, MA)], style: 'march', lead: [[0, 12], [.5, 12], [1, 12], [2, 19], [3, 15], [4, 20], [5, 15], [6, 12], [8, 17], [8.5, 17], [9, 20], [10, 24], [11, 20], [12, 19], [13, 14], [14, 11], [16, 12], [17, 15], [18, 19], [19, 24], [20, 22], [21, 19], [22, 15], [24, 20], [25, 24], [26, 15], [28, 19], [28.5, 17], [29, 14], [30, 11]] },
  ice: { key: 66, bpm: 92, n: 4, ch: [ch(0, MA), ch(4, MI), ch(9, MI), ch(5, MA), ch(0, MA), ch(7, MA), ch(5, MA), ch(7, MA)], style: 'glass', lead: [[0, 7], [1.5, 12], [3, 11], [4, 11], [6, 7], [8, 9], [9.5, 12], [11, 16], [12, 12], [14, 9], [16, 16], [17.5, 19], [19, 16], [20, 14], [22, 11], [24, 12], [25.5, 9], [27, 5], [28, 7], [30, 11]] },
  forge: { key: 52, bpm: 124, n: 4, minor: true, anvil: true, ch: [ch(0, MI), ch(0, MI), ch(8, MA), ch(10, MA), ch(0, MI), ch(5, MI), ch(8, MA), ch(7, MA)], style: 'drive', lead: [[0, 12], [1.5, 15], [2, 19], [4, 17], [5.5, 15], [6, 12], [8, 15], [9.5, 20], [10, 24], [12, 22], [13.5, 17], [14, 14], [16, 19], [17, 24], [18, 19], [20, 20], [21.5, 17], [22, 12], [24, 15], [25, 20], [26, 15], [28, 14], [29, 11], [30, 7]] },
  night: { key: 57, bpm: 168, n: 4, minor: true, ch: [ch(0, MI), ch(8, MA), ch(3, MA), ch(10, MA), ch(0, MI), ch(8, MA), ch(5, MI), ch(7, MA)], style: 'drive', lead: [[0, 12], [1, 15], [2, 19], [3, 15], [4, 20], [6, 19], [7, 15], [8, 22], [10, 19], [11, 15], [12, 17], [13, 14], [14, 17], [15, 22], [16, 24], [18, 19], [19, 15], [20, 20], [21, 24], [22, 20], [24, 17], [25, 20], [26, 24], [28, 23], [29, 19], [30, 14]] },
  moon: { key: 62, bpm: 72, n: 3, lull: true, ch: [ch(0, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(0, MA)], style: 'glass' },
  void: { key: 53, bpm: 144, n: 4, minor: true, rest: true, ch: [ch(0, MI), ch(8, MA), ch(3, MA), ch(7, MA), ch(0, MI), ch(5, MI), ch(7, MA), ch(0, MI)], style: 'march', lead: [[0, 19], [1.5, 15], [3, 19], [4, 20], [5, 19], [6, 15], [8, 22], [9.5, 19], [11, 15], [12, 14], [13, 11], [14, 7], [16, 24], [17.5, 19], [19, 15], [20, 17], [21, 20], [22, 24], [24, 23], [25, 19], [26, 14], [27, 11]] },
  map2: { key: 63, bpm: 84, n: 3, ch: [ch(0, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(0, MA)], lull: true, style: 'waltz' },
  map3: { key: 57, bpm: 74, n: 3, ch: [ch(0, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(9, MI), ch(2, MI), ch(7, MA), ch(0, MA)], lull: true, style: 'glass' },
  roots: { key: 60, bpm: 112, n: 4, ch: [ch(0, MA), ch(5, MA), ch(9, MI), ch(7, MA), ch(0, MA), ch(2, MI), ch(5, MA), ch(7, MA)], style: 'mystic', canone: 2, lead: [[0, 7], [1, 12], [2, 14], [3, 16], [4, 17], [6, 12], [8, 16], [9, 12], [10, 9], [12, 14], [14, 11], [16, 12], [17, 16], [18, 19], [20, 17], [21, 14], [22, 9], [24, 12], [25, 9], [26, 5], [28, 11], [29, 14], [30, 19]] },
  cave: { key: 54, bpm: 88, n: 4, minor: true, canone: 1.5, ch: [ch(0, MI), ch(3, MA), ch(8, MA), ch(7, MI), ch(0, MI), ch(5, MI), ch(8, MA), ch(10, MA)], style: 'glass', lead: [[0, 12], [1, 15], [2, 19], [4, 22], [5, 19], [6, 15], [8, 20], [10, 15], [12, 14], [13, 19], [14, 10], [16, 24], [17, 19], [18, 15], [20, 17], [22, 12], [24, 15], [25, 20], [26, 24], [28, 22], [30, 17]] },
  dawn: { key: 65, bpm: 138, n: 4, ch: [ch(0, MA), ch(7, MA), ch(9, MI), ch(5, MA), ch(0, MA), ch(4, MI), ch(5, MA), ch(7, MA)], style: 'skip', lead: [[0, 12], [1.5, 7], [2, 12], [3, 16], [4, 14], [6, 11], [8, 12], [9.5, 9], [10, 12], [11, 16], [12, 17], [14, 21], [16, 19], [17.5, 16], [18, 12], [19, 16], [20, 19], [22, 11], [24, 12], [25, 14], [26, 17], [28, 19], [29, 17], [30, 14]] },
  echo: { key: 58, bpm: 132, n: 4, minor: true, canone: 2, ch: [ch(0, MI), ch(8, MA), ch(5, MI), ch(7, MA), ch(0, MI), ch(3, MA), ch(8, MA), ch(7, MA)], style: 'march', lead: [[0, 12], [1, 19], [4, 20], [5, 15], [8, 17], [9, 20], [12, 19], [13, 14], [16, 24], [17, 19], [20, 22], [21, 15], [24, 20], [25, 12], [28, 14], [29, 11]] },
  map4: { key: 62, bpm: 80, n: 3, ch: [ch(0, MA), ch(0, MA), ch(5, MA), ch(7, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(0, MA)], lull: true, canone: 3, style: 'waltz' },
  end: { key: 60, bpm: 76, n: 3, ch: [ch(0, MA), ch(0, MA), ch(5, MA), ch(7, MA), ch(9, MI), ch(5, MA), ch(7, MA), ch(0, MA)], lull: true, style: 'waltz' },
};
export function initAudio() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; out = ac.createGain(); out.gain.value = muted ? 0 : .85; out.connect(comp); comp.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const L = ac.sampleRate * 2.4, ir = ac.createBuffer(2, L, ac.sampleRate); for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < L; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 3.2; }
  const cv = ac.createConvolver(); cv.buffer = ir; wet = ac.createGain(); wet.gain.value = .5; wet.connect(cv); cv.connect(out);
  musicBus = ac.createGain(); musicBus.gain.value = .5; musicBus.connect(out); sfxBus = ac.createGain(); sfxBus.gain.value = .8; sfxBus.connect(out);
  document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume());
  if (song) { const s = song; song = null; play(s.name, layers); }
}
function env(t, a, d, v, bus, send) { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(bus); if (send) { const s = ac.createGain(); s.gain.value = send; g.connect(s); s.connect(wet); } return g; }
function osc(type, f, t, d, dst, det = 0) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(dst); o.start(t); o.stop(t + d); return o; }
const box = (m, t, v = .2, bus = musicBus) => { const g = env(t, .003, 1.5, v, bus, .5), h = env(t, .002, .35, v * .35, bus, .3); osc('sine', hz(m), t, 1.6, g); osc('sine', hz(m) * 4.01, t, .4, h); osc('triangle', hz(m) * 2, t, .4, h); };
const harp = (m, t, v = .13) => { const g = env(t, .004, .7, v, musicBus, .3); osc('triangle', hz(m), t, .75, g); osc('sine', hz(m) * 2, t, .5, g); };
const marimba = (m, t, v = .2) => { const g = env(t, .003, .32, v, musicBus, .25); osc('sine', hz(m), t, .4, g); osc('sine', hz(m) * 3.9, t, .06, env(t, .001, .05, v * .5, musicBus)); };
const bass = (m, t, d, v = .26) => { const g = env(t, .01, d, v, musicBus); osc('triangle', hz(m), t, d + .05, g); osc('sine', hz(m), t, d + .05, g); };
const flute = (m, t, d, v = .1) => { const g = env(t, .05, d + .25, v, musicBus, .5), o = osc('triangle', hz(m), t, d + .4, g), l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.2; lg.gain.value = 4; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + d + .4); };
const pad = (ms, t, d, v = .035) => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + d * .4); g.gain.linearRampToValueAtTime(.0001, t + d * 1.25); f.connect(g); g.connect(musicBus); const s = ac.createGain(); s.gain.value = .6; g.connect(s); s.connect(wet); for (const m of ms) for (const q of [-7, 7]) osc('sawtooth', hz(m), t, d * 1.3, f, q); };
function hiss(t, d, v, f0, f1, bus = sfxBus, q = 1, type = 'bandpass') { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); const g = env(t, .004, d, v, bus); s.connect(f); f.connect(g); s.start(t, Math.random() * .5); s.stop(t + d + .05); }
const kick = (t, v = .3) => { const g = env(t, .002, .16, v, musicBus), o = osc('sine', 120, t, .2, g); o.frequency.exponentialRampToValueAtTime(45, t + .12); };

export function play(name, ly = 3) {
  layers = ly; if (song?.name === name) return; song = { name, ...SONGS[name] }; if (!ac) return;
  beat = 0; mel = 0; melT = 0; nextT = ac.currentTime + .12; clearInterval(timer);
  musicBus.gain.cancelScheduledValues(0); musicBus.gain.setValueAtTime(.0001, ac.currentTime); musicBus.gain.linearRampToValueAtTime(.5, ac.currentTime + .8);
  timer = setInterval(sched, 60);
}
function sched() {
  if (!ac || ac.state !== 'running' || !song) return; if (nextT < ac.currentTime - .3) nextT = ac.currentTime + .05;
  const S = song, spb = 60 / S.bpm;
  while (nextT < ac.currentTime + .2) { // un passo = mezzo battito
    const t = nextT, half = beat % 2, b = Math.floor(beat / 2), bar = Math.floor(b / S.n), pos = b % S.n, c = S.ch[bar % S.ch.length], K = S.key, st = S.style, nt = beat % (S.n * 2);
    if (S.rest && bar % 8 === 7) { if (nt === 4) box(K + 12, t, .12); nextT += spb / 2; beat++; continue; } // il silenzio fa parte della canzone
    if (S.tick || st === 'tick') hiss(t, .025, half ? .05 : .085, half ? 5200 : 3400, half ? 5000 : 3200, musicBus, 7);
    if (!half && pos === 0) { if (layers > 1) pad(c.map(i => K + i), t, spb * S.n); bass(K - 24 + c[0], t, spb * (st === 'march' ? .5 : 1.4)); }
    if (st === 'skip') { if (!half && pos === 2) bass(K - 24 + c[2], t, spb); harp(K + [c[0], c[1], c[2], c[1] + 12, c[2], c[1], c[0] + 12, c[2]][nt], t, half ? .07 : .11); if (!half) { pos % 2 ? hiss(t, .09, .1, 2400, 1700, musicBus, .8) : kick(t); } hiss(t, .03, half ? .05 : .025, 8000, 7000, musicBus, 1, 'highpass'); }
    if (st === 'mystic') { if ([0, 3, 5, 6].includes(nt)) marimba(K + 12 + c[[0, 0, 0, 1, 0, 2, 1][nt]], t, .15); if (nt % 4 === 2) harp(K + 24 + c[(bar + nt) % 3], t, .05); if (nt === 0 || nt === 5) kick(t, .2); if (nt === 4) hiss(t, .12, .05, 1500, 900, musicBus, 2); }
    if (st === 'waltz' && !half) { if (pos) for (const i of c) harp(K + i, t, .055); else harp(K + 12 + c[0], t, .06); if (S.lead) { pos ? hiss(t, .05, .04, 6000, 5000, musicBus, 1, 'highpass') : kick(t, .22); } }
    if (st === 'march') { if (nt % 2 === 0 || nt === 7) bass(K - 24 + c[nt === 4 ? 2 : 0], t, .16, .2); marimba(K + c[nt % 3], t, .09); if (nt % 4 === 0) kick(t, .34); if (nt % 4 === 2) hiss(t, .11, .14, 2600, 1500, musicBus, .7); }
    if (st === 'tick') { if (!half) bass(K - 24 + c[pos % 2 ? 2 : 0], t, .22, .2); harp(K + c[[0, 1, 2, 1, 0, 2, 1, 2][nt]] + (nt > 3 ? 12 : 0), t, .07); if (nt === 0) kick(t, .22); if (nt === 4) marimba(K + 12 + c[2], t, .1); }
    if (st === 'drive') { bass(K - 24 + c[0] + (nt % 4 === 3 ? 12 : 0), t, .13, .19); if (!half) kick(t, pos % 2 ? .2 : .32); if (nt % 4 === 2) hiss(t, .1, .12, 2600, 1500, musicBus, .7); hiss(t, .025, .035, 8500, 8000, musicBus, 1, 'highpass'); harp(K + 12 + c[nt % 3], t, .045); if (S.anvil && nt === 6) { box(K + 31, t, .06); box(K + 36, t, .05); } }
    if (st === 'glass') { box(K + 12 + c[[0, 2, 1, 2, 0, 1, 2, 1][nt]] + (nt % 3 === 2 ? 12 : 0), t, half ? .035 : .055); if (nt === 0) bass(K - 12 + c[0], t, spb * S.n, .1); }
    if (S.lead) { const loop = S.ch.length * S.n, lb = (beat / 2) % loop, pass = Math.floor(beat / 2 / loop) % 3; if (pass !== 2) for (const [q, n] of S.lead) if (q >= lb && q < lb + .5) { const at = t + (q - lb) * spb; pass ? box(K + 12 + n - (n > 12 ? 12 : 0), at, .1) : flute(K + n, at, spb * .7, .085); if (S.canone) box(K + 12 + n, at + S.canone * spb, .055); } }
    if (S.lull && !half) { if (b >= melT) { const [n, d] = LULL[mel % LULL.length]; box(K + 12 + n, t, .17); if (layers > 2) flute(K + n, t, spb * d * .8, .05); if (S.canone) box(K + 24 + n, t + S.canone * spb, .06); mel++; melT = b + d; } }
    nextT += spb / 2; beat++;
  }
}
let sing = 0, lastSing = 0;
export function sfx(e, chain = 0) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime, K = song?.key || 60, sweep = (type, a, b, d, v) => { const g = env(t, .005, d, v, sfxBus), o = osc(type, a, t, d + .03, g); o.frequency.exponentialRampToValueAtTime(b, t + d); };
  switch (e.t) {
    case 'jump': sweep('sine', 300, 620, .14, .2); break;
    case 'jump2': sweep('sine', 440, 980, .17, .2); hiss(t, .12, .08, 1500, 4000); break;
    case 'land': if (e.v > 8) { sweep('sine', 150, 60, .09, .25); hiss(t, .05, .06, 900, 400); } break;
    case 'dash': hiss(t, .28, .35, 700, 3800, sfxBus, .8); sweep('sawtooth', 220, 700, .13, .05); break;
    case 'note': { if (t - lastSing > 6) sing = 0; lastSing = t; const minor = song && (song.minor || /mystic|march/.test(song.style)), n = LULL[sing++ % LULL.length][0], m = K + 12 + (minor ? ({ 4: 3, 9: 10, 2: 3 }[n] ?? n) : n); box(m, t, .34, sfxBus); if (chain > 12) box(m + 12, t + .03, .12, sfxBus); if (chain > 25) box(m + 7, t + .06, .1, sfxBus); break; }
    case 'star': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => box(K + 12 + n, t + i * .07, .22, sfxBus)); break;
    case 'kill': sweep('square', 520, 120, .14, .08); sweep('sine', 260, 780, .12, .25); break;
    case 'spring': sweep('sine', 180, 900, .3, .3); sweep('triangle', 90, 450, .22, .15); break;
    case 'smash': hiss(t, .4, .4, 5200, 900); [24, 28, 31, 36].forEach((n, i) => box(K + n, t + i * .035, .1, sfxBus)); break;
    case 'ember': box(K + 19, t, .2, sfxBus); hiss(t, .2, .15, 900, 3000); break;
    case 'check': [0, 7, 12, 16].forEach((n, i) => box(K + 12 + n, t + i * .1, .24, sfxBus)); hiss(t, .5, .1, 600, 2400); break;
    case 'crack': hiss(t, .1, .14, 1800, 700); break; case 'crumble': hiss(t, .3, .25, 1200, 260); break;
    case 'hurt': sweep('sawtooth', 420, 110, .26, .14); break; case 'die': sweep('triangle', 500, 70, .7, .25); break;
    case 'respawn': sweep('sine', 260, 1040, .35, .16); break;
    case 'goal': [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((n, i) => box(K + 12 + n, t + i * .11, .28, sfxBus)); break;
    case 'slam': sweep('sine', 130, 34, .5, .8); hiss(t, .35, .4, 500, 120); break;
    case 'pop': sweep('sine', 700, 1500, .09, .2); break; case 'puff': hiss(t, .12, .1, 700, 300); break; case 'bubble': sweep('sine', 260, 520, .25, .12); break;
    case 'boss': if (e.s === 'yawn') { sweep('sawtooth', 210, 75, 1.5, .1); hiss(t, 1.8, .16, 380, 1100); } break;
    case 'verse': LULL.slice(0, 8).forEach(([n], i) => box(K + 12 + n, t + i * .16, .26, sfxBus)); break;
    case 'walljump': sweep('sine', 380, 860, .14, .2); hiss(t, .08, .14, 1400, 700); break;
    case 'splash': hiss(t, .45, .28, 2600, 500, sfxBus, .6); sweep('sine', 420, 140, .2, .15); break; case 'swim': sweep('sine', 210, 420, .16, .16); hiss(t, .14, .06, 900, 1600); break;
    case 'load': [0, 4, 7].forEach((n, i) => box(K + n, t + i * .06, .16, sfxBus)); sweep('triangle', 140, 300, .38, .12); break;
    case 'shoot': sweep('sine', 110, 900, .32, .45); hiss(t, .4, .4, 500, 3800); box(K + 24, t, .2, sfxBus); break;
    case 'bell': [24, 28, 31].forEach((n, i) => { box(K + n, t + i * .02, .24, sfxBus); box(K + n, t + .16 + i * .02, .14, sfxBus); }); break;
    case 'lamp': [12, 19, 24].forEach((n, i) => box(K + n, t + i * .07, .24, sfxBus)); hiss(t, .4, .12, 600, 2400); break; case 'unlit': sweep('triangle', 420, 160, .4, .14); hiss(t, .3, .1, 1800, 500); break;
    case 'ring': box(K + 7, t, .3, sfxBus); sweep('triangle', 300, 90, .5, .2); break; case 'spike': sweep('sawtooth', 90, 340, .2, .14); hiss(t, .3, .3, 400, 1800); break; case 'lance': sweep('sawtooth', 1200, 300, .28, .08); hiss(t, .3, .25, 5000, 1500); break; case 'warn': box(K + 25, t, .07, sfxBus); break;
    case 'liana': sweep('sine', 520, 340, .16, .18); hiss(t, .16, .12, 1400, 3200); break; case 'lascia': sweep('sine', 300, 880, .22, .24); hiss(t, .2, .1, 1000, 3600); break;
    case 'lume': [12, 16, 19, 24].forEach((n, i) => { box(K + n, t + i * .08, .24, sfxBus); box(K + n + 12, t + .38 + i * .08, .07, sfxBus); }); break;
    case 'eco1': [12, 19].forEach((n, i) => box(K + n, t + i * .08, .28, sfxBus)); break; case 'eco2': [12, 19, 24].forEach((n, i) => { box(K + n, t + i * .08, .28, sfxBus); box(K + n + 12, t + .05 + i * .08, .14, sfxBus); }); break;
    case 'ui': box(84, t, .1, sfxBus); break; case 'ok': box(79, t, .14, sfxBus); box(84, t + .07, .14, sfxBus); break;
    case 'count': box(72 + e.n, t, .12, sfxBus); break;
  }
}
export function toggleMute() { muted = !muted; if (out) out.gain.value = muted ? 0 : .85; return muted; }
export function duck(v) { if (musicBus) musicBus.gain.setTargetAtTime(v ? .16 : .5, ac.currentTime, .1); }
