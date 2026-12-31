import type { City } from './city';
import { CHECK_ROWS, GATE, HALF, NX, NZ, S, V2, WALL_COL, WALL_X, MAX_X, MAX_Z, clamp, roadX, roadZ } from './layout';
import { Passenger, drawPortrait } from './passengers';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// tassametro a sette segmenti
const SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', ' ': '' };
const PATH: Record<string, string> = { a: 'M3 0h14l-3 4H6z', b: 'M18 1.500v16l-2 1.500-2-2V5z', c: 'M18 38.500v-16L16 21l-2 2v12z', d: 'M3 40h14l-3-4H6z', e: 'M2 38.500v-16L4 21l2 2v12z', f: 'M2 1.500v16L4 19l2-2V5z', g: 'M4.500 20l2-2h7l2 2-2 2h-7z' };
const digits = (s: string) => {
  let x = 0, o = '';
  for (const ch of s) {
    if (ch === '.') { o += `<circle class="on" cx="${x + 1}" cy="38" r="2.200"/>`; x += 6; continue; }
    o += `<g transform="translate(${x})">` + Object.keys(PATH).map((k) => `<path class="${SEG[ch].includes(k) ? 'on' : 'off'}" d="${PATH[k]}"/>`).join('') + '</g>'; x += 24;
  }
  return `<svg viewBox="0 0 ${x - 4} 40" aria-label="${s}">${o}</svg>`;
};

export interface HudState {
  time: number; money: number; done: number; goal: number; endless: boolean; streak: number;
  kind: string; place: string; dist: number;
  pax: Passenger | null; cond: number; tip: number; upset: boolean; t: number; kmh: number; hornGap: number;
}

export class Hud {
  private last = new Map<string, string>();
  private base: HTMLCanvasElement;
  private sayUntil = 0;
  private gainUntil = 0;

  constructor(private city: City) { this.base = this.paintBase(false); }

  private set(id: string, v: string): void { if (this.last.get(id) !== v) { this.last.set(id, v); $(id).textContent = v; } }

