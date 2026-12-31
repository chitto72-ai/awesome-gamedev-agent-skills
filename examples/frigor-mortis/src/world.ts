import * as THREE from 'three';
import { Baker, lowPoly } from './models';
import { RUGS } from './tuning';
import { rand } from './util';

const CABINET = 0x3d5a66;
const CABINET_DARK = 0x2c434e;
const TOP = 0xb98a58;
const CHROME = 0x9fb0ba;

function floorTexture() {
  const S = 1024;
  const N = 8;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const t = S / N;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const l = rand(-4, 4);
      g.fillStyle = (x + y) % 2 ? `hsl(204 22% ${31 + l}%)` : `hsl(40 20% ${61 + l}%)`;
      g.fillRect(x * t, y * t, t, t);
      g.fillStyle = 'rgba(255,255,255,.06)';
      g.fillRect(x * t + 5, y * t + 5, t - 10, 5);
      g.strokeStyle = 'rgba(18,24,34,.75)';
      g.lineWidth = 5;
      g.strokeRect(x * t, y * t, t, t);
    }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 8;
  return tex;
}

function counter(b: Baker, x: number, z: number, w: number, yaw: number) {
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
  const at = (px: number, py: number, pz: number): [number, number, number] => new THREE.Vector3(px, py, pz).applyMatrix4(m).toArray();
  const r: [number, number, number] = [0, yaw, 0];
  b.box(w, 0.35, 2.1, 0x17222a, at(0, 0.18, -0.1), r);
  b.box(w, 2.5, 2.3, CABINET_DARK, at(0, 1.6, 0), r);
  b.box(w + 0.06, 0.22, 2.6, TOP, at(0, 2.95, 0.05), r);
  const n = Math.max(1, Math.round(w / 1.9));
  for (let i = 0; i < n; i++) {
    const cx = (i - (n - 1) / 2) * (w / n);
    b.round(w / n - 0.16, 1.6, 0.14, 0.05, CABINET, at(cx, 1.22, 1.17), r);
    b.round(w / n - 0.16, 0.5, 0.14, 0.05, CABINET, at(cx, 2.42, 1.17), r);
    b.box(0.5, 0.08, 0.1, CHROME, at(cx, 2.42, 1.3), r);
    b.box(0.08, 0.45, 0.1, CHROME, at(cx + (i % 2 ? -1 : 1) * (w / n / 2 - 0.3), 1.6, 1.3), r);
  }
}

/** Night kitchen, seen at chef scale. Static geometry is baked into one mesh. */
export class World {
  private ice: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private flames: THREE.Mesh[] = [];
  private stove: THREE.PointLight;
  private key: THREE.DirectionalLight;
  iceRadius = 0;
  private iceTarget = 0;
  private time = 0;

