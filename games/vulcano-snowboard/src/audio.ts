/** Suono interamente sintetizzato con WebAudio. */
import { clamp } from './math';

interface Loop { gain: GainNode; filter: BiquadFilterNode }

export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private wind!: Loop;
  private gust!: Loop;
  private carve!: Loop;
  private lava!: Loop;
  private rumble!: Loop;

  /** Da chiamare in risposta a un gesto dell'utente. */
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(comp).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.wind = this.loop('bandpass', 400, 0.7);
    this.gust = this.loop('bandpass', 900, 5);
    this.carve = this.loop('highpass', 2600, 0.5);
    this.lava = this.loop('bandpass', 5200, 1.2);
    this.rumble = this.loop('lowpass', 90, 0.8);
  }

  private loop(type: BiquadFilterType, freq: number, q: number): Loop {
    const ctx = this.ctx!, src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(0, Math.random() * 2);
    return { gain, filter };
  }

  update(active: boolean, speed: number, slip: number, lavaNear: number, air: boolean, rage: number, t: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime, v = clamp(speed / 42, 0, 1), on = active ? 1 : 0.25;
    const set = (p: AudioParam, x: number) => p.setTargetAtTime(x, now, 0.08);
    set(this.wind.gain.gain, on * (0.04 + v * v * 0.42 + (air ? 0.1 : 0)));
    set(this.wind.filter.frequency, 260 + v * 900 + (air ? 350 : 0));
    set(this.gust.gain.gain, on * v * 0.16 * (0.6 + 0.4 * Math.sin(t * 1.7)));
    set(this.gust.filter.frequency, 650 + v * 1300 + Math.sin(t * 0.9) * 220);
    set(this.carve.gain.gain, active && !air ? 0.015 + clamp(Math.abs(slip) / 7, 0, 1) * 0.2 : 0);
    const near = clamp((lavaNear + 9) / 9, 0, 1);
    set(this.lava.gain.gain, on * near * near * 0.11 * (0.75 + 0.25 * Math.sin(t * 13)));
    set(this.rumble.gain.gain, 0.22 + rage * 0.9 + near * 0.35);
  }

  private burst(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  jump(big: boolean) {
    this.burst('bandpass', 500, big ? 2400 : 1300, big ? 0.5 : 0.25, 0.4, 1.5);
    this.tone('sine', 180, big ? 520 : 320, 0.22, 0.14);
  }
  land(impact: number) {
    const k = clamp(impact / 16, 0.15, 1);
    this.burst('lowpass', 900, 120, 0.28, 0.7 * k);
    this.tone('sine', 110, 42, 0.22, 0.6 * k);
  }
  gate(streak: number) {
    const f = 660 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][Math.min(streak - 1, 7)] / 12);
    this.tone('sine', f, f, 0.55, 0.2);
    this.tone('sine', f * 2.76, f * 2.76, 0.3, 0.07);
    this.tone('triangle', f * 1.5, f * 1.5, 0.45, 0.1, 0.07);
  }
  trick(mult: number) {
    [0, 4, 7, 12].forEach((n, i) => {
      const f = 330 * Math.pow(2, (n + Math.min(mult, 10)) / 12);
      this.tone('triangle', f, f, 0.28, 0.16, i * 0.055);
    });
  }
  carveBoost() { this.burst('highpass', 1800, 5200, 0.22, 0.16); }
  near() { this.burst('bandpass', 1600, 350, 0.32, 0.45, 3); }
  geyser() {
    this.burst('highpass', 700, 4200, 1.3, 0.55);
    this.tone('sine', 65, 210, 0.6, 0.4);
  }
  hit() {
    this.burst('lowpass', 1600, 90, 0.5, 1);
    this.tone('square', 130, 38, 0.35, 0.28);
  }
  sizzle() {
    this.burst('highpass', 6500, 1700, 2.2, 0.6);
    this.tone('sawtooth', 210, 32, 1.3, 0.24);
  }
  win() {
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => {
      const f = 262 * Math.pow(2, n / 12);
      this.tone('triangle', f, f, 0.9, 0.2, i * 0.11);
    });
  }
  boom() {
    this.burst('lowpass', 240, 35, 2.6, 0.9);
    this.tone('sine', 58, 24, 1.8, 0.45);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
    return this.muted;
  }
  suspend() { void this.ctx?.suspend(); }
}
