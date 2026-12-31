export type RuleId = 'normale' | 'gravita' | 'retro' | 'uova' | 'nebbia' | 'corsie';

export interface Rule {
  id: RuleId;
  name: string;
  joke: string;
}

export const NORMAL: Rule = { id: 'normale', name: 'Traffico normale (per ora)', joke: '' };

export const RULES: readonly Rule[] = [
  { id: 'uova', name: 'Pioggia di uova', joke: '+5 mais l’una. Non chiederti di chi sono.' },
  { id: 'gravita', name: 'Gravità in sciopero', joke: 'Spazio salta 2 corsie. Newton non risponde.' },
  { id: 'retro', name: 'Tutti in retromarcia', joke: 'Hanno scordato il gas acceso. Anche tu cammini al contrario.' },
  { id: 'nebbia', name: 'Nebbia in Val Padana', joke: 'Tu vedi poco. Loro guidano lo stesso.' },
  { id: 'corsie', name: 'Corsie invertite', joke: 'Inversione a U per tutti. Poi un’altra.' },
];

/** Estrae le regole da un sacchetto mescolato: tutte prima di ripetersi, mai due uguali di fila. */
export class RuleDeck {
  private bag: Rule[] = [];
  private last: Rule | null = null;

  next(): Rule {
    if (this.bag.length === 0) {
      this.bag = [...RULES];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      // La prima regola della partita deve far ridere subito: niente nebbia in apertura.
      const top = this.bag.length - 1;
      const bad = this.last ? this.bag[top] === this.last : this.bag[top].id === 'nebbia';
      if (bad) [this.bag[0], this.bag[top]] = [this.bag[top], this.bag[0]];
    }
    this.last = this.bag.pop()!;
    return this.last;
  }
}
