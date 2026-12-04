import { describe, expect, it } from 'vitest';
import type { Session } from './db';
import { planNextRound } from './round-plan';
import { weekOf } from './plan';

const ex = weekOf(1).workouts[0].exercises[0];
const mk = (week: number, weight: number, reps: number, extra: Partial<Session> = {}): Session => ({
  id: week, week, workout: 1, startedAt: week * 1e6, finishedAt: week * 1e6 + 1, round: 1,
  sets: [{ name: ex.name, weight, reps, at: week * 1e6 } as Session['sets'][number]],
  swaps: {}, timer: null, drop: null, ...extra,
} as unknown as Session);
const snap = (w: number) => Math.round(w / 5) * 5;

describe('planNextRound', () => {
  it('starts each lift from the best set of the round, never below week 1', () => {
    const p = planNextRound([mk(1, 135, 10), mk(5, 185, 4)], 1, snap);
    const lift = p[0].lifts.find((l) => l.id === ex.id)!;
    expect(lift.was).toBe(135);
    expect(lift.next).toBeGreaterThan(135);
  });
  it('ignores deload sessions and other rounds', () => {
    const p = planNextRound([mk(1, 135, 10), mk(5, 300, 4, { deload: true }), mk(6, 300, 4, { round: 2 })], 1, snap);
    expect(p[0].lifts.find((l) => l.id === ex.id)!.next).toBe(135);
  });
});
