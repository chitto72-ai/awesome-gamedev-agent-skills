import * as THREE from 'three';
import { Geo, canvasTexture } from './geo';

/** Estrude un profilo laterale (z = lunghezza, y = altezza) sulla larghezza dell'auto. */
function profile(pts: [number, number][], width: number, bevel: number): THREE.BufferGeometry {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1,
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

function taper(g: THREE.BufferGeometry, y0: number, k: number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getY(i) > y0) p.setX(i, p.getX(i) * (1 - (p.getY(i) - y0) * k));
  return g;
}

export interface TaxiModel {
  root: THREE.Group; body: THREE.Group; front: THREE.Object3D[]; wheels: THREE.Mesh[];
  tail: THREE.MeshBasicMaterial; roof: THREE.Group;
}

const IVORY = '#e6d6a4';

/** Berlina tedesca squadrata color avorio, come i taxi berlinesi veri. */
export function makeTaxi(): TaxiModel {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const g = new Geo();
  g.add(profile([[-2.35, 0.42], [-2.4, 0.78], [-2.3, 0.98], [-1.2, 1.04], [1.05, 1.04], [2.2, 0.92], [2.36, 0.74], [2.36, 0.42]], 1.86, 0.06), IVORY);
  g.add(taper(profile([[-1.5, 1.02], [-0.95, 1.56], [0.42, 1.56], [1.1, 1.02]], 1.7, 0.05), 1.0, 0.28), '#0d1418');
  g.box(1.32, 0.07, 1.36, 0, 1.58, -0.26, IVORY);
  for (const s of [-1, 1]) {
    g.at(new THREE.BoxGeometry(0.07, 0.72, 0.1), s * 0.74, 1.31, 0.76, IVORY, -0.9, 0, s * 0.14);
    g.at(new THREE.BoxGeometry(0.07, 0.76, 0.14), s * 0.74, 1.31, -1.24, IVORY, 0.79, 0, s * 0.14);
    g.box(0.06, 0.52, 0.09, s * 0.77, 1.05, -0.2, IVORY);
    g.box(0.03, 0.09, 3.9, s * 0.945, 0.62, 0, '#20262a');
    g.box(0.16, 0.12, 0.2, s * 1.0, 1.05, 0.72, IVORY);
    for (const z of [1.45, -1.4]) g.at(new THREE.CylinderGeometry(0.43, 0.43, 0.08, 12), s * 0.93, 0.42, z, '#15191c', 0, 0, Math.PI / 2);
  }
  for (const z of [2.42, -2.46]) g.box(1.9, 0.17, 0.14, 0, 0.42, z, '#b9c0c2');
  g.box(0.62, 0.3, 0.06, 0, 0.56, 2.42, '#c9d0d2');
  for (let i = -2; i <= 2; i++) g.box(0.03, 0.26, 0.05, i * 0.11, 0.58, 2.46, '#23292c');
  for (const z of [0.25, -0.8]) g.box(1.3, 0.05, 0.06, 0, 1.7, z, '#9aa3a6'); // portapacchi
  for (const s of [-1, 1]) g.box(0.05, 0.05, 1.3, s * 0.6, 1.72, -0.28, '#9aa3a6');
  body.add(new THREE.Mesh(g.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.1 })));

  const head = new Geo();
  for (const s of [-1, 1]) head.box(0.42, 0.24, 0.05, s * 0.66, 0.6, 2.42, '#fff3cf');
  body.add(new THREE.Mesh(head.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  const tail = new THREE.MeshBasicMaterial({ color: '#8a1410', toneMapped: false });
  const tg = new Geo();
  for (const s of [-1, 1]) tg.box(0.44, 0.22, 0.05, s * 0.66, 0.66, -2.42, '#fff');
  body.add(new THREE.Mesh(tg.build(), tail));

  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.16), new THREE.MeshBasicMaterial({
    map: canvasTexture(256, 64, (c) => {
      c.fillStyle = '#d9dcd6'; c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#111'; c.font = 'bold 46px "Arial Narrow",Arial,sans-serif'; c.textAlign = 'center'; c.fillText('B · TX 1989', 128, 49, 236);
    }),
  }));
  plate.position.set(0, 0.62, -2.45); plate.rotation.y = Math.PI;
  body.add(plate);

  const signTex = canvasTexture(256, 96, (c) => {
    c.fillStyle = '#ffc531'; c.fillRect(0, 0, 256, 96);
    c.fillStyle = '#15110a'; c.font = 'bold 78px "Arial Narrow",Arial,sans-serif'; c.textAlign = 'center'; c.fillText('TAXI', 128, 76);
  });
  const face = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }), edge = new THREE.MeshBasicMaterial({ color: '#c98f1c' });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.28, 0.2), [edge, edge, edge, edge, face, face]);
  sign.position.set(0, 1.8, 0.4);
  body.add(sign);

  const roof = new THREE.Group();
  roof.position.set(0, 1.76, -0.32);
  body.add(roof);

  const wg = new Geo();
  wg.at(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12), 0, 0, 0, '#0c0e10', 0, 0, Math.PI / 2);
  wg.at(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 6), 0, 0, 0, '#aab2b5', 0, 0, Math.PI / 2);
  const wGeo = wg.build(), wMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const wheels: THREE.Mesh[] = [], front: THREE.Object3D[] = [];
  for (const z of [1.45, -1.4]) for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.86, 0.36, z);
    const w = new THREE.Mesh(wGeo, wMat);
    pivot.add(w); root.add(pivot); wheels.push(w);
    if (z > 0) front.push(pivot);
  }
  return { root, body, front, wheels, tail, roof };
}

/** Trabant in tre pezzi: vernice (tinta per istanza), parti scure, luci. */
export function makeTrabi(): { paint: THREE.BufferGeometry; dark: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const paint = new Geo(), dark = new Geo(), glow = new Geo();
  paint.add(profile([[-1.75, 0.4], [-1.8, 0.85], [-1.2, 0.98], [0.75, 0.98], [1.65, 0.88], [1.75, 0.65], [1.72, 0.4]], 1.5, 0.06), '#fff');
  paint.box(1.14, 0.07, 1.2, 0, 1.47, -0.3, '#fff');
  dark.add(taper(profile([[-1.2, 0.96], [-0.85, 1.47], [0.3, 1.47], [0.8, 0.96]], 1.38, 0.04), 0.95, 0.3), '#10171b');
  for (const z of [1.82, -1.86]) dark.box(1.5, 0.12, 0.1, 0, 0.4, z, '#8d9598');
  for (const z of [1.1, -1.1]) for (const s of [-1, 1])
    dark.at(new THREE.CylinderGeometry(0.31, 0.31, 0.24, 10), s * 0.68, 0.31, z, '#0b0d0f', 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    glow.at(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 8), s * 0.52, 0.72, 1.78, '#ffe7ad', Math.PI / 2);
    glow.box(0.16, 0.24, 0.05, s * 0.62, 0.58, -1.84, '#e3261b');
  }
  return { paint: paint.build(), dark: dark.build(), glow: glow.build() };
}
