import * as THREE from 'three';
import type { Game } from './game';
import { GOLD, RED, Telegraph } from './fx';
import { Baker, foodGeometries, lowPoly } from './models';
import { ARENA, BOSS } from './tuning';
import { angleTo, clamp, rand } from './util';

interface Shot { mesh: THREE.Mesh; glow: THREE.Mesh; on: boolean; vx: number; vz: number; friendly: boolean; life: number }
interface Drop { mesh: THREE.Mesh; icicle: THREE.Mesh; tele: Telegraph; on: boolean; ice: boolean; t: number; time: number; x0: number; y0: number; z0: number; x: number; z: number; r: number; damage: number }
interface Wave { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; on: boolean; r: number; max: number; done: boolean }

/** Everything the boss puts in the world: straight shots, falling items and shockwaves. All pooled. */
export class Hazards {
  private shots: Shot[] = [];
  private drops: Drop[] = [];
  private waves: Wave[] = [];
  private foods = foodGeometries();

  constructor(private game: Game, scene: THREE.Scene) {
    const mesh = (geo: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(geo, lowPoly);
      m.castShadow = true;
      m.visible = false;
      scene.add(m);
      return m;
    };
    for (let i = 0; i < 12; i++) {
      const m = mesh(this.foods[0]);
      const glow = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.78, 28).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
      );
      glow.visible = false;
      glow.renderOrder = 3;
      scene.add(glow);
      this.shots.push({ mesh: m, glow, on: false, vx: 0, vz: 0, friendly: false, life: 0 });
    }
    const spike = new Baker().add(new THREE.ConeGeometry(0.42, 2.2, 6), 0xbfeaff, [0, 1.1, 0], [Math.PI, 0, 0]).add(new THREE.ConeGeometry(0.22, 1.3, 5), 0x8fd3f5, [0.25, 1.5, 0.1], [Math.PI, 0, 0]).geometry();
    for (let i = 0; i < 18; i++) {
      this.drops.push({ mesh: mesh(this.foods[0]), icicle: mesh(spike), tele: new Telegraph(scene), on: false, ice: false, t: 0, time: 1, x0: 0, y0: 0, z0: 0, x: 0, z: 0, r: 1, damage: 0 });
    }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
      );
      m.visible = false;
      m.position.y = 0.08;
      m.renderOrder = 3;
      scene.add(m);
      this.waves.push({ mesh: m, on: false, r: 0, max: 0, done: false });
    }
  }

  shoot(x: number, z: number, angle: number, speed: number) {
    const s = this.shots.find((o) => !o.on);
    if (!s) return;
    s.on = true;
    s.friendly = false;
    s.life = 3;
    s.vx = Math.sin(angle) * speed;
    s.vz = Math.cos(angle) * speed;
    s.mesh.geometry = this.foods[Math.floor(Math.random() * this.foods.length)];
    s.mesh.position.set(x, 1.1, z);
    s.mesh.visible = s.glow.visible = true;
  }
  lob(x0: number, y0: number, z0: number, x: number, z: number, time: number) {
    this.drop(false, x0, y0, z0, x, z, 1.35, time, BOSS.damage.lob);
  }
  icicle(x: number, z: number, time: number) {
    this.drop(true, x, 12, z, x, z, 1.25, time, BOSS.damage.icicle);
  }
  private drop(ice: boolean, x0: number, y0: number, z0: number, x: number, z: number, r: number, time: number, damage: number) {
    const d = this.drops.find((o) => !o.on);
    if (!d) return;
    x = clamp(x, ARENA.minX, ARENA.maxX);
    z = clamp(z, ARENA.minZ, ARENA.maxZ);
    if (ice) [x0, z0] = [x, z];
    Object.assign(d, { on: true, ice, t: 0, time, x0, y0, z0, x, z, r, damage });
    d.mesh.geometry = this.foods[Math.floor(Math.random() * this.foods.length)];
    d.mesh.scale.setScalar(1.35);
  }
  shockwave(x: number, z: number, max: number) {
    const w = this.waves.find((o) => !o.on);
    if (!w) return;
    Object.assign(w, { on: true, r: 1.6, max, done: false });
    w.mesh.position.x = x;
    w.mesh.position.z = z;
    w.mesh.visible = true;
  }

  /** A pan swing smashes food out of the air (a parry sends it back instead). */
  swat(p: THREE.Vector3, yaw: number, reach: number) {
    for (const s of this.shots) {
      if (!s.on || s.friendly) continue;
      const dx = s.mesh.position.x - p.x;
      const dz = s.mesh.position.z - p.z;
      if (Math.hypot(dx, dz) < reach + 0.5 && Math.abs(angleTo(yaw, Math.atan2(dx, dz))) < 1.3) {
        this.smash(s);
        this.game.audio.hit(false);
      }
    }
  }
  private smash(s: Shot) {
    s.on = s.mesh.visible = s.glow.visible = false;
    const p = s.mesh.position;
    this.game.fx.burst(p.x, p.y, p.z, 0xcdeeff, 12, 5);
    this.game.audio.shatter();
  }

  update(dt: number) {
    const { player, boss, fx, audio } = this.game;
    for (const s of this.shots) {
      if (!s.on) continue;
      const p = s.mesh.position;
      p.x += s.vx * dt;
      p.z += s.vz * dt;
      s.life -= dt;
      s.mesh.rotation.x += dt * 9;
      s.mesh.rotation.y += dt * 6;
      s.glow.position.set(p.x, 0.07, p.z);
      if (Math.random() < 0.6) fx.particles.emit(p.x, p.y, p.z, 0, 0, 0, s.friendly ? 0xffc53d : 0x8fdcff, 0.55, 0.35, 0, -0.3, 0.45);
      if (s.friendly) {
        const a = Math.atan2(boss.pos.x - p.x, boss.pos.z - p.z);
        s.vx = Math.sin(a) * 24;
        s.vz = Math.cos(a) * 24;
        if (Math.hypot(boss.pos.x - p.x, boss.pos.z - p.z) < BOSS.radius + 0.3) {
          this.smash(s);
          boss.takeDamage(BOSS.reflectDamage, p.x, 1.6, p.z, true, false);
        }
      } else if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 0.85) {
        const res = player.hit(BOSS.damage.shot, p.x - s.vx * 0.1, p.z - s.vz * 0.1, true);
        if (res === 'parried') s.friendly = true;
        else if (res === 'hit' || res === 'blocked') this.smash(s);
      }
      if (s.on && (s.life <= 0 || Math.abs(p.x) > 10.9 || p.z < -8 || p.z > 11)) this.smash(s);
    }

    for (const d of this.drops) {
      if (!d.on) continue;
      d.t += dt;
      const k = d.t / d.time;
      d.tele.show(d.x, d.z, d.r, RED, k);
      if (d.ice) {
        // The icicle hangs out of sight, then falls in the last 30% of the warning.
        const f = clamp((k - 0.7) / 0.3, 0, 1);
        d.icicle.visible = f > 0;
        d.icicle.position.set(d.x, 12 * (1 - f * f), d.z);
      } else {
        d.mesh.visible = true;
        d.mesh.position.set(d.x0 + (d.x - d.x0) * k, d.y0 * (1 - k) + Math.sin(k * Math.PI) * 4.2 + 0.3, d.z0 + (d.z - d.z0) * k);
        d.mesh.rotation.x += dt * 6;
        d.mesh.rotation.z += dt * 4;
      }
      if (k < 1) continue;
      this.endDrop(d);
      fx.burst(d.x, 0.3, d.z, 0xcdeeff, 12, 6);
      fx.dust(d.x, d.z, 0.4, 8, 3.5);
      fx.shake(0.1);
      audio.shatter();
      if (Math.hypot(player.pos.x - d.x, player.pos.z - d.z) < d.r + 0.2) player.hit(d.damage, d.x, d.z, false);
    }

    for (const w of this.waves) {
      if (!w.on) continue;
      w.r += dt * 9.5;
      w.mesh.scale.setScalar(w.r);
      w.mesh.material.opacity = 0.95 * (1 - (w.r / w.max) ** 3);
      const dist = Math.hypot(player.pos.x - w.mesh.position.x, player.pos.z - w.mesh.position.z);
      if (!w.done && Math.abs(dist - w.r) < 0.42 && player.hit(BOSS.damage.shock, w.mesh.position.x, w.mesh.position.z, false, 4) !== 'ignored') w.done = true;
      for (let i = 0; i < 2; i++) {
        const a = rand(0, Math.PI * 2);
        fx.particles.emit(w.mesh.position.x + Math.cos(a) * w.r, 0.2, w.mesh.position.z + Math.sin(a) * w.r, 0, rand(1, 3), 0, 0xffb09a, 0.35, 0.35, 5);
      }
      if (w.r >= w.max) w.on = w.mesh.visible = false;
    }
  }
  private endDrop(d: Drop) {
    d.on = d.mesh.visible = d.icicle.visible = false;
    d.tele.hide();
  }
  clear() {
    for (const s of this.shots) s.on = s.mesh.visible = s.glow.visible = false;
    for (const d of this.drops) this.endDrop(d);
    for (const w of this.waves) w.on = w.mesh.visible = false;
  }
}