  private paintBase(open: boolean): HTMLCanvasElement {
    const k = 2, cv = document.createElement('canvas'); cv.width = 420 * k; cv.height = 360 * k;
    const c = cv.getContext('2d')!; c.scale(k, k); c.translate(210, 180);
    c.fillStyle = '#26343b'; c.fillRect(-210, -180, 210, 360); c.fillStyle = '#3b332a'; c.fillRect(0, -180, 210, 360);
    c.fillStyle = '#7f8a8c';
    for (let i = 0; i < NX; i++) c.fillRect(roadX(i) - HALF, -MAX_Z - HALF, HALF * 2, MAX_Z * 2 + HALF * 2);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX - 1; i++) if (open || i !== WALL_COL || CHECK_ROWS.includes(j)) c.fillRect(roadX(i) - HALF, roadZ(j) - HALF, S + HALF * 2, HALF * 2);
    c.fillStyle = '#4aa3ff'; for (const p of this.city.puddles) { c.beginPath(); c.ellipse(p.x, p.z, p.rx + 0.6, p.rz + 0.6, 0, 0, 7); c.fill(); }
    if (!open) {
      c.fillStyle = '#ff5a45'; let z = -180;
      for (const j of [...CHECK_ROWS, -1]) { const e = j < 0 ? 180 : roadZ(j) - HALF; for (const s of [-1, 1]) c.fillRect(s * WALL_X - 1.6, z, 3.2, e - z); z = e + HALF * 2; }
    }
    for (const j of CHECK_ROWS) { c.fillStyle = '#ffffff'; c.fillRect(-2, roadZ(j) - HALF, 4, HALF * 2); }
    c.fillStyle = '#efe2b8'; c.fillRect(GATE.x - 4, GATE.z - 13, 8, 26);
    c.strokeStyle = '#c2281d'; c.lineWidth = 2; c.strokeRect(-MAX_X - HALF - 2, -MAX_Z - HALF - 2, (MAX_X + HALF + 2) * 2, (MAX_Z + HALF + 2) * 2);
    return cv;
  }
  setWall(down: boolean): void { this.base = this.paintBase(down); }

  update(s: HudState): void {
    const low = s.time < 10, txt = low ? Math.max(0, s.time).toFixed(1).padStart(4, ' ') : String(Math.ceil(s.time)).padStart(3, ' ');
    if (this.last.get('clock') !== txt) { this.last.set('clock', txt); $('clock').innerHTML = digits(txt); }
    $('meter').className = `panel${low ? ' low' : ''}${s.t < this.gainUntil ? ' gain' : ''}`;
    this.set('money', `${Math.round(s.money)} DM`); this.set('done', s.endless ? String(s.done) : `${s.done}/${s.goal}`); this.set('streak', `×${(1 + s.streak * 0.25).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')}`);
    this.set('orderKind', s.kind); this.set('orderName', s.place); this.set('orderDist', `${Math.round(s.dist / 5) * 5} m`);
    $('fare').hidden = !s.pax;
    if (s.pax) {
      this.set('pName', s.pax.name); this.set('pRule', s.pax.rule); this.set('condLabel', `${s.pax.meter} ${Math.round(s.cond)}%`); this.set('tip', `${Math.round(s.tip)} DM`);
      const bar = $('cond').style; bar.transform = `scaleX(${s.cond / 100})`; bar.background = s.cond > 60 ? '#2f8f7f' : s.cond > 30 ? '#b8792a' : '#c83a29';
      $('fare').classList.toggle('upset', s.upset); this.set('state', s.upset ? 'Protesta' : 'Contento');
      drawPortrait($<HTMLCanvasElement>('face').getContext('2d')!, s.pax.id, s.cond, s.upset, s.t);
    }
    if (s.t > this.sayUntil) $('say').classList.remove('on');
    this.speedo(s);
  }

  private speedo(s: HudState): void {
    const c = $<HTMLCanvasElement>('speed').getContext('2d')!, W = 400, MAX = 100, X = (k: number) => 4 + (clamp(k, 0, MAX) / MAX) * (W - 8);
    c.clearRect(0, 0, W, 112);
    c.fillStyle = '#2b3336'; c.fillRect(4, 74, W - 8, 32);
    const g = s.pax?.gauge, ok = !g || (s.kmh >= (g.min ?? -1) && s.kmh <= (g.max ?? 999));
    if (g && (g.min || g.max)) { c.fillStyle = '#2f8f7f'; const a = X(g.min ?? 0), b = X(g.max ?? MAX); c.fillRect(a, 74, b - a, 32); }
    c.fillStyle = ok ? '#efe2b8' : '#ff5a45'; c.fillRect(X(s.kmh) - 5, 66, 10, 46);
    c.font = '700 62px "DIN Alternate","Bahnschrift","Arial Narrow",Arial,sans-serif'; c.textAlign = 'left'; c.fillText(String(Math.round(s.kmh)), 6, 54);
    c.font = '500 30px "DIN Alternate","Bahnschrift","Arial Narrow",Arial,sans-serif'; c.fillStyle = '#a9b1ad'; c.fillText('km/h', 118, 54);
    c.textAlign = 'right';
    if (g?.max) c.fillText(`max ${g.max}`, W - 6, 54); else if (g?.min) c.fillText(`min ${g.min}`, W - 6, 54);
    else if (s.pax?.id === 'dj') { c.fillStyle = s.hornGap > 4 ? '#ff5a45' : '#ffc531'; c.fillText('premi H', W - 6, 28); c.fillRect(W - 6 - 150 * clamp(1 - s.hornGap / 4, 0, 1), 40, 150 * clamp(1 - s.hornGap / 4, 0, 1), 16); }
  }

  /** Mappa orientata col muso in alto. */
  map(car: V2 & { heading: number }, path: V2[], target: V2 | null, pickup: boolean, others: readonly V2[]): void {
    const c = $<HTMLCanvasElement>('map').getContext('2d')!, k = 400 / 170;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#151d21'; c.fillRect(0, 0, 400, 400);
    c.translate(200, 250); c.rotate(car.heading - Math.PI); c.scale(k, k); c.translate(-car.x, -car.z);
    c.drawImage(this.base, -210, -180, 420, 360);
    c.fillStyle = '#d5dcd8'; for (const o of others) { c.beginPath(); c.arc(o.x, o.z, 1.8, 0, 7); c.fill(); }
    const col = pickup ? '#ffc531' : '#7dffd9';
    if (target) {
      c.strokeStyle = '#0b1114'; c.lineWidth = 6.5; c.lineJoin = 'round'; c.beginPath(); c.moveTo(car.x, car.z); for (const p of path) c.lineTo(p.x, p.z); c.stroke();
      c.strokeStyle = col; c.lineWidth = 3.8; c.stroke();
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (target) {
      const dx = (target.x - car.x) * k, dz = (target.z - car.z) * k, a = car.heading - Math.PI;
      let x = 200 + dx * Math.cos(a) - dz * Math.sin(a), y = 250 + dx * Math.sin(a) + dz * Math.cos(a);
      const f = Math.max(Math.abs(x - 200) / 178, y < 250 ? (250 - y) / 228 : (y - 250) / 128, 1);
      x = 200 + (x - 200) / f; y = 250 + (y - 250) / f;
      c.fillStyle = col; c.strokeStyle = '#0b1114'; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 15, 0, 7); c.stroke(); c.fill();
      c.fillStyle = '#0b1114'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
    }
    c.fillStyle = '#fff'; c.strokeStyle = '#0b1114'; c.lineWidth = 4; c.beginPath(); c.moveTo(200, 230); c.lineTo(214, 266); c.lineTo(200, 258); c.lineTo(186, 266); c.closePath(); c.stroke(); c.fill();
  }

  say(text: string, now: number): void { $('say').textContent = text; $('say').classList.add('on'); this.sayUntil = now + 2.4 + text.length * 0.025; }
  gain(now: number): void { this.gainUntil = now + 1; }
  hint(t: string): void { this.set('hint', t); }
  toast(text: string, cls = ''): void {
    const d = document.createElement('div'); d.textContent = text; d.className = cls;
    const box = $('toasts'); box.append(d); while (box.children.length > 3) box.firstChild!.remove();
    d.addEventListener('animationend', () => d.remove());
  }
  clear(): void { $('toasts').replaceChildren(); $('say').classList.remove('on'); this.sayUntil = 0; this.hint(''); }
}
