// Monthly strength recap: what a calendar month did for your lifts. Nothing to enter.
import type { Session } from './db';
import { slug } from '../data/program';
import { e1rm } from './logic';
import { sessionStats } from './logic';
import { prEvents } from './prwall';

export interface MonthGain { key: string; name: string; from: number; to: number; pct: number }
export interface MonthRecap {
  start: number;
  end: number; // exclusive
  label: string;
  workouts: number;
  sets: number;
  volume: number;
  prs: number;
  /** Best estimated max in the month vs your best before it, biggest gains first (top 3). */
  top: MonthGain[];
  /** Lifts you did this month that had history to compare against. */
  compared: number;
}

export const monthStart = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
export const shiftMonth = (start: number, by: number) => { const d = new Date(start); return new Date(d.getFullYear(), d.getMonth() + by, 1).getTime(); };

/** Last month for the first week of a month (so it reads as a wrap-up), this month otherwise. */
export function defaultMonth(sessions: Session[], now = Date.now()): number {
  const cur = monthStart(now);
  const prev = shiftMonth(cur, -1);
  const hadLast = sessions.some((s) => s.finishedAt && !s.skipped && s.startedAt >= prev && s.startedAt < cur);
  return new Date(now).getDate() <= 7 && hadLast ? prev : cur;
}

export function monthRecap(sessions: Session[], start: number): MonthRecap {
  const end = shiftMonth(start, 1);
  const done = sessions.filter((s) => s.finishedAt && !s.skipped);
  const inMonth = done.filter((s) => s.startedAt >= start && s.startedAt < end);
  const counted = (l: Session[]) => l.filter((s) => !s.deload);
  const bestBy = (l: Session[]) => {
    const m = new Map<string, { name: string; e: number }>();
    for (const s of counted(l)) for (const x of s.sets) {
      if (!(x.weight > 0 && x.reps > 0)) continue;
      const k = slug(x.name), e = e1rm(x.weight, x.reps), c = m.get(k);
      if (!c || e > c.e) m.set(k, { name: x.name, e });
    }
    return m;
  };
  const before = bestBy(done.filter((s) => s.startedAt < start));
  const now = bestBy(inMonth);
  const gains: MonthGain[] = [];
  for (const [k, v] of now) {
    const b = before.get(k);
    if (!b) continue;
    gains.push({ key: k, name: v.name, from: b.e, to: v.e, pct: ((v.e - b.e) / b.e) * 100 });
  }
  const tot = inMonth.reduce((t, s) => { const st = sessionStats(s); return { sets: t.sets + st.sets, volume: t.volume + st.volume }; }, { sets: 0, volume: 0 });
  return {
    start, end,
    label: new Date(start).toLocaleDateString(undefined, { month: 'long', year: new Date(start).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }),
    workouts: inMonth.length,
    sets: tot.sets, volume: tot.volume,
    prs: prEvents(sessions).filter((e) => e.at >= start && e.at < end).length,
    top: gains.filter((g) => g.pct > 0.5).sort((a, b) => b.pct - a.pct).slice(0, 3),
    compared: gains.length,
  };
}
