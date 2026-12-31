export const LANE = 2; // unità di mondo per corsia
export const METERS_PER_ROW = 5;
export const GOAL_METERS = 500;
export const GOAL_ROW = GOAL_METERS / METERS_PER_ROW;
export const X_LIMIT = 10; // confine laterale del pollo
export const RULE_SECONDS = 10;
export const MAX_HITS = 3;
export const SLOW_SPEED = 3.1; // sotto questa velocità si può salire sul cofano
export const GRASS_Y = 0.15;

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
/** Avvicinamento esponenziale, indipendente dal frame rate. */
export const damp = (a: number, b: number, k: number, dt: number): number => b + (a - b) * Math.exp(-k * dt);
