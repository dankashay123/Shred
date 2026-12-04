// Pre-workout readiness check and deload weeks: both make a session lighter.
import { weekStart } from './abs';

export type Level = 1 | 2 | 3; // 1 = bad, 3 = good
export interface Readiness { sleep: Level; sore: Level; energy: Level }

export const READY_ROWS: { key: keyof Readiness; label: string; opts: [string, string, string] }[] = [
  { key: 'sleep', label: 'Sleep', opts: ['Poor', 'OK', 'Great'] },
  { key: 'sore', label: 'Soreness', opts: ['Very sore', 'A bit', 'Fresh'] },
  { key: 'energy', label: 'Energy', opts: ['Low', 'OK', 'High'] },
];

/** A rough day: low total, or two of the three at the bottom. */
export function isRoughDay(r: Readiness) {
  const v = [r.sleep, r.sore, r.energy];
  return v.reduce<number>((a, b) => a + b, 0) <= 5 || v.filter((x) => x === 1).length >= 2;
}

/** Weight multiplier for an easy day or a deload. */
export const LIGHTER = 0.9;

/** Sets on a deload week: about 60% of normal, at least 2. */
export const deloadSets = (n: number) => Math.min(n, Math.max(2, Math.ceil(n * 0.6)));

/** Deload is on for the Monday–Sunday week it was started in, then turns itself off. */
export const isDeloadWeek = (deloadWeek: number | undefined, now = Date.now()) => deloadWeek != null && deloadWeek === weekStart(now);
