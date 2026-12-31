/** Tutti i suoni sono sintetizzati: nessun file audio. */
export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private wind!: GainNode;
  private rumble!: GainNode;
  private chugT = 0;
  private noteT = 0;
  private note = 0;

  /** Va chiamato da un gesto dell'utente. */
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    let ctx: AudioContext;
    try { ctx = new AudioContext(); } catch { return; }
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5;
    this.out = ctx.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
    this.out.connect(comp).connect(ctx.destination);
    this.music = ctx.createGain(); this.music.gain.value = 0.55; this.music.connect(this.out);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.wind = this.loop('bandpass', 520, 0.5);
    this.rumble = this.loop('lowpass', 110, 0.8);
  }

  private loop(type: BiquadFilterType, f: number, q: number): GainNode {
    const s = this.ctx!.createBufferSource(), b = this.ctx!.createBiquadFilter(), g = this.ctx!.createGain();
    s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
    s.connect(b).connect(g).connect(this.out); s.start();
    return g;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02);
  }
  suspend(p: boolean): void { if (this.ctx) void (p ? this.ctx.suspend() : this.ctx.resume()); }

  private env(vol: number, dur: number, at = 0, attack = 0.004, to: AudioNode = this.out): { g: GainNode; t: number } {
    const g = this.ctx!.createGain(), t = this.ctx!.currentTime + at;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(to);
    return { g, t };
  }
  private hiss(vol: number, dur: number, f0: number, f1: number, type: BiquadFilterType = 'bandpass', q = 1, at = 0, attack = 0.004): void {
    if (!this.ctx) return;
    const { g, t } = this.env(vol, dur, at, attack), s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter();
    s.buffer = this.noise; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(b).connect(g); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private tone(type: OscillatorType, f0: number, f1: number, vol: number, dur: number, at = 0, attack = 0.004, to?: AudioNode): void {
    if (!this.ctx) return;
    const { g, t } = this.env(vol, dur, at, attack, to), o = this.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(g); o.start(t); o.stop(t + dur + 0.05);
  }

  hoof(vol: number): void { const p = 0.9 + Math.random() * 0.25; this.tone('sine', 150 * p, 60, 0.34 * vol, 0.09); this.hiss(0.22 * vol, 0.05, 1100 * p, 500, 'bandpass', 2); }
  step(): void { this.hiss(0.11, 0.05, 700, 300); this.tone('sine', 120, 70, 0.1, 0.06); }
  coin(n: number): void {
    const f = 880 * 2 ** ([0, 2, 4, 7, 9, 12][n % 6]! / 12);
    for (const [i, m] of [1, 1.5, 2.01].entries()) { this.tone('triangle', f * m, f * m, 0.2, 0.35, i * 0.06); this.tone('sine', f * m * 2.76, f * m * 2.76, 0.07, 0.2, i * 0.06); }
  }
  quota(): void { [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.5, i * 0.1)); }
  whistle(long = false): void {
    const d = long ? 1.7 : 0.55;
    for (const f of [392, 494, 587, 740]) { this.tone('sawtooth', f * 0.97, f, 0.045, d, 0, 0.08); this.tone('sine', f * 0.97, f, 0.08, d, 0, 0.08); }
    this.hiss(0.1, d, 2400, 1800, 'bandpass', 0.8, 0, 0.08);
  }
  leap(): void {
    this.hiss(0.4, 1.1, 260, 1700, 'bandpass', 1.4, 0, 0.35);
    [196, 247, 294, 392].forEach((f, i) => this.tone('sawtooth', f, f * 1.01, 0.05, 1.2, i * 0.09, 0.2, this.music));
  }
  land(): void {
    this.tone('sine', 120, 38, 0.8, 0.35); this.hiss(0.45, 0.22, 900, 200, 'lowpass');
    [392, 587, 784].forEach((f) => this.tone('triangle', f, f, 0.15, 0.9, 0.03));
  }
  jump(): void { this.hiss(0.16, 0.22, 500, 1300); }
  touch(): void { this.tone('sine', 110, 55, 0.3, 0.12); this.hiss(0.14, 0.08, 600, 250); }
  slide(): void { this.hiss(0.24, 0.4, 1500, 500, 'bandpass', 0.8); }
  hurt(): void { this.tone('square', 180, 60, 0.22, 0.25); this.hiss(0.4, 0.15, 800, 200, 'lowpass'); }
  spot(): void { this.tone('square', 620, 640, 0.09, 0.09); this.tone('square', 930, 940, 0.09, 0.16, 0.1); }
  cock(): void { this.hiss(0.2, 0.03, 3000, 2500); this.hiss(0.2, 0.03, 2200, 2000, 'bandpass', 1, 0.09); }
  shot(): void { this.hiss(0.8, 0.28, 2800, 220, 'lowpass'); this.tone('square', 210, 45, 0.3, 0.12); this.hiss(0.1, 0.8, 900, 400, 'bandpass', 1, 0.12); }
  kick(): void { this.tone('triangle', 200, 90, 0.5, 0.14); this.hiss(0.2, 0.7, 240, 200, 'lowpass', 1, 0.05); }
  crack(): void { for (let i = 0; i < 4; i++) this.hiss(0.3, 0.07, 1800 - i * 250, 500, 'bandpass', 2, i * 0.035); }
  warn(): void { this.whistle(); this.tone('square', 880, 880, 0.06, 0.12); this.tone('square', 880, 880, 0.06, 0.12, 0.2); }
  fall(): void { this.tone('sine', 900, 120, 0.25, 0.9); }
  win(): void { [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => { this.tone('triangle', f, f, 0.22, 0.6, i * 0.15); this.tone('sawtooth', f / 2, f / 2, 0.05, 0.5, i * 0.15); }); }
  lose(): void { [392, 370, 349, 262].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.24, 0.8, i * 0.26)); }

  /** Sbuffi del treno, vento e riff di chitarra; il ritmo sale quando manca poco. */
  update(dt: number, near: number, speed: number, tension: number, playing: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(0.05 + speed * 0.09, t, 0.15);
    this.rumble.gain.setTargetAtTime(0.16 + near * 0.3, t, 0.2);
    this.chugT -= dt;
    if (this.chugT <= 0) { this.chugT += 0.19; this.hiss(0.05 + near * 0.08, 0.13, 420, 200, 'bandpass', 0.8); if (this.chugT < 0) this.chugT = 0.19; }
    if (!playing) return;
    this.noteT -= dt;
    if (this.noteT > 0) return;
    this.noteT = 0.2 - tension * 0.05;
    const i = this.note++ % 32;
    const riff = [0, -1, 7, 0, 3, -1, 2, 0, 0, -1, 7, 0, 10, -1, 8, 7, -4, -1, 3, -4, 8, -1, 7, 3, -2, -1, 5, -2, 10, 8, 7, 5];
    const n = riff[i]!;
    if (n !== -1) { const f = 146.8 * 2 ** (n / 12); this.tone('triangle', f, f * 0.997, 0.26, 0.42, 0, 0.003, this.music); this.tone('sawtooth', f, f, 0.045, 0.16, 0, 0.002, this.music); }
    if (i % 8 === 0) { const f = 73.4 * 2 ** ([0, 0, -4, -2][i / 8]! / 12); this.tone('triangle', f, f, 0.42, 0.9, 0, 0.01, this.music); }
  }
}
