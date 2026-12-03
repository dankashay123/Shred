import { useState } from 'react';
import type { SetLog, Stage } from '../lib/db';
import { Stepper } from './Stepper';
import { EffortPicker } from './Effort';

/** Edit weight/reps of a logged set, including rest-pause dropset stages. */
export function SetEditor({ set, onSave, onDelete, onCancel }: {
  set: SetLog;
  onSave: (s: SetLog) => void;
  onDelete: () => void;
  onCancel?: () => void;
}) {
  const [weight, setWeight] = useState(set.weight);
  const [reps, setReps] = useState(set.reps);
  const [stages, setStages] = useState<Stage[]>(set.stages ?? []);
  const [rir, setRir] = useState<number | undefined>(set.rir);
  const setStage = (i: number, patch: Partial<Stage>) =>
    setStages(stages.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  return (
    <div>
      <div className="eyebrow" style={{ marginBottom: 8 }}>{set.name} · set {set.set}</div>
      <div className="steppers" style={{ marginTop: 0 }}>
        <Stepper label="Weight · lb" value={weight} onChange={setWeight} step={5} decimal />
        <Stepper label="Reps" value={reps} onChange={setReps} step={1} />
      </div>
      {!stages.length && <EffortPicker value={rir} onChange={setRir} />}
      {stages.map((st, i) => (
        <div key={i} style={{ marginTop: 14 }}>
          <div className="spread">
            <div className="eyebrow" style={{ color: 'var(--drop)' }}>Dropset stage {i + 2}</div>
            <button className="chip" onClick={() => setStages(stages.filter((_, j) => j !== i))}>Remove</button>
          </div>
          <div className="steppers" style={{ marginTop: 8 }}>
            <Stepper label="Weight · lb" value={st.weight} onChange={(n) => setStage(i, { weight: n })} step={5} decimal />
            <Stepper label="Reps" value={st.reps} onChange={(n) => setStage(i, { reps: n })} step={1} />
          </div>
        </div>
      ))}
      <div className="stack" style={{ marginTop: 16 }}>
        <button className="btn sm" onClick={() => onSave({ ...set, weight, reps, stages: stages.length ? stages : undefined, rir })}>Save</button>
        {onCancel && <button className="btn sm ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn sm danger" onClick={onDelete}>Delete set</button>
      </div>
    </div>
  );
}

/** Remove one set and renumber the later sets of the same exercise. */
export function removeSet(sets: SetLog[], index: number): SetLog[] {
  const removed = sets[index];
  return sets
    .filter((_, i) => i !== index)
    .map((s) => (s.exerciseId === removed.exerciseId && s.set > removed.set ? { ...s, set: s.set - 1 } : s));
}
