// Week in review: one Monday–Sunday week of training, abs, food and body, vs the week before.
import { type BodyEntry, type DayLog, type Session, type Settings } from './db';
import { prsIn, sessionStats } from './logic';
import { weightTrend } from './stats';
import { workoutResults } from './history';
import { weekStart, type AbSession } from './abs';
import { weekOn } from './csv';
import { mealPlan, nutriPhase, targets } from '../data/nutrition';
import { PLAN_ITEM_MACROS, sumMacros } from '../data/foods';
import { adjustTargets, type CheckIn } from './checkin';
import { AB_PER_WEEK } from '../data/abs';

const DAY = 864e5;
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export interface WeekReview {
  start: number;
  end: number; // exclusive
  workouts: number;
  prevWorkouts: number;
  sets: number;
  volume: number;
  volumeChange: number | null; // % vs the week before
  minutes: number;
  abs: number;
  absGoal: number;
  prs: { name: string; weight: number; reps: number }[];
  topGain: { name: string; change: number } | null;
  wins: { won: number; of: number }; // lifts that beat last time
  weight: { from: number; to: number } | null;
  foodDays: number; // days with anything logged
  proteinDays: number; // days at 90%+ of the protein target
  checkedIn: boolean;
  notes: { at: number; text: string }[];
  deload: boolean;
  empty: boolean;
}

function proteinOn(day: string, log: DayLog, sessions: Session[]) {
  const plan = mealPlan(nutriPhase(weekOn(day, sessions)), log.type ?? 'workout');
  const planMacros = plan.filter((m) => log.eaten.includes(m.key)).flatMap((m) => m.items)
    .flatMap((i) => (!i.supp && PLAN_ITEM_MACROS[i.text] ? [PLAN_ITEM_MACROS[i.text]] : []));
  return sumMacros([...planMacros, ...(log.foods ?? [])]).p;
}

export function weekReview(
  start: number,
  d: { sessions: Session[]; abs: AbSession[]; body: BodyEntry[]; days: Record<string, DayLog>; settings: Settings; checkins: CheckIn[] },
): WeekReview {
  const end = start + 7 * DAY;
  const inWeek = (t: number, from = start, to = end) => t >= from && t < to;
  const done = d.sessions.filter((s) => s.finishedAt && !s.skipped);
  const wk = done.filter((s) => inWeek(s.startedAt));
  const prev = done.filter((s) => inWeek(s.startedAt, start - 7 * DAY, start));
  const tot = (l: Session[]) => l.reduce((t, s) => { const st = sessionStats(s); return { sets: t.sets + st.sets, volume: t.volume + st.volume, min: t.min + st.minutes }; }, { sets: 0, volume: 0, min: 0 });
  const a = tot(wk), b = tot(prev);

  const prs = wk.flatMap((s) => prsIn(s, d.sessions));
  const results = wk.flatMap((s) => workoutResults(s, d.sessions)).filter((r) => r.change != null);
  const top = results.reduce<(typeof results)[number] | null>((x, r) => (!x || r.change! > x.change! ? r : x), null);

  const trend = weightTrend(d.body);
  const at = (t: number) => [...trend].reverse().find((p) => p.at < t);
  const w1 = at(end), w0 = at(start);
  const weight = w1 && w0 && w1.at >= start ? { from: w0.trend, to: w1.trend } : null;

  let foodDays = 0, proteinDays = 0;
  for (let t = start; t < end; t += DAY) {
    const key = dayKey(t + DAY / 2);
    const log = d.days[key];
    if (!log || (!log.eaten.length && !log.foods?.length)) continue;
    foodDays++;
    const bw = d.settings.bodyweight;
    if (!bw) continue;
    const goal = adjustTargets(targets(bw, nutriPhase(weekOn(key, d.sessions)), log.type ?? 'workout'), d.settings.kcalAdjust).p;
    if (proteinOn(key, log, d.sessions) >= goal * 0.9) proteinDays++;
  }

  const abs = d.abs.filter((x) => x.finishedAt && inWeek(x.finishedAt)).length;
  return {
    start, end,
    workouts: wk.length, prevWorkouts: prev.length,
    sets: a.sets, volume: a.volume,
    volumeChange: b.volume > 0 ? ((a.volume - b.volume) / b.volume) * 100 : null,
    minutes: a.min,
    abs, absGoal: AB_PER_WEEK,
    prs,
    topGain: top && top.change! > 0.5 ? { name: top.name, change: top.change! } : null,
    wins: { won: results.filter((r) => r.change! > 0.5).length, of: results.length },
    weight, foodDays, proteinDays,
    checkedIn: d.checkins.some((c) => inWeek(c.at)),
    deload: wk.some((s) => s.deload),
    notes: wk.filter((s) => s.note).map((s) => ({ at: s.startedAt, text: s.note! })),
    empty: !wk.length && !abs && !foodDays && !d.body.some((e) => inWeek(e.at)),
  };
}

/** The week to show: last week on Monday–Tuesday (so Sunday's work counts), this week otherwise. */
export const defaultReviewWeek = (now = Date.now()) => {
  const ws = weekStart(now);
  const dow = (new Date(now).getDay() + 6) % 7; // 0 = Monday
  return dow <= 1 ? ws - 7 * DAY : ws;
};

/** A one-line verdict for the top of the review. */
export function headline(r: WeekReview): string {
  if (r.empty) return 'A quiet week. This one starts fresh.';
  if (r.deload) return 'Deload week. Lighter on purpose, so the next one hits harder.';
  if (r.prs.length >= 3) return `${r.prs.length} new bests. Big week.`;
  if (r.workouts >= 6 && r.abs >= r.absGoal) return 'Every box ticked. Extra credit included.';
  if (r.workouts > r.prevWorkouts) return 'More work than last week. Keep the trend.';
  if (r.workouts && r.workouts === r.prevWorkouts) return 'Steady week. Consistency wins this.';
  if (r.workouts) return 'Lighter week. Next one, back on it.';
  return 'No lifting logged, but you kept something going.';
}
