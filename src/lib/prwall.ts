import type { Session, SetLog } from './db';
import { e1rm } from './logic';
import { REP_BUCKETS, bucketLabel } from './stats';
import { slug } from '../data/program';

export interface PrEvent {
  key: string;
  name: string;
  set: SetLog;
  at: number;
  /**
   * 'max': a new best estimated max on the lift (the headline PR).
   * 'range': the heaviest you've ever gone in this rep range, without a new estimated max.
   * That's how a 16–20 rep week still earns records.
   */
  kind: 'max' | 'range';
  /** The rep range the set falls in. */
  bucket: [number, number];
  /** Estimated max before and after (for 'range', this set's estimate vs the old range best's). */
  from: number;
  to: number;
  /** The best set it beat in its rep range, if there was one. */
  prev?: { weight: number; reps: number };
  /** Which PR this is for the lift, counting both kinds (2 = second time). */
  nth: number;
}

export const bucketOf = (reps: number) => REP_BUCKETS.find(([lo, hi]) => reps >= lo && reps <= hi) ?? REP_BUCKETS[REP_BUCKETS.length - 1];
export const rangeText = (e: Pick<PrEvent, 'bucket'>) => `${bucketLabel(e.bucket)} reps`;
const heavier = (a: Pick<SetLog, 'weight' | 'reps'>, b: Pick<SetLog, 'weight' | 'reps'>) => a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);

/**
 * Every record, oldest last. Per finished session and lift:
 * - a new best estimated max is a 'max' PR;
 * - otherwise, the heaviest set ever in a rep range (ties go to more reps) is a 'range' PR.
 * Your first time on a lift sets the baseline, and so does your first time in a rep range,
 * so a new range never hands out free records. Deload and skipped sessions never count.
 */
export function prEvents(sessions: Session[]): PrEvent[] {
  const bestMax = new Map<string, number>();
  const bestIn = new Map<string, SetLog>(); // `${key}|${lo}`
  const count = new Map<string, number>();
  const out: PrEvent[] = [];
  const done = sessions.filter((s) => s.finishedAt && !s.deload && !s.skipped).sort((a, b) => a.startedAt - b.startedAt);
  for (const s of done) {
    const byLift = new Map<string, SetLog[]>();
    for (const x of s.sets) {
      if (!(x.weight > 0 && x.reps > 0)) continue;
      const k = slug(x.name);
      byLift.set(k, [...(byLift.get(k) ?? []), x]);
    }
    for (const [k, sets] of byLift) {
      const top = sets.reduce((a, b) => (e1rm(b.weight, b.reps) > e1rm(a.weight, a.reps) ? b : a));
      const e = e1rm(top.weight, top.reps);
      const prevMax = bestMax.get(k);
      const seen = prevMax != null;
      const bump = () => { const n = (count.get(k) ?? 0) + 1; count.set(k, n); return n; };
      let maxPr = false;
      if (seen && e > prevMax + 0.01) {
        const b = bucketOf(top.reps);
        const was = bestIn.get(`${k}|${b[0]}`);
        out.push({ key: k, name: top.name, set: top, at: top.at || s.startedAt, kind: 'max', bucket: b, from: prevMax, to: e, prev: was && { weight: was.weight, reps: was.reps }, nth: bump() });
        maxPr = true;
      }
      // Rep-range records, one per range, for ranges you'd already done on this lift.
      const byRange = new Map<number, SetLog>();
      for (const x of sets) { const lo = bucketOf(x.reps)[0]; const c = byRange.get(lo); if (!c || heavier(x, c)) byRange.set(lo, x); }
      for (const [lo, x] of byRange) {
        const id = `${k}|${lo}`;
        const was = bestIn.get(id);
        if (was && heavier(x, was) && !(maxPr && x === top)) {
          out.push({ key: k, name: x.name, set: x, at: x.at || s.startedAt, kind: 'range', bucket: bucketOf(x.reps), from: e1rm(was.weight, was.reps), to: e1rm(x.weight, x.reps), prev: { weight: was.weight, reps: was.reps }, nth: bump() });
        }
        if (!was || heavier(x, was)) bestIn.set(id, x);
      }
      if (!seen || e > prevMax) bestMax.set(k, e);
    }
  }
  return out.reverse();
}

/** Records set in one session (for the workout summary). */
export const prsInSession = (session: Session, all: Session[]) => {
  const ids = new Set(session.sets);
  return prEvents(all.some((s) => s.id === session.id) ? all : [...all, session]).filter((e) => ids.has(e.set));
};

/**
 * The history line on a PR image, up to the PR: estimated max per session for a 'max' PR,
 * or the heaviest weight in that rep range per session for a 'range' record.
 */
export function prHistory(sessions: Session[], e: PrEvent): number[] {
  return sessions
    .filter((s) => s.finishedAt && !s.deload && !s.skipped && s.startedAt <= e.at)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) => {
      const sets = s.sets.filter((x) => slug(x.name) === e.key && x.weight > 0 && x.reps > 0
        && (e.kind === 'max' || bucketOf(x.reps)[0] === e.bucket[0]));
      if (!sets.length) return null;
      return e.kind === 'max' ? Math.max(...sets.map((x) => e1rm(x.weight, x.reps))) : Math.max(...sets.map((x) => x.weight));
    })
    .filter((v): v is number => v != null);
}