  constructor(scene: THREE.Scene) {
    scene.background = new THREE.Color(0x0a1220);
    scene.fog = new THREE.Fog(0x0a1220, 26, 48);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.5 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const b = new Baker();
    // Walls, tiled splashback and skirting
    b.box(30, 12, 0.4, 0x35506a, [0, 6, -10.4]);
    b.box(0.4, 12, 24, 0x2f4860, [-13.4, 6, 0]).box(0.4, 12, 24, 0x2f4860, [13.4, 6, 0]);
    for (let x = -13; x < 13; x += 1)
      for (let y = 0; y < 2; y++) if (Math.abs(x + 0.5) > 2.4) b.box(0.94, 0.94, 0.08, (x + y) & 1 ? 0x87a7ac : 0x6f9198, [x + 0.5, 3.6 + y, -10.16]);

    // Back row leaves an empty niche: that is where the fridge used to live.
    counter(b, -7.9, -8.9, 10.4, 0);
    counter(b, 7.9, -8.9, 10.4, 0);
    b.box(4.9, 6, 0.1, 0x223444, [0, 3, -10.15]).box(0.5, 0.7, 0.12, 0xe9e2cf, [1.4, 1.5, -10.05]);
    b.box(0.09, 0.09, 1.4, 0x11161c, [1.4, 0.08, -9.2]).box(1.6, 0.09, 0.09, 0x11161c, [0.65, 0.08, -8.5]);
    counter(b, -12, 0.3, 15.6, Math.PI / 2);
    counter(b, 12, 0.3, 15.6, -Math.PI / 2);
    // Brass threshold marks the open edge of the arena
    b.box(24, 0.1, 0.4, 0xb8924a, [0, 0.05, 8.3]).box(40, 0.04, 12, 0x1b2430, [0, 0.01, 14.5]);

    // Sink and tap under the window
    b.box(2.6, 0.08, 1.5, 0x5e6f7a, [-6.8, 3.08, -8.9]).cyl(0.09, 0.09, 1.3, CHROME, [-6.8, 3.7, -9.8]).box(0.16, 0.16, 0.9, CHROME, [-6.8, 4.35, -9.4]);
    // Window with moon
    b.box(5, 3.9, 0.2, 0xe5dcc6, [-6.8, 7.4, -10.15]);
    // Wall cupboards and hanging pans
    for (const x of [4.3, 11.6]) b.round(2.4, 3, 1.3, 0.08, CABINET, [x, 7.4, -9.6]).box(0.08, 0.6, 0.1, CHROME, [x + 0.8, 6.6, -8.9]);
    b.box(3.4, 0.7, 1.7, 0x73838d, [8, 6.6, -9.4]).box(1.5, 3.2, 1.1, 0x86969f, [8, 8.4, -9.7]);
    b.cyl(0.05, 0.05, 6, CHROME, [-10.6, 6.9, -5], [Math.PI / 2, 0, 0]);
    // Shelf with jars on both side walls
    for (const s of [-1, 1]) {
      b.box(1.2, 0.16, 8, TOP, [s * 12.6, 6, 0]);
      for (let i = 0; i < 7; i++) {
        const h = rand(0.7, 1.2);
        b.cyl(0.36, 0.36, h, [0xd9a441, 0xb5533c, 0x7f9f6a, 0xe6dcc0][i % 4], [s * 12.6, 6.08 + h / 2, -3.3 + i * 1.1]).cyl(0.38, 0.38, 0.14, 0x4b3a2c, [s * 12.6, 6.15 + h, -3.3 + i * 1.1]);
      }
      for (let i = 0; i < 4; i++) {
        const z = -4.6 + i * 1.15;
        b.box(0.1, 0.8, 0.1, 0x1c2429, [s * 12.35, 5.4, z]).cyl(0.42, 0.36, 0.16, i % 2 ? 0xb4693c : 0x39444c, [s * 12.35, 4.7, z], [0, 0, Math.PI / 2], 12);
      }
    }
    // Stove
    b.box(3.2, 0.1, 2, 0x161b20, [8, 3.1, -8.9]);
    for (const [x, z] of [[7.2, -9.3], [8.8, -9.3], [7.2, -8.4], [8.8, -8.4]]) b.cyl(0.36, 0.36, 0.08, 0x3a444c, [x, 3.18, z]);
    b.cyl(0.62, 0.55, 0.8, 0xa63d2f, [7.2, 3.75, -9.2], undefined, 14).cyl(0.66, 0.66, 0.1, 0xc65a44, [7.2, 4.2, -9.2], undefined, 14).ball(0.12, 0x1c2429, [7.2, 4.35, -9.2]);
    b.round(2.6, 1.7, 0.1, 0.05, 0x1a1210, [8, 1.35, -7.62]);
    // Counter clutter
    b.round(1.5, 1, 0.9, 0.2, 0xc94c3b, [-11.9, 3.55, 1.8], [0, Math.PI / 2, 0]).box(0.9, 0.06, 0.2, 0x20272c, [-11.9, 4.06, 1.8], [0, Math.PI / 2, 0]);
    b.box(0.7, 1.1, 0.9, 0x7a5236, [12, 3.6, 2.4], [0, 0, 0.2]);
    for (let i = 0; i < 3; i++) b.box(0.12, 0.6, 0.12, 0x1d2328, [12 - 0.1, 4.35, 2.1 + i * 0.28], [0, 0, 0.2]);
    b.cyl(0.9, 0.5, 0.5, 0xe6dcc0, [12, 3.35, -1.6], undefined, 12);
    for (const [x, z, c] of [[11.8, -1.8, 0xd8452f], [12.3, -1.5, 0xe0a63a], [11.9, -1.2, 0x7fa845]]) b.ball(0.38, c, [x, 3.8, z]);
    b.cyl(0.32, 0.3, 0.75, 0xe3b23f, [-11.8, 3.45, -2.4]).cyl(0.32, 0.3, 0.75, 0x5b93a8, [-12.1, 3.45, -3.5]);
    b.box(2, 0.12, 1.3, 0xd6ae78, [-11.9, 3.12, -5.4]).round(1.1, 0.6, 0.6, 0.2, 0xb87738, [-11.9, 3.45, -5.4]);
    scene.add(b.mesh());

    // Oven glow, night sky, moon
    const glow = (w: number, h: number, color: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color }));
      m.position.set(x, y, z);
      scene.add(m);
    };
    glow(2, 0.95, 0xff7a2e, 8, 1.3, -7.56);
    glow(2.15, 1.65, 0x24406f, -7.95, 8.3, -10.04);
    glow(2.15, 1.65, 0x24406f, -5.65, 8.3, -10.04);
    glow(2.15, 1.65, 0x1c3259, -7.95, 6.5, -10.04);
    glow(2.15, 1.65, 0x1c3259, -5.65, 6.5, -10.04);
    const moon = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: 0xf4f1d8 }));
    moon.position.set(-5.4, 7.9, -10.02);
    scene.add(moon);

    const flameMat = new THREE.MeshBasicMaterial({ color: 0x59b4ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 8; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 5), flameMat);
      const a = (i / 8) * Math.PI * 2;
      f.position.set(7.2 + Math.cos(a) * 0.42, 3.36, -9.2 + Math.sin(a) * 0.42);
      this.flames.push(f);
      scene.add(f);
    }

    // Rugs: dry islands once the floor freezes. Green, because red and gold on the floor mean danger.
    const rugs = new Baker();
    RUGS.forEach(({ x, z, r }, i) => {
      const [a, c] = [[0x3f7a4c, 0xe9e0c0], [0x3f7a4c, 0xe9e0c0], [0x2f6a5c, 0xe9e0c0]][i];
      rugs.cyl(r, r, 0.03, a, [x, 0.02, z], undefined, 28).cyl(r * 0.8, r * 0.8, 0.03, c, [x, 0.026, z], undefined, 28).cyl(r * 0.62, r * 0.62, 0.03, a, [x, 0.032, z], undefined, 28).cyl(r * 0.2, r * 0.2, 0.03, c, [x, 0.038, z], undefined, 20);
    });
    const rugMesh = rugs.mesh(lowPoly);
    rugMesh.castShadow = false;
    scene.add(rugMesh);

    this.ice = new THREE.Mesh(
      new THREE.CircleGeometry(24, 48),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          radius: { value: 0 },
          origin: { value: new THREE.Vector2() },
          time: { value: 0 },
          rugs: { value: RUGS.map((r) => new THREE.Vector3(r.x, r.z, r.r)) },
        },
        vertexShader: `varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
        fragmentShader: `varying vec3 w; uniform float radius,time; uniform vec2 origin; uniform vec3 rugs[3];
          vec2 h(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
          void main(){
            vec2 p=w.xz; vec2 g=floor(p*.55), f=fract(p*.55); float d1=9.,d2=9.; vec2 id=vec2(0.);
            for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 o=vec2(x,y); vec2 c=h(g+o); float d=length(o+c-f); if(d<d1){d2=d1;d1=d;id=c;} else if(d<d2) d2=d; }
            float crack=1.-smoothstep(.0,.055,d2-d1);
            float edge=radius-length(p-origin)+(id.x-.5)*1.4;
            for(int i=0;i<3;i++) edge=min(edge,(length(p-rugs[i].xy)-rugs[i].z)*3.);
            if(edge<0.) discard;
            float rim=1.-smoothstep(0.,.5,edge);
            vec3 v=normalize(cameraPosition-w);
            float streak=pow(.5+.5*sin((p.x+p.y*.6)*1.3+v.x*7.+id.y*2.),9.);
            vec3 c=mix(vec3(.13,.36,.55),vec3(.24,.52,.7),id.x)+crack*vec3(.35,.45,.5)+streak*.22+rim*vec3(.5,.55,.55);
            float tw=step(.985,h(floor(p*9.)).x)*(.5+.5*sin(time*3.+id.y*40.));
            gl_FragColor=vec4(c+tw*.7,.66+rim*.3);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.ice.rotation.x = -Math.PI / 2;
    this.ice.position.y = 0.012;
    this.ice.renderOrder = 1;
    this.ice.visible = false;
    scene.add(this.ice);

    scene.add(new THREE.HemisphereLight(0x7f9fd8, 0x2a2430, 1.25));
    this.key = new THREE.DirectionalLight(0xaec6ff, 1.9);
    this.key.position.set(-9, 17, 9);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.05;
    Object.assign(this.key.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 2, far: 42 });
    scene.add(this.key);
    this.stove = new THREE.PointLight(0xff8a3c, 60, 13, 1.6);
    this.stove.position.set(8, 2.6, -5.8);
    scene.add(this.stove);
  }

  freeze(x: number, z: number) {
    this.ice.material.uniforms.origin.value.set(x, z);
    this.iceTarget = 26;
    this.ice.visible = true;
  }
  isIce(x: number, z: number) {
    if (this.iceRadius <= 0) return false;
    const o = this.ice.material.uniforms.origin.value as THREE.Vector2;
    return Math.hypot(x - o.x, z - o.y) < this.iceRadius && RUGS.every((r) => Math.hypot(x - r.x, z - r.z) > r.r);
  }
  disableShadows() {
    this.key.castShadow = false;
  }
  update(dt: number) {
    this.time += dt;
    if (this.iceRadius < this.iceTarget) this.iceRadius = Math.min(this.iceTarget, this.iceRadius + dt * 11);
    this.ice.material.uniforms.radius.value = this.iceRadius;
    this.ice.material.uniforms.time.value = this.time;
    this.stove.intensity = 60 + Math.sin(this.time * 9) * 5 + Math.sin(this.time * 23) * 4;
    this.flames.forEach((f, i) => f.scale.setY(1 + Math.sin(this.time * 17 + i * 2) * 0.3));
  }
  reset() {
    this.iceRadius = this.iceTarget = 0;
    this.ice.visible = false;
  }
}
