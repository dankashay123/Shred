// Which muscle groups each exercise trains, and weekly set volume per group.
import { GUIDES } from '../data/guides';
import type { Session } from './db';
import { dayStart } from './stats';

export const GROUPS = [
  'chest', 'shoulders', 'triceps', 'biceps', 'forearms', 'back',
  'traps', 'abs', 'glutes', 'quads', 'hamstrings', 'calves',
] as const;
export type Group = (typeof GROUPS)[number];

export const GROUP_LABEL: Record<Group, string> = {
  chest: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps', biceps: 'Biceps', forearms: 'Forearms', back: 'Back',
  traps: 'Traps', abs: 'Abs', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves',
};

// Keyword → group, checked against the guide's muscle list ("Chest, front delts, triceps").
const WORDS: [RegExp, Group][] = [
  [/chest|pec/, 'chest'],
  [/delt|shoulder/, 'shoulders'],
  [/tricep/, 'triceps'],
  [/bicep|brachialis/, 'biceps'],
  [/forearm/, 'forearms'],
  [/\blats?\b|back/, 'back'],
  [/trap/, 'traps'],
  [/\babs\b|oblique|core/, 'abs'],
  [/glute/, 'glutes'],
  [/quad/, 'quads'],
  [/hamstring/, 'hamstrings'],
  [/calf|calves/, 'calves'],
];

// For exercises you add yourself (no guide): guess from the name. First match wins.
const NAME_RULES: [RegExp, Group[], Group[]][] = [
  [/calf/, ['calves'], []],
  [/leg curl|hamstring|nordic|good morning/, ['hamstrings'], ['glutes']],
  [/leg ext/, ['quads'], []],
  [/hip thrust|glute|kickback|bridge/, ['glutes'], ['hamstrings']],
  [/deadlift|\brdl\b/, ['hamstrings', 'glutes'], ['back']],
  [/squat|lunge|leg press|step.?up|hack/, ['quads', 'glutes'], ['hamstrings']],
  [/wrist/, ['forearms'], []],
  [/hammer|reverse.*curl/, ['biceps', 'forearms'], []],
  [/curl/, ['biceps'], ['forearms']],
  [/shrug/, ['traps'], []],
  [/upright row/, ['shoulders', 'traps'], []],
  [/pull.?up|chin.?up|pulldown|pull.?down|row|pullover|lat\b/, ['back'], ['biceps']],
  [/pressdown|push.?down|skull|tricep|kick.?back|extension/, ['triceps'], []],
  [/lateral raise|front raise|rear delt|face pull|reverse fl/, ['shoulders'], []],
  [/overhead press|shoulder press|military|arnold|\bohp\b/, ['shoulders'], ['triceps']],
  [/dip/, ['chest', 'triceps'], ['shoulders']],
  [/fly|flye|crossover|pec deck/, ['chest'], []],
  [/bench|chest press|push.?up|press/, ['chest'], ['triceps', 'shoulders']],
  [/crunch|plank|leg raise|sit.?up|ab |abs|oblique|wood.?chop|twist|rollout|mountain climber/, ['abs'], []],
];

export interface Targets { primary: Group[]; secondary: Group[] }

const cache = new Map<string, Targets>();

export function musclesFor(id: string, name: string): Targets {
  const k = `${id}|${name}`;
  const hit = cache.get(k);
  if (hit) return hit;
  let out: Targets = { primary: [], secondary: [] };
  const g = GUIDES[id];
  if (g) {
    const parts = g.muscles.toLowerCase().split(/,|\band\b/).map((s) => s.trim()).filter(Boolean);
    const found: Group[] = [];
    for (const p of parts) {
      for (const [re, grp] of WORDS) if (re.test(p) && !found.includes(grp)) found.push(grp);
    }
    out = { primary: found.slice(0, 1), secondary: found.slice(1) };
    // Compound pulls with "lats" also train biceps a bit; presses hit shoulders.
    if (found[0] === 'back' && !found.includes('biceps') && /row|pulldown/.test(id)) out.secondary.push('biceps');
  } else {
    const n = name.toLowerCase();
    const rule = NAME_RULES.find(([re]) => re.test(n));
    if (rule) out = { primary: rule[1], secondary: rule[2] };
  }
  cache.set(k, out);
  return out;
}

export type Volume = Record<Group, number>;
const zero = (): Volume => Object.fromEntries(GROUPS.map((g) => [g, 0])) as Volume;

/** Working sets per muscle group. A set counts 1 for the main muscle and ½ for helpers. */
export function volume(sessions: Session[]): Volume {
  const v = zero();
  for (const s of sessions) {
    if (!s.finishedAt || s.skipped) continue;
    for (const set of s.sets) {
      const t = musclesFor(set.exerciseId, set.name);
      t.primary.forEach((g) => (v[g] += 1));
      t.secondary.forEach((g) => (v[g] += 0.5));
    }
  }
  return v;
}

const DAY = 864e5;

/** Sets per group in each of the last `weeks` 7-day windows, oldest first, ending today. */
export function weeklyVolume(sessions: Session[], weeks = 6, now = Date.now()) {
  const end = dayStart(now) + DAY;
  return Array.from({ length: weeks }, (_, i) => {
    const to = end - (weeks - 1 - i) * 7 * DAY;
    const from = to - 7 * DAY;
    return { from, to, v: volume(sessions.filter((s) => s.startedAt >= from && s.startedAt < to)) };
  });
}

/** Typical productive range of weekly sets per muscle for building/keeping muscle. */
export const SWEET_SPOT: [number, number] = [10, 20];
