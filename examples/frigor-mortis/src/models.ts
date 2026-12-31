import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type V3 = [number, number, number];

/** Collects coloured primitives and merges them, so each model costs one draw call. */
export class Baker {
  private parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...pos),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(...scale),
      ),
    );
    const c = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }
  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, pos: V3, rot?: V3) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, pos, rot);
  }
  round(w: number, h: number, d: number, r: number, color: THREE.ColorRepresentation, pos: V3, rot?: V3) {
    return this.add(new RoundedBoxGeometry(w, h, d, 2, r), color, pos, rot);
  }
  cyl(r1: number, r2: number, h: number, color: THREE.ColorRepresentation, pos: V3, rot?: V3, seg = 10) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, pos, rot);
  }
  ball(r: number, color: THREE.ColorRepresentation, pos: V3, scale?: V3) {
    return this.add(new THREE.IcosahedronGeometry(r, 1), color, pos, [0, 0, 0], scale);
  }
  geometry() {
    const g = mergeGeometries(this.parts);
    if (!g) throw new Error('Baker: parts could not be merged');
    return g;
  }
  mesh(material: THREE.Material = lowPoly, shadow = true) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = m.receiveShadow = shadow;
    return m;
  }
}

export const lowPoly = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0.05 });

/** Frozen groceries the boss throws, roughly 0.8 m long. */
export function foodGeometries(): THREE.BufferGeometry[] {
  const frost = 0xd8f1ff;
  const peas = new Baker().round(0.7, 0.85, 0.35, 0.12, 0x3f9b4b, [0, 0, 0]).box(0.72, 0.12, 0.2, frost, [0, 0.46, 0]).round(0.42, 0.34, 0.1, 0.04, 0xf3f0d2, [0, 0, 0.17]);
  const fish = new Baker().ball(0.45, 0x7fb6d6, [0, 0, 0], [0.5, 0.75, 1.15]).add(new THREE.ConeGeometry(0.34, 0.45, 4), 0x5c93b5, [0, 0, -0.66], [Math.PI / 2, 0, 0], [0.35, 1, 1]).ball(0.08, 0x1b2430, [0.2, 0.08, 0.3]).ball(0.08, 0x1b2430, [-0.2, 0.08, 0.3]);
  const drum = new Baker().ball(0.4, 0xd9925a, [0, 0, 0.15], [1, 1, 1.2]).cyl(0.09, 0.09, 0.55, 0xf4ecd8, [0, 0, -0.45], [Math.PI / 2, 0, 0]).ball(0.15, 0xf4ecd8, [0, 0, -0.75]);
  const lolly = new Baker().round(0.5, 0.75, 0.28, 0.12, 0xe8486a, [0, 0.12, 0]).round(0.52, 0.25, 0.3, 0.1, 0xffd9e2, [0, 0.42, 0]).box(0.12, 0.4, 0.08, 0xd9b27c, [0, -0.42, 0]);
  const pizza = new Baker().cyl(0.52, 0.5, 0.12, 0xd99a4e, [0, 0, 0], [Math.PI / 2, 0, 0], 12).cyl(0.44, 0.44, 0.14, 0xd8492f, [0, 0, 0.01], [Math.PI / 2, 0, 0], 12);
  for (const [x, y] of [[0.2, 0.1], [-0.18, 0.16], [0, -0.22]]) pizza.cyl(0.1, 0.1, 0.18, 0xfff0c9, [x, y, 0.01], [Math.PI / 2, 0, 0], 7);
  return [peas, fish, drum, lolly, pizza].map((b) => b.geometry());
}
