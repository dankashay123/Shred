import type { Session } from './db';
import { e1rm, isExercise, suggestWeight } from './logic';
import { weekOf, workoutFor } from './plan';

export interface DueLift { id: string; name: string; why: string; start: number | null; reps: [number, number] }
export interface WeekPreview {
  week: number;
  ranges: { focus: string; reps: [number, number] }[];
  dropsets: boolean;
  due: DueLift[];
  ready: number; // lifts with a starting weight ready
}

/**
 * What's coming this week: rep ranges by kind of day, and which lifts earned more weight
 * last time you did them (beat the top of the range, or 2+ sets with 3+ reps left).
 */
export function weekPreview(history: Session[], week: number): WeekPreview {
  const w = weekOf(week);
  const ranges: WeekPreview['ranges'] = [];
  for (const wo of w.workouts) if (wo.exercises[0] && !ranges.some((r) => r.focus === wo.focus)) ranges.push({ focus: wo.focus, reps: wo.exercises[0].reps });
  const done = history.filter((s) => s.finishedAt && !s.deload && !s.skipped).sort((a, b) => b.startedAt - a.startedAt);
  const due: DueLift[] = [];
  let ready = 0;
  const seen = new Set<string>();
  for (const wo of w.workouts) for (const ex of wo.exercises) {
    if (seen.has(ex.id)) continue;
    seen.add(ex.id);
    const last = done.find((s) => s.sets.some((x) => isExercise(x, ex.id) && x.weight > 0));
    if (!last) continue;
    const start = suggestWeight(done, ex.id, ex.reps)?.weight ?? null;
    if (start) ready++;
    const sets = last.sets.filter((x) => isExercise(x, ex.id) && x.weight > 0);
    const range = workoutFor(last).exercises.find((e) => e.id === ex.id)?.reps;
    const top = sets.reduce((a, b) => (e1rm(b.weight, b.reps) > e1rm(a.weight, a.reps) ? b : a));
    const easy = sets.filter((x) => (x.rir ?? 0) >= 3).length >= 2;
    if (range && top.reps > range[1]) due.push({ id: ex.id, name: ex.name, why: `${top.weight}×${top.reps} beat the ${range[0]}–${range[1]} range`, start, reps: ex.reps });
    else if (easy) due.push({ id: ex.id, name: ex.name, why: `${top.weight}×${top.reps} with reps to spare`, start, reps: ex.reps });
  }
  return { week, ranges, dropsets: !!w.dropset, due, ready };
}
