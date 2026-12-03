// Workout pace (vs your usual time for this workout) and what to train after a few days off.
import type { Session } from './db';
import { planOf, workoutFor } from './plan';
import { musclesFor, GROUP_LABEL, type Group } from './muscles';
import { slug, type Workout } from '../data/program';

const DAY = 864e5;
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Your usual minutes for this workout (same workout number and program), from at least 2 past runs. */
export function usualMinutes(history: Session[], s: Session): number | null {
  const mins = history
    .filter((h) => h.id !== s.id && h.finishedAt && !h.skipped && h.sets.length && h.workout === s.workout && planOf(h) === planOf(s))
    .map((h) => (h.finishedAt! - h.startedAt) / 60000)
    .filter((m) => m > 10 && m < 240);
  return mins.length >= 2 ? median(mins) : null;
}

export type Pace = { state: 'ahead' | 'on' | 'behind'; by: number } | null;

/** Where you are vs your usual time, given the share of sets done. Needs a few sets logged. */
export function paceOf(usual: number | null, elapsedMin: number, setsDone: number, setsTotal: number): Pace {
  if (!usual || setsDone < 3 || !setsTotal) return null;
  const expected = usual * Math.min(1, setsDone / setsTotal);
  const diff = elapsedMin - expected;
  const by = Math.round(Math.abs(diff));
  if (diff > 4) return { state: 'behind', by };
  if (diff < -4) return { state: 'ahead', by };
  return { state: 'on', by };
}

const groupsOf = (w: Workout) => {
  const g = new Set<Group>();
  for (const e of w.exercises) for (const m of musclesFor(slug(e.name), e.name).primary) g.add(m);
  return [...g];
};

export interface Comeback { daysOff: number; pick: Workout; planned: Workout; why: string }

/**
 * After 3+ days off: of this week's workouts not done yet, pick the one whose main
 * muscles have gone longest without training. Null if you trained in the last 3 days.
 */
export function comeback(sessions: Session[], options: Workout[], planned: Workout, now = Date.now()): Comeback | null {
  const done = sessions.filter((s) => s.finishedAt && !s.skipped && s.sets.length);
  if (!done.length || !options.length) return null;
  const last = Math.max(...done.map((s) => s.finishedAt!));
  const daysOff = Math.floor((now - last) / DAY);
  if (daysOff < 3) return null;
  const lastHit = new Map<Group, number>();
  for (const s of done) for (const g of groupsOf(workoutFor(s))) lastHit.set(g, Math.max(lastHit.get(g) ?? 0, s.startedAt));
  const staleness = (w: Workout) => {
    const gs = groupsOf(w);
    return gs.length ? gs.reduce((a, g) => a + (now - (lastHit.get(g) ?? 0)), 0) / gs.length : 0;
  };
  const pick = options.reduce((a, w) => (staleness(w) > staleness(a) + DAY / 2 ? w : a), planned);
  const gs = groupsOf(pick);
  const oldest = gs.reduce<Group | null>((a, g) => (!a || (lastHit.get(g) ?? 0) < (lastHit.get(a) ?? 0) ? g : a), null);
  const ago = oldest && lastHit.get(oldest) ? Math.floor((now - lastHit.get(oldest)!) / DAY) : null;
  const why = oldest ? (ago == null ? `${GROUP_LABEL[oldest]} hasn't been trained yet.` : `${GROUP_LABEL[oldest]} last trained ${ago} days ago.`) : '';
  return { daysOff, pick, planned, why };
}
