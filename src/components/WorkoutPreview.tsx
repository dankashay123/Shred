import { useMemo } from 'react';
import type { Workout } from '../data/program';
import type { Session } from '../lib/db';
import { fmtRange, suggestWeight } from '../lib/logic';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** A look at a workout before you start it: every exercise, its sets and reps, and a starting weight. */
export function WorkoutPreview({ open, onClose, workout, label, sessions, doneOn, blocked, onStart }: {
  open: boolean; onClose: () => void; workout: Workout | null; label: string; sessions: Session[];
  doneOn?: number; blocked: boolean; onStart: () => void;
}) {
  const history = useMemo(() => sessions.filter((s) => s.finishedAt && !s.deload), [sessions]);
  if (!workout) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const sets = workout.exercises.reduce((a, e) => a + e.sets, 0);
  return (
    <Sheet open={open} onClose={onClose} title={workout.title}>
      <div className="eyebrow" style={{ marginTop: -6 }}>{label}</div>
      <div className="chips" style={{ margin: '12px 0 0' }}>
        {workout.exercises[0] && <span className="chip accent">{fmtRange(workout.exercises[0].reps)} reps</span>}
        <span className="chip">{workout.focus}</span>
        <span className="chip">{workout.exercises.length} exercises · {sets} sets</span>
      </div>
      {doneOn && <p className="muted" style={{ fontSize: 13, margin: '12px 0 0' }}><Icon name="check" size={13} /> Done {new Date(doneOn).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}. Starting it again logs a second session.</p>}
      <div className="wpv">
        {workout.exercises.map((e, i) => {
          const w = suggestWeight(history, e.id, e.reps)?.weight;
          return (
            <div key={e.id} className="wpv-row" style={{ animationDelay: `${i * 40}ms` }}>
              <span className="n">{i + 1}</span>
              <span className="nm">{e.name}<span className="faint">{e.sets} × {fmtRange(e.reps)}</span></span>
              {w ? <b>{w}<small>lb</small></b> : <span className="faint" style={{ fontSize: 12 }}>new</span>}
            </div>
          );
        })}
      </div>
      <p className="faint" style={{ fontSize: 12, margin: '8px 0 0' }}>Weights are where you'd start, from what you've lifted before.</p>
      <button className="btn big" style={{ marginTop: 16 }} disabled={blocked} onClick={onStart}>
        {blocked ? 'Finish your current workout first' : doneOn ? 'Start it again' : 'Start workout'}
      </button>
    </Sheet>
  );
}
