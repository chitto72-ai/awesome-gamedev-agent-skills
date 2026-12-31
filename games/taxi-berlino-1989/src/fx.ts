import * as THREE from 'three';

/** Punti luminosi additivi con dimensione e colore propri: aloni dei lampioni e particelle. */
export function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 600 }, uFog: { value: 0.0095 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uScale, uFog;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float d=-mv.z;
        vC=color*exp(-uFog*uFog*d*d); gl_PointSize=min(size*uScale/max(d,.5),420.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=pow(max(1.-r,0.),2.4); gl_FragColor=vec4(vC*a,1.);
      #include <colorspace_fragment>
    }`,
  });
}

const MAX = 420;
export class Particles {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3); private col = new Float32Array(MAX * 3); private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3); private base = new Float32Array(MAX * 4); private life = new Float32Array(MAX); private max = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private i = 0; private c = new THREE.Color();

  constructor(mat: THREE.ShaderMaterial) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: string, size: number, life: number, grav = 14): void {
    const i = this.i; this.i = (i + 1) % MAX;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.c.set(color); this.base.set([this.c.r, this.c.g, this.c.b, size], i * 4);
    this.life[i] = this.max[i] = life; this.grav[i] = grav;
  }

  burst(n: number, x: number, y: number, z: number, speed: number, up: number, color: string, size: number, life: number, grav = 14): void {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.6);
      this.emit(x, y, z, Math.cos(a) * s, up * (0.4 + Math.random() * 0.8), Math.sin(a) * s, color, size, life * (0.6 + Math.random() * 0.6), grav);
    }
  }

  update(dt: number): void {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.max[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      for (let a = 0; a < 3; a++) { this.pos[i * 3 + a] += this.vel[i * 3 + a] * dt; this.col[i * 3 + a] = this.base[i * 4 + a] * k; }
      if (this.pos[i * 3 + 1] < 0.05) { this.pos[i * 3 + 1] = 0.05; this.vel[i * 3 + 1] *= -0.3; }
      this.size[i] = this.base[i * 4 + 3];
    }
    for (const n of ['position', 'color', 'size']) this.points.geometry.getAttribute(n).needsUpdate = true;
  }
}

/** Pioggia interamente nel vertex shader: le gocce si riavvolgono attorno alla camera. */
export function makeRain(): { mesh: THREE.LineSegments; update(t: number, cam: THREE.Vector3): void } {
  const N = 1500, p = new Float32Array(N * 6), e = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const a = [Math.random(), Math.random(), Math.random()];
    p.set([...a, ...a], i * 6); e[i * 2 + 1] = 0.5 + Math.random() * 0.5;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
  const u = { t: { value: 0 }, cam: { value: new THREE.Vector3() } };
  const mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: u,
    vertexShader: `attribute float e; uniform float t; uniform vec3 cam; varying float a;
      void main(){ vec3 b=vec3(46.,24.,46.); vec3 w=position*b+vec3(2.5,-30.,1.)*t; w=mod(w-cam,b)-b*.5+cam;
        w-=vec3(.08,-1.,.03)*e*.85; a=e>0.?.05:.32; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(.62,.74,.8,a); }',
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 6;
  return { mesh, update(t, cam) { u.t.value = t % 600; u.cam.value.copy(cam); } };
}
