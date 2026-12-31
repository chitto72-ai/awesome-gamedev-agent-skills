import * as THREE from 'three';
import { Sound } from './audio';
import { Controls, Taxi } from './car';
import { City } from './city';
import { Pedestrians, Traffic } from './crowd';
import { Particles, makeRain } from './fx';
import { Geo } from './geo';
import { $, Hud } from './hud';
import { GATE, HALF, RoadGraph, Route, Stop, V2, angDiff, clamp, lerp, pick, roadX, roadZ } from './layout';
import { PASSENGERS, Passenger, Ride, RideEvent, makeCargo, makeFigure } from './passengers';

export type Mode = 'title' | 'play' | 'pause' | 'finale' | 'over' | 'won';
export const GOAL = 6;
const START_TIME = 35, REACH = 6.8;

interface Walker { mesh: THREE.Mesh; from: V2; to: V2; t: number; happy: boolean; inside: boolean }

export class Game {
  mode: Mode = 'title';
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.3, 700);
  readonly city = new City();
  readonly graph = new RoadGraph();
  readonly taxi = new Taxi(this.city);
  readonly sound = new Sound();
  readonly hud = new Hud(this.city);
  private peds = new Pedestrians(this.city);
  private traffic = new Traffic(this.city, this.graph);
  private parts = new Particles(this.city.glowMat);
  private rain = makeRain();
  readonly input: Controls = { gas: 0, steer: 0, hand: false };

  // turno
  time = START_TIME; money = 0; done = 0; streak = 0; endless = false; lost = 0; played = 0;
  pax: Passenger | null = null; waiting!: Passenger; stop!: Stop; cond = 100; tip = 0; route!: Route; upset = false;
  private queue: Passenger[] = [];
  private paxT = 0; private sinceHorn = 99; private hornCd = 0; private lineT = 0; private upsetT = 0; private fareBase = 0; private lastTick = 0; private crashCd = 0; private driftT = 0; private wasWet = false; private bestDrift = 0;
  private fineCd = 0; private legs = 0;
  // scena
  private figure: THREE.Mesh | null = null; private cargo: THREE.Group | null = null; private walkers: Walker[] = [];
  private marker = new THREE.Group(); private beam!: THREE.Mesh; private ring!: THREE.Mesh; private arrow!: THREE.Mesh; private markMat!: THREE.ShaderMaterial;
  private sway = { x: 0, z: 0, vx: 0, vz: 0 };
  private t = 0; private shake = 0; private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private finaleT = 0; private camYaw = 0;
  onEnd: (won: boolean) => void = () => {};

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color('#0f1a21'); s.fog = new THREE.FogExp2('#0f1a21', 0.0095);
    s.add(this.city.group, this.parts.points, this.rain.mesh, new THREE.HemisphereLight('#7f9fb8', '#3a3430', 1.15));
    const moon = new THREE.DirectionalLight('#8fb0cc', 0.75); moon.position.set(-60, 90, 40); s.add(moon);
    this.buildMarker();
    this.newShift();
    this.mode = 'title';
  }

  private buildMarker(): void {
    this.markMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, t: { value: 0 } },
      vertexShader: 'varying float h; varying vec2 q; void main(){ h=position.y; q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 c; uniform float t; varying float h; varying vec2 q; void main(){ float a=h<.3?.9:pow(max(1.-h/26.,0.),2.2)*(.34+.12*sin(h*1.6-t*5.)); gl_FragColor=vec4(c*a,1.); }',
    });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 26, 20, 1, true).translate(0, 13, 0), this.markMat);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.9, 40).rotateX(-Math.PI / 2).translate(0, 0.21, 0), this.markMat);
    this.beam.renderOrder = this.ring.renderOrder = 3; this.marker.add(this.beam, this.ring); this.scene.add(this.marker);
    const sh = new THREE.Shape([[0, 1.5], [1.05, 0.1], [0.42, 0.1], [0.42, -1.1], [-0.42, -1.1], [-0.42, 0.1], [-1.05, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new Geo().add(new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: false }).rotateX(Math.PI / 2 - 0.75), '#ffffff').build();
    this.arrow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ toneMapped: false, fog: false })); this.arrow.renderOrder = 7; this.scene.add(this.arrow);
  }

  // ---- flusso del turno ----
  newShift(): void {
    this.hud.clear();
    if (this.city.wallDown) { this.graph.wallOpen = false; this.hud.setWall(false); }
    this.city.reset(); this.peds.reset(); this.traffic.reset();
    this.taxi.place(roadX(1) - 3.4, roadZ(4) - 9, Math.PI);
    Object.assign(this, { time: START_TIME, money: 0, done: 0, streak: 0, endless: false, lost: 0, played: 0, pax: null, cond: 100, tip: 0, upset: false, legs: 0, lastTick: 0, bestDrift: 0, driftT: 0, sinceHorn: 99, finaleT: 0 });
    for (const w of this.walkers) w.mesh.removeFromParent();
    this.walkers = []; this.dropCargo();
    const by = (id: string) => PASSENGERS.find((p) => p.id === id)!;
    this.queue = [by('cat'), by('cake'), by('spy')];
    // la prima fermata è dritta davanti al taxi
    const first = this.city.stops.reduce((a, b) => (this.score(a, roadX(1), roadZ(3) - 22) < this.score(b, roadX(1), roadZ(3) - 22) ? a : b));
    this.callFare(first);
    this.camYaw = this.taxi.heading; this.snapCamera();
    this.mode = 'play';
  }
  private score = (s: Stop, x: number, z: number) => Math.hypot(s.x - x, s.z - z);

  continueEndless(): void {
    this.endless = true; this.peds.disperse(); this.time = Math.max(this.time, 20) + 10; this.mode = 'play'; this.camYaw = this.taxi.heading; this.snapCamera();
    this.callFare(this.nearStop(35, 100)); this.hud.toast('Turno infinito: il muro è aperto ovunque', 'big');
  }

  /** Prima i tre passeggeri introduttivi, poi tutti gli altri: nessuno torna finché non si sono visti tutti. */
  private nextPassenger(): Passenger {
    if (!this.queue.length) this.queue = PASSENGERS.filter((p) => (this.legs === 3 ? !['cat', 'cake', 'spy'].includes(p.id) : p !== this.waiting)).map((p) => ({ p, k: Math.random() })).sort((a, b) => a.k - b.k).map((q) => q.p);
    return this.queue.shift()!;
  }

  private nearStop(min: number, max: number, side?: boolean): Stop {
    const all = this.city.stops.filter((s) => s !== this.stop).map((s) => ({ s, d: new Route(this.graph, s).from(this.taxi).length }));
    const ok = all.filter((a) => a.d >= min && a.d <= max && (side === undefined || a.s.east === side));
    if (ok.length) return pick(ok).s;
    const mid = (min + max) / 2; // nessuna nell'intervallo: la più vicina al centro
    return all.reduce((a, b) => (Math.abs(a.d - mid) <= Math.abs(b.d - mid) ? a : b)).s;
  }

  private setStop(s: Stop): void {
    this.stop = s; this.route = new Route(this.graph, s); this.marker.position.set(s.x, 0, s.z);
    this.markMat.uniforms.c.value.set(this.pax ? '#38f0bd' : '#ffb21f');
  }

  private callFare(s: Stop): void {
    this.pax = null; this.waiting = this.nextPassenger(); this.setStop(s);
    this.figure?.removeFromParent();
    this.figure = makeFigure(this.waiting.id); this.figure.position.set(s.curb.x, 0.15, s.curb.z); this.scene.add(this.figure);
    this.hud.hint(this.done + this.lost === 0 ? 'Segui la freccia e fermati nel cerchio giallo' : '');
  }

  private board(): void {
    const p = this.waiting, from = this.stop.curb;
    this.pax = p; this.cond = 100; this.tip = 0; this.paxT = 0; this.sinceHorn = 0; this.upset = false; this.legs++;
    if (this.figure) { this.walkers.push({ mesh: this.figure, from, to: from, t: 0, happy: true, inside: true }); this.figure = null; }
    this.cargo = makeCargo(p.id); this.taxi.model.roof.add(this.cargo); this.sway = { x: 0, z: 0, vx: 0, vz: 0 };
    // le prime corse sono corte; la seconda passa sempre il muro
    const cross = this.legs === 2 || (this.legs > 2 && Math.random() < 0.55), here = this.taxi.x > 0;
    this.setStop(this.nearStop(this.legs === 1 ? 90 : 130, this.legs === 1 ? 150 : 250, this.legs === 1 ? here : cross ? !here : here));
    const len = this.route.from(this.taxi).length, squeeze = this.endless ? Math.max(0.6, 0.94 ** (this.done - GOAL + 1)) : 1;
    const add = Math.round((len / p.pace + 4) * squeeze);
    this.fareBase = 6 + len * 0.1; this.addTime(add);
    this.hud.toast(`${p.rule}!`, 'big'); this.hud.toast(`+${add} secondi`, 'good');
    this.speak(p.hello, false); this.sound.door();
    this.hud.hint(this.legs <= 3 ? p.tip : ''); this.lineT = 6;
  }

  private addTime(s: number): void { this.time = Math.min(199, this.time + s); this.hud.gain(this.t); }

  private alight(ok: boolean): void {
    const p = this.pax!, side = this.stop.curb, near = Math.hypot(side.x - this.taxi.x, side.z - this.taxi.z) < 16;
    const m = makeFigure(p.id); this.scene.add(m);
    const h = this.taxi.heading, out = near ? side : { x: this.taxi.x + Math.cos(h) * 4, z: this.taxi.z - Math.sin(h) * 4 };
    this.walkers.push({ mesh: m, from: { x: this.taxi.x, z: this.taxi.z }, to: { x: out.x, z: out.z }, t: 0, happy: ok, inside: false });
    this.dropCargo(); this.sound.door(); this.speak(ok ? p.bye : p.quit, !ok); this.pax = null; this.upset = false;
  }

  private deliver(): void {
    const mult = 1 + this.streak * 0.25, tip = Math.round(this.tip * (this.cond / 100) * mult), total = Math.round(this.fareBase) + tip, good = this.cond >= 60;
    this.alight(true); this.money += total; this.done++;
    this.streak = good ? Math.min(8, this.streak + 1) : 0;
    this.hud.toast(`Corsa ${Math.round(this.fareBase)} + mancia ${tip} DM`, 'big');
    this.hud.toast(good ? `Passeggero felice: serie ×${String(1 + this.streak * 0.25).replace('.', ',')}` : 'Arrivato, ma non contento: serie azzerata', good ? 'good' : 'bad');
    this.sound.cash(good);
    this.parts.burst(26, this.taxi.x, 2, this.taxi.z, 5, 7, '#ffcf4a', 0.5, 0.9);
    if (!this.endless && this.done >= GOAL) { this.startFinale(); return; }
    this.addTime(5); this.callFare(this.nearStop(35, 100));
  }

  private lose(): void {
    this.alight(false); this.lost++; this.streak = 0; this.hud.toast('Passeggero perso', 'bad'); this.sound.fail();
    this.callFare(this.nearStop(30, 90));
  }

  private startFinale(): void {
    this.mode = 'finale'; this.finaleT = 0; this.city.dropWall(); this.graph.wallOpen = true; this.hud.setWall(true); this.peds.celebrate();
    this.sound.rumble(); this.sound.win(); this.hud.hint('');
  }

  private dropCargo(): void { this.cargo?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.cargo?.removeFromParent(); this.cargo = null; }

  private speak(text: string, angry: boolean): void { this.hud.say(text, this.t); this.sound.babble((this.pax ?? this.waiting).voice, text.length, angry); }

  private event(e: RideEvent, amount = 0): void {
    const p = this.pax; if (!p) return;
    const d = p.react[e] ?? 0; this.cond = clamp(this.cond + d + amount, 0, 100);
    if (d + amount <= -5) { this.upsetT = 0.9; if (this.lineT < 5.2) { this.speak(pick(e === 'crash' ? p.ouch : p.bad), true); this.lineT = 6.5; } }
    else if (d >= 4 && this.lineT < 3) { this.speak(pick(p.good), false); this.lineT = 6; }
  }

  // ---- comandi puntuali ----
  horn(): void {
    if (this.mode !== 'play' || this.hornCd > 0) return;
    this.hornCd = 0.28; this.sinceHorn = 0; this.sound.horn(); this.peds.scare(this.taxi);
    const h = this.taxi.heading;
    for (let k = -3; k <= 3; k++) this.parts.emit(this.taxi.x + Math.sin(h) * 2.8, 0.9, this.taxi.z + Math.cos(h) * 2.8, Math.sin(h + k * 0.16) * 24, 0, Math.cos(h + k * 0.16) * 24, '#ffdf8a', 0.9, 0.32, 0);
    this.event('horn');
  }

  // ---- simulazione ----
  step(dt: number): void {
    this.t += dt;
    if (this.mode === 'pause') return;
    const T = this.taxi, live = this.mode === 'play';
    const crash = T.update(dt, live ? this.input : { gas: Math.abs(T.speed) > 0.5 ? -1 : 0, steer: 0, hand: true });
    if (live) this.played += dt;
    this.hornCd -= dt; this.sinceHorn += dt; this.crashCd -= dt; this.fineCd -= dt; this.lineT -= dt; this.upsetT -= dt;

    if (crash > 2.5) this.impact(crash);
    const gx = Math.sin(T.heading), gz = Math.cos(T.heading);
    const lamp = this.city.hitLamp({ x: T.x + gx * 1.9, z: T.z + gz * 1.9 }, T.heading, Math.abs(T.speed)) ?? this.city.hitLamp({ x: T.x - gx * 1.9, z: T.z - gz * 1.9 }, T.heading + Math.PI, Math.abs(T.speed));
    if (lamp) { T.vx *= 0.7; T.vz *= 0.7; this.impact(Math.max(5, Math.abs(T.speed) * 0.4)); this.parts.burst(24, lamp.x, 4, lamp.z, 5, 3, '#ffd08a', 0.35, 0.8); }

    this.traffic.update(dt, T, (nx, nz, power) => {
      T.vx += nx * power * 0.45; T.vz += nz * power * 0.45; if (power > 2.5) this.impact(power * 0.8);
    });
    this.peds.update(dt, this.t, T, () => {
      this.sound.bonk(); this.shake = Math.max(this.shake, 0.25);
      if (this.mode !== 'play') return;
      const fine = Math.min(5, this.money); this.money -= fine; this.tip = Math.max(0, this.tip - 4);
      this.hud.toast(fine ? `Pedone investito: −${Math.round(fine)} DM` : 'Attento ai pedoni! Usa H', 'bad'); this.event('pedestrian', -3);
    });
    this.updateCheckpoints(dt);

    if (T.inPuddle && !this.wasWet && Math.abs(T.speed) > 3) {
      this.sound.splash(); this.event('splash');
      for (const s of [-1, 1]) for (let k = 0; k < 16; k++) this.parts.emit(T.x + gz * s, 0.2, T.z - gx * s, T.vx * 0.4 + gz * s * (2 + Math.random() * 5), 2 + Math.random() * 4, T.vz * 0.4 - gx * s * (2 + Math.random() * 5), '#7fb4d8', 0.5, 0.7);
    }
    this.wasWet = T.inPuddle;
    const drifting = T.driftAngle > 0.2 && T.slip > 3;
    if (drifting) {
      if (Math.random() < dt * 60) this.parts.emit(T.x - gx * 1.6 + (Math.random() - 0.5) * 1.6, 0.25, T.z - gz * 1.6, T.vx * 0.2, 1.2, T.vz * 0.2, '#1d2429', 1.7, 0.6, -1);
      this.driftT += dt; this.bestDrift = Math.max(this.bestDrift, this.driftT);
    } else { if (this.driftT > 0.9 && live) this.hud.toast(`Derapata ${this.driftT.toFixed(1).replace('.', ',')} s`, 'good'); this.driftT = 0; }

    if (live) this.updateFare(dt, drifting);
    this.sound.tension = clamp(1 - this.time / 20, 0, 1);
    this.sound.drive(T.speed, live ? Math.max(0, this.input.gas) : 0, drifting || (this.input.hand && Math.abs(T.speed) > 4) ? Math.max(T.slip, 6) : 0, live);
    this.parts.update(dt); this.updateWalkers(dt); this.updateCargo(dt);
    if (this.mode === 'finale') this.updateFinale(dt);
  }

  private impact(power: number): void {
    if (this.crashCd > 0) return;
    this.crashCd = 0.35; this.sound.crash(power); this.shake = Math.min(1, power * 0.06);
    const T = this.taxi; this.parts.burst(Math.min(30, 6 + power * 2), T.x + Math.sin(T.heading) * 2, 0.8, T.z + Math.cos(T.heading) * 2, 7, 4, '#ffb347', 0.28, 0.5);
    if (this.mode === 'play' && this.pax) this.event('crash', -power * 0.95 * this.pax.crash);
  }

  private updateCheckpoints(dt: number): void {
    const T = this.taxi;
    for (const c of this.city.checkpoints) {
      const inZone = Math.abs(T.z - c.z) < HALF + 1 && Math.abs(T.x) < 32, d = Math.abs(T.x);
      c.broken -= dt;
      if (inZone && !this.city.wallDown) {
        if (T.kmh < 46) c.wait += dt;
        if (c.wait > 0.15) { c.open = Math.min(1, c.open + dt * 2.6); if (!c.passed && this.mode === 'play') { c.passed = true; this.hud.toast('Papiere, bitte… passi pure', 'good'); } }
        if (c.open < 0.62 && d < 3.2 && c.broken < 0) {
          c.open = 1; c.wait = 1; c.broken = 6; T.vx *= 0.72; T.vz *= 0.72; this.impact(5);
          if (this.mode === 'play' && this.fineCd < 0) { this.fineCd = 2; const f = Math.min(15, this.money); this.money -= f; this.hud.toast(f ? `Sbarra sfondata: multa −${Math.round(f)} DM` : 'Sbarra sfondata!', 'bad'); this.event('fine'); }
          this.parts.burst(20, T.x, 1, T.z, 8, 5, '#ff6a4a', 0.4, 0.8);
        }
      } else { c.open = Math.max(0, c.open - dt * 1.5); c.wait = 0; c.passed = false; }
    }
  }

  private updateFare(dt: number, drifting: boolean): void {
    const T = this.taxi, d = Math.hypot(T.x - this.stop.x, T.z - this.stop.z);
    this.time -= dt;
    if (this.time < 10 && Math.ceil(this.time) !== this.lastTick) { this.lastTick = Math.ceil(this.time); if (this.lastTick > 0) this.sound.tick(); }
    if (this.time <= 0) { this.time = 0; this.mode = 'over'; this.sound.fail(); this.hud.hint(''); this.onEnd(false); return; }

    const p = this.pax;
    if (!p) { if (d < REACH && T.kmh < 16) this.board(); return; }
    this.paxT += dt;
    const ride: Ride = { kmh: T.kmh, inPuddle: T.inPuddle, drifting, sinceHorn: this.sinceHorn, onKerb: T.onKerb, t: this.paxT, arriving: d < 16 };
    const rate = p.feel(ride);
    this.cond = clamp(this.cond + rate * dt, 0, 100);
    if (rate < 0) this.upsetT = Math.max(this.upsetT, 0.25);
    this.upset = this.upsetT > 0;
    // la mancia matura guidando come piace a lui e si scioglie quando protesta
    this.tip = Math.max(0, this.tip + (this.upset ? -3.5 : Math.min(20, Math.abs(T.speed)) * 0.13) * dt);
    if (this.lineT <= 0) { this.speak(pick(this.upset || this.cond < 35 ? p.bad : p.good), this.upset); this.lineT = this.upset ? 4.5 : 8; }
    if (this.paxT > 9 && this.legs <= 3) this.hud.hint('');
    if (this.cond <= 0) { this.lose(); return; }
    if (d < REACH) { if (T.kmh < p.exitKmh) this.deliver(); else this.hud.hint('Fermati nel cerchio'); }
    else if (d < 14 && this.paxT > 9) this.hud.hint('');
  }

  private updateWalkers(dt: number): void {
    for (const w of [...this.walkers]) {
      w.t += dt * (w.inside ? 2.2 : 1.3);
      const k = Math.min(1, w.t), to = w.inside ? this.taxi : w.to;
      w.mesh.position.set(lerp(w.from.x, to.x, k), 0.15 + Math.sin(k * Math.PI) * (w.inside ? 1.3 : 0.8), lerp(w.from.z, to.z, k));
      if (w.inside) { w.mesh.scale.setScalar(1 - k * 0.6); if (k >= 1) this.remove(w); }
      else {
        if (k >= 1) w.mesh.position.y = 0.15 + (w.happy ? Math.abs(Math.sin(w.t * 7)) * 0.5 : 0);
        w.mesh.rotation.y = w.happy ? w.t * 3 : Math.sin(w.t * 22) * 0.4;
        if (w.t > 8) this.remove(w);
      }
    }
    if (this.figure) { const f = this.figure; f.position.y = 0.15 + Math.abs(Math.sin(this.t * 6)) * 0.3; f.rotation.y = Math.atan2(this.taxi.x - f.position.x, this.taxi.z - f.position.z); f.rotation.z = Math.sin(this.t * 6) * 0.12; }
  }
  private remove(w: Walker): void { w.mesh.removeFromParent(); w.mesh.geometry.dispose(); this.walkers.splice(this.walkers.indexOf(w), 1); }

  private updateCargo(dt: number): void {
    const c = this.cargo; if (!c) return;
    const s = this.sway, T = this.taxi, dmg = 1 - this.cond / 100;
    s.vx += ((T.accLong * 0.012 - s.x) * 60 - s.vx * 4.5) * dt; s.vz += ((T.accLat * 0.014 - s.z) * 60 - s.vz * 4.5) * dt;
    s.x = clamp(s.x + s.vx * dt, -0.5, 0.5); s.z = clamp(s.z + s.vz * dt, -0.5, 0.5);
    c.rotation.set(-s.x, 0, s.z);
    let i = 0;
    for (const o of c.children) {
      if (o.name === 'layer') { i++; o.position.set((-s.z * 0.5 + dmg * 0.2 * (i % 2 ? 1 : -1)) * i, -dmg * 0.1 * i, -s.x * 0.5 * i - dmg * 0.09 * i); o.scale.set(1 + dmg * 0.25, 1 - dmg * 0.4, 1 + dmg * 0.25); }
      else if (o.name === 'spin') o.rotation.y += dt * 2.5;
    }
    if (this.pax && this.pax.id !== 'cake') { const k = 1 - dmg * 0.3; c.scale.set(1, k, 1); c.rotation.y = dmg * 0.7; }
  }

  private updateFinale(dt: number): void {
    this.finaleT += dt;
    if (Math.random() < dt * 2.6) {
      const x = (Math.random() - 0.5) * 60, y = 24 + Math.random() * 14, z = GATE.z + (Math.random() - 0.5) * 60, c = pick(['#ffcf4a', '#ff5a6e', '#5fe0ff', '#9cff8a', '#ff8af0']);
      for (let k = 0; k < 34; k++) { const a = Math.random() * 6.28, b = Math.acos(Math.random() * 2 - 1), v = 9 + Math.random() * 3; this.parts.emit(x, y, z, Math.sin(b) * Math.cos(a) * v, Math.cos(b) * v, Math.sin(b) * Math.sin(a) * v, c, 1.3, 1.5, 5); }
      this.sound.boom();
    }
    if (this.finaleT > 6.5) { this.mode = 'won'; this.onEnd(true); }
  }

  // ---- presentazione ----
  private clearance(x: number, z: number): boolean {
    for (const b of this.city.boxes) if (x > b.x0 - 0.7 && x < b.x1 + 0.7 && z > b.z0 - 0.7 && z < b.z1 + 0.7 && b.x1 - b.x0 > 2) return false;
    return true;
  }
  private wantCamera(): [THREE.Vector3, THREE.Vector3] {
    const T = this.taxi, h = this.camYaw, tall = this.camera.aspect < 0.8 ? 1.3 : 1, dist = (7.6 + clamp(T.speed, 0, 27) * 0.09) * tall;
    let d = dist;
    for (let k = 2.5; k <= dist; k += 0.5) if (!this.clearance(T.x - Math.sin(h) * k, T.z - Math.cos(h) * k)) { d = Math.max(3, k - 0.6); break; }
    const y = (3.9 + (dist - d) * 0.45) * tall;
    return [new THREE.Vector3(T.x - Math.sin(h) * d, y, T.z - Math.cos(h) * d), new THREE.Vector3(T.x + Math.sin(h) * 5, 1.3, T.z + Math.cos(h) * 5)];
  }
  private snapCamera(): void { const [p, l] = this.wantCamera(); this.camPos.copy(p); this.camLook.copy(l); }

  present(dt: number): void {
    const T = this.taxi, cam = this.camera, t = this.t;
    this.city.update(this.mode === 'pause' ? 0 : dt, t, T);
    if (this.mode === 'title') {
      const a = t * 0.12 + 0.6, r = 13;
      cam.position.set(T.x + Math.sin(a) * r * 0.45, 2.6 + Math.sin(t * 0.2) * 0.6, T.z - 8 - Math.abs(Math.cos(a)) * 3); cam.lookAt(T.x + 3.4, 2.2, T.z); cam.fov = 58;
    } else if (this.mode === 'finale' || this.mode === 'won') {
      cam.position.set(GATE.x - 28, 8.5, GATE.z + 15 + Math.sin(t * 0.25) * 9); cam.lookAt(GATE.x, this.mode === 'won' ? 9 : 6.5, GATE.z); cam.fov = cam.aspect < 0.8 ? 86 : 66;
    } else {
      // la camera segue la direzione di marcia, così la derapata si vede di traverso
      const dir = T.speed > 4 ? Math.atan2(T.vx, T.vz) : T.heading;
      this.camYaw += angDiff(lerp(0, angDiff(dir, T.heading), 0.55) + T.heading, this.camYaw) * Math.min(1, dt * 5);
      const [p, l] = this.wantCamera(), k = 1 - Math.exp(-dt * 14);
      this.camPos.lerp(p, k); this.camLook.lerp(l, k);
      this.shake = Math.max(0, this.shake - dt * 1.8); const s = this.shake ** 2 * 1.1;
      cam.position.copy(this.camPos).add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s)); cam.lookAt(this.camLook);
      cam.fov = lerp(cam.fov, 58 + clamp(T.speed, 0, 27) * 0.75, Math.min(1, dt * 4));
    }
    cam.updateProjectionMatrix();
    this.rain.update(t, cam.position);
    this.markMat.uniforms.t.value = t; this.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.05);
    const live = this.mode === 'play' || this.mode === 'pause' || this.mode === 'over';
    this.marker.visible = live; this.arrow.visible = live;
    if (!live) return;

    const { points, length } = this.route.from(T), next = points[0], pickup = !this.pax;
    this.arrow.position.set(T.x, 3.75 + Math.sin(t * 5) * 0.1, T.z); this.arrow.scale.setScalar(0.5);
    this.arrow.rotation.y += angDiff(Math.atan2(next.x - T.x, next.z - T.z), this.arrow.rotation.y) * Math.min(1, dt * 9);
    (this.arrow.material as THREE.MeshBasicMaterial).color.set(pickup ? '#ffc531' : '#5cffd2');
    this.hud.map(T, points, this.stop, pickup, this.traffic.positions);
    this.hud.update({
      time: this.time, money: this.money, done: this.done, goal: GOAL, endless: this.endless, streak: this.streak,
      kind: pickup ? `Prendi ${this.waiting.name}` : 'Porta a', place: this.stop.name, dist: length,
      pax: this.pax, cond: this.cond, tip: this.tip * (this.cond / 100) * (1 + this.streak * 0.25), upset: this.upset, t, kmh: T.kmh, hornGap: Math.min(this.sinceHorn, this.paxT),
    });
  }

  get driftRecord(): number { return this.bestDrift; }
  pause(on: boolean): void { if (on && this.mode === 'play') { this.mode = 'pause'; this.sound.drive(0, 0, 0, false); } else if (!on && this.mode === 'pause') this.mode = 'play'; $('hud').hidden = false; }
}
