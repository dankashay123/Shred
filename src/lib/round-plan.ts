import type { Exercise } from '../data/program';
import { roundOf, type Session } from './db';
import { capacity, isExercise } from './logic';
import { weekOf } from './plan';

export interface PlannedLift {
  id: string;
  name: string;
  reps: [number, number];
  /** Heaviest weight you used on it in week 1 of the round that just ended. */
  was: number | null;
  /** Suggested start for the next round, from your best set of the whole round. */
  next: number;
}
export interface PlannedWorkout { index: number; title: string; lifts: PlannedLift[] }

/**
 * Starting weights for the next run of the 6 weeks. Week 1 comes back to the same rep
 * ranges, so each lift starts from the best set of the round that just ended (estimated
 * max, counting reps left in the tank), aimed at the middle of the range. It never
 * starts lighter than week 1 of the last round. Deload sessions don't count.
 */
export function planNextRound(sessions: Session[], round: number, snap: (w: number, ex: Exercise) => number): PlannedWorkout[] {
  const mine = sessions.filter((s) => roundOf(s) === round && !s.deload && s.plan !== 'custom');
  const week1 = mine.filter((s) => s.week === 1);
  return weekOf(1).workouts.map((w) => ({
    index: w.index,
    title: w.title,
    lifts: w.exercises.flatMap((ex): PlannedLift[] => {
      const sets = mine.flatMap((s) => s.sets).filter((x) => isExercise(x, ex.id) && x.weight > 0 && x.reps > 0);
      if (!sets.length) return [];
      const best = Math.max(...sets.map(capacity));
      const mid = (ex.reps[0] + ex.reps[1]) / 2;
      const w1 = week1.flatMap((s) => s.sets).filter((x) => isExercise(x, ex.id) && x.weight > 0).map((x) => x.weight);
      const was = w1.length ? Math.max(...w1) : null;
      const next = Math.max(snap(best / (1 + mid / 30), ex), was ?? 0);
      return [{ id: ex.id, name: ex.name, reps: ex.reps, was, next }];
    }),
  })).filter((w) => w.lifts.length);
}
