import * as THREE from 'three';
import './style.css';
import { Game } from './game';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.shadowMap.enabled = true;

const game = new Game(canvas, document.querySelector<HTMLElement>('#pops')!);
let ratio = Math.min(devicePixelRatio, 1.5);

function resize() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  game.camera.aspect = innerWidth / innerHeight;
  game.camera.updateProjectionMatrix();
  game.fx.particles.setScale((innerHeight * ratio) / (2 * Math.tan(THREE.MathUtils.degToRad(game.camera.fov / 2))));
}
addEventListener('resize', resize);
resize();

document.querySelector('#play')!.addEventListener('click', () => game.start());
document.querySelector('#again')!.addEventListener('click', () => game.start());
document.querySelector('#resume')!.addEventListener('click', () => game.setPaused(false));
game.hud.screen('start');

// Trades sharpness, then shadows, for frame rate when the GPU cannot hold 60 FPS.
let slowFrames = 0;
function watchFrameRate(dt: number) {
  slowFrames = dt > 1 / 50 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
  if (slowFrames < 50) return;
  slowFrames = 0;
  if (ratio > 0.75) {
    ratio = Math.max(0.75, ratio - 0.25);
    resize();
  } else game.world.disableShadows();
}

const timer = new THREE.Timer();
timer.connect(document);
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.max(0, timer.getDelta());
  if (dt < 0.25 && !game.paused) watchFrameRate(dt);
  game.update(Math.min(dt, 0.1));
  renderer.render(game.scene, game.camera);
});

if (import.meta.env.DEV) Object.assign(window, { game, renderer });
