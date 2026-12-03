import type { BodyEntry, Session } from './db';

const DAY = 864e5;
const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export { dayKey, dayStart };

/**
 * Smoothed weight trend: each day the trend moves 10% of the way toward the scale
 * reading, so water and food swings don't hide the real direction.
 */
export function weightTrend(entries: BodyEntry[]) {
  const pts = entries.filter((e) => e.weight).sort((a, b) => a.at - b.at);
  const out: { at: number; weight: number; trend: number }[] = [];
  for (const e of pts) {
    const prev = out[out.length - 1];
    if (!prev) { out.push({ at: e.at, weight: e.weight!, trend: e.weight! }); continue; }
    const days = Math.max(1, Math.round((dayStart(e.at) - dayStart(prev.at)) / DAY));
    const a = 1 - Math.pow(0.9, days);
    out.push({ at: e.at, weight: e.weight!, trend: prev.trend + a * (e.weight! - prev.trend) });
  }
  return out;
}

export const REP_BUCKETS: [number, number][] = [[1, 5], [6, 8], [9, 11], [12, 15], [16, 20], [21, 99]];
export const bucketLabel = ([lo, hi]: [number, number]) => (hi >= 99 ? `${lo}+` : `${lo}–${hi}`);

/** Heaviest set in each rep range for one exercise (ties go to more reps). */
export function recordsByRange(sessions: Session[], exerciseId: string) {
  const sets = sessions.flatMap((s) => s.sets.filter((x) => x.exerciseId === exerciseId && x.weight > 0 && x.reps > 0));
  return REP_BUCKETS.map((range) => {
    const inRange = sets.filter((x) => x.reps >= range[0] && x.reps <= range[1]);
    const best = inRange.reduce<(typeof inRange)[number] | null>(
      (a, b) => (!a || b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a), null);
    return { range, best };
  });
}

/**
 * Streaks count workouts. With no fixed rest day, one rest day between workouts
 * keeps the streak alive; two or more in a row break it.
 */
export function streaks(sessions: Session[], now = Date.now()) {
  const days = [...new Set(sessions.filter((s) => s.finishedAt && !s.skipped).map((s) => dayStart(s.startedAt)))].sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && (days[i] - days[i - 1]) / DAY <= 2 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const last = days[days.length - 1];
  const current = last !== undefined && (dayStart(now) - last) / DAY <= 2 ? run : 0;
  return { current, longest, trainingDays: days.length };
}

export function averages(sessions: Session[]) {
  const real = sessions.filter((s) => s.finishedAt && !s.skipped && s.sets.length);
  const mins = real.map((s) => (s.finishedAt! - s.startedAt) / 60000).filter((m) => m > 5 && m < 240);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  return {
    minutes: Math.round(avg(mins)),
    cardioMin: Math.round(avg(real.map((s) => s.cardioSeconds / 60))),
    sets: Math.round(avg(real.map((s) => s.sets.length))),
  };
}
