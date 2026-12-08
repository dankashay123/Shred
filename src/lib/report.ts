// End-of-round report card: what changed over a 6-week run (or a stretch of your own program).
import { TOTAL_WORKOUTS } from '../data/program';
import { roundOf, type BodyEntry, type Photo, type Session, type SetLog } from './db';
import { capacity, isExercise, sessionStats } from './logic';
import { slug } from '../data/program';
import { streaks, weightTrend } from './stats';

const DAY = 864e5;

export interface Gain { id: string; name: string; from: SetLog; to: SetLog; pct: number }

export interface Report {
  round: number;
  custom: boolean;
  start: number;
  end: number;
  days: number;
  trained: number;
  skipped: number;
  planned: number | null; // 36 for the 6 weeks
  consistency: number | null; // % of planned workouts actually trained
  longestStreak: number;
  sets: number;
  volume: number;
  trainMin: number;
  weight: { from: number; to: number } | null; // smoothed trend
  waist: { from: number; to: number } | null;
  photos: { before: Photo; after: Photo } | null;
  gains: Gain[]; // biggest first
  improved: number; // exercises that got stronger
  compared: number; // exercises with a before and after
}

/** Best set by estimated strength, from sets in a 15-rep-or-less range (where the estimate holds up). */
const bestOf = (sets: SetLog[]) =>
  sets.filter((x) => x.weight > 0 && x.reps > 0 && x.reps <= 15)
    .reduce<SetLog | null>((a, b) => (!a || capacity(b) > capacity(a) ? b : a), null);

export function roundsWithData(sessions: Session[]) {
  return [...new Set(sessions.filter((s) => s.finishedAt).map(roundOf))].sort((a, b) => b - a);
}

export function buildReport(round: number, sessions: Session[], body: BodyEntry[], photos: Photo[]): Report | null {
  const rs = sessions.filter((s) => s.finishedAt && roundOf(s) === round).sort((a, b) => a.startedAt - b.startedAt);
  if (!rs.length) return null;
  const real = rs.filter((s) => !s.skipped);
  const custom = rs.some((s) => s.plan === 'custom');
  const start = rs[0].startedAt;
  const end = Math.max(...rs.map((s) => s.finishedAt!));
  const planned = custom ? null : TOTAL_WORKOUTS;
  const uniqueTrained = new Set(real.map((s) => `${s.week}-${s.workout}`)).size;

  const totals = real.reduce(
    (t, s) => {
      const st = sessionStats(s);
      return { sets: t.sets + st.sets, volume: t.volume + st.volume, min: t.min + st.minutes };
    },
    { sets: 0, volume: 0, min: 0 },
  );

  // Body: trend at the start vs the end, with a few days of slack around the round.
  const trend = weightTrend(body);
  const w0 = [...trend].reverse().find((p) => p.at <= start + DAY && p.at >= start - 14 * DAY)
    ?? trend.find((p) => p.at > start && p.at <= start + 7 * DAY);
  const w1 = [...trend].reverse().find((p) => p.at <= end + 2 * DAY && p.at > start);
  const weight = w0 && w1 && w1.at > w0.at ? { from: w0.trend, to: w1.trend } : null;
  const waists = body.filter((b) => b.waist && b.at >= start - 10 * DAY && b.at <= end + 2 * DAY).sort((a, b) => a.at - b.at);
  const waist = waists.length >= 2 ? { from: waists[0].waist!, to: waists[waists.length - 1].waist! } : null;

  const inRange = photos.filter((p) => p.at >= start - 14 * DAY && p.at <= end + 3 * DAY).sort((a, b) => a.at - b.at);
  const ph = inRange.length >= 2 && inRange[inRange.length - 1].at - inRange[0].at > 3 * DAY
    ? { before: inRange[0], after: inRange[inRange.length - 1] }
    : null;

  // Strength: best set in the first vs the last session that has a usable set.
  const ids = [...new Set(real.flatMap((s) => s.sets.map((x) => slug(x.name))))];
  const gains: Gain[] = [];
  for (const id of ids) {
    const per = real.map((s) => bestOf(s.sets.filter((x) => isExercise(x, id)))).filter((x): x is SetLog => !!x);
    if (per.length < 2) continue;
    const from = per[0];
    const to = per[per.length - 1];
    const pct = ((capacity(to) - capacity(from)) / capacity(from)) * 100;
    gains.push({ id, name: to.name, from, to, pct });
  }
  gains.sort((a, b) => b.pct - a.pct);

  return {
    round, custom, start, end,
    days: Math.max(1, Math.round((end - start) / DAY) + 1),
    trained: real.length,
    skipped: rs.length - real.length,
    planned,
    consistency: planned ? Math.round((uniqueTrained / planned) * 100) : null,
    longestStreak: streaks(real).longest,
    sets: totals.sets,
    volume: totals.volume,
    trainMin: totals.min,
    weight, waist, photos: ph,
    gains,
    improved: gains.filter((g) => g.pct > 0.5).length,
    compared: gains.length,
  };
}

const MAIN = [/^bench press/i, /^squat|back squat/i, /deadlift/i, /shoulder press|overhead press/i, /row/i, /pull-?up|pulldown/i, /dip/i];
/**
 * The lifts for the before → after strength card: the big compounds first (in that
 * order), then your biggest other gains, up to `n`.
 */
export function mainGains(gains: Gain[], n = 5): Gain[] {
  const out: Gain[] = [];
  for (const re of MAIN) { const g = gains.find((x) => re.test(x.name) && !out.includes(x)); if (g) out.push(g); if (out.length >= n) return out; }
  for (const g of gains) { if (out.length >= n) break; if (!out.includes(g)) out.push(g); }
  return out;
}
