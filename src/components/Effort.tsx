// Effort = reps left in the tank (RIR). 0 means you hit failure.
export const EFFORTS = [
  { rir: 0, label: 'Failure' },
  { rir: 1, label: '1 left' },
  { rir: 2, label: '2 left' },
  { rir: 3, label: '3+ left' },
];

export const effortLabel = (rir: number) => EFFORTS.find((e) => e.rir === rir)?.label ?? '';

export function EffortPicker({ value, onChange }: { value: number | undefined; onChange: (v: number | undefined) => void }) {
  return (
    <div className="effort">
      <span className="eyebrow">Effort</span>
      <div className="effort-opts">
        {EFFORTS.map((e) => (
          <button key={e.rir} className={value === e.rir ? 'on' : ''} onClick={() => onChange(value === e.rir ? undefined : e.rir)}>
            {e.label}
          </button>
        ))}
      </div>
    </div>
  );
}
