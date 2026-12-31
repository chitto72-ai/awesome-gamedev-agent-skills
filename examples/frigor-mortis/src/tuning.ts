/** Every number that decides how the fight feels. Seconds, metres, points. */
export const ARENA = { minX: -9.8, maxX: 9.8, minZ: -6.6, maxZ: 7.4 };

export const PLAYER = {
  hp: 100,
  stamina: 100,
  radius: 0.45,
  speed: 6.4,
  blockSpeed: 2.8,
  grip: 16,
  iceGrip: 1.9,
  staminaRegen: 36,
  staminaDelay: 0.45,
  dodge: { cost: 24, time: 0.42, iframes: 0.32, perfect: 0.2, speed: 15 },
  parry: { window: 0.22, cooldown: 0.4, stance: 0.28 },
  blockTaken: 0.3,
  hurtInvulnerable: 0.8,
  /** Snack the fridge drops at every phase change. */
  phaseHeal: 35,
  reach: 1.7,
  arc: 1.35,
  critTime: 2.5,
  critBonus: 1.6,
  combo: [
    { damage: 14, cost: 9, hit: 0.1, time: 0.3 },
    { damage: 14, cost: 9, hit: 0.1, time: 0.3 },
    { damage: 28, cost: 15, hit: 0.2, time: 0.52 },
  ],
} as const;

export const BOSS = {
  hp: 2400,
  radius: 1.8,
  phase2: 0.75,
  phase3: 0.5,
  exposedBonus: 1.5,
  reflectDamage: 34,
  rest: [0, 0.85, 0.7, 0.5],
  damage: { shot: 8, lob: 10, slam: 18, shock: 9, bite: 14, snap: 22, breath: 12, icicle: 10 },
} as const;

export const PHASE_NAMES = ['', 'Lancio surgelati', 'Porte spalancate', 'Modalità freezer'];

/** Rugs never freeze: they are the only grip left in phase 3. */
export const RUGS = [
  { x: -6.2, z: 3.6, r: 1.9 },
  { x: 6.2, z: 3.6, r: 1.9 },
  { x: 0, z: 0.4, r: 1.9 },
] as const;
