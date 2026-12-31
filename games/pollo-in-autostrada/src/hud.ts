import { GOAL_METERS, MAX_HITS, RULE_SECONDS } from './config';
import type { Rule } from './rules';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

export interface Screen {
  title: string;
  text: string;
  button: string;
  foot: string;
  keys?: boolean;
  stats?: [label: string, value: string][];
}

export class Hud {
  private readonly cache = new Map<string, string>();
  private readonly pops: { el: HTMLElement; anim: Animation | null }[] = [];
  private popIndex = 0;
  private announceTimer = 0;

  constructor(onButton: () => void) {
    $('ov-btn').addEventListener('click', onButton);
    for (let i = 0; i < 10; i++) {
      const el = document.createElement('div');
      $('popups').append(el);
      this.pops.push({ el, anim: null });
    }
    if (matchMedia('(pointer: coarse)').matches) {
      document.body.classList.add('touch');
      $('ov-keys').innerHTML = '<div><kbd>Tocca</kbd> o <kbd>scorri</kbd><span>salta di corsia in corsia</span></div>'
        + '<div><kbd>Salta</kbd><span>balza sul cofano delle auto con la freccia verde</span></div>'
        + '<div><kbd>Scatto</kbd><span>tienilo premuto, finché c’è stamina</span></div>';
    }
  }

  /** Scrive nel DOM solo quando il valore cambia davvero. */
  private set(id: string, value: string, apply: (el: HTMLElement, v: string) => void): void {
    if (this.cache.get(id) === value) return;
    this.cache.set(id, value);
    apply($(id), value);
  }
  private text(id: string, v: string): void { this.set(id, v, (el, s) => { el.textContent = s; }); }
  private bar(id: string, k: number): void { this.set(id, k.toFixed(3), (el, s) => { el.style.transform = `scaleX(${s})`; }); }

  update(s: { meters: number; hits: number; corn: number; rule: Rule; left: number; stamina: number; tired: boolean }): void {
    this.text('dist', `${s.meters} m`);
    this.text('left', `al mais: ${GOAL_METERS - s.meters} m`);
    this.bar('dist-bar', s.meters / GOAL_METERS);
    this.text('corn', String(s.corn));
    this.text('rule-name', s.rule.name);
    this.text('rule-time', String(Math.max(1, Math.ceil(s.left))));
    this.bar('rule-bar', Math.max(0, s.left / RULE_SECONDS));
    this.set('rule-box', String(s.left <= 3), (el, v) => el.classList.toggle('soon', v === 'true'));
    this.bar('stamina-bar', s.stamina);
    this.set('stamina', String(s.tired), (el, v) => el.classList.toggle('empty', v === 'true'));
    this.set('lives', String(s.hits), (el) => {
      [...el.children].forEach((c, i) => c.classList.toggle('off', i >= MAX_HITS - s.hits));
      el.setAttribute('aria-label', `${MAX_HITS - s.hits} vite`);
    });
  }

  announce(rule: Rule): void {
    const el = $('announce');
    el.querySelector('strong')!.textContent = rule.name;
    el.querySelector('p')!.textContent = rule.joke;
    el.classList.add('on');
    clearTimeout(this.announceTimer);
    this.announceTimer = window.setTimeout(() => el.classList.remove('on'), 1900);
  }
  hideAnnounce(): void { $('announce').classList.remove('on'); }

  pop(text: string, x: number, y: number, color = '#fff'): void {
    const p = this.pops[this.popIndex++ % this.pops.length];
    y -= (this.popIndex % 3) * 26; // pop-up ravvicinati su righe diverse
    p.el.textContent = text;
    p.el.style.color = color;
    p.anim?.cancel();
    const at = (dy: number, s: number) => `translate(${x}px,${y + dy}px) translate(-50%,-50%) scale(${s})`;
    p.anim = p.el.animate(
      [{ transform: at(0, 0.4), opacity: 1 }, { transform: at(-34, 1.15), opacity: 1, offset: 0.3 }, { transform: at(-80, 1), opacity: 0 }],
      { duration: 950, easing: 'ease-out' });
  }

  flash(): void { $('flash').animate([{ opacity: 0.45 }, { opacity: 0 }], 350); }

  showGame(playing: boolean): void {
    $('hud').hidden = !playing;
    $('touch').hidden = !playing || !document.body.classList.contains('touch');
  }

  show(s: Screen): void {
    $('ov-title').textContent = s.title;
    $('ov-text').textContent = s.text;
    $('ov-keys').hidden = !s.keys;
    $('ov-stats').replaceChildren(...(s.stats ?? []).map(([label, value]) => {
      const d = document.createElement('div');
      const b = document.createElement('b');
      b.textContent = value;
      d.append(b, label);
      return d;
    }));
    $('ov-btn').textContent = s.button;
    $('ov-foot').textContent = s.foot;
    $('overlay').classList.remove('off');
  }
  hide(): void {
    $('overlay').classList.add('off');
    $('ov-btn').blur();
  }
}
