import { useEffect, useRef, useState } from 'react';

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up from 0 to `value` when it first shows (and eases to new values after). */
export function CountUp({ value, decimals = 0, delay = 0, ms = 900, format }: { value: number; decimals?: number; delay?: number; ms?: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    if (reducedMotion()) { setShown(value); return; }
    let raf = 0;
    const start = performance.now() + delay;
    const a = from.current;
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / ms));
      const e = 1 - Math.pow(1 - p, 3);
      const v = a + (value - a) * e;
      from.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, delay, ms]);
  const n = Number(shown.toFixed(decimals));
  return <>{format ? format(n) : n.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

/** Small progress ring, e.g. workouts done out of 36. */
export function Ring({ value, max, size = 22 }: { value: number; max: number; size?: number }) {
  const r = (size - 4) / 2, c = 2 * Math.PI * r;
  const p = max ? Math.min(1, value / max) : 0;
  return (
    <svg className="wring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} className="wring-bg" />
      <circle cx={size / 2} cy={size / 2} r={r} className="wring-fg" strokeDasharray={c} style={{ ['--off' as string]: String(c * (1 - p)), ['--c' as string]: String(c) }}
        transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
}
