import type { Controls } from './sim.ts';

type Held = 'left' | 'right' | 'up' | 'down' | 'crouch';
const HELD: Record<string, Held> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  ControlLeft: 'crouch', ControlRight: 'crouch', KeyC: 'crouch',
};

export class Input {
  private down = new Set<string>();
  private edge = { jump: false, duck: false, kick: false };
  /** Tasti di sistema: restart, pausa, muto... */
  onKey: (code: string) => void = () => {};

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.altKey) return;
      if (HELD[e.code] || e.code === 'Space' || e.code === 'KeyE') e.preventDefault(); // blocca anche Ctrl+S / Ctrl+D
      if (e.repeat) return;
      this.down.add(e.code);
      if (e.code === 'Space') this.edge.jump = true;
      if (HELD[e.code] === 'crouch') this.edge.duck = true;
      if (e.code === 'KeyE') this.edge.kick = true;
      if (!e.ctrlKey || HELD[e.code]) this.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
  }

  clear(): void { this.down.clear(); this.edge = { jump: false, duck: false, kick: false }; }

  read(): Controls {
    const h = (k: Held): boolean => [...this.down].some((c) => HELD[c] === k);
    const c: Controls = { left: h('left'), right: h('right'), up: h('up'), down: h('down'), crouch: h('crouch'), ...this.edge };
    this.edge = { jump: false, duck: false, kick: false };
    return c;
  }
}
