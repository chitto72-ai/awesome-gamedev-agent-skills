import * as THREE from 'three';

/** Pool circolare di particelle aggiornato su CPU: zero allocazioni in gioco. */
export class Particles {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private dat: Float32Array; // dimensione, alpha
  private vel: Float32Array;
  private life: Float32Array; // residua, totale
  private phys: Float32Array; // gravità, attrito, crescita, alpha base
  private size0: Float32Array;
  private head = 0;

  constructor(private n: number, additive: boolean, tex: THREE.Texture) {
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.dat = new Float32Array(n * 2);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n * 2);
    this.phys = new Float32Array(n * 4);
    this.size0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    for (const [name, arr, k] of [['position', this.pos, 3], ['aCol', this.col, 3], ['aDat', this.dat, 2]] as const) {
      g.setAttribute(name, new THREE.BufferAttribute(arr, k).setUsage(THREE.DynamicDrawUsage));
    }
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uMap: { value: tex }, uScale: { value: 600 } },
      vertexShader: `attribute vec3 aCol; attribute vec2 aDat; uniform float uScale; varying vec4 vC;
        void main(){ vC = vec4(aCol, aDat.y); vec4 mv = viewMatrix * vec4(position,1.);
          vC.a *= smoothstep(.6, 3., -mv.z);
          gl_PointSize = aDat.y <= 0. ? 0. : min(400., aDat.x*uScale/max(.5,-mv.z)); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec4 vC;
        void main(){ float a = texture2D(uMap, gl_PointCoord).a * vC.a; if(a<.004) discard; gl_FragColor = vec4(vC.rgb, a); }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 5;
  }

  spawn(
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size: number, r: number, g: number, b: number, a: number,
    gravity = 0, drag = 0, grow = 0,
  ) {
    const i = this.head;
    this.head = (i + 1) % this.n;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([r, g, b], i * 3);
    this.life[i * 2] = this.life[i * 2 + 1] = life;
    this.phys.set([gravity, drag, grow, a], i * 4);
    this.size0[i] = size;
  }

  update(dt: number, scale: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = scale;
    for (let i = 0; i < this.n; i++) {
      const l = this.life[i * 2];
      if (l <= 0) { this.dat[i * 2 + 1] = 0; continue; }
      const nl = l - dt;
      this.life[i * 2] = nl;
      const age = 1 - Math.max(0, nl) / this.life[i * 2 + 1];
      const k = Math.exp(-this.phys[i * 4 + 1] * dt), j = i * 3;
      this.vel[j] *= k;
      this.vel[j + 1] = this.vel[j + 1] * k - this.phys[i * 4] * dt;
      this.vel[j + 2] *= k;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      this.dat[i * 2] = this.size0[i] * (1 + this.phys[i * 4 + 2] * age);
      this.dat[i * 2 + 1] = nl <= 0 ? 0 : this.phys[i * 4 + 3] * Math.min(1, age * 10) * (1 - age);
    }
    for (const a of ['position', 'aCol', 'aDat']) this.points.geometry.attributes[a].needsUpdate = true;
  }

  clear() { this.life.fill(0); }
}
