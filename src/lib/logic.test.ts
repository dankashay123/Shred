import { describe, expect, it } from 'vitest';
import { PROGRAM, getWorkout } from '../data/program';
import { dropWeight, e1rm, position, suggestWeight } from './logic';
import type { Session } from './db';

const mk = (over: Partial<Session>): Session => ({
  id: 1, week: 1, workout: 1, startedAt: 1, finishedAt: 2, sets: [], swaps: {}, cursor: 0,
  timer: null, drop: null, ...over,
});

describe('program data', () => {
  it('has 6 weeks × 6 workouts, phases split at week 4', () => {
    expect(PROGRAM).toHaveLength(6);
    PROGRAM.forEach((w) => expect(w.workouts).toHaveLength(6));
    expect(PROGRAM.map((w) => w.phase)).toEqual([1, 1, 1, 2, 2, 2]);
    expect(PROGRAM.map((w) => w.dropset)).toEqual([false, false, false, true, true, true]);
  });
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
import { GUIDES } from '../data/guides';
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
  it('cover every exercise', () => {
    const missing = PROGRAM.flatMap((w) => w.workouts.flatMap((wo) => wo.exercises.map((e) => e.id))).filter((id) => !GUIDES[id]);
    expect([...new Set(missing)]).toEqual([]);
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

import { beatTarget, beats, capacity, nextSetAdvice } from './logic';
import { EMPTY_PLAN, setPlanState, withRenamesEverywhere, withSlotEdit, workoutFor, workoutOf } from './plan';

const set = (o: Partial<import('./db').SetLog>) => ({ exerciseId: 'bench-press', name: 'Bench Press', set: 1, weight: 185, reps: 8, at: 1, ...o });

describe('effort-aware suggestions', () => {
  it('counts reps left in the tank', () => {
    expect(capacity(set({ reps: 8, rir: 2 }))).toBeCloseTo(e1rm(185, 10));
    expect(capacity(set({ reps: 8 }))).toBeCloseTo(e1rm(185, 8));
  });
  it('suggests more weight with 2+ reps left, less after early failure, same otherwise', () => {
    expect(nextSetAdvice(set({ reps: 8, rir: 3 }), [6, 8])).toMatchObject({ dir: 'up' });
    expect(nextSetAdvice(set({ reps: 8, rir: 3 }), [6, 8])!.weight).toBeGreaterThan(185);
    expect(nextSetAdvice(set({ reps: 4, rir: 0 }), [6, 8])).toMatchObject({ dir: 'down' });
    expect(nextSetAdvice(set({ reps: 4, rir: 0 }), [6, 8])!.weight).toBeLessThan(185);
    expect(nextSetAdvice(set({ reps: 7, rir: 1 }), [6, 8])).toMatchObject({ dir: 'hold', weight: 185 });
    expect(nextSetAdvice(set({ weight: 0, reps: 20 }), [6, 8])).toBeNull();
  });
  it('rir-aware next-session suggestion is heavier than the failure-only estimate', () => {
    const easy = [mk({ sets: [set({ reps: 10, rir: 3 })] })];
    const hard = [mk({ sets: [set({ reps: 10, rir: 0 })] })];
    expect(suggestWeight(easy, 'bench-press', [6, 8])!.weight).toBeGreaterThan(suggestWeight(hard, 'bench-press', [6, 8])!.weight);
  });
  it('beat-last-time finds the same set in a similar rep range and targets one more rep', () => {
    const hist = [
      mk({ id: 3, startedAt: 30, sets: [set({ set: 1, reps: 3, weight: 225 })] }), // different range, ignored
      mk({ id: 2, startedAt: 20, sets: [set({ set: 1, reps: 7 }), set({ set: 2, reps: 6, weight: 180 })] }),
    ];
    const t = beatTarget(hist, 'bench-press', 2, [6, 8]);
    expect(t).toMatchObject({ weight: 180, reps: 7 });
    expect(t!.last.set).toBe(2);
    // At the top of the range, the target is more weight instead.
    expect(beatTarget([mk({ sets: [set({ reps: 8 })] })], 'bench-press', 1, [6, 8])).toMatchObject({ weight: 190, reps: 6 });
    expect(beats({ weight: 180, reps: 7 }, { weight: 180, reps: 6 })).toBe(true);
    expect(beats({ weight: 180, reps: 6 }, { weight: 180, reps: 6 })).toBe(false);
  });
});

describe('program editor', () => {
  it('slot edits change one workout; renames can apply to every week', () => {
    const base = workoutOf(1, 1).exercises;
    let s = withSlotEdit(EMPTY_PLAN, 1, 1, base.map((e) => (e.id === 'dips' ? { ...e, sets: 2 } : e)));
    setPlanState(s);
    expect(workoutOf(1, 1).exercises.find((e) => e.id === 'dips')!.sets).toBe(2);
    expect(workoutOf(2, 1).exercises.find((e) => e.id === 'dips')!.sets).toBe(4);
    s = withRenamesEverywhere(s, { dips: 'Machine Dip' });
    setPlanState(s);
    for (const w of [1, 2, 3]) {
      const names = workoutOf(w, 1).exercises.map((e) => e.name);
      expect(names).toContain('Machine Dip');
      expect(names).not.toContain('Dips');
    }
    // Sets edit kept after the rename.
    expect(workoutOf(1, 1).exercises.find((e) => e.id === 'machine-dip')!.sets).toBe(2);
    // An unchanged list clears the edit.
    expect(withSlotEdit(EMPTY_PLAN, 1, 1, base).slots).toEqual({});
    setPlanState(EMPTY_PLAN);
    expect(workoutOf(1, 1).exercises.map((e) => e.name)).toContain('Dips');
  });
  it('a custom program cycles endlessly and keeps its own position', () => {
    setPlanState({ slots: {}, custom: { name: 'Mine', dropset: true, workouts: [
      { title: 'Push', exercises: [{ id: 'bench-press', name: 'Bench Press', sets: 3, reps: [8, 10] }] },
      { title: 'Pull', exercises: [{ id: 'deadlift', name: 'Deadlift', sets: 3, reps: [5, 6] }] },
    ] } });
    expect(position([], 2, 'custom')).toMatchObject({ plan: 'custom', week: 1, workout: 1, total: 2, finished: false });
    const done = [mk({ id: 5, round: 2, plan: 'custom', week: 1, workout: 1 }), mk({ id: 6, round: 2, plan: 'custom', week: 1, workout: 2 })];
    expect(position(done, 2, 'custom')).toMatchObject({ week: 2, workout: 1 });
    // Custom sessions don't count toward the 6-week plan and vice versa.
    expect(position(done, 2, 'shred')).toMatchObject({ week: 1, workout: 1, doneCount: 0 });
    expect(workoutFor({ week: 3, workout: 2, plan: 'custom' }).title).toBe('Pull');
    setPlanState(EMPTY_PLAN);
  });
});

import { GROUPS, musclesFor, volume } from './muscles';
import { buildReport } from './report';

describe('muscle volume', () => {
  it('maps every program exercise to at least one muscle group', () => {
    const missing = PROGRAM.flatMap((w) => w.workouts.flatMap((wo) => wo.exercises))
      .filter((e) => musclesFor(e.id, e.name).primary.length === 0).map((e) => e.id);
    expect([...new Set(missing)]).toEqual([]);
  });
  it('maps key lifts sensibly and guesses for custom names', () => {
    expect(musclesFor('bench-press', 'Bench Press')).toEqual({ primary: ['chest'], secondary: ['shoulders', 'triceps'] });
    expect(musclesFor('squat', 'Squat').primary).toEqual(['quads']);
    expect(musclesFor('lat-pulldown', 'Lat Pulldown').secondary).toContain('biceps');
    expect(musclesFor('machine-dip', 'Machine Dip').primary).toEqual(['chest', 'triceps']);
    expect(musclesFor('face-pull', 'Face Pull').primary).toEqual(['shoulders']);
    expect(musclesFor('bulgarian-split-squat', 'Bulgarian Split Squat').primary).toEqual(['quads', 'glutes']);
  });
  it('counts 1 set for the main muscle and half for helpers, skipping skipped workouts', () => {
    const v = volume([
      mk({ sets: [set({}), set({ set: 2 })] }),
      mk({ id: 2, skipped: true, sets: [set({})] }),
    ]);
    expect(v.chest).toBe(2);
    expect(v.triceps).toBe(1);
    expect(GROUPS.length).toBe(12);
  });
});

describe('report card', () => {
  it('summarizes a round: workouts, strength change and weight trend', () => {
    const d = 864e5, t0 = Date.UTC(2026, 0, 5);
    const sessions = [
      mk({ id: 1, round: 1, startedAt: t0, finishedAt: t0 + 3e6, sets: [set({ weight: 185, reps: 10 })] }),
      mk({ id: 2, round: 1, workout: 2, startedAt: t0 + 20 * d, finishedAt: t0 + 20 * d + 3e6, sets: [set({ weight: 205, reps: 10 })] }),
      mk({ id: 3, round: 1, workout: 3, startedAt: t0 + 21 * d, finishedAt: t0 + 21 * d, skipped: true }),
      mk({ id: 4, round: 2, startedAt: t0 + 50 * d, finishedAt: t0 + 50 * d + 1 }),
    ];
    const body = [{ at: t0 - d, weight: 200 }, { at: t0 + 10 * d, weight: 196 }, { at: t0 + 20 * d, weight: 194 }];
    const r = buildReport(1, sessions, body, [])!;
    expect(r).toMatchObject({ trained: 2, skipped: 1, planned: 36, improved: 1, compared: 1 });
    expect(r.gains[0].pct).toBeCloseTo(((205 - 185) / 185) * 100, 1);
    expect(r.weight!.from).toBe(200);
    expect(r.weight!.to).toBeLessThan(200);
    expect(buildReport(3, sessions, body, [])).toBeNull();
  });
});

import { swapOptions } from '../data/alternatives';
import { PLAN_ITEM_MACROS, sumMacros } from '../data/foods';
import { DEFAULT_GEAR, equipOf, snapLoad, stepLoad } from './gear';

describe('smart swaps', () => {
  it('every program exercise has alternatives', () => {
    const missing = PROGRAM.flatMap((w) => w.workouts).flatMap((wo) => wo.exercises)
      .filter((e) => (swapOptions(e.id, e.name)?.options.length ?? 0) < 2).map((e) => e.name);
    expect([...new Set(missing)]).toEqual([]);
  });
  it('never offers the exercise itself', () => {
    const s = swapOptions('barbell-bench-press', 'Barbell Bench Press');
    expect(s!.options.some((o) => o.name === 'Barbell Bench Press')).toBe(false);
  });
});

describe('food log', () => {
  it('every plan food has macros', () => {
    const missing = new Set<string>();
    for (const phase of [1, 2, 3] as const) for (const day of ['workout', 'rest'] as const)
      mealPlan(phase, day).flatMap((m) => m.items).forEach((i) => { if (!i.supp && !PLAN_ITEM_MACROS[i.text]) missing.add(i.text); });
    expect([...missing]).toEqual([]);
  });
  it('sums servings', () => {
    expect(sumMacros([{ p: 10, c: 20, f: 5, n: 2 }, { p: 1, c: 1, f: 1, kcal: 100 }])).toEqual({ p: 21, c: 41, f: 11, kcal: 2 * 165 + 100 });
  });
});

describe('gym equipment', () => {
  it('knows how lifts are loaded', () => {
    expect(equipOf('barbell-bench-press', 'Barbell Bench Press')).toBe('barbell');
    expect(equipOf('x', 'Incline Dumbbell Press')).toBe('dumbbell');
    expect(equipOf('x', 'Leg Press')).toBe('plates');
    expect(equipOf('x', 'Triceps Pressdown')).toBe('stack');
  });
  it('snaps barbell loads to plates you own', () => {
    const no25 = { ...DEFAULT_GEAR, plates: [45, 25, 10, 5] };
    expect(snapLoad(141, 'barbell', DEFAULT_GEAR, 45)).toBe(140);
    expect(snapLoad(141, 'barbell', { ...DEFAULT_GEAR, plates: [...DEFAULT_GEAR.plates, 1.25] }, 45)).toBe(140);
    expect(snapLoad(142, 'barbell', { ...DEFAULT_GEAR, plates: [...DEFAULT_GEAR.plates, 1.25] }, 45)).toBe(142.5);
    expect(snapLoad(137.5, 'barbell', no25, 45) % 10).toBe(5);
    expect(stepLoad(135, 1, 'barbell', no25, 45)).toBe(145);
  });
  it('clamps dumbbells to the rack', () => {
    expect(snapLoad(200, 'dumbbell', DEFAULT_GEAR, 45)).toBe(120);
    expect(snapLoad(31, 'dumbbell', { ...DEFAULT_GEAR, dbStep: 2.5 }, 45)).toBe(30);
    expect(stepLoad(120, 1, 'dumbbell', DEFAULT_GEAR, 45)).toBe(120);
  });
});

import { adjustTargets, isDue, verdictFor, weekOfBody } from './checkin';
import { cleanCode, parseProduct } from './barcode';

describe('weekly check-in', () => {
  const D = 864e5, now = Date.UTC(2026, 11, 20);
  const series = (perDay: number) => Array.from({ length: 12 }, (_, i) => ({ at: now - (11 - i) * D, weight: 200 + perDay * i }));
  it('reads the weekly rate from the trend', () => {
    const wk = weekOfBody(series(-0.25), now);
    expect(wk.rate!).toBeGreaterThan(0.5);
    expect(wk.change!).toBeLessThan(0);
  });
  it('suggests eating less when the scale stalls, more when losing too fast', () => {
    expect(verdictFor(weekOfBody(series(0), now), 'cut', false, 0).suggest).toBe(-150);
    expect(verdictFor(weekOfBody(series(0.1), now), 'cut', false, 0).suggest).toBe(-250);
    expect(verdictFor(weekOfBody(series(-0.6), now), 'cut', false, 0).suggest).toBe(150);
    expect(verdictFor(weekOfBody(series(-0.6), now), 'cut', true, 0).kind).toBe('water');
    expect(verdictFor(weekOfBody(series(-0.25), now), 'cut', false, 0).kind).toBe('hold');
  });
  it('trusts a shrinking waist over a stalled scale', () => {
    const b = [...series(0), { at: now - 8 * D, waist: 36 }, { at: now, waist: 35.5 }];
    expect(verdictFor(weekOfBody(b, now), 'cut', false, 0).kind).toBe('recomp');
  });
  it('caps the total adjustment', () => {
    expect(verdictFor(weekOfBody(series(0), now), 'cut', false, -550).suggest).toBe(-50);
  });
  it('needs a week of weigh-ins', () => {
    expect(verdictFor(weekOfBody([{ at: now, weight: 200 }], now), 'cut', false, 0).kind).toBe('nodata');
    expect(isDue([], [{ at: now - 3 * D, weight: 200 }], now)).toBe(false);
    expect(isDue([], [{ at: now - 7 * D, weight: 200 }], now)).toBe(true);
  });
  it('moves carbs and fat, never protein', () => {
    const t = adjustTargets({ p: 200, c: 200, f: 60, kcal: 2140 }, -150);
    expect(t.p).toBe(200);
    expect(t.c).toBeLessThan(200);
    expect(t.f).toBeLessThan(60);
    expect(Math.abs(t.kcal - 1990)).toBeLessThan(10);
  });
});

describe('barcodes', () => {
  it('cleans codes', () => {
    expect(cleanCode(' 0 12345 67890 5 ')).toBe('012345678905');
    expect(cleanCode('123')).toBeNull();
  });
  it('reads per-serving and per-100g facts', () => {
    const s = parseProduct('1', { brands: 'Quest, Inc', product_name: 'Protein Bar', serving_size: '60 g', serving_quantity: 60,
      nutriments: { proteins_100g: 35, carbohydrates_100g: 36.7, fat_100g: 13.3, 'energy-kcal_100g': 333, proteins_serving: 21, carbohydrates_serving: 22, fat_serving: 8, 'energy-kcal_serving': 200 } })!;
    expect(s.name).toBe('Quest Protein Bar');
    expect(s.serving).toMatchObject({ p: 21, c: 22, f: 8, kcal: 200, label: '60 g' });
    expect(s.per100).toMatchObject({ p: 35, label: '100 g' });
  });
  it('works out a serving from per-100g values', () => {
    const s = parseProduct('2', { product_name: 'Oats', serving_quantity: '40', nutriments: { proteins_100g: 13, carbohydrates_100g: 68, fat_100g: 7, energy_100g: 1590 } })!;
    expect(s.serving).toMatchObject({ p: 5.2, c: 27.2, f: 2.8, kcal: 152 });
    expect(s.per100!.kcal).toBe(380);
  });
  it('gives up without nutrition facts', () => {
    expect(parseProduct('3', { product_name: 'Mystery' })).toBeNull();
  });
});

import { bodyCsv, foodCsv, toCsv, workoutsCsv } from './csv';

describe('plates beyond greedy', () => {
  it('finds exact loads greedy misses', () => {
    expect(plateMath(145, 45, [45, 35, 25, 15])).toMatchObject({ perSide: [35, 15], exact: true });
  });
});

describe('spreadsheet export', () => {
  it('escapes cells safely', () => {
    expect(toCsv(['a', 'b'], [['x, y', 'say "hi"'], ['=SUM(A1)', 2.456]])).toBe('a,b\r\n"x, y","say ""hi"""\r\n"\'=SUM(A1)",2.46\r\n');
  });
  it('writes one row per set, and skipped workouts', () => {
    const at = Date.UTC(2026, 11, 3, 15);
    const csv = workoutsCsv([
      { week: 1, workout: 1, startedAt: at, finishedAt: at + 1, sets: [{ exerciseId: 'bench-press', name: 'Bench Press', set: 1, weight: 185, reps: 10, at, rir: 3, stages: [{ weight: 135, reps: 6 }] }], swaps: {}, cursor: 0, timer: null, drop: null, },
      { week: 1, workout: 2, startedAt: at + 864e5, finishedAt: at + 864e5, sets: [], swaps: {}, cursor: 0, timer: null, drop: null, skipped: true },
      { week: 1, workout: 3, startedAt: at, sets: [], swaps: {}, cursor: 0, timer: null, drop: null, },
    ]).trim().split('\r\n');
    expect(rowsOf(csv)).toBe(3);
    expect(csv[1]).toContain('Week 1 · Workout 1,Bench Press,1,185,10,3+,2660,135x6');
    expect(csv[2]).toContain('(skipped)');
  });
  it('totals plan meals and extras', () => {
    const csv = foodCsv([{ day: '2026-12-03', log: { eaten: ['b1'], foods: [{ name: 'Banana', p: 1, c: 27, f: 0.4, n: 2, at: 0 }] } }], []);
    expect(csv).toContain('Extra,Banana,2,2,54,0.8,');
    expect(bodyCsv([{ at: Date.UTC(2026, 11, 3, 12), weight: 190.4 }])).toContain(',190.4,,');
  });
});
const rowsOf = (lines: string[]) => lines.length;

import { exerciseHistory, plateauOf, workoutResults } from './history';

describe('lift history and plateaus', () => {
  const D = 864e5;
  const mk = (i: number, weight: number, reps: number, rir = 1, id = i + 1): Session => ({
    id, week: 1, workout: 1, startedAt: i * D, finishedAt: i * D + 3e6, swaps: {}, cursor: 0, timer: null, drop: null, 
    sets: [1, 2].map((s) => ({ exerciseId: 'bench-press', name: 'Bench Press', set: s, weight, reps: reps - s + 1, at: i * D + s * 6e4, rir })),
  });
  it('tracks the lift by name, oldest first', () => {
    const h = exerciseHistory([mk(2, 190, 8), mk(1, 185, 8)], 'bench-press');
    expect(h.map((p) => p.best.weight)).toEqual([185, 190]);
  });
  it('flags 3 sessions without a new best, and picks advice from effort', () => {
    const up = [mk(0, 175, 8), mk(1, 180, 8), mk(2, 185, 8), mk(3, 190, 8)];
    expect(plateauOf(exerciseHistory(up, 'bench-press'))).toBeNull();
    const grind = [mk(0, 180, 8, 0), mk(1, 190, 8, 0), mk(2, 190, 7, 0), mk(3, 185, 8, 0), mk(4, 190, 8, 0)];
    const p = plateauOf(exerciseHistory(grind, 'bench-press'), 'bench-press')!;
    expect(p.sessions).toBe(3);
    expect(p.kind).toBe('deload');
    expect(p.lighter).toBe(170);
    const easy = grind.map((s) => ({ ...s, sets: s.sets.map((x) => ({ ...x, rir: 3 })) }));
    expect(plateauOf(exerciseHistory(easy, 'bench-press'))!.kind).toBe('push');
    const mid = grind.map((s) => ({ ...s, sets: s.sets.map((x) => ({ ...x, rir: 1 })) }));
    const sw = plateauOf(exerciseHistory(mid, 'bench-press'), 'bench-press')!;
    expect(sw.kind).toBe('swap');
    expect(sw.alt).toBeTruthy();
  });
  it('compares each lift with last time', () => {
    const prev = mk(0, 185, 8);
    const now = mk(1, 195, 8);
    const [r] = workoutResults(now, [prev, now]);
    expect(r.prev!.best.weight).toBe(185);
    expect(r.change!).toBeGreaterThan(4);
    expect(r.pr).toBe(true);
    expect(workoutResults(prev, [prev, now])[0].prev).toBeNull();
  });
});

import { abPosition, absAsSessions, weekStart, type AbSession } from './abs';
import { weekReview } from './review';
import { standingFor, STANDARDS } from './standards';
import { absCsv } from './csv';
import { DEFAULT_SETTINGS } from './db';

describe('abs extra credit', () => {
  const now = new Date(2026, 11, 10, 18).getTime(); // a Thursday
  const ab = (i: number, kind: 1 | 2, extra: Partial<AbSession> = {}): AbSession => ({ id: i, kind, startedAt: now - (10 - i) * 864e5, finishedAt: now - (10 - i) * 864e5 + 9e5, sets: [{ ex: 'plank', set: 1, seconds: 60, at: 0 }], ...extra });
  it('alternates the two workouts and counts the week', () => {
    expect(abPosition([], now)).toMatchObject({ number: 1, week: 1, kind: 1, thisWeek: 0, work: 30 });
    const p = abPosition([ab(1, 1), ab(5, 2, { work: 30, easy: true }), ab(9, 1)], now);
    expect(p).toMatchObject({ done: 3, number: 4, week: 2, kind: 2, work: 35 });
    expect(p.thisWeek).toBe(1); // only day 9 (Wednesday) is in this Mon–Sun week
  });
  it('keeps an unfinished session as active', () => {
    expect(abPosition([{ id: 1, kind: 1, startedAt: now, sets: [] }], now).active?.id).toBe(1);
  });
  it('weeks start on Monday', () => {
    expect(new Date(weekStart(now)).getDay()).toBe(1);
  });
  it('feeds ab sets to the muscle map', () => {
    const s = absAsSessions([ab(1, 1)]);
    expect(s[0].sets[0].name).toBe('Plank');
  });
  it('exports abs to CSV', () => {
    expect(absCsv([ab(1, 2, { easy: true })])).toContain('Ab Blasting Circuit,Plank,Round 1,,,60,Easy');
  });
});

describe('week in review', () => {
  const start = new Date(2026, 10, 30).getTime(); // Monday
  const D = 864e5;
  const s = (day: number, w: number): Session => ({ id: day + 1, week: 1, workout: 1, startedAt: start + day * D, finishedAt: start + day * D + 3e6, swaps: {}, cursor: 0, timer: null, drop: null, sets: [{ exerciseId: 'bench-press', name: 'Bench Press', set: 1, weight: w, reps: 8, at: start + day * D }] });
  it('sums the week and compares with the one before', () => {
    const r = weekReview(start, {
      sessions: [s(-6, 180), s(1, 190), s(3, 195)], abs: [{ id: 1, kind: 1, startedAt: start + 2 * D, finishedAt: start + 2 * D + 1, sets: [] }],
      body: [{ at: start - D, weight: 200 }, { at: start + 5 * D, weight: 198 }], days: {}, settings: { ...DEFAULT_SETTINGS, bodyweight: 200 }, checkins: [],
    });
    expect(r).toMatchObject({ workouts: 2, prevWorkouts: 1, abs: 1, absGoal: 2 });
    expect(r.prs.length).toBe(2);
    expect(r.volumeChange!).toBeGreaterThan(100);
    expect(r.weight!.to).toBeLessThan(r.weight!.from);
  });
});

describe('strength standards', () => {
  it('places a lift between levels for your body weight', () => {
    const bench = STANDARDS.find((x) => x.key === 'bench-press')!;
    const s = standingFor(bench, 230, 200, 'm'); // 1.15× bw
    expect(s.level).toBe(2);
    expect(s.next).toEqual({ level: 3, weight: 300 });
    expect(s.progress).toBeCloseTo(0.3, 1);
    expect(standingFor(bench, 50, 200, 'm').level).toBe(-1);
  });
});

import { bodyAt, comparePhotos, comparePresets } from './photos';
describe('photo compare', () => {
  const D = 864e5, t0 = new Date('2026-09-01T08:00').getTime();
  const ph = (id: number, d: number) => ({ id, at: t0 + d * D, label: `P${id}`, blob: new Blob() });
  const body = [{ at: t0, weight: 200, waist: 36 }, { at: t0 + 35 * D, weight: 194, waist: 34.5 }];
  it('reads weight and waist near each photo, older first', () => {
    const c = comparePhotos(ph(2, 36), ph(1, 1), body);
    expect(c.before.id).toBe(1);
    expect(c.days).toBe(35);
    expect(c.a).toEqual({ weight: 200, waist: 36 });
    expect(c.waist).toBe(-1.5);
    expect(c.weight).toBeLessThan(0);
  });
  it('leaves stats out when nothing is within 10 days', () => {
    expect(bodyAt(body, t0 + 20 * D)).toEqual({});
  });
  it('offers presets', () => {
    expect(comparePresets([ph(1, 0)])).toEqual([]);
    const p = comparePresets([ph(1, 0), ph(2, 10), ph(3, 40), ph(4, 42)]);
    expect(p.map((x) => x.label)).toEqual(['First → latest', '~4 weeks', 'Last two']);
    expect(p[1].ids).toEqual([2, 4]);
  });
});

import { restFor } from './rest';
import { isTwoSided } from './gear';
describe('rest by lift and two-sided machines', () => {
  const s = { restSeconds: 90, smartRest: true, restByLift: {} as Record<string, number> };
  it('gives heavy lifts longer and isolation shorter', () => {
    expect(restFor('Squat', 'squat', [2, 5], s)).toEqual({ seconds: 180, kind: 'heavy' });
    expect(restFor('Bench Press', 'bench-press', [6, 8], s).seconds).toBe(150);
    expect(restFor('Barbell Curl', 'barbell-curl', [12, 15], s)).toEqual({ seconds: 60, kind: 'isolation' });
    expect(restFor('Dips', 'dips', [9, 11], s)).toEqual({ seconds: 90, kind: 'compound' });
  });
  it('uses your own rest first, and plain rest when smart rest is off', () => {
    expect(restFor('Squat', 'squat', [2, 5], { ...s, restByLift: { squat: 200 } })).toEqual({ seconds: 200, kind: 'yours' });
    expect(restFor('Squat', 'squat', [2, 5], { ...s, smartRest: false }).seconds).toBe(90);
  });
  it('treats the dip machine as plates on both sides', () => {
    expect(isTwoSided('Machine Dip')).toBe(true);
    expect(isTwoSided('Dips')).toBe(false);
    expect(equipOf('machine-dip', 'Machine Dip')).toBe('plates');
    expect(plateMath(140, 0).perSide).toEqual([45, 25]);
  });
});

import { paceOf, comeback } from './pace';
import { isAbMove, shredWeek } from './plan';
describe('abs out of the plan, skip, pace, comeback, effort bump', () => {
  it('drops ab moves from every week of the 6-week plan', () => {
    for (let w = 1; w <= 6; w++) for (const wo of shredWeek(w).workouts) expect(wo.exercises.some((e) => isAbMove(e.name))).toBe(false);
    expect(shredWeek(1).workouts[0].title).toBe('Chest · Triceps');
    expect(isAbMove('Cable Crunch')).toBe(true);
    expect(isAbMove('Leg Press')).toBe(false);
  });
  it('rates pace against your usual time', () => {
    expect(paceOf(null, 20, 5, 20)).toBeNull();
    expect(paceOf(60, 40, 10, 20)).toEqual({ state: 'behind', by: 10 });
    expect(paceOf(60, 29, 10, 20)!.state).toBe('on');
    expect(paceOf(60, 20, 10, 20)).toEqual({ state: 'ahead', by: 10 });
  });
  it('goes up a full step after two sets with 3+ left', () => {
    const at = Date.now() - 864e5;
    const mk = (rir: number) => [{ id: 1, week: 1, workout: 1, startedAt: at, finishedAt: at + 1, swaps: {}, cursor: 0, timer: null, drop: null, 
      sets: [1, 2].map((n) => ({ exerciseId: 'bench-press', name: 'Bench Press', set: n, weight: 135, reps: 8, rir, at })) }];
    const easy = suggestWeight(mk(3), 'bench-press', [6, 8], undefined, 10)!;
    expect(easy.bumped).toBe(true);
    expect(easy.weight).toBeGreaterThanOrEqual(145);
    expect(suggestWeight(mk(1), 'bench-press', [6, 8])!.bumped).toBeUndefined();
  });
  it('suggests the stalest workout after days off', () => {
    const D = 864e5, now = Date.now();
    const w = shredWeek(1).workouts;
    const ss = (wo: number, d: number) => ({ week: 1, workout: wo, startedAt: now - d * D, finishedAt: now - d * D + 3e6, swaps: {}, cursor: 0, timer: null, drop: null, 
      sets: [{ exerciseId: 'x', name: w[wo - 1].exercises[0].name, set: 1, weight: 100, reps: 8, at: now - d * D }] });
    expect(comeback([ss(1, 1)], w.slice(1), w[1], now)).toBeNull();
    const c = comeback([ss(1, 5), ss(2, 4)], [w[1], w[2]], w[1], now)!;
    expect(c.daysOff).toBe(3);
    expect(c.pick.index).toBe(3);
  });
});

import { weekCheck, setSeconds, fmtDur, workoutVolume } from './weekcheck';
describe('weekly muscle check and set timer', () => {
  it('finds muscles under 10 sets and the workout that fixes them', () => {
    const now = new Date('2026-12-04T12:00').getTime(); // a Friday
    const w = shredWeek(1).workouts;
    const at = now - 864e5;
    const s = [{ week: 1, workout: 1, startedAt: at, finishedAt: at + 1, swaps: {}, cursor: 0, timer: null, drop: null,
      sets: Array.from({ length: 12 }, (_, i) => ({ exerciseId: 'bench-press', name: 'Bench Press', set: i + 1, weight: 135, reps: 8, at })) }];
    const r = weekCheck(s, [w[2]], ['chest', 'back'], now);
    expect(r.show).toBe(true);
    expect(r.low.map((x) => x.group)).toEqual(['back']);
    expect(r.low[0].fix!.index).toBe(3);
    expect(workoutVolume(w[2]).back).toBeGreaterThanOrEqual(10);
  });
  it('times sets within sane bounds', () => {
    expect(setSeconds(undefined, 5000)).toBeUndefined();
    expect(setSeconds(1000, 43000)).toBe(42);
    expect(setSeconds(1000, 2000)).toBeUndefined();
    expect(setSeconds(0 + 1, 1000 * 900)).toBeUndefined();
    expect(fmtDur(42)).toBe('42s');
    expect(fmtDur(75)).toBe('1:15');
  });
});

import { tutTarget, rushed } from './weekcheck';
describe('time under tension', () => {
  it('targets 3–4 s a rep on high-rep sets only', () => {
    expect(tutTarget([9, 11], 10)).toBeNull();
    expect(tutTarget([12, 15], 14)).toEqual([40, 55]);
    expect(rushed([12, 15], 14, 20)).toBe(true);
    expect(rushed([12, 15], 14, 45)).toBe(false);
    expect(rushed([6, 8], 8, 5)).toBe(false);
  });
});

import { restBefore, restTrend } from './rest-trend';
describe('rest trend', () => {
  it('measures rest between sets of the same lift', () => {
    const prev = { exerciseId: 'a', name: 'A', set: 1, weight: 100, reps: 10, at: 0 };
    expect(restBefore(prev, { exerciseId: 'a', at: 200000 }, 120000)).toBe(120);
    expect(restBefore(prev, { exerciseId: 'b', at: 200000 })).toBeUndefined();
    expect(restBefore(undefined, { exerciseId: 'a', at: 1 })).toBeUndefined();
  });
  it('compares rep loss after long and short rests', () => {
    const set = (n: number, reps: number, rest?: number) => ({ exerciseId: 'bench-press', name: 'Bench Press', set: n, weight: 135, reps, at: n, ...(rest ? { rest } : {}) });
    const ses = (sets: ReturnType<typeof set>[]) => ({ week: 1, workout: 1, startedAt: 0, finishedAt: 1, swaps: {}, cursor: 0, timer: null, drop: null, sets });
    const all = [ses([set(1, 10), set(2, 9, 180), set(3, 8, 180)]), ses([set(1, 10), set(2, 7, 60), set(3, 5, 60)]), ses([set(1, 10), set(2, 9, 200), set(3, 6, 50)])];
    const t = restTrend(all, 'bench-press')!;
    expect(t.sets).toBe(6);
    expect(t.longLoss!).toBeLessThan(t.shortLoss!);
    expect(restTrend([ses([set(1, 10)])], 'bench-press')).toBeNull();
  });
});

import { isRoughDay, deloadSets, isDeloadWeek } from './readiness';
import { weekStart as ws } from './abs';
describe('readiness and deload', () => {
  it('flags rough days', () => {
    expect(isRoughDay({ sleep: 3, sore: 2, energy: 3 })).toBe(false);
    expect(isRoughDay({ sleep: 1, sore: 1, energy: 3 })).toBe(true);
    expect(isRoughDay({ sleep: 2, sore: 2, energy: 1 })).toBe(true);
  });
  it('cuts sets and runs for one week only', () => {
    expect([4, 3, 2].map(deloadSets)).toEqual([3, 2, 2]);
    const now = Date.now();
    expect(isDeloadWeek(ws(now), now)).toBe(true);
    expect(isDeloadWeek(ws(now) - 7 * 864e5, now)).toBe(false);
    expect(isDeloadWeek(undefined, now)).toBe(false);
  });
});
