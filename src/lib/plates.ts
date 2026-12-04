import { roundTo } from './logic';

export const PLATES = [45, 25, 10, 5, 2.5]; // LA Fitness has no 35s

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
  if (Math.abs(loaded - total) < 1e-9) return { perSide, loaded, exact: true };
  // Greedy missed (e.g. 50 a side with 45/35/25/15 plates): find the fewest plates that make it exactly.
  const exact = fewestPlates((total - bar) / 2, plates);
  return exact ? { perSide: exact, loaded: total, exact: true } : { perSide, loaded, exact: false };
}

function fewestPlates(side: number, plates: number[]): number[] | null {
  const u = 0.625, n = Math.round(side / u);
  if (Math.abs(n * u - side) > 1e-9 || n > 1600) return null;
  const sizes = plates.map((p) => Math.round(p / u));
  const best = new Array<number>(n + 1).fill(Infinity), from = new Array<number>(n + 1).fill(-1);
  best[0] = 0;
  for (let i = 1; i <= n; i++) for (let k = 0; k < sizes.length; k++) {
    const s = sizes[k];
    if (s <= i && best[i - s] + 1 < best[i]) { best[i] = best[i - s] + 1; from[i] = k; }
  }
  if (!Number.isFinite(best[n])) return null;
  const out: number[] = [];
  for (let i = n; i > 0; i -= sizes[from[i]]) out.push(plates[from[i]]);
  return out.sort((a, b) => b - a);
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
