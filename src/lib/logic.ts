import { PROGRAM, TOTAL_WORKOUTS, slug } from '../data/program';
import { roundOf, type Session, type SetLog } from './db';
import { planOf, planState, shredWeek, type PlanId } from './plan';

/** Epley estimated one-rep max. */
export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30));

export const roundTo = (n: number, step = 5) => Math.round(n / step) * step;

/**
 * Sets count as "this exercise" by what was actually performed (its name), so a swap
 * to dumbbells doesn't feed the barbell numbers, and vice versa.
 */
export const isExercise = (x: Pick<SetLog, 'name'>, key: string) => slug(x.name) === key;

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
  step = 5,
): { weight: number; basis: SetLog; bumped?: 'sets' | 'last' } | null {
  const sessions = history
    .filter((s) => s.id !== excludeSessionId && !s.skipped)
    .sort((a, b) => b.startedAt - a.startedAt);
  // Most recent session that has a weighted set for this exercise. A deload session is
  // only used when there's nothing else: it was light on purpose.
  const setsOf = (s: Session) => s.sets.filter((x) => isExercise(x, exerciseId) && x.weight > 0 && x.reps > 0);
  const light = (s: Session) => s.deload || !!s.lightLifts?.includes(exerciseId);
  const from = sessions.find((s) => !light(s) && setsOf(s).length) ?? sessions.find((s) => setsOf(s).length);
  if (!from) return null;
  const sets = setsOf(from);
  const best = sets.reduce((a, b) => (capacity(b) > capacity(a) ? b : a));
  const target = Math.round((range[0] + range[1]) / 2);
  const weight = Math.max(5, roundTo(capacity(best) / (1 + target / 30)));
  if (light(from)) return { weight, basis: best };
  // Too light last time, so go up a step on top: two sets with 3+ reps left, or
  // 2+ left even on the last set (when you're most tired).
  const lastSet = sets.reduce((a, b) => (b.set > a.set || (b.set === a.set && b.at > a.at) ? b : a));
  const bumped = sets.filter((x) => (x.rir ?? 0) >= 3).length >= 2 ? 'sets' : (lastSet.rir ?? 0) >= 2 ? 'last' : undefined;
  return bumped ? { weight: Math.max(weight, best.weight) + step, basis: best, bumped } : { weight, basis: best };
}

/**
 * Estimated 1RM that also counts the reps you had left. 8 reps with 2 in the tank
 * is really a 10-rep effort. Sets with no effort logged count as taken to failure.
 */
export const capacity = (s: Pick<SetLog, 'weight' | 'reps' | 'rir'>) => e1rm(s.weight, s.reps + Math.min(3, s.rir ?? 0));

export interface NextSetAdvice { weight: number; dir: 'up' | 'down' | 'hold'; why: string }

/**
 * After a set, suggest the weight for the next one. Reps left in the tank (2+) or
 * blowing past the range → go up. Failing below the range → come down.
 */
export function nextSetAdvice(
  last: SetLog,
  range: [number, number],
  snap: (w: number) => number = (w) => roundTo(w),
  step = 5,
): NextSetAdvice | null {
  if (last.weight <= 0 || last.stages?.length) return null;
  const [lo, hi] = range;
  const mid = Math.round((lo + hi) / 2);
  const ideal = capacity(last) / (1 + mid / 30);
  const jump = Math.max(step, last.weight >= 100 ? 10 : 5);
  if ((last.rir ?? 0) >= 2 || last.reps > hi) {
    let w = snap(Math.min(Math.max(ideal, last.weight + step), last.weight + jump * 2));
    if (w <= last.weight) w = snap(last.weight + step) > last.weight ? snap(last.weight + step) : last.weight + step;
    const why = last.reps > hi ? `${last.reps} reps is past ${hi}` : `${last.rir! >= 3 ? '3+' : last.rir} reps left last set`;
    return { weight: w, dir: 'up', why };
  }
  if (last.reps < lo && last.rir === 0) {
    let w = snap(Math.max(step, Math.min(ideal, last.weight - step)));
    if (w >= last.weight) w = Math.max(0, last.weight - step);
    return { weight: w, dir: 'down', why: `Failed at ${last.reps}, under ${lo}` };
  }
  return { weight: last.weight, dir: 'hold', why: '' };
}

/**
 * "Beat last time": the most recent earlier set of this exercise with the same set number,
 * done in a similar rep range, and what would beat it.
 */
