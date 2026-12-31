import { clamp, rand } from './config';

const semitone = (n: number): number => 110 * 2 ** (n / 12);
// Giro da aia: basso e "banjo" in sedicesimi.
const BASS = [0, -1, 7, -1, 0, -1, 7, -1, 5, -1, 12, -1, 7, -1, 2, -1];
const PLUCK = [24, 28, 31, 28, 24, 28, 31, 33, 29, 33, 36, 33, 31, 35, 38, 35];

/** Tutti i suoni sono sintetizzati al volo: nessun file audio. */
export class Sound {
  muted = false;
  musicRate = 1;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private siren!: GainNode;
  private step = 0;
  private nextNote = 0;

  /** Va chiamato da un gesto dell'utente. */
  unlock(): void {
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext());
      this.out = ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.6;
      const limiter = ctx.createDynamicsCompressor();
      this.out.connect(limiter).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      this.siren = ctx.createGain();
      this.siren.gain.value = 0;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 760;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 1.6;
      const depth = ctx.createGain();
      depth.gain.value = 130;
      lfo.connect(depth).connect(osc.frequency);
      osc.connect(this.siren).connect(this.out);
      osc.start();
      lfo.start();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  toggle(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.6, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  private tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0, pan = 0, lowpass = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.setValueAtTime(vol, t + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    if (lowpass) {
      const f = ctx.createBiquadFilter();
      f.frequency.value = lowpass;
      osc.connect(f).connect(g);
    } else osc.connect(g);
    g.connect(p).connect(this.out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private hiss(from: number, to: number, dur: number, vol: number, pan = 0, q = 1.2): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    src.connect(f).connect(g).connect(p).connect(this.out);
    src.start(t, rand(0, 0.4), dur + 0.02);
  }

  private syllable(delay: number, base: number, dur: number, vol: number): void {
    this.tone('sawtooth', base * 0.8, base * 1.25, dur * 0.45, vol, delay, 0, 1900);
    this.tone('square', base * 1.25, base * 0.75, dur * 0.6, vol * 0.5, delay + dur * 0.4, 0, 1500);
  }
  /** Co-co-co-coccodèèè */
  cocode(): void {
    [0, 0.13, 0.26].forEach((d) => this.syllable(d, 430, 0.09, 0.22));
    this.syllable(0.42, 800, 0.38, 0.3);
  }
  cluck(): void { this.syllable(0, rand(380, 520), 0.07, 0.1); }
  hop(): void { this.tone('sine', 300, 560, 0.08, 0.09); }
  sprint(): void { this.hiss(700, 2400, 0.14, 0.16); }
  jump(low: boolean): void {
    this.tone('triangle', low ? 180 : 260, low ? 900 : 780, low ? 0.6 : 0.26, 0.2);
    this.cluck();
  }
  mount(): void {
    this.tone('square', 150, 90, 0.12, 0.2, 0, 0, 700);
    this.tone('triangle', 660, 990, 0.16, 0.22, 0.08);
  }
  horn(pan: number, big: boolean): void {
    const f = big ? 175 : rand(360, 430);
    for (const d of big ? [0] : [0, 0.17]) {
      this.tone('square', f, f, big ? 0.55 : 0.13, 0.13, d, pan, 1700);
      this.tone('square', f * 1.25, f * 1.25, big ? 0.55 : 0.13, 0.13, d, pan, 1700);
    }
  }
  whoosh(pan: number, vol: number): void { this.hiss(1500, 280, 0.4, 0.45 * vol, pan); }
  corn(): void { [0, 0.06, 0.12].forEach((d, i) => this.tone('triangle', semitone(36 + [0, 4, 7][i]), semitone(36 + [0, 4, 7][i]), 0.1, 0.17, d)); }
  egg(): void { this.tone('sine', 900, 1500, 0.09, 0.2); }
  splat(): void { this.hiss(900, 200, 0.12, 0.16, 0, 2); }
  beep(): void { this.tone('square', 980, 980, 0.2, 0.05, 0, 0, 2500); }
  tick(): void { this.tone('square', 1250, 1250, 0.05, 0.1, 0, 0, 3000); }
  hit(): void {
    this.tone('sawtooth', 240, 45, 0.4, 0.4, 0, 0, 1000);
    this.hiss(2000, 150, 0.35, 0.6);
    this.syllable(0.1, 950, 0.4, 0.3);
  }
  rule(): void {
    [0, 7, 3, 12].forEach((n, i) => this.tone('square', semitone(24 + n), semitone(24 + n) * 1.01, 0.14, 0.13, i * 0.09, 0, 2400));
    this.tone('sine', 300, 1300, 0.5, 0.12, 0.34);
  }
  lose(): void { [12, 11, 10, 9].forEach((n, i) => this.tone('sawtooth', semitone(12 + n), semitone(12 + n) * (i === 3 ? 0.7 : 0.98), i === 3 ? 0.9 : 0.26, 0.2, 0.5 + i * 0.28, 0, 1100)); }
  win(): void {
    [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => this.tone('square', semitone(24 + n), semitone(24 + n), i === 6 ? 0.8 : 0.16, 0.16, i * 0.13, 0, 2600));
    this.cocode();
  }

  /** Volume della sirena in base alla distanza dell'ambulanza (0..1). */
  setSiren(level: number): void {
    if (this.ctx) this.siren.gain.setTargetAtTime(level * 0.1, this.ctx.currentTime, 0.08);
  }

  /** Sequencer: programma in anticipo le note della musichetta. */
  music(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (!on || this.nextNote < now - 0.3) this.nextNote = now + 0.05;
    if (!on) return;
    while (this.nextNote < now + 0.12) {
      const d = Math.max(0, this.nextNote - now);
      const i = this.step++ % 16;
      const k = this.musicRate < 1 ? 0.75 : 1;
      if (BASS[i] >= 0) this.tone('triangle', semitone(BASS[i]) * k, semitone(BASS[i]) * k, 0.17, 0.2, d);
      if (i % 2 === 0 || i % 5 === 3) this.tone('sawtooth', semitone(PLUCK[i]) * k, semitone(PLUCK[i]) * k, 0.08, 0.035, d, 0.2, 2200);
      this.nextNote += 0.135 / this.musicRate;
    }
  }
}
