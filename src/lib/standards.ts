// Strength standards: where an estimated 1-rep max sits for your body weight.
// Approximate multiples of body weight from widely used lifting standards; a guide, not a grade.
import type { Session } from './db';
import { exerciseHistory } from './history';

export type Sex = 'm' | 'f';
export const LEVELS = ['Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite'] as const;

interface Std { key: string; name: string; m: number[]; f: number[] }

/** Body-weight multiples for each level's 1-rep max. Keys match the exercise names you log. */
export const STANDARDS: Std[] = [
  { key: 'bench-press', name: 'Bench Press', m: [0.5, 0.75, 1.0, 1.5, 2.0], f: [0.25, 0.5, 0.75, 1.0, 1.5] },
  { key: 'squat', name: 'Squat', m: [0.75, 1.25, 1.5, 2.25, 2.75], f: [0.5, 0.75, 1.25, 1.5, 2.0] },
  { key: 'deadlift', name: 'Deadlift', m: [1.0, 1.5, 2.0, 2.5, 3.0], f: [0.5, 1.0, 1.25, 1.75, 2.5] },
  { key: 'barbell-shoulder-press', name: 'Barbell Shoulder Press', m: [0.35, 0.55, 0.75, 1.05, 1.35], f: [0.2, 0.35, 0.5, 0.75, 1.0] },
  { key: 'barbell-bent-over-row', name: 'Barbell Bent-Over Row', m: [0.5, 0.75, 1.0, 1.5, 1.75], f: [0.25, 0.4, 0.65, 0.9, 1.2] },
  { key: 'barbell-curl', name: 'Barbell Curl', m: [0.2, 0.4, 0.6, 0.85, 1.15], f: [0.1, 0.2, 0.4, 0.6, 0.85] },
];

export interface Standing {
  key: string;
  name: string;
  e1: number; // best estimated max in the window
  ratio: number; // e1 / body weight
  level: number; // index into LEVELS, -1 = below beginner
  next: { level: number; weight: number } | null; // next level and the 1RM it needs
  progress: number; // 0..1 from this level's mark to the next
  marks: number[]; // 1RM in lb for each level
}

/** Your standing on each lift with data, using the best estimated max from the last `days`. */
export function standings(sessions: Session[], bodyweight: number, sex: Sex, days = 56, now = Date.now()): Standing[] {
  const since = now - days * 864e5;
  return STANDARDS.flatMap((s) => {
    const pts = exerciseHistory(sessions, s.key).filter((p) => p.session.startedAt >= since);
    if (!pts.length) return [];
    const e1 = Math.max(...pts.map((p) => p.e1));
    return [standingFor(s, e1, bodyweight, sex)];
  });
}

export function standingFor(s: Std, e1: number, bw: number, sex: Sex): Standing {
  const marks = s[sex].map((x) => Math.round((x * bw) / 5) * 5);
  let level = -1;
  marks.forEach((m, i) => { if (e1 >= m) level = i; });
  const nextIdx = level + 1 < marks.length ? level + 1 : null;
  const lo = level >= 0 ? marks[level] : 0;
  const progress = nextIdx != null ? Math.max(0, Math.min(1, (e1 - lo) / (marks[nextIdx] - lo))) : 1;
  return { key: s.key, name: s.name, e1, ratio: e1 / bw, level, next: nextIdx != null ? { level: nextIdx, weight: marks[nextIdx] } : null, progress, marks };
}

export const standardOf = (key: string) => STANDARDS.find((s) => s.key === key) ?? null;
