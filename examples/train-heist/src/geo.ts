import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Accumula primitive colorate in un'unica geometria: un personaggio o un vagone = pochi draw call. */
export class Kit {
  private parts: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): this {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    geo.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz),
    ));
    geo.computeVertexNormals(); // facce piatte: normali vere, niente derivate nello shader
    const c = new THREE.Color(color);
    const n = geo.getAttribute('position').count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(geo);
    return this;
  }
  box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
  }
  cyl(rt: number, rb: number, h: number, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 10): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, rx, ry, rz);
  }
  ball(r: number, color: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): this {
    return this.add(new THREE.IcosahedronGeometry(r, 1), color, x, y, z, 0, 0, 0, sx, sy, sz);
  }
  cone(r: number, h: number, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y, z, rx, ry, rz);
  }
  geometry(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
  mesh(mat: THREE.Material = solid): THREE.Mesh {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

export const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
export const lit = new THREE.MeshBasicMaterial({ vertexColors: true });

export const pivot = (parent: THREE.Object3D, x: number, y: number, z: number, ...kids: THREE.Object3D[]): THREE.Group => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.add(...kids);
  parent.add(g);
  return g;
};
