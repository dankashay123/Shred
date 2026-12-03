import { describe, expect, it } from 'vitest';
import { PROGRAM, CARDIO_OPTIONS, getWorkout } from '../data/program';
import { dropWeight, e1rm, position, suggestWeight } from './logic';
import type { Session } from './db';

const mk = (over: Partial<Session>): Session => ({
  id: 1, week: 1, workout: 1, startedAt: 1, finishedAt: 2, sets: [], swaps: {}, cursor: 0,
  timer: null, drop: null, cardioSeconds: 0, cardioDone: [], ...over,
});

describe('program data', () => {
  it('has 6 weeks × 6 workouts, phases split at week 4', () => {
    expect(PROGRAM).toHaveLength(6);
    PROGRAM.forEach((w) => expect(w.workouts).toHaveLength(6));
    expect(PROGRAM.map((w) => w.phase)).toEqual([1, 1, 1, 2, 2, 2]);
    expect(PROGRAM.map((w) => w.dropset)).toEqual([false, false, false, true, true, true]);
  });
  it('has 28 cardio options', () => expect(CARDIO_OPTIONS).toHaveLength(28));
  it('rotates compound rep ranges 9-11 → 6-8 → 2-5', () => {
    expect([1, 2, 3].map((w) => getWorkout(w, 1).exercises[0].reps)).toEqual([[9, 11], [6, 8], [2, 5]]);
    expect([4, 5, 6].map((w) => getWorkout(w, 3).exercises[0].reps)).toEqual([[9, 11], [6, 8], [2, 5]]);
  });
  it('rotates isolation rep ranges 12-15 → 16-20 → 21-30', () => {
    expect([1, 2, 3].map((w) => getWorkout(w, 4).exercises[0].reps)).toEqual([[12, 15], [16, 20], [21, 30]]);
  });
  it('keeps the per-exercise exceptions from the PDF', () => {
    const w3 = getWorkout(3, 2).exercises;
    expect(w3.find((e) => e.name === 'Walking Lunge')!.reps).toEqual([4, 5]);
    expect(w3.find((e) => e.name === 'Standing Calf Raise')!.reps).toEqual([5, 6]);
    expect(getWorkout(2, 1).exercises.find((e) => e.name === 'Cable Crunch')!.reps).toEqual([7, 8]);
    expect(getWorkout(6, 1).exercises.find((e) => e.name === 'Hanging Leg Raise')!.reps).toEqual([4, 5]);
    expect(getWorkout(5, 3).exercises.every((e) => e.reps[0] === 6)).toBe(true);
  });
  it('has unique exercise ids within each workout', () => {
    PROGRAM.flatMap((w) => w.workouts).forEach((wo) => {
      expect(new Set(wo.exercises.map((e) => e.id)).size).toBe(wo.exercises.length);
    });
  });
});

describe('logic', () => {
  it('e1rm uses Epley', () => {
    expect(e1rm(200, 10)).toBeCloseTo(266.67, 1);
    expect(e1rm(300, 1)).toBe(300);
  });
  it('suggests a heavier weight when reps drop', () => {
    const hist = [mk({ sets: [{ exerciseId: 'bench-press', name: 'Bench Press', set: 1, weight: 185, reps: 10, at: 1 }] })];
    const s = suggestWeight(hist, 'bench-press', [6, 8]);
    expect(s!.weight).toBe(200); // 185×10 → e1RM 246.7 → for 7 reps ≈ 200
  });
  it('dropWeight takes 25% off rounded to 5', () => expect(dropWeight(200)).toBe(150));
  it('position walks through workouts in order and ignores unfinished sessions', () => {
    expect(position([])).toMatchObject({ week: 1, workout: 1 });
    const done = [1, 2, 3, 4, 5, 6].map((i) => mk({ id: i, workout: i }));
    expect(position(done)).toMatchObject({ week: 2, workout: 1, doneCount: 6 });
    expect(position([mk({ finishedAt: undefined })])).toMatchObject({ week: 1, workout: 1 });
  });
});

describe('suggestWeight history', () => {
  it('skips sessions where the exercise was only done at bodyweight', () => {
    const hist = [
      mk({ id: 2, startedAt: 20, sets: [{ exerciseId: 'dips', name: 'Dips', set: 1, weight: 0, reps: 10, at: 1 }] }),
      mk({ id: 1, startedAt: 10, sets: [{ exerciseId: 'dips', name: 'Dips', set: 1, weight: 45, reps: 10, at: 1 }] }),
    ];
    expect(suggestWeight(hist, 'dips', [9, 11])!.weight).toBe(45);
  });
});

