import { PROGRAM, TOTAL_WORKOUTS } from '../data/program';
import { roundOf, type Session, type SetLog } from './db';

/** Epley estimated one-rep max. */
export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30));

export const roundTo = (n: number, step = 5) => Math.round(n / step) * step;

export const fmtRange = ([lo, hi]: [number, number]) => `${lo}–${hi}`;

/**
 * Suggest a working weight for a target rep range, from the most recent session
 * that included the exercise. Because this program jumps between 9-11, 6-8 and 2-5
 * (and 12-15 → 21-30), last week's weight is rarely right; estimating via e1RM is.
 */
export function suggestWeight(
  history: Session[],
  exerciseId: string,
  range: [number, number],
  excludeSessionId?: number,
): { weight: number; basis: SetLog } | null {
  const sessions = history
    .filter((s) => s.id !== excludeSessionId)
    .sort((a, b) => b.startedAt - a.startedAt);
  // Most recent session that has a weighted set for this exercise.
  let sets: SetLog[] = [];
  for (const s of sessions) {
    sets = s.sets.filter((x) => x.exerciseId === exerciseId && x.weight > 0 && x.reps > 0);
    if (sets.length) break;
  }
  if (!sets.length) return null;
  const best = sets.reduce((a, b) => (e1rm(b.weight, b.reps) > e1rm(a.weight, a.reps) ? b : a));
  const target = Math.round((range[0] + range[1]) / 2);
  const weight = Math.max(5, roundTo(e1rm(best.weight, best.reps) / (1 + target / 30)));
  return { weight, basis: best };
}

export const dropWeight = (w: number, pct = 0.25) => Math.max(0, roundTo(w * (1 - pct)));

export interface Position {
  week: number;
  workout: number;
  doneCount: number;
  doneSet: Set<string>;
  finished: boolean;
}

export const key = (w: number, i: number) => `${w}-${i}`;

/**
 * Next workout = first not-yet-finished workout in the earliest unfinished week of the
 * current round. No fixed rest days.
 */
export function position(sessions: Session[], round = 1): Position {
  const doneSet = new Set(
    sessions.filter((s) => s.finishedAt && roundOf(s) === round).map((s) => key(s.week, s.workout)),
  );
  for (const wk of PROGRAM) {
    for (const wo of wk.workouts) {
      if (!doneSet.has(key(wk.week, wo.index))) {
        return { week: wk.week, workout: wo.index, doneCount: doneSet.size, doneSet, finished: false };
      }
    }
  }
  return { week: 6, workout: 6, doneCount: TOTAL_WORKOUTS, doneSet, finished: true };
}

export function sessionStats(s: Session) {
  const volume = s.sets.reduce(
    (t, x) => t + x.weight * x.reps + (x.stages ?? []).reduce((u, st) => u + st.weight * st.reps, 0),
    0,
  );
  return {
    sets: s.sets.length,
    volume,
    cardioMin: s.cardioSeconds / 60,
    minutes: s.finishedAt ? Math.round((s.finishedAt - s.startedAt) / 60000) : 0,
  };
}

/** Exercises where this session beat every previous session's best e1RM. */
export function prsIn(session: Session, all: Session[]): { name: string; weight: number; reps: number }[] {
  const out: { name: string; weight: number; reps: number }[] = [];
  const ids = [...new Set(session.sets.map((s) => s.exerciseId))];
  for (const id of ids) {
    const prior = all
      .filter((s) => s.id !== session.id && s.startedAt < session.startedAt)
      .flatMap((s) => s.sets.filter((x) => x.exerciseId === id));
    if (!prior.length) continue;
    const priorBest = Math.max(...prior.map((x) => e1rm(x.weight, x.reps)));
    const mine = session.sets.filter((x) => x.exerciseId === id);
    const best = mine.reduce((a, b) => (e1rm(b.weight, b.reps) > e1rm(a.weight, a.reps) ? b : a));
    if (e1rm(best.weight, best.reps) > priorBest + 0.01) out.push({ name: best.name, weight: best.weight, reps: best.reps });
  }
  return out;
}

export function pickCardio(pool: string[], last?: string): string {
  const options = pool.length > 1 ? pool.filter((p) => p !== last) : pool;
  return options[Math.floor(Math.random() * options.length)];
}

export const formatClock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
