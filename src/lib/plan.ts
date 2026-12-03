// The program actually in use: the 6-week plan with your edits applied, or your own
// follow-up program. Everything that needs "what is workout X" goes through here.
import { PROGRAM, slug, type Exercise, type Week, type Workout } from '../data/program';
import { db, type Session } from './db';

export type PlanId = 'shred' | 'custom';

export interface CustomProgram {
  name: string;
  dropset: boolean; // cardio-accelerated rest-pause dropset on the last set of each exercise
  workouts: { title: string; exercises: Exercise[] }[];
}

export interface PlanState {
  /** Full exercise list overrides for the 6-week plan, keyed "week-workout". */
  slots: Record<string, Exercise[]>;
  custom: CustomProgram | null;
}

export const EMPTY_PLAN: PlanState = { slots: {}, custom: null };

let state: PlanState = EMPTY_PLAN;
const weekCache = new Map<number, Week>();

/** Called from the app root whenever the stored plan changes. */
export function setPlanState(s: PlanState | undefined | null) {
  const next = s ?? EMPTY_PLAN;
  if (next === state) return;
  state = { slots: next.slots ?? {}, custom: next.custom ?? null };
  weekCache.clear();
}

export const planState = () => state;
export const slotKey = (week: number, workout: number) => `${week}-${workout}`;
export const isEdited = (week: number, workout: number) => !!state.slots[slotKey(week, workout)];
export const editedCount = () => Object.keys(state.slots).length;

export const makeExercise = (name: string, sets: number, reps: [number, number]): Exercise => ({
  id: slug(name) || `ex-${Date.now()}`,
  name: name.trim(),
  sets,
  reps,
});

/** Ab moves are left out of the 6-week plan: they live in Abs Extra Credit instead. */
export const isAbMove = (name: string) => /crunch|leg raise|knee raise|woodchop|plank|sit-?up|ab wheel|rollout|oblique|v-?up/i.test(name);
const noAbs = (l: Exercise[]) => l.filter((e) => !isAbMove(e.name));

/** A 6-week-plan week with your edits applied. */
export function shredWeek(week: number): Week {
  const hit = weekCache.get(week);
  if (hit) return hit;
  const base = PROGRAM[Math.min(Math.max(week, 1), 6) - 1];
  const out: Week = {
    ...base,
    workouts: base.workouts.map((w) => {
      const over = state.slots[slotKey(base.week, w.index)];
      return { ...w, exercises: noAbs(over ?? w.exercises) };
    }),
  };
  weekCache.set(week, out);
  return out;
}

const customWorkouts = (): Workout[] =>
  (state.custom?.workouts ?? []).map((w, i) => ({ index: i + 1, title: w.title || `Day ${i + 1}`, focus: state.custom?.name || 'Your program', exercises: w.exercises }));

/** Week of the given plan. For your own program a "week" is one cycle through its workouts. */
export function weekOf(week: number, plan: PlanId = 'shred'): Week {
  if (plan === 'custom') {
    return { week, phase: 2, dropset: !!state.custom?.dropset, workouts: customWorkouts() };
  }
  return shredWeek(week);
}

const MISSING: Workout = { index: 0, title: 'Removed workout', focus: '', exercises: [] };

export function workoutOf(week: number, index: number, plan: PlanId = 'shred'): Workout {
  return weekOf(week, plan).workouts[index - 1] ?? MISSING;
}

export const planOf = (s: Pick<Session, 'plan'>): PlanId => (s.plan === 'custom' ? 'custom' : 'shred');
export const workoutFor = (s: Pick<Session, 'week' | 'workout' | 'plan'>) => workoutOf(s.week, s.workout, planOf(s));

/** "Week 2 · Workout 3" or "Cycle 2 · Day 3". */
export const labelFor = (s: Pick<Session, 'week' | 'workout' | 'plan'>) =>
  planOf(s) === 'custom' ? `Cycle ${s.week} · Day ${s.workout}` : `Week ${s.week} · Workout ${s.workout}`;
export const shortLabelFor = (s: Pick<Session, 'week' | 'workout' | 'plan'>) =>
  planOf(s) === 'custom' ? `C${s.week}` : `W${s.week}`;

const baseList = (week: number, workout: number) => noAbs(PROGRAM[week - 1].workouts[workout - 1].exercises);
const slotList = (s: PlanState, week: number, workout: number) => s.slots[slotKey(week, workout)] ?? baseList(week, workout);
const renamed = (e: Exercise, renames: Record<string, string>) =>
  renames[e.id] ? { ...e, id: slug(renames[e.id]) || e.id, name: renames[e.id].trim() } : e;

/** Save an edited exercise list for one workout of the 6-week plan (an unchanged list clears the edit). */
export function withSlotEdit(s: PlanState, week: number, workout: number, exercises: Exercise[]): PlanState {
  const slots = { ...s.slots };
  if (JSON.stringify(baseList(week, workout)) === JSON.stringify(exercises)) delete slots[slotKey(week, workout)];
  else slots[slotKey(week, workout)] = exercises;
  return { ...s, slots };
}

/** Rename exercises (by id) wherever they appear in the 6-week plan. */
export function withRenamesEverywhere(s: PlanState, renames: Record<string, string>): PlanState {
  let next = s;
  for (const wk of PROGRAM) {
    for (const wo of wk.workouts) {
      const cur = slotList(next, wk.week, wo.index);
      if (cur.some((e) => renames[e.id])) next = withSlotEdit(next, wk.week, wo.index, cur.map((e) => renamed(e, renames)));
    }
  }
  return next;
}

export function withCustomRenames(s: PlanState, renames: Record<string, string>): PlanState {
  if (!s.custom) return s;
  return { ...s, custom: { ...s.custom, workouts: s.custom.workouts.map((w) => ({ ...w, exercises: w.exercises.map((e) => renamed(e, renames)) })) } };
}

export const savePlan = (s: PlanState) => db.kv.put({ key: 'plan', value: s });

/** Make a swap permanent: every week of the plan in use, from now on. Returns the new exercise id. */
export async function renameEverywhere(plan: PlanId, oldId: string, newName: string): Promise<string> {
  const r = { [oldId]: newName };
  await savePlan(plan === 'custom' ? withCustomRenames(state, r) : withRenamesEverywhere(state, r));
  return slug(newName) || oldId;
}
