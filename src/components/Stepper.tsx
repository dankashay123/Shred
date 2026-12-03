import { Icon } from './Icon';

interface Props {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step: number;
  min?: number;
  decimal?: boolean;
}

export function Stepper({ label, value, onChange, step, min = 0, decimal }: Props) {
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
        <button aria-label={`Decrease ${label}`} onClick={() => set(value - step)}><Icon name="minus" size={24} /></button>
        <button aria-label={`Increase ${label}`} onClick={() => set(value + step)}><Icon name="plus" size={24} /></button>
      </div>
    </div>
  );
}
