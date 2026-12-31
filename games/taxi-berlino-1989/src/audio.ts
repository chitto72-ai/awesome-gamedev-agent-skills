/** Tutto l'audio è sintetizzato: nessun file. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private noise!: AudioBuffer;
  private eng!: { a: OscillatorNode; b: OscillatorNode; f: BiquadFilterNode; g: GainNode };
  private skid!: GainNode; private rain!: GainNode; private music!: GainNode;
  private step = 0; private nextStep = 0;
  muted = false; tension = 0;

  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    let c: AudioContext;
    try { c = new AudioContext(); } catch { return; } // niente audio disponibile: si gioca muti
    this.ctx = c;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.6;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const a = c.createOscillator(), b = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0;
    a.connect(f); b.connect(f); f.connect(g).connect(this.master); a.start(); b.start();
    this.eng = { a, b, f, g };
    this.skid = this.loop('bandpass', 1900, 3); this.rain = this.loop('highpass', 2600, 0.4); this.rain.gain.value = 0.035;
    this.music = c.createGain(); this.music.gain.value = 0.16; this.music.connect(this.master);
    this.nextStep = c.currentTime + 0.1;
  }

  private loop(type: BiquadFilterType, freq: number, q: number): GainNode {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    s.connect(f).connect(g).connect(this.master); s.start();
    return g;
  }

  toggleMute(): boolean { this.muted = !this.muted; if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.6, this.ctx.currentTime, 0.02); return this.muted; }

  drive(speed: number, gas: number, slip: number, active: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, v = Math.abs(speed), gear = v < 7 ? 0 : v < 14 ? 1 : v < 21 ? 2 : 3;
    const rpm = 0.25 + ((v - gear * 7) / 7) * 0.6 + gear * 0.06, hz = 38 + rpm * 78;
    this.eng.a.frequency.setTargetAtTime(hz, t, 0.05); this.eng.b.frequency.setTargetAtTime(hz * 0.502, t, 0.05);
    this.eng.f.frequency.setTargetAtTime(220 + rpm * 500 + gas * 400, t, 0.06);
    this.eng.g.gain.setTargetAtTime(active ? 0.07 + gas * 0.07 : 0, t, 0.08);
    this.skid.gain.setTargetAtTime(active ? Math.min(0.2, Math.max(0, slip - 3) * 0.03) : 0, t, 0.04);
    this.beat();
  }

  private tone(f: number, dur: number, type: OscillatorType, vol: number, at = 0, to = f, out: AudioNode | null = null): void {
    if (!this.ctx) return;
    const c = this.ctx, t = Math.max(c.currentTime, at || c.currentTime), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(out ?? this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  private hiss(dur: number, freq: number, vol: number, type: BiquadFilterType = 'lowpass', at = 0, out: AudioNode | null = null): void {
    if (!this.ctx) return;
    const c = this.ctx, t = Math.max(c.currentTime, at || c.currentTime), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(out ?? this.master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  private get now(): number { return this.ctx?.currentTime ?? 0; }

  horn(): void { this.tone(392, 0.36, 'square', 0.13); this.tone(494, 0.36, 'square', 0.13); this.tone(196, 0.36, 'sawtooth', 0.08); }
  crash(p: number): void { const v = Math.min(0.7, 0.12 + p * 0.035); this.hiss(0.35, 900 + p * 60, v); this.tone(120, 0.25, 'sine', v, 0, 40); this.hiss(0.2, 3500, v * 0.35, 'highpass'); }
  splash(): void { this.hiss(0.6, 1300, 0.4, 'bandpass'); this.hiss(0.3, 4000, 0.14, 'highpass'); }
  bonk(): void { this.tone(520, 0.18, 'triangle', 0.3, 0, 160); this.tone(900, 0.25, 'sine', 0.12, this.now + 0.08, 1500); }
  door(): void { this.hiss(0.1, 500, 0.5); this.tone(90, 0.12, 'sine', 0.4, 0, 50); }
  cash(good: boolean): void { (good ? [660, 880, 1109, 1320] : [440, 415]).forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.22, this.now + i * 0.08)); }
  fail(): void { [330, 294, 247, 165].forEach((f, i) => this.tone(f, 0.35, 'sawtooth', 0.1, this.now + i * 0.17)); }
  tick(): void { this.tone(1250, 0.05, 'square', 0.1); }
  rumble(): void { this.hiss(3.5, 170, 0.9); this.tone(48, 3, 'sine', 0.5, 0, 28); }
  boom(): void { this.hiss(0.7, 700, 0.25); this.tone(140, 0.4, 'sine', 0.2, 0, 40); }
  win(): void { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { this.tone(f, 0.4, 'triangle', 0.2, this.now + i * 0.13); this.tone(f / 2, 0.4, 'sawtooth', 0.05, this.now + i * 0.13); }); }
  /** Borbottio da passeggero: sillabe finte con la sua altezza di voce. */
  babble(pitch: number, len: number, angry: boolean): void {
    if (!pitch) return;
    const n = Math.min(11, 3 + Math.floor(len / 7));
    for (let i = 0; i < n; i++) { const f = 190 * pitch * (0.85 + Math.random() * 0.4) * (angry ? 1.25 : 1); this.tone(f, 0.075, 'sawtooth', 0.05, this.now + i * 0.085, f * (0.8 + Math.random() * 0.5)); }
  }

  private beat(): void {
    const c = this.ctx!;
    if (this.nextStep < c.currentTime - 0.5) this.nextStep = c.currentTime + 0.05; // scheda tornata in primo piano
    while (this.nextStep < c.currentTime + 0.12) {
      const s = this.step++, t = this.nextStep, bar = (s >> 4) % 4, k = s % 16, root = [110, 87.3, 130.8, 98][bar], o = this.music;
      this.nextStep += 60 / (112 + this.tension * 26) / 4;
      if (k % 4 === 0) this.tone(120, 0.16, 'sine', 0.9, t, 42, o);
      if (k % 8 === 4) this.hiss(0.14, 1800, 0.5, 'bandpass', t, o);
      if (k % 2 === 0) this.hiss(0.035, 7000, k % 4 === 2 ? 0.35 : 0.14, 'highpass', t, o);
      this.tone(root / (k % 4 === 2 ? 1 : 2), 0.13, 'sawtooth', 0.34, t, root / 2, o);
      const arp = [1, 1.5, 2, bar % 2 ? 2.5 : 2.4, 3, 2, 1.5, 2][(k + bar) % 8];
      if (k % 2 === 0 || bar === 3) this.tone(root * 2 * arp, 0.2, 'triangle', 0.17, t, root * 2 * arp, o);
    }
  }
}
