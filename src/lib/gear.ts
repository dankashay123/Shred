// Your gym's equipment, and snapping suggested weights to loads you can actually set up.
import { isBarbell } from './plates';

export interface Gear {
  plates: number[]; // plate sizes available (lb), any number of each
  dbStep: number; // dumbbell rack increments
  dbMax: number; // heaviest dumbbell
  stackStep: number; // cable / machine pin-stack increments
}

/** A standard commercial gym (LA Fitness): 45 lb bars, 45/25/10/5/2.5 plates (no 35s), dumbbells in 5s, 5 lb stack steps. */
export const GYM: Gear = { plates: [45, 25, 10, 5, 2.5], dbStep: 5, dbMax: 120, stackStep: 5 };
export const DEFAULT_GEAR = GYM;
export const BAR = 45;

/** Plate-loaded machines with no bar, loaded the same on both sides (LA Fitness dip machine). */
export const isTwoSided = (name: string) => /\bdips?\b/i.test(name) && /machine|plate|loaded/i.test(name);

/** How an exercise is loaded. */
export type Equip = 'barbell' | 'plates' | 'oneside' | 'dumbbell' | 'stack' | 'fixedStraight' | 'fixedEz' | 'other';

/**
 * Pre-weighted bars on the rack (LA Fitness "Iron Grip"): the number on the end is the whole
 * weight. Straight and EZ-curl bars, 20 to 110 lb in 10s.
 */
export const FIXED_BARS = [20, 30, 40, 50, 60, 70, 80, 90, 100, 110];
export const isFixed = (e: Equip) => e === 'fixedStraight' || e === 'fixedEz';
export const FIXED_NAME: Record<'fixedStraight' | 'fixedEz', string> = { fixedStraight: 'straight bar', fixedEz: 'EZ bar' };

/** How you told the app a lift is loaded (overrides the guess from its name). */
export type LoadAs = 'barbell' | 'fixedStraight' | 'fixedEz' | 'both' | 'oneside' | 'stack' | 'dumbbell' | 'body';
export const LOAD_LABEL: Record<LoadAs, string> = {
  barbell: 'Barbell (45 lb bar + plates)', fixedStraight: 'Fixed-weight straight bar', fixedEz: 'Fixed-weight EZ bar',
  both: 'Plates on both sides, no bar', oneside: 'Plates on one side', stack: 'Pin stack', dumbbell: 'Dumbbells', body: 'Bodyweight + added weight',
};
const LOAD_EQUIP: Record<LoadAs, Equip> = { barbell: 'barbell', fixedStraight: 'fixedStraight', fixedEz: 'fixedEz', both: 'plates', oneside: 'oneside', stack: 'stack', dumbbell: 'dumbbell', body: 'other' };
export const equipFromLoad = (l: LoadAs) => LOAD_EQUIP[l];
/** The loading the app guesses from the name. */
export function loadGuess(id: string, name: string): LoadAs {
  const e = equipOf(id, name);
  return e === 'barbell' ? 'barbell' : e === 'plates' ? 'both' : e === 'oneside' ? 'oneside' : e === 'stack' ? 'stack' : e === 'dumbbell' ? 'dumbbell' : 'body';
}

export function equipOf(id: string, name: string): Equip {
  const n = name.toLowerCase();
  if (isTwoSided(name)) return 'plates';
  if (/dumbbell|\bdb\b|kettlebell|goblet|lunge|step-?up/.test(n)) return 'dumbbell';
  if (/smith|leg press|hack squat|hip thrust|t-bar|plate/.test(n)) return 'plates';
  if (/cable|machine|pulldown|pressdown|push-?down|crossover|rope|pec deck|leg curl|leg extension|seated calf|lat pull|row machine|face pull|woodchop|calf raise/.test(n)) return 'stack';
  if (isBarbell(id) || /barbell|ez-?bar|bench press|squat|deadlift|\brow\b|shrug|curl|press/.test(n)) return 'barbell';
  return 'other'; // bodyweight moves with added weight (dips, leg raises…)
}

/** Every total you can load on a bar of weight `bar` with these plates (pairs, any count). */
function reachable(gear: Gear, bar: number, max = 1000): number[] {
  const unit = 1.25 / 2; // work in per-side 0.625 lb units
  const sizes = gear.plates.filter((p) => p > 0).map((p) => Math.round(p / unit));
  const limit = Math.round((max - bar) / 2 / unit);
  const ok = new Uint8Array(limit + 1);
  ok[0] = 1;
  for (let i = 1; i <= limit; i++) for (const s of sizes) if (s <= i && ok[i - s]) { ok[i] = 1; break; }
  const out: number[] = [];
  for (let i = 0; i <= limit; i++) if (ok[i]) out.push(bar + 2 * i * unit);
  return out;
}
const cache = new Map<string, number[]>();
const totals = (gear: Gear, bar: number) => {
  const k = `${gear.plates.join(',')}|${bar}`;
  let t = cache.get(k);
  if (!t) { t = reachable(gear, bar); cache.set(k, t); }
  return t;
};

const nearest = (list: number[], w: number) => list.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a), list[0]);
const roundStep = (w: number, step: number) => Math.round(w / step) * step;

/** Snap a weight to the closest load this gym can make for that kind of exercise. */
export function snapLoad(w: number, equip: Equip, gear: Gear, bar: number): number {
  if (!(w > 0)) return 0;
  switch (equip) {
    case 'barbell':
      // Lighter than the bar: fixed barbells / EZ bars, so plain 5s.
      return w < bar ? Math.max(5, roundStep(w, 5)) : nearest(totals(gear, bar), w);
    case 'plates':
      return nearest(totals(gear, 0), w) || Math.max(5, roundStep(w, 5));
    case 'oneside':
      return nearest(totals(gear, 0).map((t) => t / 2), w) || Math.max(2.5, roundStep(w, 2.5));
    case 'dumbbell':
      return Math.min(gear.dbMax, Math.max(gear.dbStep, roundStep(w, gear.dbStep)));
    case 'stack':
      return Math.max(gear.stackStep, roundStep(w, gear.stackStep));
    case 'fixedStraight':
    case 'fixedEz':
      return nearest(FIXED_BARS, w);
    default:
      return Math.max(0, roundStep(w, 5));
  }
}

/** The +/− step for the weight stepper: the smallest real jump on that equipment. */
export function stepFor(equip: Equip, gear: Gear): number {
  const small = Math.min(...gear.plates.filter((p) => p > 0));
  switch (equip) {
    case 'barbell':
    case 'plates':
      return Number.isFinite(small) ? small * 2 : 5;
    case 'oneside':
      return Number.isFinite(small) ? small : 5;
    case 'dumbbell': return gear.dbStep;
    case 'stack': return gear.stackStep;
    case 'fixedStraight':
    case 'fixedEz': return 10;
    default: return 5;
  }
}

/** Next load up (or down) from `w` on this equipment. */
export function stepLoad(w: number, dir: 1 | -1, equip: Equip, gear: Gear, bar: number): number {
  const step = stepFor(equip, gear);
  let next = snapLoad(w + dir * step, equip, gear, bar);
  for (let i = 2; next === w && i < 6; i++) next = snapLoad(w + dir * step * i, equip, gear, bar);
  return next;
}
