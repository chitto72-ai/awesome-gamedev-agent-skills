// Regole e livello. Coordinate nel sistema di riferimento del treno:
// x = destra, y = alto, s = avanti (verso la locomotiva). Metri e secondi.

export const RUN_TIME = 100; // secondi prima che il treno imbocchi il ponte
export const TRAIN_SPEED = 22;
export const MAX_HP = 5;
export const QUOTA = 8; // sacchi necessari per poter fuggire

export const ROOF = 3.4;
export const ROOF_HALF = 1.5;
export const WALK_HALF = 1.3;
export const CAR_LEN = 16;
export const CAR_GAP = 2.4;
export const CAR_PITCH = CAR_LEN + CAR_GAP;

export const HORSE = {
  saddle: 1.75,
  minX: 3.5,
  followX: 3.8,
  boardX: 5.4, // sotto questa distanza si può saltare sul treno
  bufferX: 7.5, // Spazio premuto qui viene ricordato finché non sei allineato
  escapeX: 16,
  lateral: 6,
  ahead: 9,
  back: 8,
  hop: 6.2,
  gravity: 17,
};

export const RUNNER = {
  speed: 6.4,
  back: 4.4,
  lateral: 4.6,
  slide: 8,
  crouch: 3.2,
  jump: 7,
  gravity: 18,
  coyote: 0.16,
  buffer: 0.18,
  tall: 1.75,
  low: 0.9,
};

export const BAR_BOTTOM = 1.1; // altezza libera sotto travi e portali
export const CRATE = { half: 0.6, height: 0.95 };

export const GUARD = {
  range: 9,
  crouchRange: 5.5,
  spot: 0.6, // tempo di reazione
  aim: 0.55, // la linea di mira resta ferma: tempo per schivare
  reload: 1.1,
  walk: 1.5,
  dodge: 0.55,
};

export interface CarLayout {
  kind: 'caboose' | 'box' | 'lumber' | 'coach' | 'vault';
  sacks: [x: number, s: number][];
  bars?: number[];
  crates?: [x: number, s: number][];
  barrels?: [x: number, s: number][];
  guards?: [x: number, from: number, to: number][];
}

// Dalla coda (indice 0) alla locomotiva.
export const CARS: CarLayout[] = [
  { kind: 'caboose', sacks: [[0, 6], [0.4, 12.5]], bars: [9.5] },
  { kind: 'box', sacks: [[-0.7, 13.5]], barrels: [[0, 2.6]], crates: [[-0.8, 5.2]], guards: [[0.2, 7.5, 12.5]] },
  { kind: 'lumber', sacks: [[0.8, 7], [-0.6, 14]], bars: [4.5], crates: [[0.7, 10.5]] },
  { kind: 'coach', sacks: [[0.8, 9.5], [-0.8, 14.3]], barrels: [[-0.2, 2.4]], crates: [[0.8, 6]], guards: [[-0.2, 7, 13]] },
  { kind: 'box', sacks: [[0, 6.8], [0.5, 13.6]], bars: [4.2, 9.8] },
  { kind: 'lumber', sacks: [[-0.8, 9], [0.8, 14.2]], barrels: [[-0.7, 2.3], [0.7, 2.9]], crates: [[-0.8, 6.2]], guards: [[0.3, 7.5, 12.5]] },
  { kind: 'vault', sacks: [[-0.8, 9.6], [0.8, 11.8], [0, 14.6]], barrels: [[0.6, 2.4], [-0.6, 5]], guards: [[-0.5, 7, 9.5], [0.5, 11, 14]] },
];

export const carStart = (i: number): number => i * CAR_PITCH;
export const TRAIN_END = carStart(CARS.length - 1) + CAR_LEN; // fine dell'ultimo tetto calpestabile
export const LOCO_FRONT = TRAIN_END + 24;
export const TOTAL_SACKS = CARS.reduce((n, c) => n + c.sacks.length, 0);
