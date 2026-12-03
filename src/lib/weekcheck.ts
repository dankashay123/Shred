// Weekly sets per muscle (Monday–Sunday) and which of the week's remaining workouts would fix a low one.
import type { Session } from './db';
import { musclesFor, volume, GROUPS, type Group } from './muscles';
import { slug, type Workout } from '../data/program';
import { weekStart } from './abs';

export const LOW = 10; // weekly hard sets that start to build muscle

/** Sets a workout would add per muscle if done in full (main muscle 1, helpers ½). */
export function workoutVolume(w: Workout): Record<Group, number> {
  const v = Object.fromEntries(GROUPS.map((g) => [g, 0])) as Record<Group, number>;
  for (const e of w.exercises) {
    const t = musclesFor(slug(e.name), e.name);
    t.primary.forEach((g) => (v[g] += e.sets));
    t.secondary.forEach((g) => (v[g] += e.sets / 2));
  }
  return v;
}

export interface LowGroup { group: Group; sets: number; fix: Workout | null }

/**
 * Muscles under 10 sets so far this week. Only groups the plan or abs extra credit train.
 * `fix` is the remaining workout that adds the most sets for that muscle.
 */
export function weekCheck(sessions: Session[], remaining: Workout[], trained: Group[], now = Date.now()) {
  const ws = weekStart(now);
  const wk = sessions.filter((s) => s.startedAt >= ws && s.finishedAt && !s.skipped);
  const v = volume(wk);
  const workouts = wk.filter((s) => s.week !== 0).length; // week 0 = ab sessions fed in for the muscle count
  const dow = (new Date(now).getDay() + 6) % 7; // 0 = Monday
  const low: LowGroup[] = trained.filter((g) => v[g] < LOW).map((g) => {
    const fix = remaining.map((w) => ({ w, n: workoutVolume(w)[g] })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0]?.w ?? null;
    return { group: g, sets: Math.round(v[g] * 2) / 2, fix };
  });
  return { show: workouts >= 1 && (dow >= 3 || workouts >= 3), low, workouts };
}

/** Seconds a set took: from the end of the last rest (or picking the exercise) to logging it. */
export function setSeconds(startedAt: number | undefined, at: number): number | undefined {
  if (!startedAt) return undefined;
  const s = Math.round((at - startedAt) / 1000);
  return s >= 5 && s <= 600 ? s : undefined;
}
export const fmtDur = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

/** Time-under-tension target for high-rep sets: about 3–4 s a rep. Null below 12 reps. */
export function tutTarget(range: [number, number], reps: number): [number, number] | null {
  if (range[1] < 12 || reps <= 0) return null;
  const r5 = (n: number) => Math.round(n / 5) * 5;
  return [r5(reps * 3), r5(reps * 4)];
}
/** A high-rep set done at under 2 s a rep. */
export const rushed = (range: [number, number], reps: number, dur?: number) => range[1] >= 12 && dur != null && reps > 0 && dur < reps * 2;
