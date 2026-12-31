import * as THREE from 'three';
import { GOAL_METERS, GOAL_ROW, LANE, MAX_HITS, METERS_PER_ROW, RULE_SECONDS, X_LIMIT, clamp, damp, rand } from './config';
import { EGG_GEO, FRIED_GEO, chicken, mesh } from './models';
import { NORMAL, RuleDeck, type Rule } from './rules';
import { World, rowZ, type Vehicle } from './world';
import { Particles } from './effects';
import { Sound } from './audio';
import { Hud } from './hud';
import { Input, type Dir } from './input';

type State = 'title' | 'play' | 'pause' | 'over' | 'win';

interface Move {
  kind: 'hop' | 'jump' | 'hit';
  t: number;
  dur: number;
  height: number;
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  row: number;
  leaving: Vehicle | null; // il veicolo da cui si è appena saltati non può investirci
}

interface Egg { mesh: THREE.Mesh; mode: 'off' | 'fall' | 'ground' | 'fried'; t: number }

const YAW: Record<Dir, number> = { up: 0, down: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
const STEP: Record<Dir, [number, number]> = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
const SKY = new THREE.Color(0xffd9a0);
const MIST = new THREE.Color(0xe9edf2);
const CAMERA = new THREE.Vector3(8, 21, 15.5);
const BEST_KEY = 'pollo-in-autostrada';

interface Best { meters: number; seconds: number | null; corn: number }

export class Game {
  readonly world: World;
  state: State = 'title';
  row = 0;
  hits = 0;
  corn = 0;
  rule: Rule = NORMAL;
  move: Move | null = null;
  ride: Vehicle | null = null;
  readonly pos = new THREE.Vector3();
  readonly renderer: THREE.WebGLRenderer;

  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 140);
  private readonly fog = new THREE.Fog(SKY.getHex(), 40, 80);
  private readonly sun = new THREE.DirectionalLight(0xfff0d0, 2.7);
  private readonly rig = chicken();
  private readonly particles: Particles;
  private readonly sound = new Sound();
  private readonly hud: Hud;
  private readonly input: Input;
  private readonly eggs: Egg[] = [];
  private readonly focus = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  private deck = new RuleDeck();
  private ruleLeft = RULE_SECONDS;
  private flipped = false;
  private best: Best = { meters: 0, seconds: null, corn: 0 };
  private maxRow = 0;
  private safeRow = 0;
  private elapsed = 0;
  private clock = 0;
  private stamina = 1;
  private tired = false;
  private shield = 0; // invulnerabilità residua
  private flat = 0; // pollo-sottiletta dopo un colpo
  private squash = 0;
  private heading = 0;
  private rideOffset = 0;
  private shake = 0;
  private slowmo = 0;
  private endDelay = 0;
  private eggTimer = 0;
  private beepTimer = 0;
  private zoom = 1;
  private mist = 0;
  private lastFrame = 0;
  private quality = 1;
  private slowFrames = 0;
  private sampledFrames = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = SKY.clone();
    this.scene.fog = this.fog;
    this.scene.add(new THREE.HemisphereLight(0xfff6e8, 0xa58fc0, 2.1), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -22, near: 1, far: 80 });

    this.world = new World(this.scene);
    this.particles = new Particles(this.scene);
    this.scene.add(this.rig.root);
    for (let i = 0; i < 40; i++) {
      const m = mesh(EGG_GEO);
      m.visible = false;
      this.scene.add(m);
      this.eggs.push({ mesh: m, mode: 'off', t: 0 });
    }

    this.hud = new Hud(() => this.primary());
    this.input = new Input((code) => this.command(code), () => this.sound.unlock());
    this.best = this.loadBest();

    addEventListener('resize', () => this.resize());
    addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    this.resize();
    this.prepare();
    this.hud.show({
      title: 'Pollo in autostrada',
      text: `Dall’altra parte, a ${GOAL_METERS} metri, c’è un chiosco di mais. In mezzo, il traffico. Ogni ${RULE_SECONDS} secondi cambia una regola.`,
      button: 'Attraversa', foot: this.footer(), keys: true,
    });
  }

  start(): void {
    this.renderer.setAnimationLoop((now) => {
      const raw = Math.min(0.1, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this.adapt(raw);
      this.advance(raw);
      this.renderer.render(this.scene, this.camera);
    });
  }

  /** Avanza la simulazione a piccoli passi, così le collisioni non saltano mai un veicolo veloce. */
  advance(raw: number): void {
    if (this.state !== 'pause') {
      this.slowmo = Math.max(0, this.slowmo - raw);
      const dt = this.slowmo > 0 ? raw * 0.25 : raw;
      const steps = Math.max(1, Math.ceil(dt * 90));
      for (let i = 0; i < steps; i++) this.tick(dt / steps);
    }
    this.animate(this.state === 'pause' ? 0 : raw);
    this.sound.music(this.state === 'play');
  }

  // ───────────── Flusso di partita ─────────────

  private prepare(): void {
    this.world.reset();
    this.row = this.maxRow = this.safeRow = 0;
    this.hits = this.corn = this.elapsed = 0;
    this.rule = NORMAL;
    this.ruleLeft = RULE_SECONDS;
    this.deck = new RuleDeck();
    this.stamina = 1;
    this.tired = false;
    this.shield = this.flat = this.squash = this.shake = this.slowmo = this.endDelay = this.heading = 0;
    this.move = null;
    this.ride = null;
    this.pos.set(0, this.world.groundY(0), 0);
    this.focus.set(0, 0, 0);
    for (const e of this.eggs) this.setEgg(e, 'off');
    this.sound.musicRate = 1;
    this.input?.clear();
  }

  restart(): void {
    this.prepare();
    this.state = 'play';
    this.hud.hide();
    this.hud.hideAnnounce();
    this.hud.showGame(true);
    this.sound.cocode();
  }

  private primary(): void {
    this.sound.unlock();
    if (this.state === 'pause') this.resume();
    else this.restart();
  }

  private command(code: string): boolean {
    if (code === 'KeyM') { this.toast(this.sound.toggle() ? 'Audio spento' : 'Audio acceso'); return true; }
    if (code === 'KeyR') { if (this.state !== 'title') this.restart(); return true; }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.state === 'pause') this.resume(); else this.pause();
      return true;
    }
    const go = code === 'Enter' || code === 'Space';
    if (this.state === 'title' && (go || /^(Key[WASD]|Arrow)/.test(code))) { this.restart(); return true; }
    if (this.state === 'pause' && go) { this.resume(); return true; }
    if ((this.state === 'over' || this.state === 'win') && go && this.endDelay <= 0) { this.restart(); return true; }
    return false;
  }

  private pause(): void {
    if (this.state !== 'play') return;
    this.state = 'pause';
    this.sound.setSiren(0);
    this.hud.show({ title: 'Pollo in pausa', text: 'Il traffico aspetta. Il mais pure.', button: 'Riprendi', foot: 'R ricomincia, M spegne l’audio', keys: true });
  }
  private resume(): void {
    this.state = 'play';
    this.input.clear();
    this.hud.hide();
  }

  private finish(won: boolean, killer = ''): void {
    this.state = won ? 'win' : 'over';
    this.endDelay = won ? 1.8 : 1.3;
    this.sound.setSiren(0);
    this.hud.hideAnnounce();
    const meters = this.meters;
    const record = won
      ? this.best.seconds === null || this.elapsed < this.best.seconds
      : this.best.seconds === null && meters > this.best.meters;
    this.best = {
      meters: Math.max(this.best.meters, meters),
      seconds: won ? Math.min(this.best.seconds ?? Infinity, this.elapsed) : this.best.seconds,
      corn: Math.max(this.best.corn, this.corn),
    };
    this.saveBest();
    const stats: [string, string][] = [['distanza', `${meters} m`], ['mais', String(this.corn)], ['tempo', this.time(this.elapsed)]];
    const foot = `${record ? 'Nuovo record! ' : ''}${this.footer()}`;
    if (won) {
      this.sound.win();
      this.pending = { title: 'Mais!', text: `Hai attraversato l’autostrada. Perché? Per il chiosco. ${this.hits === 0 ? 'Senza perdere una piuma.' : `Piume perse: ${this.hits === 1 ? 'un po’' : 'parecchie'}.`}`, button: 'Riattraversa (R)', foot, stats };
    } else {
      this.sound.lose();
      const during = this.rule.id === 'normale' ? 'E il traffico era ancora normale.' : `Regola del momento: ${this.rule.name.toLowerCase()}.`;
      this.pending = { title: 'Pollo alla piastra', text: `Ti ha steso ${killer}. ${during}`, button: 'Riprova subito (R)', foot, stats };
    }
  }
  private pending: Parameters<Hud['show']>[0] | null = null;

  get meters(): number { return Math.min(GOAL_METERS, this.maxRow * METERS_PER_ROW); }

  private time(s: number): string { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }

  private footer(): string {
    const b = this.best;
    if (b.seconds !== null) return `Record: traguardo in ${this.time(b.seconds)}, ${b.corn} mais`;
    return b.meters > 0 ? `Record: ${b.meters} m, ${b.corn} mais` : 'M spegne l’audio, P mette in pausa';
  }

  private loadBest(): Best {
    try {
      const b = JSON.parse(localStorage.getItem(BEST_KEY) ?? 'null') as Partial<Best> | null;
      return { meters: Number(b?.meters) || 0, seconds: Number(b?.seconds) || null, corn: Number(b?.corn) || 0 };
    } catch {
      return { meters: 0, seconds: null, corn: 0 };
    }
  }
  private saveBest(): void {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(this.best)); } catch { /* memoria non disponibile: si gioca lo stesso */ }
  }

  // ───────────── Simulazione ─────────────

  private tick(dt: number): void {
    this.clock += dt;
    this.world.update(dt, this.rule.id);
    this.updateEggs(dt);
    if (this.state === 'over' || this.state === 'win') {
      if (this.endDelay > 0 && (this.endDelay -= dt) <= 0 && this.pending) {
        this.hud.showGame(false);
        this.hud.show(this.pending);
        this.pending = null;
      }
      if (this.state === 'win' && !this.move && Math.random() < dt * 5) this.dance();
      this.updateMove(dt);
      return;
    }
    if (this.state !== 'play') return;

    this.elapsed += dt;
    this.shield = Math.max(0, this.shield - dt);
    this.updateRule(dt);
    this.stamina = Math.min(1, this.stamina + dt * (this.input.sprint && this.move ? 0 : 0.24));
    if (this.stamina > 0.3) this.tired = false;

    if (!this.move) this.readInput();
    this.updateMove(dt);
    if (this.ride) this.updateRide(dt);
    this.checkTraffic();
    this.collectCob();
  }

  private updateRule(dt: number): void {
    const before = this.ruleLeft;
    this.ruleLeft -= dt;
    for (const s of [3, 2, 1]) if (before > s && this.ruleLeft <= s) this.sound.tick();
    if (this.rule.id === 'corsie' && !this.flipped && this.ruleLeft < RULE_SECONDS / 2) {
      this.flipped = true;
      this.world.flipLanes();
      this.toast('Altra inversione!');
    }
    if (this.rule.id === 'uova' && (this.eggTimer -= dt) <= 0) {
      this.eggTimer = 0.13;
      this.spawnEgg();
    }
    if (this.rule.id === 'retro' && (this.beepTimer -= dt) <= 0) {
      this.beepTimer = 0.6;
      this.sound.beep();
    }
    if (this.ruleLeft <= 0) this.setRule(this.deck.next());
  }

  setRule(rule: Rule): void {
    this.rule = rule;
    this.ruleLeft = RULE_SECONDS;
    this.flipped = false;
    this.sound.musicRate = rule.id === 'gravita' ? 0.7 : 1;
    if (rule.id === 'corsie') this.world.flipLanes();
    this.hud.announce(rule);
    this.sound.rule();
  }

  private readInput(): void {
    if (this.input.takeJump()) {
      this.leap(this.input.direction ?? 'up');
      return;
    }
    const dir = this.input.takeMove();
    if (dir) this.hop(dir);
  }

  hop(dir: Dir): void {
    const fast = this.input.sprint && !this.tired;
    if (fast) {
      this.stamina -= 0.13;
      if (this.stamina <= 0) { this.stamina = 0; this.tired = true; }
      this.sound.sprint();
    } else this.sound.hop();
    const low = this.rule.id === 'gravita';
    this.launch('hop', dir, 1, fast ? 0.085 : low ? 0.2 : 0.155, low ? 1 : 0.55);
  }

  leap(dir: Dir): void {
    const low = this.rule.id === 'gravita';
    this.sound.jump(low);
    this.launch('jump', dir, low ? 2 : 1, low ? 0.8 : 0.46, low ? 4 : 2.3);
  }

  private launch(kind: 'hop' | 'jump', dir: Dir, cells: number, dur: number, height: number): void {
    const [dx, dr] = STEP[dir];
    const row = clamp(this.row + dr * cells, Math.max(-3, this.maxRow - 6), GOAL_ROW);
    this.heading = YAW[dir];
    this.move = {
      kind, t: 0, dur, height, row, leaving: this.ride,
      x0: this.pos.x, y0: this.pos.y, z0: this.pos.z,
      x1: clamp(this.pos.x + dx * cells * LANE, -X_LIMIT, X_LIMIT), y1: this.world.groundY(row), z1: rowZ(row),
    };
    this.ride = null;
  }

  private dance(): void {
    this.move = {
      kind: 'hop', t: 0, dur: 0.32, height: 0.9, row: this.row, leaving: null,
      x0: this.pos.x, y0: this.pos.y, z0: this.pos.z, x1: this.pos.x, y1: this.world.groundY(this.row), z1: rowZ(this.row),
    };
    this.heading += Math.PI / 2;
    this.particles.burst(this.pos, 14, [0xffcf1f, 0xffb400, 0xffffff], 7);
  }

  private updateMove(dt: number): void {
    const m = this.move;
    if (!m) return;
    m.t = Math.min(1, m.t + dt / m.dur);
    this.pos.set(
      m.x0 + (m.x1 - m.x0) * m.t,
      m.y0 + (m.y1 - m.y0) * m.t + 4 * m.height * m.t * (1 - m.t),
      m.z0 + (m.z1 - m.z0) * m.t,
    );
    if (m.t < 1) return;
    this.move = null;
    this.row = m.row;
    this.squash = 1;
    if (m.kind === 'hit') this.flat = 0.7;
    if (this.state !== 'play') return;
    // Ricaduti sul veicolo appena lasciato (spostamento laterale sul tetto): si resta a bordo.
    if (m.leaving && this.touches(m.leaving, 0)) { this.board(m.leaving); return; }
    if (!this.world.isRoad(this.row)) this.safeRow = this.row;
    if (this.row > this.maxRow) this.advanceTo(this.row);
  }

  private advanceTo(row: number): void {
    const before = Math.floor(this.meters / 100);
    this.maxRow = row;
    this.world.stream(row);
    if (row >= GOAL_ROW) {
      this.shield = 0;
      this.finish(true);
    } else if (Math.floor(this.meters / 100) > before) {
      this.pop(`${this.meters} metri!`, '#ffd21f');
      this.sound.cocode();
    }
  }

  // ───────────── Traffico ─────────────

  private touches(v: Vehicle, margin: number): boolean {
    return Math.abs(this.pos.x - v.x) < v.spec.half + margin && Math.abs(this.pos.z - v.mesh.parent!.position.z) < 0.92;
  }

  private checkTraffic(): void {
    let siren = 0;
    const here = -this.pos.z / LANE;
    for (const row of this.world.rows.values()) {
      const lane = row.lane;
      if (!lane) continue;
      const dist = Math.abs(row.index - here);
      if (lane.siren && dist < 9) {
        const dx = Math.abs(lane.vehicles[0].x - this.pos.x);
        siren = Math.max(siren, clamp(1 - dx / 34, 0, 1) * clamp(1 - dist / 10, 0, 1));
      }
      if (dist > 1.6) continue;
      for (const v of lane.vehicles) {
        const gap = (this.pos.x - v.x) * Math.sign(lane.v); // >0: sta arrivando
        const pan = clamp((v.x - this.pos.x) / 10, -1, 1);
        if (!v.honked && gap > 0 && gap < 7 && dist < 0.6 && !this.ride && this.shield <= 0) {
          v.honked = true;
          this.sound.horn(pan, v.spec.kind === 'camion');
        } else if (gap < 0 && gap > -1.2 && Math.abs(lane.v) > 4 && v !== this.lastWhoosh) {
          this.lastWhoosh = v;
          this.sound.whoosh(pan, clamp(Math.abs(lane.v) / 14, 0.25, 1));
        }
        if (this.state === 'play' && v !== this.ride && v !== this.move?.leaving && this.touches(v, 0.24)) this.contact(v);
      }
    }
    this.sound.setSiren(this.state === 'play' ? siren : 0);
  }
  private lastWhoosh: Vehicle | null = null;

  private contact(v: Vehicle): void {
    const top = this.world.topAt(v, this.pos.x);
    const m = this.move;
    if (m?.kind === 'jump' && m.t > 0.5 && this.world.rideable(v)) {
      if (this.pos.y <= top + 0.05) this.board(v);
      return;
    }
    if (this.shield > 0 || m?.kind === 'hit' || this.pos.y > top * 0.92) return;
    this.hurt(v);
  }

  private board(v: Vehicle): void {
    this.move = null;
    this.ride = v;
    this.rideOffset = clamp(this.pos.x - v.x, -v.spec.half + 0.2, v.spec.half - 0.2);
    this.row = Math.round(-v.mesh.parent!.position.z / LANE);
    this.squash = 1;
    if (!v.ridden) {
      v.ridden = true;
      this.addCorn(15, 'Autostop! +15');
      this.sound.mount();
      this.particles.burst(this.pos, 8, [0x35e06f, 0xffffff], 3);
    }
    if (this.row > this.maxRow) this.advanceTo(this.row);
  }

  private updateRide(dt: number): void {
    const v = this.ride!;
    this.pos.x = v.x + this.rideOffset;
    this.pos.y = damp(this.pos.y, this.world.topAt(v, this.pos.x) + v.mesh.position.y, 22, dt);
    this.pos.z = damp(this.pos.z, v.mesh.parent!.position.z, 18, dt);
    if (Math.abs(this.pos.x) > X_LIMIT + 1.5) {
      // Capolinea: si torna all'ultimo spartitraffico, senza perdere vite.
      this.particles.burst(this.pos, 18, [0xffffff, 0xf0e6da], 4, 4);
      this.ride = null;
      this.row = this.safeRow;
      this.pos.set(0, this.world.groundY(this.row), rowZ(this.row));
      this.shield = 1.2;
      this.sound.cocode();
      this.toast('Capolinea! Si torna sul prato');
    }
  }

  private hurt(v: Vehicle): void {
    this.hits++;
    const row = Math.round(-this.pos.z / LANE);
    this.particles.burst(this.pos, 45, [0xffffff, 0xf7efe4, 0xffffff, 0xe5322d], 6, 4);
    this.sound.hit();
    this.hud.flash();
    this.shake = 1;
    this.slowmo = 0.22;
    this.shield = 2.6;
    this.ride = null;
    this.move = {
      kind: 'hit', t: 0, dur: 0.75, height: 3.4, row, leaving: null,
      x0: this.pos.x, y0: this.pos.y, z0: this.pos.z,
      x1: clamp(this.pos.x + Math.sign(v.lane.v) * 2, -X_LIMIT, X_LIMIT), y1: this.world.groundY(row), z1: rowZ(row),
    };
    const left = MAX_HITS - this.hits;
    if (left <= 0) this.finish(false, v.spec.victim);
    else this.pop(left === 1 ? 'Ultima vita!' : 'Ahia!', '#ff8f86');
  }

  // ───────────── Mais e uova ─────────────

  private addCorn(n: number, label = `+${n}`): void {
    this.corn += n;
    this.pop(label, '#ffd21f');
  }

  private collectCob(): void {
    const r = this.world.rows.get(Math.round(-this.pos.z / LANE));
    if (!r?.cob || Math.abs(r.cob.position.x - this.pos.x) > 1 || this.pos.y > 1.6) return;
    this.particles.burst(this.pos, 10, [0xffcf1f, 0xffb400], 4);
    r.group.remove(r.cob);
    r.cob = null;
    this.sound.corn();
    this.addCorn(10);
  }

  private setEgg(e: Egg, mode: Egg['mode']): void {
    e.mode = mode;
    e.t = 0;
    e.mesh.visible = mode !== 'off';
    e.mesh.geometry = mode === 'fried' ? FRIED_GEO : EGG_GEO;
    e.mesh.scale.setScalar(1);
  }

  private spawnEgg(): void {
    const e = this.eggs.find((x) => x.mode === 'off');
    if (!e) return;
    this.setEgg(e, 'fall');
    const row = this.row + Math.floor(rand(-1, 7));
    e.mesh.position.set(clamp(this.pos.x + rand(-7, 7), -X_LIMIT, X_LIMIT), 13, rowZ(row));
  }

  private updateEggs(dt: number): void {
    for (const e of this.eggs) {
      if (e.mode === 'off') continue;
      e.t += dt;
      const p = e.mesh.position;
      const ground = this.world.groundY(Math.round(-p.z / LANE));
      if (e.mode === 'fall') {
        p.y -= 10 * dt;
        e.mesh.rotation.z += dt * 5;
        if (p.y <= ground) { p.y = ground; e.mesh.rotation.z = 0; this.setEgg(e, 'ground'); }
      } else if (e.mode === 'ground') {
        e.mesh.rotation.z = Math.sin(e.t * 12) * 0.18;
        if (e.t > 2.6) {
          e.mesh.rotation.z = 0;
          this.setEgg(e, 'fried');
          if (Math.abs(p.z - this.pos.z) < 6) this.sound.splat();
        }
      } else {
        e.mesh.scale.setScalar(clamp((2.2 - e.t) * 3, 0.01, 1));
        if (e.t > 2.2) this.setEgg(e, 'off');
      }
      if (this.state === 'play' && (e.mode === 'fall' || e.mode === 'ground')
        && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1 && Math.abs(p.y - this.pos.y) < 1.4) {
        this.particles.burst(p, 7, [0xffffff, 0xffb400], 3);
        this.setEgg(e, 'off');
        this.sound.egg();
        this.addCorn(5);
      }
    }
  }

  // ───────────── Presentazione ─────────────

  private pop(text: string, color?: string): void {
    this.tmp.copy(this.pos).y += 1.8;
    this.tmp.project(this.camera);
    this.hud.pop(text, (this.tmp.x * 0.5 + 0.5) * innerWidth, (-this.tmp.y * 0.5 + 0.5) * innerHeight, color);
  }
  private toast(text: string): void { this.hud.pop(text, innerWidth / 2, innerHeight * 0.62); }

  private animate(dt: number): void {
    const { root, body, wings, legs, head } = this.rig;
    const m = this.move;
    this.flat = Math.max(0, this.flat - dt);
    this.squash = damp(this.squash, 0, 14, dt);
    root.position.copy(this.pos);
    // Con la retromarcia attiva anche il pollo cammina all'indietro.
    const yaw = this.heading + (this.rule.id === 'retro' ? Math.PI : 0);
    const turn = Math.atan2(Math.sin(yaw - body.rotation.y), Math.cos(yaw - body.rotation.y));
    body.rotation.y += turn * (1 - Math.exp(-18 * dt));
    body.rotation.x = m?.kind === 'hit' ? m.t * Math.PI * 4 : m?.kind === 'jump' ? -Math.sin(m.t * Math.PI) * 0.25 : 0;
    const dead = this.state === 'over' && !m;
    const flat = dead ? 1 : clamp(this.flat * 4, 0, 1);
    const breathe = m ? 0.08 : Math.sin(this.clock * 5) * 0.025;
    body.scale.set(1 + this.squash * 0.18 + flat * 0.7, Math.max(0.14, 1 + breathe - this.squash * 0.26 - flat * 0.86), 1 + this.squash * 0.18 + flat * 0.7);
    const flap = m ? (m.kind === 'hop' ? 0.7 : 1.1 + Math.sin(this.clock * 48) * 0.7) : this.ride ? 0.5 + Math.sin(this.clock * 20) * 0.3 : 0.06;
    wings[0].rotation.z = damp(wings[0].rotation.z, -flap, 30, dt);
    wings[1].rotation.z = damp(wings[1].rotation.z, flap, 30, dt);
    legs[0].rotation.x = m ? 0.9 : 0;
    legs[1].rotation.x = m ? -0.6 : 0;
    head.position.z = -0.3 - (m ? 0.06 : Math.max(0, Math.sin(this.clock * 3.2)) ** 8 * 0.16);
    root.visible = this.state !== 'play' || this.shield <= 0 || m?.kind === 'hit' || this.flat > 0 || Math.sin(this.clock * 38) > -0.3;

    this.particles.update(dt);
    this.updateCamera(dt);
    this.hud.update({
      meters: this.meters, hits: this.hits, corn: this.corn, rule: this.rule,
      left: this.ruleLeft, stamina: this.stamina, tired: this.tired,
    });
  }

  private updateCamera(dt: number): void {
    const won = this.state === 'win';
    const aim = this.state === 'title';
    // Nel titolo il pannello sta a sinistra: l'inquadratura si sposta per lasciare il pollo visibile a destra.
    const side = (aim || this.state === 'over' || won) && innerWidth > 900 ? -4.5 : 0;
    this.focus.x = damp(this.focus.x, this.pos.x * 0.75 + side, 4, dt);
    this.focus.z = damp(this.focus.z, this.pos.z - (won ? 2.5 : 3.6), 5, dt);
    this.shake = damp(this.shake, 0, 7, dt);
    const portrait = clamp(1.25 / this.camera.aspect, 1, 1.75);
    this.zoom = damp(this.zoom, won || aim ? 0.8 : 1, 2.5, dt);
    const scale = portrait * this.zoom;
    const s = this.calm ? 0 : this.shake * 0.55;
    this.camera.position.copy(CAMERA).multiplyScalar(scale).add(this.focus);
    this.camera.lookAt(this.focus);
    this.camera.position.x += Math.sin(this.clock * 71) * s;
    this.camera.position.y += Math.sin(this.clock * 93) * s;

    this.mist = damp(this.mist, this.rule.id === 'nebbia' && this.state === 'play' ? 1 : 0, 2.5, dt);
    const d = CAMERA.length() * scale;
    this.fog.near = d + 13 - this.mist * 16;
    this.fog.far = d + 34 - this.mist * 27.5;
    this.fog.color.lerpColors(SKY, MIST, this.mist);
    (this.scene.background as THREE.Color).copy(this.fog.color);

    // Ombre agganciate a una griglia: niente sfarfallio mentre la luce segue il pollo.
    const gx = Math.round(this.focus.x / 2) * 2, gz = Math.round(this.focus.z / 2) * 2;
    this.sun.target.position.set(gx, 0, gz);
    this.sun.position.set(gx - 14, 30, gz + 9);
  }

  /** Se la macchina non regge i 60 FPS abbassa la risoluzione interna, a gradini. */
  private adapt(dt: number): void {
    if (dt >= 0.1) return;
    this.sampledFrames++;
    if (dt > 0.0195) this.slowFrames++;
    if (this.sampledFrames < 90) return;
    if (this.slowFrames > 40 && this.quality > 0.5) {
      this.quality = Math.max(0.5, this.quality - 0.17);
      this.resize();
    }
    this.sampledFrames = this.slowFrames = 0;
  }

  private resize(): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.quality);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
