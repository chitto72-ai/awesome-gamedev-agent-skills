import { rand } from './util';

const METAL = [1, 1.51, 2.32, 2.76, 3.89, 5.13];
const BASS = [0, 0, 12, 0, 3, 0, 10, 7];

/** All sound is synthesised: inharmonic sine partials for metal, filtered noise for air and ice. */
export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private master!: GainNode;
  private noiseBuf!: AudioBuffer;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private humGain!: GainNode;
  private nextStep = 0;
  private step = 0;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    this.master.connect(comp).connect(ctx.destination);

    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuf;
    wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 1.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();

    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.035;
    for (const f of [50, 100.4, 149]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.connect(this.humGain);
      o.start();
    }
    this.humGain.connect(this.master);
    this.nextStep = ctx.currentTime + 0.1;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.02);
  }
  suspend(paused: boolean) {
    if (!this.ctx) return;
    void (paused ? this.ctx.suspend() : this.ctx.resume());
  }

  private env(gain: number, dur: number, at = 0, attack = 0.003) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
    g.connect(this.master);
    return g;
  }
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, at = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(this.env(gain, dur, at));
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private noise(type: BiquadFilterType, f0: number, f1: number, dur: number, gain: number, at = 0, attack = 0.003) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    s.connect(f).connect(this.env(gain, dur, at, attack));
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }
  private metal(freq: number, dur: number, gain: number, at = 0) {
    METAL.forEach((r, i) => this.tone('sine', freq * r * rand(0.99, 1.01), freq * r * 0.995, dur / (1 + i * 0.45), gain / (1 + i * 0.6), at));
    this.noise('highpass', 3500, 5000, 0.04, gain * 0.7, at);
  }

  swing(heavy: boolean) {
    this.noise('bandpass', heavy ? 500 : 900, heavy ? 1800 : 2600, heavy ? 0.24 : 0.15, 0.32, 0, 0.04);
  }
  hit(heavy: boolean) {
    this.metal(heavy ? 235 : rand(370, 440), heavy ? 0.75 : 0.38, heavy ? 0.4 : 0.28);
    this.tone('sine', heavy ? 130 : 170, 45, heavy ? 0.26 : 0.14, heavy ? 0.75 : 0.5);
  }
  parry() {
    this.metal(1180, 1.1, 0.34);
    this.metal(1770, 0.7, 0.16, 0.03);
    this.noise('highpass', 5000, 8000, 0.1, 0.4);
  }
  block() {
    this.metal(300, 0.22, 0.28);
    this.tone('sine', 150, 60, 0.12, 0.5);
  }
  dodge() {
    this.noise('bandpass', 1700, 380, 0.26, 0.38, 0, 0.02);
  }
  perfect() {
    [880, 1320, 1760].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.4, 0.16, i * 0.045));
    this.noise('bandpass', 300, 2800, 0.35, 0.18, 0, 0.12);
  }
  heal() {
    [523, 659, 988].forEach((f, i) => this.tone('triangle', f, f, 0.25, 0.2, i * 0.08));
  }
  hurt() {
    this.tone('sawtooth', 270, 85, 0.22, 0.26);
    this.noise('lowpass', 1400, 200, 0.2, 0.55);
  }
  throwFood() {
    this.tone('square', 210, 95, 0.09, 0.14);
    this.noise('bandpass', 700, 1700, 0.18, 0.35);
  }
  warn(parryable: boolean) {
    if (parryable) {
      this.tone('triangle', 1250, 1250, 0.09, 0.22);
      this.tone('triangle', 1660, 1660, 0.14, 0.22, 0.08);
    } else {
      this.tone('sawtooth', 180, 130, 0.22, 0.13);
      this.tone('sawtooth', 190, 138, 0.22, 0.13);
    }
  }
  shatter() {
    for (let i = 0; i < 4; i++) this.tone('sine', rand(1800, 4200), rand(1500, 3800), rand(0.06, 0.2), 0.07, i * 0.022);
    this.noise('highpass', 2600, 4800, 0.16, 0.26);
  }
  slam() {
    this.tone('sine', 105, 28, 0.55, 1);
    this.metal(88, 0.95, 0.42);
    this.noise('lowpass', 900, 90, 0.38, 0.8);
  }
  snap() {
    this.metal(155, 0.65, 0.5);
    this.tone('sine', 150, 40, 0.22, 0.85);
  }
  creak() {
    this.tone('sawtooth', 330, 210, 0.34, 0.05);
    this.tone('sawtooth', 215, 390, 0.42, 0.04, 0.12);
  }
  roar() {
    this.tone('sawtooth', 95, 42, 1.15, 0.38);
    this.tone('square', 63, 36, 1.25, 0.24);
    this.noise('bandpass', 500, 150, 1.1, 0.65, 0, 0.12);
    this.metal(74, 1.4, 0.24, 0.05);
  }
  freeze() {
    for (let i = 0; i < 18; i++) this.tone('sine', rand(1200, 5200), rand(900, 4200), 0.16, 0.05, i * 0.07 + rand(0, 0.05));
    this.noise('highpass', 1200, 6000, 1.5, 0.28, 0, 0.3);
  }
  win() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      this.metal(f, 1.2, 0.13, 0.5 + i * 0.13);
      this.tone('triangle', f, f, 0.55, 0.16, 0.5 + i * 0.13);
    });
  }
  lose() {
    [220, 196, 165, 110].forEach((f, i) => this.tone('sawtooth', f, f * 0.97, 0.6, 0.13, 0.2 + i * 0.27));
  }

  /** Looping air: vacuum and frost breath. */
  wind(level: number, freq = 600) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(level, t, 0.08);
    this.windFilter.frequency.setTargetAtTime(freq, t, 0.12);
  }

  /** Look-ahead sequencer; phase 0 leaves only the fridge hum. */
  music(phase: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.nextStep < now) this.nextStep = now + 0.02;
    while (this.nextStep < now + 0.12) {
      const at = this.nextStep - now;
      const s = this.step++;
      if (phase > 0) {
        const root = phase === 3 ? 46.2 : 41.2;
        const f = root * 2 ** (BASS[s % 8] / 12);
        this.tone('sawtooth', f, f, 0.13, 0.13, at);
        this.tone('triangle', f * 2, f * 2, 0.11, 0.12, at);
        if (s % 4 === 0) this.tone('sine', 115, 38, 0.17, 0.42, at);
        if (phase > 1 && s % 2) this.noise('highpass', 7000, 8000, 0.035, 0.08, at);
        if (s % 8 === 4) this.noise('bandpass', 1900, 1200, 0.1, 0.16, at);
        if (phase === 3 && s % 16 === 0) this.metal(root * 8, 1.4, 0.05, at);
      }
      this.nextStep += 60 / [90, 104, 118, 136][phase] / 2;
    }
  }
}
