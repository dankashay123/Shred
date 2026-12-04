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

import { prEvents } from './prwall';
describe('prEvents', () => {
  it('first time is a baseline; later bests are PRs; deloads ignored', () => {
    const ev = prEvents([mk(1, 135, 10), mk(2, 145, 10), mk(3, 300, 10, { deload: true }), mk(4, 140, 10)]);
    expect(ev).toHaveLength(1);
    expect(ev[0].set.weight).toBe(145);
    expect(ev[0].nth).toBe(1);
  });
});

import { timelineOf } from './timeline';
import { weekPreview } from './weekpreview';
describe('timelineOf', () => {
  it('lays out sets and rests and flags a long rest', () => {
    const t = 1e9;
    const at = [0, 90, 180, 270, 600, 690].map((s) => t + s * 1000);
    const s = { id: 1, week: 1, workout: 1, startedAt: t - 60e3, finishedAt: t + 700e3, sets: at.map((a) => ({ name: ex.name, exerciseId: ex.id, weight: 100, reps: 10, at: a, dur: 30 })) } as unknown as Session;
    const tl = timelineOf(s)!;
    expect(tl.items.filter((i) => i.kind === 'set')).toHaveLength(6);
    expect(tl.long).toBe(1);
  });
});
describe('weekPreview', () => {
  it('flags a lift that beat the top of its range', () => {
    const p = weekPreview([mk(1, 135, 13)], 2);
    expect(p.ranges.length).toBeGreaterThan(0);
    expect(p.due.some((d) => d.id === ex.id)).toBe(true);
  });
});

describe('rep-range PRs', () => {
  it('a heavier set in a range you have done counts, even without a new est. max', () => {
    // 200x5 sets a high est. max; later 120x18 then 130x17 in the 16-20 range
    const ev = prEvents([mk(1, 200, 5), mk(2, 120, 18), mk(3, 130, 17)]);
    expect(ev).toHaveLength(1);
    expect(ev[0].kind).toBe('range');
    expect(ev[0].bucket).toEqual([16, 20]);
    expect(ev[0].prev).toEqual({ weight: 120, reps: 18 });
  });
  it('first time in a range is a baseline', () => {
    expect(prEvents([mk(1, 200, 5), mk(2, 120, 18)])).toHaveLength(0);
  });
});
