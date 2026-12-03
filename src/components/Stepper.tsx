import { Icon } from './Icon';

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
  const set = (n: number) => onChange(Math.max(min, Math.round(n * 10) / 10));
  return (
    <div className="stepper">
      <div className="lbl">{label}</div>
      <input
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
