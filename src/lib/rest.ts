// How long to rest after a set: heavy compound lifts get longer, isolation moves shorter.
import type { Settings } from './db';

const ISOLATION = /curl|extension|raise|\bfly|flye|pressdown|push-?down|kickback|crossover|pec deck|shrug|calf|crunch|wrist|face pull|pullover|leg curl|abduct|adduct/i;
const HEAVY = /squat|deadlift|bench press|leg press|hack squat|bent-over row|barbell row|t-bar row|overhead press|shoulder press|military press|romanian|\brdl\b|hip thrust|clean/i;

export type RestKind = 'yours' | 'heavy' | 'compound' | 'isolation' | 'set';

/** Rest after a set of `name` in rep range `reps`. Returns seconds and why. */
export function restFor(name: string, slugKey: string, reps: [number, number], s: Pick<Settings, 'restSeconds' | 'smartRest' | 'restByLift'>): { seconds: number; kind: RestKind } {
  const own = s.restByLift?.[slugKey];
  if (own) return { seconds: own, kind: 'yours' };
  const base = s.restSeconds;
  if (!s.smartRest) return { seconds: base, kind: 'set' };
  if (ISOLATION.test(name) && !HEAVY.test(name)) return { seconds: Math.min(base, 60), kind: 'isolation' };
  if (HEAVY.test(name)) return { seconds: Math.max(base, reps[1] <= 5 ? 180 : reps[1] <= 8 ? 150 : 120), kind: 'heavy' };
  return { seconds: base, kind: 'compound' };
}

export const restWhy: Record<RestKind, string> = {
  yours: 'your rest for this lift',
  heavy: 'heavy lift',
  compound: 'your rest setting',
  isolation: 'isolation move',
  set: 'your rest setting',
};
