import { useMemo, useState } from 'react';
import type { Session } from '../lib/db';
import { BAR, GYM, equipOf, snapLoad, stepLoad } from '../lib/gear';
import { planNextRound } from '../lib/round-plan';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** Review and adjust starting weights before running the 6 weeks again. */
export function RoundPlanSheet({ open, onClose, sessions, round, onStart }: {
  open: boolean; onClose: () => void; sessions: Session[]; round: number;
  onStart: (weights: Record<string, number>) => void;
}) {
  const plan = useMemo(() => planNextRound(sessions, round, (w, ex) => snapLoad(w, equipOf(ex.id, ex.name), GYM, BAR)), [sessions, round]);
  const [edits, setEdits] = useState<Record<string, number>>({});
  const all = plan.flatMap((w) => w.lifts);
  const weightOf = (id: string, d: number) => edits[id] ?? d;
  const bump = (id: string, name: string, cur: number, dir: 1 | -1) =>
    setEdits({ ...edits, [id]: Math.max(0, stepLoad(cur, dir, equipOf(id, name), GYM, BAR)) });
  const up = all.filter((l) => l.was != null && weightOf(l.id, l.next) > l.was).length;

  return (
    <Sheet open={open} onClose={onClose} title={`Round ${round + 1} plan`}>
      <p className="muted" style={{ fontSize: 14, marginTop: -6, lineHeight: 1.45 }}>
        Week 1 starting weights, from your best set of round {round}. {up > 0 ? `${up} lift${up === 1 ? '' : 's'} start heavier than last time.` : ''} Adjust any of them; the app uses these until you log the lift.
      </p>
      {plan.length === 0 && <p className="muted" style={{ fontSize: 14 }}>No weighted sets in round {round} yet, so week 1 starts from your history as usual.</p>}
      {plan.map((w) => (
        <div key={w.index} style={{ marginTop: 16 }}>
          <div className="eyebrow" style={{ marginBottom: 6 }}>Workout {w.index} · {w.title}</div>
          <div className="card" style={{ padding: '4px 14px' }}>
            {w.lifts.map((l) => {
              const cur = weightOf(l.id, l.next);
              return (
                <div key={l.id} className="rprow">
                  <div className="nm">
                    {l.name}
                    <span className="faint">{l.was != null ? `was ${l.was} lb` : 'new in week 1'} · {l.reps[0]}–{l.reps[1]} reps</span>
                  </div>
                  <button className="edicon" aria-label={`Lighter ${l.name}`} onClick={() => bump(l.id, l.name, cur, -1)}><Icon name="minus" size={14} /></button>
                  <b className={l.was != null && cur > l.was ? 'upv' : ''}>{cur}</b>
                  <button className="edicon" aria-label={`Heavier ${l.name}`} onClick={() => bump(l.id, l.name, cur, 1)}><Icon name="plus" size={14} /></button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <button className="btn big" style={{ marginTop: 18 }} onClick={() => onStart(Object.fromEntries(all.map((l) => [l.id, weightOf(l.id, l.next)])))}>
        Start round {round + 1}
      </button>
    </Sheet>
  );
}
