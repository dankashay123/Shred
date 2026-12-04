import { useEffect, useRef } from 'react';
import { haptic } from '../lib/feedback';
import { Icon } from './Icon';
import { reducedMotion } from './Motion';

interface Props {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step: number;
  min?: number;
  decimal?: boolean;
  /** Custom +/- (e.g. jump to the next load your gym can make). */
  next?: (value: number, dir: 1 | -1) => number;
}

export function Stepper({ label, value, onChange, step, min = 0, decimal, next }: Props) {
  const set = (n: number) => { haptic(8); onChange(Math.max(min, Math.round(n * 10) / 10)); };
  // Odometer roll: the number slides in from the direction it moved.
  const ref = useRef<HTMLInputElement>(null);
  const prev = useRef(value);
  useEffect(() => {
    const el = ref.current, was = prev.current;
    prev.current = value;
    if (!el || was === value || document.activeElement === el || reducedMotion() || !el.animate) return;
    const d = value > was ? 1 : -1;
    el.animate([{ transform: `translateY(${d * 38}%)`, opacity: 0, filter: 'blur(3px)' }, { transform: 'none', opacity: 1, filter: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, [value]);
  return (
    <div className="stepper">
      <div className="lbl">{label}</div>
      <input
        ref={ref}
        aria-label={label}
        inputMode={decimal ? 'decimal' : 'numeric'}
        value={Number.isFinite(value) ? String(value) : ''}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const n = parseFloat(e.target.value.replace(',', '.'));
          onChange(Number.isFinite(n) ? n : 0);
        }}
      />
      <div className="pm">
        <button aria-label={`Decrease ${label}`} onClick={() => set(next ? next(value, -1) : value - step)}><Icon name="minus" size={24} /></button>
        <button aria-label={`Increase ${label}`} onClick={() => set(next ? next(value, 1) : value + step)}><Icon name="plus" size={24} /></button>
      </div>
    </div>
  );
}
