import { roundTo } from './logic';

export const PLATES = [45, 35, 25, 10, 5, 2.5];

/** Exercises loaded on a standard bar, where a per-side plate breakdown helps. */
const BARBELL = new Set([
  'bench-press', 'incline-bench-press', 'close-grip-bench-press', 'squat', 'deadlift',
  'barbell-shoulder-press', 'barbell-bent-over-row', 'barbell-shrug', 'barbell-curl',
  'barbell-or-ez-bar-preacher-curl', 'reverse-grip-barbell-curl', 'reverse-grip-barbell-or-ez-bar-curl',
  'barbell-wrist-curl', 'barbell-front-raise', 'seated-barbell-curl', 'behind-the-back-wrist-curl',
]);

export const isBarbell = (id: string) => BARBELL.has(id);

/** Greedy plate breakdown per side. Returns the plates and the weight actually loaded. */
export function plateMath(total: number, bar = 45, plates = PLATES) {
  if (total <= bar) return { perSide: [] as number[], loaded: bar, exact: total === bar };
  let side = (total - bar) / 2;
  const perSide: number[] = [];
  for (const p of plates) {
    while (side >= p - 1e-9) {
      perSide.push(p);
      side -= p;
    }
  }
  const loaded = bar + 2 * perSide.reduce((a, b) => a + b, 0);
  return { perSide, loaded, exact: Math.abs(loaded - total) < 1e-9 };
}

export interface WarmupSet { weight: number; reps: number }

/**
 * Warm-up ramp before the first working set. Heavier weeks get more, smaller jumps.
 * Weights are rounded to 5 lb and never go below the empty bar for barbell lifts.
 */
export function warmups(working: number, repsHigh: number, barbell: boolean, bar = 45): WarmupSet[] {
  if (working <= 0) return [];
  const ramp: [number, number][] =
    repsHigh <= 5 ? [[0.4, 8], [0.6, 5], [0.75, 3], [0.85, 1]]
    : repsHigh <= 8 ? [[0.5, 8], [0.7, 5], [0.85, 2]]
    : [[0.5, 10], [0.75, 5]];
  const floor = barbell ? bar : 5;
  const out: WarmupSet[] = [];
  if (barbell && working > bar * 1.5) out.push({ weight: bar, reps: 10 });
  for (const [pct, reps] of ramp) {
    const w = Math.max(floor, roundTo(working * pct));
    if (w >= working) continue;
    if (out.length && out[out.length - 1].weight >= w) continue;
    out.push({ weight: w, reps });
  }
  return out;
}
