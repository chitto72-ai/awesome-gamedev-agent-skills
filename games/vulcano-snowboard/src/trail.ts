import * as THREE from 'three';

/** Solco lasciato dalla tavola: striscia circolare di segmenti. */
export class Trail {
  readonly mesh: THREE.Mesh;
  private n = 220;
  private i = 0;
  private last: { x: number; y: number; z: number; w: number } | null = null;
  private pos = new Float32Array(this.n * 4 * 3);
  private alpha = new Float32Array(this.n * 4);

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < this.n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'attribute float aA; varying float vA; void main(){ vA=aA; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(.13,.15,.33,vA); }',
    }));
    this.mesh.frustumCulled = false;
  }

  add(x: number, y: number, z: number, width: number, strength: number) {
    const l = this.last;
    if (l && Math.hypot(x - l.x, z - l.z) < 0.55) return;
    if (l) {
      const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz) || 1, nx = -dz / d, nz = dx / d;
      const k = this.i * 12, w = width / 2, lw = l.w / 2;
      this.pos.set([
        l.x - nx * lw, l.y, l.z - nz * lw, l.x + nx * lw, l.y, l.z + nz * lw,
        x - nx * w, y, z - nz * w, x + nx * w, y, z + nz * w,
      ], k);
      this.alpha.fill(strength, this.i * 4, this.i * 4 + 4);
      this.i = (this.i + 1) % this.n;
      this.mesh.geometry.attributes.position.needsUpdate = true;
      this.mesh.geometry.attributes.aA.needsUpdate = true;
    }
    this.last = { x, y, z, w: width };
  }

  lift() { this.last = null; }
  clear() {
    this.last = null;
    this.alpha.fill(0);
    this.mesh.geometry.attributes.aA.needsUpdate = true;
  }
}
