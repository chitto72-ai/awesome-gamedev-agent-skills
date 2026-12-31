import { Plane, Raycaster, Vector2, Vector3, type Camera } from 'three';

export type Action = 'attack' | 'dodge' | 'parry';
const BUFFER = 0.18;
const GAME_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

export class Input {
  readonly keys = new Set<string>();
  readonly pointer = new Vector2(0, 0.3);
  readonly aim = new Vector3();
  blockMouse = false;
  attackHeld = false;
  onKey: (code: string) => void = () => {};
  onGesture: () => void = () => {};
  onBlur: () => void = () => {};
  private buffer: Record<Action, number> = { attack: 0, dodge: 0, parry: 0 };
  private ray = new Raycaster();
  private floor = new Plane(new Vector3(0, 1, 0), -0.6);

  constructor(canvas: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code) && !(e.target instanceof HTMLButtonElement && e.code === 'Space')) e.preventDefault();
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys.add(e.code);
      this.onGesture();
      if (e.code === 'Space') this.press('dodge');
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.press('parry');
      this.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.clear();
      this.onBlur();
    });
    addEventListener('pointermove', (e) => {
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.onGesture();
      if (e.button === 0) {
        this.attackHeld = true;
        this.press('attack');
      }
      if (e.button === 2) {
        this.blockMouse = true;
        this.press('parry');
      }
    });
    addEventListener('pointerup', (e) => {
      if (e.button === 0) this.attackHeld = false;
      if (e.button === 2) this.blockMouse = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
  }

  press(a: Action) {
    this.buffer[a] = BUFFER;
  }
  /** Consumes a buffered press, so inputs made slightly early still count. */
  take(a: Action) {
    const hit = this.buffer[a] > 0;
    this.buffer[a] = 0;
    return hit;
  }
  peek(a: Action) {
    return this.buffer[a] > 0;
  }
  clear() {
    this.keys.clear();
    this.blockMouse = this.attackHeld = false;
    this.buffer = { attack: 0, dodge: 0, parry: 0 };
  }
  get blocking() {
    return this.blockMouse || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }
  get moveX() {
    return +(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - +(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
  }
  get moveZ() {
    return +(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - +(this.keys.has('KeyW') || this.keys.has('ArrowUp'));
  }
  update(dt: number, camera: Camera) {
    for (const a of ['attack', 'dodge', 'parry'] as const) this.buffer[a] = Math.max(0, this.buffer[a] - dt);
    this.ray.setFromCamera(this.pointer, camera);
    this.ray.ray.intersectPlane(this.floor, this.aim);
  }
}
