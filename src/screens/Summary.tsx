import { labelFor, workoutOf } from '../lib/plan';
import { db, type Session } from '../lib/db';
import { useState } from 'react';
import { position, prsIn, sessionStats } from '../lib/logic';
import { Icon } from '../components/Icon';
import { CountUp } from '../components/Motion';
import { SessionTimeline } from '../components/Timeline';
import { prsInSession, rangeText } from '../lib/prwall';
import { shareCard } from '../lib/shareCard';
import { workoutResults } from '../lib/history';
import { effortLabel } from '../components/Effort';

const clock = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const setText = (x: { weight: number; reps: number }) => `${x.weight || 'BW'}×${x.reps}`;

export function Summary({ session, all, round, track, onClose }: { session: Session; all: Session[]; round: number; track: 'shred' | 'custom'; onClose: () => void }) {
  const st = sessionStats(session);
  const prs = prsIn(session, all);
  const records = prsInSession(session, all);
  const pos = position(all, round, track);
  const next = pos.finished ? null : workoutOf(pos.week, pos.workout, pos.plan);
  const results = workoutResults(session, all);
  const compared = results.filter((r) => r.change != null);
  const wins = compared.filter((r) => r.change! > 0.5);
  const [note, setNote] = useState(session.note ?? '');
  const saveNote = () => { const n = note.trim(); if (n !== (session.note ?? '')) void db.sessions.update(session.id!, { note: n || undefined }); };
  return (
    <div className="wk summary-in">
      <div className="wk-body">
        <div className="done-hero">
          <div className="singularity" aria-hidden="true" />
          <div className="eyebrow">{labelFor(session)}</div>
          <div className="big" style={{ marginTop: 12 }}>Workout<br /><span>done.</span></div>
        </div>
        <div className="stats" style={{ marginTop: 20 }}>
          <div className="stat rise" style={{ animationDelay: '350ms' }}><div className="eyebrow">Time</div><div className="v"><CountUp value={st.minutes} delay={350} /><small>min</small></div></div>
          <div className="stat rise" style={{ animationDelay: '450ms' }}><div className="eyebrow">Reps</div><div className="v"><CountUp value={session.sets.reduce((a, x) => a + x.reps, 0)} delay={450} /></div></div>
          <div className="stat rise" style={{ animationDelay: '550ms' }}><div className="eyebrow">Sets</div><div className="v"><CountUp value={st.sets} delay={550} /></div></div>
          <div className="stat rise" style={{ animationDelay: '650ms' }}><div className="eyebrow">Volume</div><div className="v"><CountUp value={st.volume} delay={650} ms={1200} /><small>lb</small></div></div>
        </div>
        <div className="notebox">
          <span className="eyebrow">Workout note</span>
          <input className="textin" maxLength={140} placeholder="e.g. Left shoulder tight. Gym packed." value={note}
            onChange={(e) => setNote(e.target.value)} onBlur={saveNote} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </div>
        {compared.length > 0 && (
          <div className={`wins ${wins.length === compared.length ? 'all' : ''}`}>
            <b>{wins.length}/{compared.length}</b>
            <span>{wins.length === compared.length ? 'Beat last time on every lift.' : wins.length ? `lifts beat last time${prs.length ? `, ${prs.length} all-time best${prs.length === 1 ? '' : 's'}` : ''}.` : 'lifts beat last time. Normal on a tough day. The next one counts.'}</span>
          </div>
        )}
        {results.length > 0 && (
          <>
            <div className="h2">Timeline</div>
            <div className="timeline">
              {results.map((r) => (
                <div key={r.key} className="tlrow">
                  <span className="tlt">{clock(r.start - session.startedAt)}</span>
                  <div className="tlbody">
                    <div className="spread" style={{ alignItems: 'flex-start', gap: 10 }}>
                      <b>{r.name}</b>
                      {r.pr ? <span className="chip accent"><Icon name="trophy" size={12} /> Best ever</span>
                        : r.change != null ? <span className={`chip ${r.change > 0.5 ? 'accent' : ''}`}>{r.change > 0.5 ? '▲' : r.change < -0.5 ? '▼' : '='} {Math.abs(r.change).toFixed(0)}%</span>
                        : <span className="chip">First time</span>}
                    </div>
                    <div className="tlsets">{r.sets.map((x, i) => <span key={i} className={x === r.best ? 'top' : ''}>{setText(x)}{x.stages?.length ? '+drop' : ''}</span>)}</div>
                    {r.prev && <div className="faint" style={{ fontSize: 12 }}>Last time {setText(r.prev.best)}{r.prev.best.rir != null ? ` (${effortLabel(r.prev.best.rir).toLowerCase()})` : ''} on {new Date(r.prev.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</div>}
                  </div>
                </div>
              ))}
              {session.finishedAt && <div className="tlrow end"><span className="tlt">{clock(session.finishedAt - session.startedAt)}</span><div className="tlbody"><b>Done</b></div></div>}
            </div>
          </>
        )}
        {session.sets.length > 1 && <><div className="h2">Timeline</div><SessionTimeline session={session} /></>}
        {records.length > 0 && (
          <>
            <div className="h2">New records</div>
            {records.map((p) => (
              <div className={`pr ${p.kind}`} key={p.key + p.bucket[0]}>
                <Icon name="trophy" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{p.name}</div>
                  <div className="faint" style={{ fontSize: 12, fontFamily: 'var(--mono)', marginTop: 2 }}>
                    {p.kind === 'max' ? 'Best ever' : `Best at ${rangeText(p)}`}{p.prev ? ` · was ${p.prev.weight}×${p.prev.reps}` : ''}
                  </div>
                </div>
                <div className="num">{p.set.weight} × {p.set.reps}</div>
              </div>
            ))}
          </>
        )}
        {next && (
          <div className="card" style={{ marginTop: 24 }}>
            <div className="eyebrow">Next up · {labelFor({ week: pos.week, workout: pos.workout, plan: pos.plan === 'custom' ? 'custom' : undefined })}</div>
            <div className="display" style={{ fontSize: 17, marginTop: 8 }}>{next.title}</div>
          </div>
        )}
      </div>
      <div className="wk-foot">
        <button className="btn sm ghost" style={{ marginBottom: 10 }} onClick={() => shareCard(session, prs, { won: wins.length, of: compared.length })}>
          <Icon name="share" size={18} /> Share card
        </button>
        <button className="btn big" onClick={() => { saveNote(); onClose(); }}>Done</button>
      </div>
    </div>
  );
}
