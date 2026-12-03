// Abs Extra Credit sessions: stored in kv 'abs' (so backups and cloud sync carry them).
import { db, type Session } from './db';
import { AB_EXERCISES, AB_PER_WEEK, AB_TOTAL, AB_WORKOUTS, type AbKind } from '../data/abs';
import { useLiveQuery } from 'dexie-react-hooks';

export interface AbSet {
  ex: string; // exercise id
  set: number; // set number (straight sets) or round (circuit)
  reps?: number;
  seconds?: number; // holds, and circuit work
  weight?: number;
  at: number;
}

export interface AbSession {
  id: number; // start time
  kind: AbKind;
  startedAt: number;
  finishedAt?: number;
  sets: AbSet[];
  work?: number; // circuit: seconds per exercise this time
  rounds?: number; // circuit: rounds finished
  easy?: boolean; // circuit: felt easy → +5 s next time
}

export const getAbs = async () => ((await db.kv.get('abs'))?.value as AbSession[] | undefined) ?? [];
export const useAbs = () => useLiveQuery(() => getAbs(), []);

async function write(fn: (list: AbSession[]) => AbSession[]) {
  await db.transaction('rw', db.kv, async () => {
    await db.kv.put({ key: 'abs', value: fn(await getAbs()) });
  });
}

export const saveAb = (s: AbSession) => write((l) => (l.some((x) => x.id === s.id) ? l.map((x) => (x.id === s.id ? s : x)) : [...l, s]));
export const deleteAb = (id: number) => write((l) => l.filter((x) => x.id !== id));

const DAY = 864e5;
/** Monday 00:00 of the week containing t. */
export function weekStart(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export interface AbPosition {
  done: number; // finished sessions, all time
  number: number; // 1..16 within the current run
  week: number; // program week 1..8
  run: number; // run-through (1 = first 8 weeks)
  kind: AbKind; // what's next
  thisWeek: number; // finished this calendar week
  active: AbSession | null;
  work: number; // circuit seconds per exercise for the next circuit
}

export function abPosition(list: AbSession[], now = Date.now()): AbPosition {
  const done = list.filter((s) => s.finishedAt).sort((a, b) => a.startedAt - b.startedAt);
  const inRun = done.length % AB_TOTAL;
  const lastCircuit = [...done].reverse().find((s) => s.kind === 2);
  const ws = weekStart(now);
  return {
    done: done.length,
    number: inRun + 1,
    week: Math.floor(inRun / AB_PER_WEEK) + 1,
    run: Math.floor(done.length / AB_TOTAL) + 1,
    kind: done.length % 2 === 0 ? 1 : 2,
    thisWeek: done.filter((s) => s.finishedAt! >= ws && s.finishedAt! < ws + 7 * DAY).length,
    active: list.find((s) => !s.finishedAt) ?? null,
    work: lastCircuit ? (lastCircuit.work ?? AB_WORKOUTS[2].work) + (lastCircuit.easy ? 5 : 0) : AB_WORKOUTS[2].work,
  };
}

/** Last time's sets for an exercise in a straight-sets session (for "beat last time"). */
export function lastAbSets(list: AbSession[], exId: string, before = Infinity) {
  const prev = list.filter((s) => s.finishedAt && s.kind === 1 && s.startedAt < before && s.sets.some((x) => x.ex === exId))
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  return prev ? prev.sets.filter((x) => x.ex === exId) : [];
}

export function abStats(s: AbSession) {
  const minutes = s.finishedAt ? Math.max(1, Math.round((s.finishedAt - s.startedAt) / 60000)) : 0;
  const reps = s.sets.reduce((a, x) => a + (x.reps ?? 0), 0);
  const hold = s.sets.reduce((a, x) => a + (x.seconds ?? 0), 0);
  return { minutes, sets: s.sets.length, reps, hold };
}

/**
 * Ab work as plain sessions, so the muscle map and anything else that reads sets
 * can count it. Never stored, and never counted as main workouts.
 */
export function absAsSessions(list: AbSession[], round?: number): Session[] {
  return list.filter((s) => s.finishedAt).map((s) => ({
    ...(round ? { round } : {}),
    week: 0, workout: 0, startedAt: s.startedAt, finishedAt: s.finishedAt, swaps: {}, cursor: 0, timer: null, drop: null,
    cardioSeconds: 0, cardioDone: [],
    sets: s.sets.map((x) => ({ exerciseId: x.ex, name: AB_EXERCISES.find((e) => e.id === x.ex)?.name ?? x.ex, set: x.set, weight: x.weight ?? 0, reps: x.reps ?? 1, at: x.at })),
  }));
}