describe('rounds', () => {
  it('position only counts workouts from the current round', () => {
    const r1 = [1, 2, 3, 4, 5, 6].flatMap((w) => [1, 2, 3, 4, 5, 6].map((i) => mk({ id: w * 10 + i, week: w, workout: i })));
    expect(position(r1, 1).finished).toBe(true);
    expect(position(r1, 2)).toMatchObject({ week: 1, workout: 1, doneCount: 0, finished: false });
    expect(position([...r1, mk({ id: 999, round: 2 })], 2)).toMatchObject({ week: 1, workout: 2 });
  });
});

import { plateMath, warmups, isBarbell } from './plates';
import { GUIDES, CARDIO_GUIDES } from '../data/guides';
import { mealPlan, targets, nutriPhase } from '../data/nutrition';

describe('plates', () => {
  it('breaks a weight into plates per side', () => {
    expect(plateMath(225)).toMatchObject({ perSide: [45, 45], exact: true });
    expect(plateMath(185).perSide).toEqual([45, 25]);
    expect(plateMath(140).perSide).toEqual([45, 2.5]);
    expect(plateMath(165).perSide).toEqual([45, 10, 5]);
    expect(plateMath(45)).toMatchObject({ perSide: [], exact: true });
    expect(plateMath(137)).toMatchObject({ loaded: 135, exact: false });
  });
  it('builds an increasing warm-up ramp below the working weight', () => {
    const w = warmups(275, 5, true);
    expect(w[0]).toEqual({ weight: 45, reps: 10 });
    w.forEach((s, i) => { expect(s.weight).toBeLessThan(275); if (i) expect(s.weight).toBeGreaterThan(w[i - 1].weight); });
    expect(warmups(0, 5, true)).toEqual([]);
  });
  it('flags barbell lifts', () => { expect(isBarbell('squat')).toBe(true); expect(isBarbell('dips')).toBe(false); });
});

describe('guides', () => {
  it('cover every exercise and cardio move', () => {
    const missing = PROGRAM.flatMap((w) => w.workouts.flatMap((wo) => wo.exercises.map((e) => e.id))).filter((id) => !GUIDES[id]);
    expect([...new Set(missing)]).toEqual([]);
    expect(CARDIO_OPTIONS.filter((c) => !CARDIO_GUIDES[c])).toEqual([]);
  });
});

describe('nutrition', () => {
  it('maps weeks to nutrition phases', () => expect([1, 2, 3, 4, 5, 6].map(nutriPhase)).toEqual([1, 2, 2, 3, 3, 3]));
  it('computes targets from bodyweight', () => {
    expect(targets(200, 1, 'workout')).toMatchObject({ p: 300, c: 300, f: 100, kcal: 3300 });
    expect(targets(200, 3, 'workout')).toMatchObject({ c: 100 });
    expect(targets(200, 3, 'rest')).toMatchObject({ c: 400, cMin: true });
  });
  it('drops workout meals on phase I-II rest days only', () => {
    expect(mealPlan(1, 'rest').some((m) => m.key === 'post')).toBe(false);
    expect(mealPlan(1, 'workout').some((m) => m.key === 'post')).toBe(true);
    expect(mealPlan(3, 'rest').some((m) => m.title === 'Lunch')).toBe(true);
  });
});

import { weightTrend, recordsByRange, streaks } from './stats';

describe('stats', () => {
  const D = 864e5;
  const t0 = new Date(2026, 11, 1, 9).getTime();
  it('smooths weight toward new readings', () => {
    const t = weightTrend([{ at: t0, weight: 200 }, { at: t0 + D, weight: 190 }]);
    expect(t[1].trend).toBeCloseTo(199, 5);
    const gap = weightTrend([{ at: t0, weight: 200 }, { at: t0 + 3 * D, weight: 190 }]);
    expect(gap[1].trend).toBeLessThan(199);
  });
  it('finds the heaviest set per rep range', () => {
    const s = mk({ sets: [
      { exerciseId: 'squat', name: 'Squat', set: 1, weight: 315, reps: 3, at: 1 },
      { exerciseId: 'squat', name: 'Squat', set: 2, weight: 275, reps: 7, at: 1 },
      { exerciseId: 'squat', name: 'Squat', set: 3, weight: 275, reps: 8, at: 1 },
    ] });
    const r = recordsByRange([s], 'squat');
    expect(r[0].best).toMatchObject({ weight: 315, reps: 3 });
    expect(r[1].best).toMatchObject({ weight: 275, reps: 8 });
    expect(r[2].best).toBeNull();
  });
  it('lets one rest day keep a streak alive', () => {
    const at = (d: number) => mk({ id: d, startedAt: t0 + d * D, finishedAt: t0 + d * D + 1 });
    const s = [at(0), at(1), at(3), at(4), at(8), at(9)];
    expect(streaks(s, t0 + 9 * D)).toMatchObject({ current: 2, longest: 4 });
    expect(streaks(s, t0 + 13 * D).current).toBe(0);
  });
});
