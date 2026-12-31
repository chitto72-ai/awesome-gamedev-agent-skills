export type Dir = 'up' | 'down' | 'left' | 'right';

const KEYS: Record<string, Dir> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};

/** Tastiera e touch, con un buffer di un comando per non perdere i tocchi rapidi. */
export class Input {
  sprint = false;
  private held: Dir[] = [];
  private queued: Dir | null = null;
  private jumpUntil = 0;

  constructor(private readonly onCommand: (code: string) => boolean, private readonly gesture: () => void) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.gesture();
      const dir = KEYS[e.code];
      if (dir || e.code === 'Space') e.preventDefault();
      this.sprint = e.shiftKey;
      if (e.repeat) return;
      if (this.onCommand(e.code)) { e.preventDefault(); return; }
      if (dir) {
        this.held = [dir, ...this.held.filter((d) => d !== dir)];
        this.queued = dir;
      }
      if (e.code === 'Space') this.jumpUntil = performance.now() + 180;
    });
    addEventListener('keyup', (e) => {
      this.sprint = e.shiftKey;
      const dir = KEYS[e.code];
      if (dir) this.held = this.held.filter((d) => d !== dir);
    });
    addEventListener('blur', () => this.clear());
    this.bindTouch();
  }

  clear(): void {
    this.held = [];
    this.queued = null;
    this.sprint = false;
    this.jumpUntil = 0;
  }

  get direction(): Dir | null { return this.held[0] ?? null; }

  takeMove(): Dir | null {
    const d = this.queued ?? this.held[0] ?? null;
    this.queued = null;
    return d;
  }

  takeJump(): boolean {
    const yes = performance.now() < this.jumpUntil;
    this.jumpUntil = 0;
    return yes;
  }

  private bindTouch(): void {
    const canvas = document.getElementById('game')!;
    let start: { id: number; x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      this.gesture();
      if (e.pointerType !== 'mouse' && !start) start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    const swipe = (e: PointerEvent, end: boolean) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.hypot(dx, dy) > 26) {
        this.queued = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        this.held = [this.queued]; // tenendo il dito premuto si continua a saltellare
        start.x = e.clientX;
        start.y = e.clientY;
      } else if (end && this.held.length === 0) this.queued = 'up';
      if (end) { start = null; this.held = []; }
    };
    addEventListener('pointermove', (e) => swipe(e, false));
    addEventListener('pointerup', (e) => swipe(e, true));
    addEventListener('pointercancel', () => { start = null; this.held = []; });

    document.getElementById('t-jump')!.addEventListener('pointerdown', () => {
      this.gesture();
      this.jumpUntil = performance.now() + 180;
    });
    const sprint = document.getElementById('t-sprint')!;
    const set = (on: boolean) => () => { this.sprint = on; sprint.classList.toggle('on', on); };
    sprint.addEventListener('pointerdown', set(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) sprint.addEventListener(ev, set(false));
  }
}
