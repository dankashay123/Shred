import type { Session, SetLog } from './db';
import { e1rm } from './logic';
import { slug } from '../data/program';

export interface PrEvent {
  key: string;
  name: string;
  set: SetLog;
  at: number;
  /** Estimated max before and after. */
  from: number;
  to: number;
  /** Which PR this is for the lift (2 = second time you beat it). */
  nth: number;
}

/**
 * Every all-time best, in order: a finished session whose best set (by estimated max)
 * beats everything you'd done on that lift before. Your first time on a lift sets the
 * baseline and isn't a PR. Deload sessions never count. Same rule as the workout summary.
 */
export function prEvents(sessions: Session[]): PrEvent[] {
  const best = new Map<string, number>();
  const count = new Map<string, number>();
  const out: PrEvent[] = [];
  const done = sessions.filter((s) => s.finishedAt && !s.deload && !s.skipped).sort((a, b) => a.startedAt - b.startedAt);
  for (const s of done) {
    const top = new Map<string, SetLog>();
    for (const x of s.sets) {
      if (!(x.weight > 0 && x.reps > 0)) continue;
      const k = slug(x.name);
      const cur = top.get(k);
      if (!cur || e1rm(x.weight, x.reps) > e1rm(cur.weight, cur.reps)) top.set(k, x);
    }
    for (const [k, x] of top) {
      const e = e1rm(x.weight, x.reps);
      const prev = best.get(k);
      if (prev != null && e > prev + 0.01) {
        const nth = (count.get(k) ?? 0) + 1;
        count.set(k, nth);
        out.push({ key: k, name: x.name, set: x, at: x.at || s.startedAt, from: prev, to: e, nth });
      }
      if (prev == null || e > prev) best.set(k, e);
    }
  }
  return out.reverse();
}
