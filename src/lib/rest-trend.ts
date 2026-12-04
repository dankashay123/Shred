// How long you actually rest per lift, and whether longer rests keep more reps on the next set.
import type { Session, SetLog } from './db';
import { isExercise } from './logic';

/** Seconds of rest before this set: from the last set of the same lift to when this set started. */
export function restBefore(prev: SetLog | undefined, cur: Pick<SetLog, 'exerciseId' | 'at'>, setStartedAt?: number): number | undefined {
  if (!prev || prev.exerciseId !== cur.exerciseId) return undefined;
  const s = Math.round(((setStartedAt ?? cur.at) - prev.at) / 1000);
  return s >= 10 && s <= 900 ? s : undefined;
}

export interface RestTrend {
  avg: number; // seconds
  sets: number; // sets with a rest recorded
  split: number; // median rest, the line between short and long
  longLoss: number | null; // reps lost vs the set before, after a long rest
  shortLoss: number | null;
}

/** Rest stats for one lift. Rep loss compares back-to-back sets at the same weight. */
export function restTrend(sessions: Session[], key: string): RestTrend | null {
  const pairs: { rest: number; loss: number | null }[] = [];
  for (const s of sessions) {
    const sets = s.sets.filter((x) => isExercise(x, key));
    sets.forEach((x, i) => {
      if (x.rest == null) return;
      const p = sets[i - 1];
      pairs.push({ rest: x.rest, loss: p && p.weight === x.weight && !p.stages?.length && !x.stages?.length ? p.reps - x.reps : null });
    });
  }
  if (pairs.length < 3) return null;
  const sorted = pairs.map((p) => p.rest).sort((a, b) => a - b);
  const split = sorted[Math.floor(sorted.length / 2)];
  const avgOf = (l: number[]) => (l.length >= 3 ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10 : null);
  const withLoss = pairs.filter((p) => p.loss != null);
  return {
    avg: Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length),
    sets: pairs.length,
    split,
    longLoss: avgOf(withLoss.filter((p) => p.rest >= split).map((p) => p.loss!)),
    shortLoss: avgOf(withLoss.filter((p) => p.rest < split).map((p) => p.loss!)),
  };
}

/** Countdown in the page title while resting (seen in Safari tabs and the app switcher label). */
export function restTitle(left: number | null) {
  if (typeof document === 'undefined') return;
  if (left == null) { document.title = 'Shred'; return; }
  const s = Math.max(0, Math.ceil(left));
  document.title = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} rest · Shred`;
}
