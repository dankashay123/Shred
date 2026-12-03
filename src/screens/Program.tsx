import { useState } from 'react';
import { CARDIO_OPTIONS, DROPSET_HOW, PROGRAM } from '../data/program';
import type { Session } from '../lib/db';
import { fmtRange, key, position } from '../lib/logic';
import { Icon } from '../components/Icon';
import { GuideSheet } from '../components/GuideSheet';

export function Program({ sessions, round }: { sessions: Session[]; round: number }) {
  const pos = position(sessions, round);
  const [week, setWeek] = useState(pos.week);
  const [open, setOpen] = useState<number | null>(null);
  const [guide, setGuide] = useState<{ id: string; name: string } | null>(null);
  const wk = PROGRAM[week - 1];

  return (
    <div className="screen">
      <div className="topline">
        <h1 className="h1">Program</h1>
        <span className="chip">{wk.phase === 1 ? 'Phase 1' : 'Phase 2'}</span>
      </div>

      <div className="seg">
        {PROGRAM.map((w) => (
          <button key={w.week} className={w.week === week ? 'on' : ''} onClick={() => { setWeek(w.week); setOpen(null); }}>
            W{w.week}
          </button>
        ))}
      </div>

      {wk.dropset && (
        <div className="banner" style={{ marginTop: 14 }}>
          <span className="chip drop" style={{ flexShrink: 0 }}><Icon name="flame" size={14} /></span>
          <div><b>Last set of every exercise:</b> cardio-accelerated rest-pause dropset. {DROPSET_HOW}</div>
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        {wk.workouts.map((w) => {
          const done = pos.doneSet.has(key(week, w.index));
          const isOpen = open === w.index;
          return (
            <div className="card" key={w.index}>
              <button className="wo-head" onClick={() => setOpen(isOpen ? null : w.index)}>
                <span className={`idx ${done ? 'done' : ''}`}>{done ? <Icon name="check" /> : w.index}</span>
                <span style={{ flex: 1 }}>
                  <span className="display" style={{ fontSize: 15, display: 'block', lineHeight: 1.25 }}>{w.title}</span>
                  <span className="muted" style={{ fontSize: 13 }}>{w.focus} · {w.exercises.length} exercises · {fmtRange(w.exercises[0].reps)}</span>
                </span>
                <span style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }}><Icon name="chevron" /></span>
              </button>
              {isOpen && (
                <table className="extable">
                  <tbody>
                    {w.exercises.map((e) => (
                      <tr key={e.id} onClick={() => setGuide({ id: e.id, name: e.name })} style={{ cursor: 'pointer' }}>
                        <td>{e.name}{e.note && <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>{e.note}</div>}</td>
                        <td className="r"><b>{e.sets}</b> × {fmtRange(e.reps)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          );
        })}
      </div>

      <p className="faint" style={{ fontSize: 12.5, textAlign: 'center', marginTop: 10 }}>Tap any exercise for form cues.</p>

      <GuideSheet exId={guide?.id ?? null} name={guide?.name ?? ''} onClose={() => setGuide(null)} />

      <div className="h2">How it works</div>
      <div className="card prose">
        <p><b>Cardio acceleration</b> replaces rest. Lift one set, then immediately do a minute of cardio (running in place, jump rope, step-ups…) before the next set. If a full minute is too much at first, start at 30 s and build up in Settings.</p>
        <p><b>Rep ranges rotate weekly.</b> Multi-joint days go 9–11 → 6–8 → 2–5. Single-joint days go 12–15 → 16–20 → 21–30. The app suggests a starting weight for each new range from what you lifted before.</p>
        <p style={{ marginBottom: 0 }}><b>No fixed rest day.</b> Do the workouts in order and take a day off whenever you need it.</p>
      </div>

      <div className="h2">Cardio moves</div>
      <div className="chips">
        {CARDIO_OPTIONS.map((c) => <span key={c} className="chip">{c}</span>)}
      </div>
    </div>
  );
}
