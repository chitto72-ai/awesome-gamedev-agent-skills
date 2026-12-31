import * as THREE from 'three';
import { GOAL_ROW, GRASS_Y, LANE, METERS_PER_ROW, GOAL_METERS, SLOW_SPEED, damp, pick, rand } from './config';
import { ARROW_GEO, COB_GEO, GRASS_GEOS, MAT, VEHICLES, kiosk, mesh, roadGeo, roadSign, type VehicleSpec } from './models';
import type { RuleId } from './rules';

export interface Vehicle {
  spec: VehicleSpec;
  lane: Lane;
  mesh: THREE.Mesh;
  arrow: THREE.Mesh;
  x: number;
  phase: number;
  honked: boolean;
  ridden: boolean;
}

export interface Lane {
  dir: 1 | -1;
  speed: number;
  v: number; // velocità effettiva, con segno
  yaw: number;
  span: number; // lunghezza del circuito su cui i veicoli si riavvolgono
  siren: boolean;
  warn: THREE.Mesh | null;
  vehicles: Vehicle[];
}

export interface Row {
  index: number;
  group: THREE.Group;
  lane: Lane | null;
  cob: THREE.Mesh | null;
}

const AHEAD = 19;
const BEHIND = 9;
const SIREN_ZONE = 17; // l'ambulanza accelera appena entra in scena
const WARN_GEO = new THREE.PlaneGeometry(90, LANE).rotateX(-Math.PI / 2);

export const rowZ = (row: number): number => -row * LANE;

