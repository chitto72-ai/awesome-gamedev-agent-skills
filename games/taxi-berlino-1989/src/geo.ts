import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tmp = new THREE.Color();

/** Accumula primitive colorate per vertice e le fonde in un'unica geometria (= una sola draw call). */
export class Geo {
  private parts: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4): this {
    const f = g.index ? g.toNonIndexed() : g;
    if (m) f.applyMatrix4(m);
    f.deleteAttribute('uv');
    f.computeVertexNormals();
    tmp.set(color);
    const n = f.getAttribute('position').count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([tmp.r, tmp.g, tmp.b], i * 3);
    f.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.parts.push(f);
    return this;
  }

  at(g: THREE.BufferGeometry, x: number, y: number, z: number, color: THREE.ColorRepresentation, rx = 0, ry = 0, rz = 0): this {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
    return this.add(g, color, m);
  }

  /** Parallelepipedo appoggiato a y (base), centrato in x/z. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, ry = 0): this {
    return this.at(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, color, 0, ry);
  }

  cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, seg = 8): this {
    return this.at(new THREE.CylinderGeometry(rTop, rBot, h, seg), x, y + h / 2, z, color);
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
