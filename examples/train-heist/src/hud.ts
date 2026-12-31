import { HORSE, MAX_HP, QUOTA, RUN_TIME, TOTAL_SACKS } from './config.ts';
import type { Sim } from './sim.ts';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const clock = (t: number): string => { const s = Math.ceil(t); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const KEY = 'rapina-al-treno:record';

export class Hud {
  private last = new Map<string, string>();
  private toastT = 0;
  private gold = $('gold'); private time = $('time'); private bar = $('bar'); private hp = $('hp');
  private hint = $('hint'); private toast = $('toast');

  constructor() {
    this.hp.innerHTML = Array.from({ length: MAX_HP }, () => '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21 2.6 11.6a6 6 0 0 1 8.5-8.5l.9.9.9-.9a6 6 0 0 1 8.5 8.5z"/></svg>').join('');
  }

  // Scrive nel DOM solo quando il valore cambia.
  private set(key: string, value: string, apply: (v: string) => void): void {
    if (this.last.get(key) !== value) { this.last.set(key, value); apply(value); }
  }

  say(text: string, tone: '' | 'danger' | 'good' = '', secs = 1.6): void {
    this.toast.textContent = text; this.toast.className = `show ${tone}`; this.toastT = secs;
  }
  flash(): void { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  pop(): void { const g = $('goldbox'); g.classList.remove('pop'); void g.offsetWidth; g.classList.add('pop'); }

  update(sim: Sim, dt: number): void {
    this.set('gold', `${sim.gold} / ${QUOTA}`, (v) => { this.gold.textContent = v; });
    this.set('full', String(sim.gold >= QUOTA), (v) => $('goldbox').classList.toggle('full', v === 'true'));
    this.set('time', clock(sim.time), (v) => { this.time.textContent = v; });
    this.set('bar', (100 * (1 - sim.time / RUN_TIME)).toFixed(1), (v) => { this.bar.style.width = `${v}%`; });
    this.set('late', String(sim.time < 30 && !sim.over), (v) => $('timebox').classList.toggle('late', v === 'true'));
    this.set('hp', String(sim.hp), (v) => {
      [...this.hp.children].forEach((c, i) => c.classList.toggle('off', i >= Number(v)));
      this.hp.setAttribute('aria-label', `Salute ${v} su ${MAX_HP}`);
    });
    this.set('cine', String(sim.phase === 'board'), (v) => document.body.classList.toggle('cine', v === 'true'));
    this.set('hint', this.hintFor(sim), (v) => { this.hint.innerHTML = v; this.hint.classList.toggle('show', v !== ''); });
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) this.toast.className = '';
  }

  private hintFor(sim: Sim): string {
    const full = sim.gold >= QUOTA;
    if (sim.phase === 'ride') {
      if (full) return '<kbd>D</kbd> Allontanati dal treno e sparisci! <kbd>Spazio</kbd> salta gli ostacoli';
      if (!sim.target) return sim.hx < HORSE.bufferX ? '<kbd>S</kbd> Rallenta: sei oltre i vagoni' : '<kbd>A</kbd> Avvicinati al treno';
      return sim.hx <= HORSE.boardX ? '<b class="go">Allineato!</b> <kbd>Spazio</kbd> Salta sul treno' : '<kbd>A</kbd> Ancora più vicino…';
    }
    if (sim.phase !== 'train') return '';
    if (sim.gantry && sim.gantry.s > sim.s && sim.gantry.s - sim.s < 40) return '<b class="stop">Giù!</b> <kbd>Ctrl</kbd> o <kbd>C</kbd>';
    if (sim.nearBarrel()) return '<kbd>E</kbd> Calcia il barile contro la guardia';
    if (sim.bars.some((b) => b > sim.s && b - sim.s < 5)) return '<kbd>Ctrl</kbd> o <kbd>C</kbd> Scivola sotto la trave';
    if (full) return sim.canMount ? '<b class="go">Ora!</b> <kbd>D</kbd> + <kbd>Spazio</kbd> Salta in sella' : 'Bottino fatto! Vai al bordo destro con <kbd>D</kbd> e premi <kbd>Spazio</kbd>';
    if (sim.guards.some((g) => g.aiming && sim.sees(g))) return '<b class="stop">Ti mira!</b> Spostati, salta o abbassati';
    const edge = sim.s % 18.4;
    if (edge > 11.5 && sim.carAt(sim.s) < 6) return '<kbd>Spazio</kbd> Salta al vagone successivo';
    return '<kbd>W</kbd> Corri verso la locomotiva e raccogli l’oro';
  }

  end(sim: Sim): void {
    const won = sim.phase === 'won';
    let best = 0;
    try { best = Number(localStorage.getItem(KEY)) || 0; if (won && sim.gold > best) localStorage.setItem(KEY, String(sim.gold)); } catch { /* archivio non disponibile */ }
    const rank = !won ? 'Ricercato: vivo o morto' : sim.gold >= TOTAL_SACKS ? 'Leggenda del West' : sim.gold >= 11 ? 'Bandito di prima classe' : 'Ladro di polli';
    $('verdict').textContent = won ? 'Colpo riuscito!' : 'Game over';
    $('reason').textContent = sim.reason;
    $('rank').textContent = rank;
    $('score').textContent = `${sim.gold} di ${TOTAL_SACKS} sacchi · ${won ? `${clock(sim.time)} di vantaggio sul ponte` : `${clock(sim.time)} al ponte`}`;
    $('best').textContent = won && sim.gold > best ? 'Nuovo record!' : best ? `Record: ${best} sacchi` : `Servono ${QUOTA} sacchi per fuggire`;
    if (!won && sim.gold >= QUOTA) $('best').textContent = 'Il bottino c’era: mancava solo la fuga a cavallo';
    $('end').classList.toggle('won', won);
    $('end').hidden = false;
  }
  reset(): void { $('end').hidden = true; $('title').hidden = true; this.toast.className = ''; this.toastT = 0; }
  pause(on: boolean): void { $('pause').hidden = !on; }
}
