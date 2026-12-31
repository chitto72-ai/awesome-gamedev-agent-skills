import * as THREE from 'three';

const MAX = 900;

/** Un solo Points con pool fisso: polvere, fumo, scintille e monete in un draw call. */
export class Particles {
  points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX);
  private grow = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private next = 0;
  private c = new THREE.Color();
  readonly mat: THREE.ShaderMaterial;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { h: { value: 600 } },
      vertexShader: `attribute vec4 tint; attribute float size; uniform float h; varying vec4 v;
        void main(){ v=tint; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m;
        gl_PointSize=min(size*h/max(.5,-m.z),h*.45); v.a*=smoothstep(.8,4.,-m.z); }`,
      fragmentShader: `varying vec4 v; void main(){ float d=length(gl_PointCoord-.5)*2.;
        float a=v.a*(1.-smoothstep(.35,1.,d)); if(a<.01) discard; gl_FragColor=vec4(v.rgb,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: { color: number; size: number; life: number; alpha?: number; grow?: number; gravity?: number }): void {
    const i = this.next; this.next = (i + 1) % MAX;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.c.set(o.color); this.col.set([this.c.r, this.c.g, this.c.b, 0], i * 4);
    this.size[i] = o.size; this.life[i] = this.span[i] = o.life;
    this.grow[i] = o.grow ?? 0; this.grav[i] = o.gravity ?? 0; this.alpha[i] = o.alpha ?? 1;
  }

  clear(): void { this.life.fill(0); this.size.fill(0); }

  update(dt: number): void {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      const k = i * 3, u = Math.max(0, this.life[i]! / this.span[i]!);
      this.vel[k + 1]! -= this.grav[i]! * dt;
      this.pos[k]! += this.vel[k]! * dt; this.pos[k + 1]! += this.vel[k + 1]! * dt; this.pos[k + 2]! += this.vel[k + 2]! * dt;
      this.size[i]! += this.grow[i]! * dt;
      this.col[i * 4 + 3] = this.alpha[i]! * Math.min(1, u * 1.6) * Math.min(1, (1 - u) * 12);
      if (this.life[i]! <= 0) this.size[i] = 0;
    }
    const a = this.points.geometry.attributes;
    a.position!.needsUpdate = a.tint!.needsUpdate = a.size!.needsUpdate = true;
  }
}