export function beatTarget(
  history: Session[],
  exerciseId: string,
  setNum: number,
  range: [number, number],
  excludeSessionId?: number,
  step = 5,
): { last: SetLog; when: number; weight: number; reps: number } | null {
  const [lo, hi] = range;
  const sessions = history.filter((s) => s.id !== excludeSessionId && !s.skipped).sort((a, b) => b.startedAt - a.startedAt);
  for (const s of sessions) {
    const mine = s.sets.filter((x) => isExercise(x, exerciseId) && x.reps > 0);
    if (!mine.length) continue;
    const inRange = mine.filter((x) => x.reps >= lo - 2 && x.reps <= hi + 3);
    if (!inRange.length) continue;
    const last = inRange.find((x) => x.set === setNum) ?? inRange[inRange.length - 1];
    if (last.weight > 0 && last.reps >= hi) return { last, when: s.startedAt, weight: last.weight + step, reps: lo };
    return { last, when: s.startedAt, weight: last.weight, reps: last.reps + 1 };
  }
  return null;
}

/** True when a set is better than an earlier one: more reps at the weight, or more weight for the reps. */
export const beats = (s: Pick<SetLog, 'weight' | 'reps'>, prev: Pick<SetLog, 'weight' | 'reps'>) =>
  (s.weight >= prev.weight && s.reps > prev.reps) || (s.weight > prev.weight && s.reps >= prev.reps);

export const dropWeight = (w: number, pct = 0.25) => Math.max(0, roundTo(w * (1 - pct)));

export interface Position {
  plan: PlanId;
  week: number; // for your own program: the cycle
  workout: number;
  doneCount: number;
  doneSet: Set<string>;
  finished: boolean;
  total: number; // workouts in the 6 weeks, or in one cycle of your program
}

export const key = (w: number, i: number) => `${w}-${i}`;

/**
 * Next workout = first not-yet-finished workout in the earliest unfinished week of the
 * current round. No fixed rest days.
 */
export function position(sessions: Session[], round = 1, plan: PlanId = 'shred'): Position {
  const doneSet = new Set(
    sessions
      .filter((s) => s.finishedAt && roundOf(s) === round && planOf(s) === plan)
      .map((s) => key(s.week, s.workout)),
  );
  if (plan === 'custom') {
    const n = planState().custom?.workouts.length ?? 0;
    if (!n) return { plan, week: 1, workout: 1, doneCount: doneSet.size, doneSet, finished: true, total: 0 };
    for (let c = 1; c < 10000; c++) {
      for (let i = 1; i <= n; i++) {
        if (!doneSet.has(key(c, i))) return { plan, week: c, workout: i, doneCount: doneSet.size, doneSet, finished: false, total: n };
      }
    }
  }
  for (const base of PROGRAM) {
    for (const wo of shredWeek(base.week).workouts) {
      if (!doneSet.has(key(base.week, wo.index))) {
        return { plan, week: base.week, workout: wo.index, doneCount: doneSet.size, doneSet, finished: false, total: TOTAL_WORKOUTS };
      }
    }
  }
  return { plan, week: 6, workout: 6, doneCount: TOTAL_WORKOUTS, doneSet, finished: true, total: TOTAL_WORKOUTS };
}

export function sessionStats(s: Session) {
  const volume = s.sets.reduce(
    (t, x) => t + x.weight * x.reps + (x.stages ?? []).reduce((u, st) => u + st.weight * st.reps, 0),
    0,
  );
  return {
    sets: s.sets.length,
    volume,
    minutes: s.finishedAt ? Math.round((s.finishedAt - s.startedAt) / 60000) : 0,
  };
}

/** Exercises where this session beat every previous session's best e1RM. */
export function prsIn(session: Session, all: Session[]): { name: string; weight: number; reps: number }[] {
  const out: { name: string; weight: number; reps: number }[] = [];
  const ids = [...new Set(session.sets.map((s) => slug(s.name)))];
  for (const id of ids) {
    const prior = all
      .filter((s) => s.id !== session.id && s.startedAt < session.startedAt)
      .flatMap((s) => s.sets.filter((x) => isExercise(x, id)));
    if (!prior.length) continue;
    const priorBest = Math.max(...prior.map((x) => e1rm(x.weight, x.reps)));
    const mine = session.sets.filter((x) => isExercise(x, id));
    const best = mine.reduce((a, b) => (e1rm(b.weight, b.reps) > e1rm(a.weight, a.reps) ? b : a));
    if (e1rm(best.weight, best.reps) > priorBest + 0.01) out.push({ name: best.name, weight: best.weight, reps: best.reps });
  }
  return out;
}

export const formatClock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
