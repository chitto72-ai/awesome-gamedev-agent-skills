import * as THREE from 'three';
import { Sound } from './audio';
import { Boss } from './boss';
import { Fx } from './fx';
import { Hazards } from './hazards';
import { Hud } from './hud';
import { Input } from './input';
import { Player } from './player';
import { World } from './world';
import { clamp, damp } from './util';

const BEST_KEY = 'frigor-mortis-best';
const MAX_STEP = 1 / 60;
type Mode = 'menu' | 'fight' | 'ending' | 'over';

export class Game {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.5, 80);
  readonly audio = new Sound();
  readonly hud = new Hud();
  readonly input: Input;
  readonly fx: Fx;
  readonly world: World;
  readonly player: Player;
  readonly boss: Boss;
  readonly hazards: Hazards;
  mode: Mode = 'menu';
  paused = false;
  stats = { time: 0, perfect: 0, parries: 0 };
  private freeze = 0;
  private slow = 0;
  private slowScale = 1;
  private endT = 0;
  private won = false;
  private focus = new THREE.Vector3(0, 0, 0);
  private zoom = 1;
  private calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private best = Game.loadBest();

  constructor(canvas: HTMLCanvasElement, pops: HTMLElement) {
    this.input = new Input(canvas);
    this.fx = new Fx(this.scene, this.camera, pops);
    this.world = new World(this.scene);
    this.player = new Player(this, this.scene);
    this.boss = new Boss(this, this.scene);
    this.hazards = new Hazards(this, this.scene);
    this.input.onGesture = () => {
      if (!this.paused) this.audio.unlock();
    };
    this.input.onBlur = () => this.setPaused(true);
    this.input.onKey = (code) => {
      if (code === 'KeyR' && this.mode !== 'menu') this.start();
      else if (code === 'Enter' && (this.mode === 'menu' || this.mode === 'over')) this.start();
      else if (code === 'KeyM') this.audio.setMuted(!this.audio.muted);
      else if (code === 'KeyP' || code === 'Escape') this.setPaused(!this.paused);
    };
    this.resetActors();
  }

  private static loadBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || null;
    } catch {
      return null;
    }
  }
  private resetActors() {
    this.hazards.clear();
    this.fx.reset();
    this.world.reset();
    this.player.reset();
    this.boss.reset();
    this.hud.reset();
    this.freeze = this.slow = this.endT = 0;
    this.stats = { time: 0, perfect: 0, parries: 0 };
  }

  start() {
    this.paused = false;
    this.audio.unlock();
    this.input.clear();
    this.resetActors();
    this.mode = 'fight';
    this.hud.screen(null);
    this.hud.phase(1);
    this.boss.begin();
  }
  setPaused(p: boolean) {
    if (this.mode !== 'fight' || p === this.paused) return;
    this.paused = p;
    this.audio.suspend(p);
    this.hud.screen(p ? 'pause' : null);
  }
  hitstop(t: number) {
    this.freeze = Math.max(this.freeze, t);
  }
  slowmo(scale: number, t: number) {
    this.slowScale = scale;
    this.slow = t;
  }
  win() {
    if (this.mode !== 'fight') return;
    this.won = true;
    this.mode = 'ending';
    this.endT = 3;
    this.hazards.clear();
    this.player.celebrate();
    this.slowmo(0.25, 0.7);
    this.audio.win();
  }
  lose() {
    if (this.mode !== 'fight') return;
    this.won = false;
    this.mode = 'ending';
    this.endT = 1.3;
    this.slowmo(0.3, 0.7);
    this.audio.lose();
  }
  private finish() {
    this.mode = 'over';
    const t = this.stats.time;
    const record = this.won && (this.best === null || t < this.best);
    if (record) {
      this.best = t;
      try {
        localStorage.setItem(BEST_KEY, String(t));
      } catch {
        // Private browsing: the record lasts for this session only.
      }
    }
    this.hud.result(this.won, this, this.best, record);
  }

  /** Advances the simulation by real seconds; rendering stays separate. */
  update(real: number) {
    if (this.paused) return;
    this.input.update(real, this.camera);
    let left = real;
    while (left > 1e-6) {
      const step = Math.min(left, MAX_STEP);
      left -= step;
      this.step(step);
    }
    this.hud.update(this, real);
    this.audio.music(this.mode === 'fight' ? this.boss.phase : 0);
  }

  private step(real: number) {
    let scale = 1;
    if (this.freeze > 0) {
      this.freeze -= real;
      scale = 0.02;
    } else if (this.slow > 0) {
      this.slow -= real;
      scale = this.slowScale;
    }
    const dt = real * scale;
    if (this.mode === 'fight') this.stats.time += dt;
    this.world.update(dt);
    if (this.mode !== 'menu') this.player.update(dt);
    this.boss.update(dt);
    if (this.mode !== 'over') this.hazards.update(dt);
    this.fx.update(dt);
    if (this.mode === 'ending') {
      this.endT -= real;
      if (this.endT <= 0) this.finish();
    }
    this.moveCamera(real);
  }

  private moveCamera(dt: number) {
    const p = this.player.pos;
    const b = this.boss.pos;
    const menu = this.mode === 'menu';
    const fx = menu ? 0 : clamp(p.x * 0.6 + b.x * 0.25, -5, 5);
    const fz = menu ? -3.4 : clamp(p.z * 0.5 + b.z * 0.42 - 0.7, -3.6, 2.6);
    this.focus.x = damp(this.focus.x, fx, 4.5, dt);
    this.focus.z = damp(this.focus.z, fz, 4.5, dt);
    const spread = Math.hypot(p.x - b.x, p.z - b.z);
    // Portrait or narrow windows pull back so the arena still fits.
    const narrow = clamp(1.5 / this.camera.aspect, 1, 1.9);
    this.zoom = damp(this.zoom, (menu ? 0.72 : 1.04 + clamp(spread - 6, 0, 8) * 0.03) * narrow, 3, dt);
    const s = this.calmMotion.matches ? 0 : this.fx.trauma ** 2 * 0.5;
    const t = performance.now() / 1000;
    const pitch = menu ? 0.5 : 1;
    this.camera.position.set(this.focus.x + Math.sin(t * 71) * s, 15 * this.zoom * pitch + Math.sin(t * 83) * s, this.focus.z + (menu ? 16 : 13) * this.zoom);
    this.camera.lookAt(this.focus.x + Math.sin(t * 59) * s * 0.5, menu ? 2.6 : 0.9, this.focus.z - 0.4);
    this.camera.updateMatrixWorld();
  }
}
