/** Tutti i numeri da ritoccare per il bilanciamento stanno qui. Unità: metri, secondi. */
export const SLOPE = 0.26; // pendenza media del vulcano (dislivello / distanza)
export const HALF_W = 17; // semilarghezza della pista
export const MAX_OFF = 27; // limite laterale raggiungibile sulla sponda
export const GOAL = 4000; // distanza del rifugio: vittoria

export const PHYS = {
  gravity: 22,
  downhill: 7.4,
  tuck: 3.8,
  brake: 17,
  drag: 0.0135,
  tuckDrag: 0.0104,
  minSpeed: 3,
  grip: 6,
  slipReturn: 0.93, // quota dell'energia di derapata restituita come velocità
  turnSlow: 2.4,
  turnFast: 1.5,
  maxHeading: 1.1,
  ollie: 5.2,
  rampPop: 4.5,
  maxLaunch: 15,
  geyser: 17,
  spinRate: 6.2,
  flipRate: 6.6,
};

export const RULES = {
  lives: 3,
  maxMult: 10,
  multTime: 7,
  invulnerable: 1.6,
};

export const FOG = { color: 0x564362, near: 90, far: 430 };
/** Posizione del cratere rispetto alla camera. */
export const CRATER = { x: -230, y: 150, z: -1000 };
