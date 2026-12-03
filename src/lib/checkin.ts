// Weekly check-in: how fast the weight trend moved, and whether to nudge calories.
import type { BodyEntry } from './db';
import { weightTrend } from './stats';

const DAY = 864e5;

export type Goal = 'cut' | 'maintain';

export interface CheckIn {
  at: number;
  weight: number | null; // trend, lb
  change: number | null; // lb vs about a week ago (negative = lost)
  rate: number | null; // % of body weight lost per week (positive = losing)
  waist: number | null;
  waistChange: number | null;
  verdict: Verdict['kind'];
  adjust: number; // kcal change you accepted (0 = kept targets)
}

export interface Verdict {
  kind: 'nodata' | 'hold' | 'water' | 'slow' | 'gaining' | 'fast' | 'recomp';
  suggest: number; // kcal per day to change by (0 = keep)
  title: string;
  detail: string;
}

/** Healthy loss for a 6-week cut: 0.5–1.25% of body weight a week (about 1–2.4 lb at 190). */
export const BAND = { cut: [0.5, 1.25], maintain: [-0.25, 0.25] } as const;
export const ADJUST_LIMIT = 600;

export interface Week {
  now: { at: number; trend: number } | null;
  before: { at: number; trend: number } | null;
  days: number;
  change: number | null;
  rate: number | null;
  waist: number | null;
  waistChange: number | null;
  weighIns: number; // in the last 7 days
}

/** Compare today's trend with the trend about a week ago (5–10 days back). */
export function weekOfBody(body: BodyEntry[], now = Date.now()): Week {
  const trend = weightTrend(body);
  const last = trend[trend.length - 1] ?? null;
  const before = last ? [...trend].reverse().find((p) => p.at <= last.at - 5 * DAY && p.at >= last.at - 10 * DAY) ?? null : null;
  const days = last && before ? (last.at - before.at) / DAY : 0;
  const change = last && before ? last.trend - before.trend : null;
  const rate = change != null && before ? (-change / before.trend) * (7 / days) * 100 : null;
  const waists = body.filter((b) => b.waist != null).sort((a, b) => a.at - b.at);
  const w1 = waists[waists.length - 1];
  const w0 = w1 ? [...waists].reverse().find((b) => b.at <= w1.at - 5 * DAY && b.at >= w1.at - 21 * DAY) : undefined;
  return {
    now: last && { at: last.at, trend: last.trend },
    before: before && { at: before.at, trend: before.trend },
    days,
    change: change != null ? (change * 7) / days : null,
    rate,
    waist: w1?.waist ?? null,
    waistChange: w1 && w0 ? w1.waist! - w0.waist! : null,
    weighIns: body.filter((b) => b.weight != null && b.at > now - 7 * DAY).length,
  };
}

const lb = (n: number) => `${Math.abs(n).toFixed(1)} lb`;

export function verdictFor(wk: Week, goal: Goal, firstCheckIn: boolean, adjusted: number): Verdict {
  if (wk.rate == null || wk.change == null) {
    return {
      kind: 'nodata', suggest: 0, title: 'Not enough weigh-ins yet',
      detail: 'Weigh in at least 3 mornings this week (the first one a week before today) and the check-in can read your trend. Targets stay as they are.',
    };
  }
  const [lo, hi] = BAND[goal];
  const r = wk.rate;
  const per = Math.abs(wk.change) < 0.05 ? 'Flat this week' : `${wk.change < 0 ? 'Down' : 'Up'} ${lb(wk.change)} a week (${Math.abs(r).toFixed(1)}% of your weight)`;
  const room = (n: number) => Math.max(-ADJUST_LIMIT, Math.min(ADJUST_LIMIT, adjusted + n)) - adjusted;
  const waistDown = wk.waistChange != null && wk.waistChange <= -0.25;

  if (goal === 'cut') {
    if (r > hi && firstCheckIn) return { kind: 'water', suggest: 0, title: 'Fast start, mostly water', detail: `${per}. The first week's drop is mostly water and stored carbs. Keep targets as they are and see next week.` };
    if (r > hi) return { kind: 'fast', suggest: room(150), title: 'Losing faster than needed', detail: `${per}. Past about 1.25% a week you start losing muscle too. Eating 150 kcal more a day protects it.` };
    if (r >= lo) return { kind: 'hold', suggest: 0, title: 'Right on pace', detail: `${per}. That's the sweet spot for a 6-week cut. Keep everything the same.` };
    if (waistDown) return { kind: 'recomp', suggest: 0, title: 'Scale is slow, waist is down', detail: `${per}, but your waist is down ${Math.abs(wk.waistChange!).toFixed(2)} in. You're losing fat and holding water or gaining muscle. Keep targets.` };
    if (r < 0) return { kind: 'gaining', suggest: room(-250), title: 'Trend went up', detail: `${per}. Check the log for extras first. Otherwise, 250 kcal a day less gets things moving.` };
    return { kind: 'slow', suggest: room(-150), title: 'Slower than planned', detail: `${per}. A small cut of 150 kcal a day (taken from carbs and fat, never protein) should get you to 0.5–1.25% a week.` };
  }
  if (r > hi) return { kind: 'fast', suggest: room(150), title: 'Still losing', detail: `${per}. To hold your weight, eat 150 kcal more a day.` };
  if (r < lo) return { kind: 'gaining', suggest: room(-150), title: 'Creeping up', detail: `${per}. To hold your weight, eat 150 kcal less a day.` };
  return { kind: 'hold', suggest: 0, title: 'Holding steady', detail: `${per}. Right where maintenance should be.` };
}

/** Apply a kcal adjustment to targets: half from carbs, half from fat, protein untouched. */
export function adjustTargets<T extends { p: number; c: number; f: number; kcal: number }>(t: T, kcal: number): T {
  if (!kcal) return t;
  const c = Math.max(30, Math.round(t.c + kcal / 2 / 4));
  const f = Math.max(30, Math.round(t.f + kcal / 2 / 9));
  return { ...t, c, f, kcal: t.p * 4 + c * 4 + f * 9 };
}

export const isDue = (list: CheckIn[], body: BodyEntry[], now = Date.now()) => {
  const last = list[list.length - 1];
  if (last) return now - last.at >= 6.5 * DAY;
  // First one: once you've been weighing in for about a week.
  const first = body.filter((b) => b.weight != null).sort((a, b) => a.at - b.at)[0];
  return !!first && now - first.at >= 6 * DAY;
};
