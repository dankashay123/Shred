import Dexie, { type Table } from 'dexie';

export interface Stage { weight: number; reps: number }

export interface SetLog {
  exerciseId: string; // program id (stable even if swapped)
  name: string; // what was actually performed
  set: number; // 1-based
  weight: number;
  reps: number;
  stages?: Stage[]; // rest-pause dropset: stage 2 and 3
  at: number;
  rir?: number; // effort: reps left in the tank (0 = failure, 3 = 3+)
  dur?: number; // seconds the set took (end of rest → logged)
  rest?: number; // seconds rested before this set (after the same lift's previous set)
}

export type Timer =
  | { kind: 'rest'; endsAt: number; total: number; label: string; key?: string; why?: string }
  | { kind: 'pause'; endsAt: number; total: number; label: string };

export interface DropState { stage: 2 | 3; stages: Stage[]; weight: number; reps: number }

export interface Session {
  id?: number;
  week: number;
  workout: number;
  startedAt: number;
  finishedAt?: number;
  sets: SetLog[];
  swaps: Record<string, string>;
  cursor: number; // current exercise index
  timer: Timer | null;
  drop: DropState | null;
  round?: number; // program run-through (1 = first 6 weeks). Missing = 1.
  skipped?: boolean; // marked done without training
  skippedEx?: string[]; // exercises skipped in this workout
  setStartedAt?: number; // when the current set's clock started (rest ended)
  note?: string; // one-line note about the workout
  readiness?: import('./readiness').Readiness | 'skip'; // pre-workout check
  easy?: boolean; // lighter day (from the readiness check, or chosen)
  deload?: boolean; // done during a deload week: lighter, fewer sets, not used for suggestions
  lightLifts?: string[]; // lifts done lighter on purpose to break a stall (not used for suggestions)
  plan?: 'custom'; // done as part of your own program. Missing = the 6-week plan.
}

export const roundOf = (s: Session) => s.round ?? 1;

export interface KV { key: string; value: unknown }

/** One body check-in. Any field can be missing. Measurements in inches. */
export interface BodyEntry {
  id?: number;
  at: number;
  weight?: number;
  waist?: number;
  chest?: number;
  arm?: number;
  hips?: number;
  thigh?: number;
}

export interface Photo {
  id?: number;
  at: number;
  label: string; // e.g. "Week 0"
  blob: Blob; // downscaled JPEG
}

class ShredDB extends Dexie {
  sessions!: Table<Session, number>;
  kv!: Table<KV, string>;
  body!: Table<BodyEntry, number>;
  photos!: Table<Photo, number>;
  constructor() {
    super('shred');
    this.version(1).stores({
      sessions: '++id, [week+workout], startedAt, finishedAt',
      kv: 'key',
    });
    // v2 adds body tracking. Existing data is kept as-is.
    this.version(2).stores({
      sessions: '++id, [week+workout], startedAt, finishedAt',
      kv: 'key',
      body: '++id, at',
      photos: '++id, at',
    });
  }
}

export const db = new ShredDB();

export interface Settings {
  restSeconds: number; // rest timer between sets
  smartRest: boolean; // longer rests for heavy compound lifts, shorter for isolation
  restByLift: Record<string, number>; // seconds you set yourself for a lift (by slug)
  deloadWeek?: number; // Monday of the week you chose to deload
  restNotice?: boolean; // show rest end time on the lock screen
  weekSeen?: string;
  previewSeen?: string; // "round:week" whose preview you've closed // "round:week" of the last week-complete moment you've seen
  roundPlan?: { round: number; weights: Record<string, number> }; // starting weights you set for a new round (by exercise id)
  favSwaps: string[]; // swap options you've starred: listed first everywhere
  backups: Record<string, string[]>; // backup exercises per plan exercise id, for when a station is taken
  loadAs: Record<string, import('./gear').LoadAs>; // how a lift is loaded, when you've said (by slug)
  sound: boolean;
  lastBackupAt: number | null;
  round: number;
  bodyweight: number | null; // lb, for nutrition targets
  showSupps: boolean;
  foodSwaps: Record<string, string>; // "group:original item" -> replacement
  track: 'shred' | 'custom'; // which program the current round follows
  kcalAdjust: number; // calories added (or taken off) at weekly check-ins
  goal: 'cut' | 'maintain'; // what check-ins steer toward
  sex?: 'm' | 'f'; // which strength standards to compare with (asked when first shown)
}

/** One extra food logged on a day. Macros are per serving; n = servings. */
export interface FoodEntry { name: string; p: number; c: number; f: number; kcal?: number; n: number; at: number }

export interface DayLog { type?: 'workout' | 'rest'; eaten: string[]; foods?: FoodEntry[] }

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const DEFAULT_SETTINGS: Settings = {
  restSeconds: 90,
  smartRest: true,
  restByLift: {},
  loadAs: {},
  backups: {},
  favSwaps: [],
  sound: true,
  lastBackupAt: null,
  round: 1,
  bodyweight: null,
  showSupps: false,
  foodSwaps: {},
  track: 'shred',
  kcalAdjust: 0,
  goal: 'cut',
};

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings');
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>) {
  const cur = await getSettings();
  await db.kv.put({ key: 'settings', value: { ...cur, ...patch } });
}

/** Ask iOS/Safari not to evict our data. Installed home-screen apps are normally granted this. */
export async function requestPersistence(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}
