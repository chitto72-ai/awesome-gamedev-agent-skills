import type { Game } from './game';
import { BOSS, PHASE_NAMES, PLAYER } from './tuning';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Hud {
  private hpFill = $('hp-fill');
  private hpLag = $('hp-lag');
  private stFill = $('st-fill');
  private stBar = $('st');
  private bossFill = $('boss-fill');
  private bossLag = $('boss-lag');
  private bossBox = $('boss');
  private phaseText = $('phase');
  private hint = $('hint');
  private banner = $('banner');
  private hurt = $('hurt');
  private lagP = 1;
  private lagB = 1;
  private shown = '';

  update(game: Game, dt: number) {
    const { player, boss } = game;
    const hp = player.hp / PLAYER.hp;
    const bh = boss.hp / BOSS.hp;
    this.lagP = Math.max(hp, this.lagP - dt * 0.5);
    this.lagB = Math.max(bh, this.lagB - dt * 0.16);
    this.scale(this.hpFill, hp);
    this.scale(this.hpLag, this.lagP);
    this.scale(this.stFill, player.stamina / PLAYER.stamina);
    this.scale(this.bossFill, bh);
    this.scale(this.bossLag, this.lagB);
    $('hp-num').textContent = String(Math.ceil(player.hp));
    $('time').textContent = clock(game.stats.time);
    const p = `Fase ${boss.phase} di 3: ${PHASE_NAMES[boss.phase]}`;
    if (this.phaseText.textContent !== p) this.phaseText.textContent = p;
    document.body.classList.toggle('low', hp > 0 && hp <= 0.3);
    const hint = game.mode !== 'fight' ? '' : boss.exposed ? 'Porte aperte: danni extra' : player.crit > 0 ? 'Prossimo colpo potenziato' : '';
    if (hint !== this.shown) {
      this.shown = hint;
      if (hint) this.hint.textContent = hint;
      this.hint.classList.toggle('on', !!hint);
    }
  }
  private scale(el: HTMLElement, v: number) {
    el.style.transform = `scaleX(${Math.max(0, v)})`;
  }
  private replay(el: HTMLElement, frames: Keyframe[], duration: number) {
    el.getAnimations().forEach((a) => a.cancel());
    el.animate(frames, { duration, easing: 'ease-out' });
  }
  noStamina() {
    this.replay(this.stBar, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], 220);
  }
  damageFlash() {
    this.replay(this.hurt, [{ opacity: 1 }, { opacity: 0 }], 420);
  }
  bossHit() {
    this.replay(this.bossBox, [{ transform: 'translateX(-50%) scale(1.02)' }, { transform: 'translateX(-50%) scale(1)' }], 140);
  }
  phase(n: number) {
    this.banner.textContent = `Fase ${n}: ${PHASE_NAMES[n]}`;
    this.replay(this.banner, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(1.5)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.12 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.96)' }], 2300);
  }
  reset() {
    this.lagP = this.lagB = 1;
    this.banner.getAnimations().forEach((a) => a.cancel());
  }
  screen(id: 'start' | 'end' | 'pause' | null) {
    for (const s of ['start', 'end', 'pause'] as const) $(s).hidden = s !== id;
    document.body.classList.toggle('playing', id === null);
  }
  result(won: boolean, game: Game, best: number | null, record: boolean) {
    const left = Math.max(1, Math.ceil((game.boss.hp / BOSS.hp) * 100));
    $('end').dataset.won = String(won);
    $('end-title').textContent = won ? 'Frigo sbrinato!' : 'Surgelato!';
    $('end-text').textContent = won
      ? record ? 'Nuovo record. La cucina è di nuovo tua.' : 'La cucina è di nuovo tua.'
      : left <= 15 ? `Al frigo restava solo il ${left}%. Ci sei quasi.` : `Al frigo restava il ${left}%. Sei arrivato alla fase ${game.boss.phase} di 3.`;
    $('s-time').textContent = clock(game.stats.time);
    $('s-best').textContent = best === null ? 'nessuno' : clock(best);
    $('s-dodge').textContent = String(game.stats.perfect);
    $('s-parry').textContent = String(game.stats.parries);
    this.screen('end');
  }
}
