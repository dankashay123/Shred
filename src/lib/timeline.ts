import type { Session } from './db';
import { workoutFor } from './plan';
import { rushed } from './weekcheck';

export interface TlSet { kind: 'set'; start: number; end: number; ex: number; name: string; label: string; rushed: boolean; guessed: boolean }
export interface TlRest { kind: 'rest'; start: number; end: number; flag: 'long' | 'short' | null }
export interface Timeline {
  t0: number; t1: number;
  items: (TlSet | TlRest)[];
  /** Exercises in the order you did them, with their time span. */
  blocks: { name: string; start: number; end: number; ex: number }[];
  liftSec: number; restSec: number; avgRest: number; medianRest: number;
  long: number; short: number; rushedSets: number;
}

/**
 * Lay a finished workout out in time: each set (from its timed length, or a few seconds a rep
 * when it wasn't timed) and the rests between them. Rests are judged against this session's
 * own typical rest: much longer reads as "ran long", much shorter as "rushed".
 * Rests over 15 minutes are treated as a break and left out.
 */
export function timelineOf(s: Session): Timeline | null {
  const sets = s.sets.filter((x) => x.at > 0).slice().sort((a, b) => a.at - b.at);
  if (sets.length < 2) return null;
  const exercises = workoutFor(s).exercises;
  const order: string[] = [];
  const items: (TlSet | TlRest)[] = [];
  const blocks: Timeline['blocks'] = [];
  let prevEnd: number | null = null;
  for (const x of sets) {
    const name = x.name;
    if (!order.includes(name)) order.push(name);
    const ex = order.indexOf(name);
    const guessed = x.dur == null;
    const dur = (x.dur ?? Math.min(60, Math.max(20, x.reps * 3))) * 1000;
    const start = Math.max(prevEnd ?? -Infinity, x.at - dur);
    if (prevEnd != null && start - prevEnd > 1000 && start - prevEnd < 15 * 60e3) items.push({ kind: 'rest', start: prevEnd, end: start, flag: null });
    const range = exercises.find((e) => e.id === x.exerciseId)?.reps ?? [8, 12];
    items.push({ kind: 'set', start, end: x.at, ex, name, label: `${x.weight || 'BW'}×${x.reps}`, rushed: rushed(range, x.reps, x.dur), guessed });
    const b = blocks[blocks.length - 1];
    if (b && b.name === name) b.end = x.at; else blocks.push({ name, start, end: x.at, ex });
    prevEnd = x.at;
  }
  const rests = items.filter((i): i is TlRest => i.kind === 'rest');
  const secs = rests.map((r) => (r.end - r.start) / 1000).sort((a, b) => a - b);
  const median = secs.length ? secs[Math.floor(secs.length / 2)] : 0;
  for (const r of rests) {
    const d = (r.end - r.start) / 1000;
    r.flag = secs.length >= 3 && d > median * 1.6 && d > median + 45 ? 'long' : secs.length >= 3 && d < median * 0.55 ? 'short' : null;
  }
  const setItems = items.filter((i): i is TlSet => i.kind === 'set');
  const restSec = secs.reduce((a, b) => a + b, 0);
  return {
    t0: items[0].start, t1: items[items.length - 1].end, items, blocks,
    liftSec: setItems.reduce((a, i) => a + (i.end - i.start) / 1000, 0),
    restSec, avgRest: secs.length ? restSec / secs.length : 0, medianRest: median,
    long: rests.filter((r) => r.flag === 'long').length,
    short: rests.filter((r) => r.flag === 'short').length,
    rushedSets: setItems.filter((i) => i.rushed).length,
  };
}
