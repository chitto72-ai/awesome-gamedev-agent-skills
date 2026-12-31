import type { Controls } from './sim';

const MAP: Record<string, string> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', Space: 'jump',
};

export class Input {
  private held = new Set<string>();
  private jumpAt = -1;
  /** Tasti premuti dopo lo stacco: evita flip e rotazioni involontarie. */
  private fresh = new Set<string>();
  private wasAir = false;

  constructor(private onKey: (code: string) => boolean) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = MAP[e.code];
      if (k) e.preventDefault();
      if (e.repeat) return;
      if (this.onKey(e.code)) { e.preventDefault(); return; }
      if (!k) return;
      this.held.add(k);
      this.fresh.add(k);
      if (k === 'jump') this.jumpAt = performance.now();
    });
    addEventListener('keyup', (e) => {
      const k = MAP[e.code];
      if (k) { this.held.delete(k); this.fresh.delete(k); }
    });
    addEventListener('blur', () => this.clear());
  }

  clear() { this.held.clear(); this.fresh.clear(); this.jumpAt = -1; }

  read(grounded: boolean): Controls {
    if (!grounded && !this.wasAir) this.fresh.clear();
    this.wasAir = !grounded;
    const src = grounded ? this.held : this.fresh;
    const h = (k: string) => (src.has(k) ? 1 : 0);
    // Il salto premuto poco prima di toccare terra resta valido (buffer di 130 ms).
    const jump = grounded && this.jumpAt > 0 && performance.now() - this.jumpAt < 130;
    if (jump) this.jumpAt = -1;
    return { steer: h('right') - h('left'), tuck: !!h('up') && !h('down'), brake: !!h('down'), jump, flip: h('up') - h('down') };
  }
}