export class World {
  readonly rows = new Map<number, Row>();
  readonly root = new THREE.Group();
  private road: boolean[] = [];
  private readonly stand = kiosk();
  private time = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
    this.stand.group.position.set(0, GRASS_Y, rowZ(GOAL_ROW + 2));
    this.root.add(this.stand.group);
  }

  reset(): void {
    for (const row of [...this.rows.values()]) this.drop(row);
    // Blocchi di corsie sempre più larghi, separati da spartitraffico sicuri.
    this.road = [false];
    while (this.road.length < GOAL_ROW) {
      const progress = this.road.length / GOAL_ROW;
      const lanes = this.road.length === 1 ? 3 : Math.floor(rand(2.5, 4.4 + progress * 2.6));
      for (let i = 0; i < lanes; i++) this.road.push(true);
      this.road.push(false);
      if (Math.random() < 0.25) this.road.push(false);
    }
    for (let r = 0; r <= GOAL_ROW; r += 20) this.road[r] = false; // cartelli
    this.stream(0);
  }

  isRoad(row: number): boolean {
    return row > 0 && row < GOAL_ROW && this.road[row] === true;
  }

  groundY(row: number): number {
    return this.isRoad(row) ? 0 : GRASS_Y;
  }

  /** Crea le file davanti al pollo ed elimina quelle alle spalle. */
  stream(center: number): void {
    for (const row of [...this.rows.values()]) {
      if (row.index < center - BEHIND || row.index > center + AHEAD) this.drop(row);
    }
    for (let i = center - BEHIND; i <= center + AHEAD; i++) if (!this.rows.has(i)) this.build(i);
  }

  private drop(row: Row): void {
    (row.lane?.warn?.material as THREE.Material | undefined)?.dispose();
    this.root.remove(row.group);
    this.rows.delete(row.index);
  }

  private build(index: number): void {
    const group = new THREE.Group();
    group.position.z = rowZ(index);
    const isRoad = this.isRoad(index);
    const geo = isRoad
      ? roadGeo(index % 2 === 0, this.isRoad(index - 1), !this.isRoad(index + 1))
      : GRASS_GEOS[Math.abs(index * 7) % GRASS_GEOS.length];
    group.add(mesh(geo, !isRoad));
    const row: Row = { index, group, lane: null, cob: null };

    if (isRoad) row.lane = this.buildLane(index, group);
    if (index > 0 && index < GOAL_ROW && Math.random() < 0.42) {
      row.cob = mesh(COB_GEO);
      row.cob.position.set(Math.round(rand(-3.4, 3.4)) * LANE, this.groundY(index), 0);
      group.add(row.cob);
    }
    if (index % 20 === 0 && index >= 0 && index < GOAL_ROW) {
      const sign = roadSign(`MAIS ${GOAL_METERS - index * METERS_PER_ROW} m`);
      sign.position.set(-6, GRASS_Y, -0.6);
      group.add(sign);
    }
    this.rows.set(index, row);
    this.root.add(group);
  }

  private buildLane(index: number, group: THREE.Group): Lane {
    const p = index / GOAL_ROW;
    const roll = Math.random();
    const siren = index > 6 && roll < 0.09;
    const slow = !siren && (index === 2 || roll < 0.36);
    const heavy = !siren && !slow && roll < 0.58;
    const speed = siren ? 5 : slow ? rand(1.6, 2.9) : heavy ? rand(3.6, 4.8) + p * 3 : rand(4.2, 6.4) + p * 5;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const lane: Lane = { dir, speed, v: dir * speed, yaw: dir > 0 ? 0 : Math.PI, span: 0, siren, warn: null, vehicles: [] };

    const minSpan = siren ? 84 : 58;
    let cursor = 0;
    while (cursor < minSpan && !(siren && lane.vehicles.length)) {
      const spec = siren ? VEHICLES.ambulanza : slow ? (Math.random() < 0.45 ? VEHICLES.trattore : VEHICLES.auto)
        : heavy && Math.random() < 0.8 ? VEHICLES.camion : VEHICLES.auto;
      const gap = slow ? rand(3.2, 6.5) : Math.max(5, speed * 1.05) + rand(0, 6.5 - p * 2.5);
      const body = mesh(pick(spec.geos));
      const arrow = new THREE.Mesh(ARROW_GEO, MAT);
      arrow.visible = false;
      group.add(body, arrow);
      lane.vehicles.push({ spec, lane, mesh: body, arrow, x: cursor + spec.half, phase: rand(0, 6.28), honked: false, ridden: false });
      cursor += spec.half * 2 + gap;
    }
    lane.span = Math.max(cursor, minSpan);
    const shift = rand(0, lane.span);
    for (const v of lane.vehicles) v.x = ((v.x + shift) % lane.span) - lane.span / 2;

    if (siren) {
      lane.warn = new THREE.Mesh(WARN_GEO, new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0, depthWrite: false }));
      lane.warn.position.y = 0.03;
      group.add(lane.warn);
    }
    return lane;
  }

  /** Inversione a U: ogni corsia cambia verso e prende la velocità della vicina. */
  flipLanes(): void {
    for (const row of this.rows.values()) {
      if (!row.lane) continue;
      row.lane.dir = row.lane.dir > 0 ? -1 : 1;
      const next = this.rows.get(row.index + 1)?.lane;
      if (row.index % 2 === 0 && next && !next.siren && !row.lane.siren) {
        [row.lane.speed, next.speed] = [next.speed, row.lane.speed];
      }
    }
  }

  rideable(v: Vehicle): boolean {
    return v.lane.speed <= SLOW_SPEED && (v.spec.kind === 'auto' || v.spec.kind === 'trattore');
  }

  /** Altezza della superficie superiore nel punto x (tetto o cofano). */
  topAt(v: Vehicle, x: number): number {
    const local = (x - v.x) * Math.cos(v.lane.yaw);
    return local > v.spec.hoodFrom ? v.spec.hood : v.spec.top;
  }

  update(dt: number, rule: RuleId): void {
    this.time += dt;
    const t = this.time;
    const flow = rule === 'retro' ? -0.9 : 1;
    const float = rule === 'gravita' ? 1 : 0;
    for (const row of this.rows.values()) {
      if (row.cob) {
        row.cob.rotation.y = t * 2.4;
        row.cob.position.y = this.groundY(row.index) + 0.1 + Math.sin(t * 4 + row.index) * 0.08;
      }
      const lane = row.lane;
      if (!lane) continue;
      const travel = Math.sign(lane.dir * flow);
      if (lane.siren) {
        const amb = lane.vehicles[0];
        const inScene = amb.x * travel > -SIREN_ZONE && amb.x * travel < 26;
        lane.speed = inScene ? Math.min(25, lane.speed + 13 * dt) : damp(lane.speed, 6, 5, dt);
        const mat = lane.warn!.material as THREE.MeshBasicMaterial;
        const coming = amb.x * travel < 4 && amb.x * travel > -36;
        mat.opacity = coming ? 0.2 + 0.25 * Math.sign(Math.sin(t * 14)) * 0.8 : 0;
      }
      // Transizione graduale: nessuno ti investe per un cambio di verso istantaneo.
      lane.v = damp(lane.v, lane.dir * lane.speed * flow, 4, dt);
      lane.yaw = damp(lane.yaw, lane.dir > 0 ? 0 : Math.PI, 6, dt);
      const half = lane.span / 2;
      for (const v of lane.vehicles) {
        v.x += lane.v * dt;
        if (v.x > half) this.wrap(v, -lane.span);
        else if (v.x < -half) this.wrap(v, lane.span);
        const m = v.mesh;
        const lift = float * (0.28 + Math.sin(t * 2.2 + v.phase) * 0.16);
        m.position.set(v.x, damp(m.position.y, lift, 5, dt) + Math.abs(Math.sin(t * 13 + v.phase)) * 0.004, 0);
        m.rotation.y = lane.yaw;
        m.rotation.z = damp(m.rotation.z, float * Math.sin(t * 1.7 + v.phase) * 0.13, 5, dt);
        const ride = this.rideable(v);
        v.arrow.visible = ride;
        if (ride) {
          v.arrow.position.set(v.x, v.spec.top + 0.75 + Math.sin(t * 6 + v.phase) * 0.12, 0);
          v.arrow.rotation.y = t * 3;
        }
      }
    }
    this.stand.cob.rotation.y = t * 1.4;
  }

  private wrap(v: Vehicle, by: number): void {
    v.x += by;
    v.honked = false;
    v.ridden = false;
  }
}
