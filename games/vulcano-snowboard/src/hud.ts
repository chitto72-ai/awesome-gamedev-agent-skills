import { GOAL, RULES } from './config';
import type { Sim } from './sim';
import { clamp } from './math';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const fmt = (n: number) => Math.floor(n).toLocaleString('it-IT', { useGrouping: 'always' });

export interface Best { score: number; dist: number }
const KEY = 'vulcano-snowboard-record';
export function loadBest(): Best {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Best>;
    return { score: Number(b.score) || 0, dist: Number(b.dist) || 0 };
  } catch {
    return { score: 0, dist: 0 };
  }
}
export function saveBest(b: Best) {
  try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* archiviazione non disponibile: record solo in sessione */ }
}

export class Hud {
  private cache = new Map<string, string>();
  private hintLeft = 0;
  readonly go = $<HTMLButtonElement>('go');
  readonly alt = $<HTMLButtonElement>('alt');

  constructor() {
    $('lives').innerHTML = '<i></i>'.repeat(RULES.lives);
  }

  private text(id: string, v: string) {
    if (this.cache.get(id) === v) return;
    this.cache.set(id, v);
    $(id).textContent = v;
  }
  private style(id: string, prop: 'transform' | 'opacity' | 'left', v: string) {
    const k = id + prop;
    if (this.cache.get(k) === v) return;
    this.cache.set(k, v);
    $(id).style[prop] = v;
  }
  private cls(id: string, v: string) {
    const k = `${id}#`;
    if (this.cache.get(k) === v) return;
    this.cache.set(k, v);
    $(id).className = v;
  }

  show(on: boolean) { $('hud').hidden = !on; }

  update(sim: Sim, best: Best, dt: number) {
    this.text('score', fmt(sim.score));
    const beat = best.score > 0 && sim.score > best.score;
    this.text('best', beat ? 'battuto!' : fmt(best.score));
    this.cls('best-line', beat ? 'beaten' : '');
    this.text('mult', `×${sim.mult}`);
    this.cls('mult-box', sim.mult >= RULES.maxMult ? 'max' : sim.mult > 1 ? 'hot' : '');
    this.style('mult-bar', 'transform', `scaleX(${sim.mult > 1 ? clamp(sim.multLeft / RULES.multTime, 0, 1).toFixed(2) : 0})`);
    this.text('dist-n', fmt(sim.s));
    this.style('track-fill', 'transform', `scaleX(${clamp(sim.s / GOAL, 0, 1).toFixed(3)})`);
    this.style('track-best', 'left', `${clamp(best.dist / GOAL, 0, 1) * 100}%`);
    this.style('track-best', 'opacity', best.dist > 0 ? '1' : '0');
    this.text('goal-text', sim.won ? 'Discesa infinita' : `Rifugio fra ${fmt(Math.max(0, GOAL - sim.s))} m`);
    const v = sim.speed * 3.6;
    this.text('speed', String(Math.round(v)));
    this.style('speed-bar', 'transform', `scaleX(${clamp(v / 170, 0, 1).toFixed(2)})`);
    const lives = String(sim.lives);
    if (this.cache.get('lives') !== lives) {
      this.cache.set('lives', lives);
      [...$('lives').children].forEach((c, i) => c.classList.toggle('off', i >= sim.lives));
    }
    this.style('danger', 'opacity', (sim.grounded ? clamp((sim.lavaNear + 3.2) / 3.2, 0, 1) * 0.75 : 0).toFixed(2));
    this.hintLeft -= dt;
    this.style('hint', 'opacity', this.hintLeft > 0 ? '1' : '0');
  }

  hint(t: string) { this.text('hint', t); this.hintLeft = 4; }
  clearTransient() { this.hintLeft = 0; $('popups').replaceChildren(); this.style('danger', 'opacity', '0'); }

  pop(t: string, cls = '') {
    const box = $('popups'), d = document.createElement('div');
    d.className = `pop ${cls}`;
    d.textContent = t;
    box.append(d);
    while (box.children.length > 4) box.firstElementChild!.remove();
    setTimeout(() => d.remove(), 1500);
  }

  flash(color: string, a: number) {
    $('flash').animate([{ opacity: a, background: color }, { opacity: 0, background: color }], { duration: 420, easing: 'ease-out' });
  }

  panel(o: { title: string; sub: string; go: string; alt?: string; keys: boolean; stats?: [string, string, boolean?][] } | null) {
    $('panel').hidden = !o;
    this.show(!o);
    if (!o) {
      (document.activeElement as HTMLElement | null)?.blur();
      return;
    }
    $('title').textContent = o.title;
    $('subtitle').textContent = o.sub;
    $('keys').hidden = !o.keys;
    this.go.textContent = o.go;
    this.alt.hidden = !o.alt;
    this.alt.textContent = o.alt ?? '';
    $('stats').replaceChildren(...(o.stats ?? []).map(([label, value, fresh]) => {
      const d = document.createElement('div'), b = document.createElement('b');
      b.textContent = value;
      d.append(b, fresh ? `${label} · nuovo record!` : label);
      if (fresh) d.className = 'new';
      return d;
    }));
  }
}
