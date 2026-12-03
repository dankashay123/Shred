// Per-exercise history, plateau detection, and "vs last time" for a finished workout.
import { slug } from '../data/program';
import { swapOptions } from '../data/alternatives';
import type { Session, SetLog } from './db';
import { capacity, isExercise } from './logic';

export interface HistPoint {
  session: Session;
  sets: SetLog[]; // this exercise's sets in that session, in order
  best: SetLog; // best working set by estimated max
  e1: number; // estimated max from the best set (counting reps left)
}

const usable = (x: SetLog) => x.weight > 0 && x.reps > 0;
const bestOf = (sets: SetLog[]) => sets.filter(usable).reduce<SetLog | null>((a, b) => (!a || capacity(b) > capacity(a) ? b : a), null);

/** Every finished session that has this exercise (matched by performed name), oldest first. */
export function exerciseHistory(sessions: Session[], key: string): HistPoint[] {
  return sessions
    .filter((s) => s.finishedAt && !s.skipped)
    .sort((a, b) => a.startedAt - b.startedAt)
    .flatMap((s) => {
      const sets = s.sets.filter((x) => isExercise(x, key));
      const best = bestOf(sets);
      return best ? [{ session: s, sets, best, e1: capacity(best) }] : [];
    });
}

/** All exercises you've logged weighted sets for, most-trained first. */
export function loggedExercises(sessions: Session[]) {
  const names = new Map<string, string>();
  for (const s of sessions.filter((x) => x.finishedAt)) for (const x of s.sets) if (usable(x)) names.set(slug(x.name), x.name);
  return [...names].map(([key, name]) => ({ key, name, points: exerciseHistory(sessions, key) }))
    .filter((e) => e.points.length)
    .sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));
}

export interface Plateau {
  sessions: number; // sessions in a row without beating the old best
  since: number; // when the best was set
  best: SetLog;
  kind: 'deload' | 'push' | 'swap';
  title: string;
  advice: string;
  alt?: string; // a variation to try, for 'swap'
  lighter?: number; // load for a lighter session, for 'deload'
}

const STALL = 3; // sessions without a new best before it counts as a plateau

/** Stuck when the last 3+ sessions all failed to beat the best from before them (by more than 0.5%). */
export function plateauOf(points: HistPoint[], exerciseId?: string): Plateau | null {
  if (points.length < STALL + 1) return null;
  let bestIdx = 0;
  points.forEach((p, i) => { if (p.e1 > points[bestIdx].e1 * 1.005) bestIdx = i; });
  const stalled = points.length - 1 - bestIdx;
  if (stalled < STALL) return null;
  const recent = points.slice(-STALL);
  const rirs = recent.flatMap((p) => p.sets.filter((x) => x.rir != null).map((x) => x.rir!));
  const avgRir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;
  const best = points[bestIdx].best;
  const name = best.name;
  const last = points[points.length - 1].best;
  const base = { sessions: stalled, since: points[bestIdx].session.startedAt, best };

  if (avgRir != null && avgRir >= 2) {
    return { ...base, kind: 'push', title: 'Leaving reps in the tank', advice: `Your sets have ended with about ${Math.round(avgRir)} reps to spare. Add 5 lb and take each set to 0–1 reps left.` };
  }
  if (avgRir != null && avgRir <= 0.7 || stalled >= 5) {
    const lighter = Math.max(5, Math.round((last.weight * 0.9) / 5) * 5);
    return { ...base, kind: 'deload', lighter, title: 'Grinding without progress', advice: `Every set is near failure and the number isn't moving, which usually means fatigue. Do one session at about ${lighter} lb for the same reps, then go back up. Most people come back stronger.` };
  }
  const alt = swapOptions(exerciseId ?? '', name)?.options.find((o) => o.ratio != null)?.name;
  return { ...base, kind: 'swap', alt, title: 'Time for a change', advice: alt ? `Switch to ${alt} for the next 2 weeks, then come back. A new angle often breaks the stall.` : 'Switch to a variation for 2 weeks, then come back. A new angle often breaks the stall.' };
}

export interface ExerciseResult {
  key: string;
  name: string;
  sets: SetLog[];
  start: number; // first set time
  best: SetLog | null;
  prev: { best: SetLog; at: number } | null; // last session's best on this exercise
  change: number | null; // % change in estimated max vs last time
  pr: boolean; // beat every earlier session
}

/** Exercise-by-exercise results of one workout, in the order you did them. */
export function workoutResults(session: Session, all: Session[]): ExerciseResult[] {
  const keys: string[] = [];
  for (const x of [...session.sets].sort((a, b) => a.at - b.at)) { const k = slug(x.name); if (!keys.includes(k)) keys.push(k); }
  const earlier = all.filter((s) => s.id !== session.id && s.finishedAt && s.startedAt < session.startedAt);
  return keys.map((key) => {
    const sets = session.sets.filter((x) => isExercise(x, key)).sort((a, b) => a.at - b.at);
    const best = bestOf(sets);
    const hist = exerciseHistory(earlier, key);
    const p = hist[hist.length - 1];
    const prev = p ? { best: p.best, at: p.session.startedAt } : null;
    const change = best && prev ? ((capacity(best) - capacity(prev.best)) / capacity(prev.best)) * 100 : null;
    const pr = !!best && hist.length > 0 && capacity(best) > Math.max(...hist.map((h) => h.e1)) + 0.01;
    return { key, name: sets[0].name, sets, start: sets[0].at, best, prev, change, pr };
  });
}
