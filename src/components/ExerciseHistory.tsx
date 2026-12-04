import { useState } from 'react';
import { db, getSettings, type Session, type SetLog } from '../lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { StandingLine } from './Standards';
import { fmtDur } from '../lib/weekcheck';
import { restTrend } from '../lib/rest-trend';
import { exerciseHistory, plateauOf, type HistPoint, type Plateau } from '../lib/history';
import { REP_BUCKETS, bucketLabel } from '../lib/stats';
import { effortLabel } from './Effort';
import { SetEditor, removeSet } from './SetEditor';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

const fmtDate = (t: number, y = false) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(y ? { year: 'numeric' } : {}) });
const setText = (x: SetLog) => `${x.weight || 'BW'} × ${x.reps}${x.stages?.length ? ` → ${x.stages.map((s) => `${s.weight || 'BW'}×${s.reps}`).join(' → ')}` : ''}`;

function Chart({ points }: { points: HistPoint[] }) {
  if (points.length < 2) return null;
  const W = 340, H = 150, L = 34, R = 8, T = 10, B = 22;
  const vals = points.map((p) => p.e1);
  const lo = Math.floor((Math.min(...vals) * 0.97) / 5) * 5, hi = Math.ceil((Math.max(...vals) * 1.02) / 5) * 5;
  const t0 = points[0].session.startedAt, t1 = points[points.length - 1].session.startedAt;
  const x = (t: number) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - T - B);
  const best = Math.max(...vals);
  const line = points.map((p) => `${x(p.session.startedAt)},${y(p.e1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="histchart" role="img" aria-label="Estimated max over time">
      {[lo, (lo + hi) / 2, hi].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.06)" />
          <text x={L - 6} y={y(v) + 3.5} textAnchor="end">{Math.round(v)}</text>
        </g>
      ))}
      <text x={L} y={H - 4}>{fmtDate(t0)}</text>
      <text x={W - R} y={H - 4} textAnchor="end">{fmtDate(t1)}</text>
      <polyline points={line} fill="none" stroke="#d4c8ff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 5px rgba(167,139,250,0.7))' }} />
      {points.map((p) => (
        <circle key={p.session.id} cx={x(p.session.startedAt)} cy={y(p.e1)} r={p.e1 === best ? 4.5 : 2.6} fill={p.e1 === best ? '#d4c8ff' : '#8b889e'} />
      ))}
    </svg>
  );
}

export function PlateauCard({ p, onSwap }: { p: Plateau; onSwap?: (name: string) => void }) {
  return (
    <div className={`plateau ${p.kind}`}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <Icon name="alert" size={16} />
        <b>Stuck {p.sessions} sessions · {p.title}</b>
      </div>
      <p>{p.advice}</p>
      <div className="faint" style={{ fontSize: 12 }}>Best still {setText(p.best)} from {fmtDate(p.since)}.</div>
      {onSwap && p.kind === 'swap' && p.alt && <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={() => onSwap(p.alt!)}>Use {p.alt} today</button>}
    </div>
  );
}

/** Full history of one exercise: chart, records, plateau check, and every session's sets (tap to fix). */
export function ExerciseHistory({ open, onClose, name, exKey, sessions, exerciseId }: {
  open: boolean; onClose: () => void; name: string; exKey: string; sessions: Session[]; exerciseId?: string;
}) {
  const [edit, setEdit] = useState<{ sid: number; idx: number } | null>(null);
  const settings = useLiveQuery(() => getSettings(), []);
  const points = exerciseHistory(sessions, exKey);
  const plateau = plateauOf(points, exerciseId);
  const rt = restTrend(sessions, exKey);
  const all = points.flatMap((p) => p.sets.filter((x) => x.weight > 0 && x.reps > 0));
  const top = points.length ? points.reduce((a, b) => (b.e1 > a.e1 ? b : a)) : null;
  const first = points[0];
  const last = points[points.length - 1];
  const editing = edit && sessions.find((s) => s.id === edit.sid);
  const close = () => { setEdit(null); onClose(); };

  return (
    <Sheet open={open} onClose={close} title={name}>
      {editing && edit && editing.sets[edit.idx] ? (
        <SetEditor
          key={`${edit.sid}-${edit.idx}`}
          set={editing.sets[edit.idx]}
          onCancel={() => setEdit(null)}
          onSave={async (s) => { await db.sessions.update(edit.sid, { sets: editing.sets.map((x, i) => (i === edit.idx ? s : x)) }); setEdit(null); }}
          onDelete={async () => {
            if (!confirm('Delete this set?')) return;
            await db.sessions.update(edit.sid, { sets: removeSet(editing.sets, edit.idx) });
            setEdit(null);
          }}
        />
      ) : !points.length ? (
        <p className="muted" style={{ fontSize: 14 }}>No weighted sets logged for this one yet.</p>
      ) : (
        <div className="stack">
          <div className="cistats">
            <div><div className="eyebrow">Est. max</div><div className="v">{Math.round(last.e1)}<small>lb</small></div></div>
            <div><div className="eyebrow">Best ever</div><div className="v">{Math.round(top!.e1)}<small>lb</small></div></div>
            <div><div className="eyebrow">Change</div><div className="v">{points.length > 1 ? `${last.e1 >= first.e1 ? '+' : '−'}${Math.abs(Math.round(((last.e1 - first.e1) / first.e1) * 100))}` : '—'}<small>%</small></div></div>
          </div>
          <StandingLine exKey={exKey} e1={Math.max(...points.filter((p) => p.session.startedAt > Date.now() - 56 * 864e5).map((p) => p.e1), 0) || last.e1} settings={settings} />
          <Chart points={points} />
          {plateau && <PlateauCard p={plateau} />}
          {rt && (
            <div className="card resttrend">
              <div className="spread"><span className="eyebrow">Your rest</span><b className="num">avg {fmtDur(rt.avg)}</b></div>
              {rt.longLoss != null && rt.shortLoss != null ? (
                <>
                  <div className="spread" style={{ marginTop: 10 }}><span>After {fmtDur(rt.split)}+ rests</span><b className="num">−{Math.max(0, rt.longLoss)} reps / set</b></div>
                  <div className="spread" style={{ marginTop: 6 }}><span>After shorter rests</span><b className="num">−{Math.max(0, rt.shortLoss)} reps / set</b></div>
                  <p className="muted" style={{ fontSize: 13, margin: '10px 0 0', lineHeight: 1.45 }}>
                    {Math.round((rt.shortLoss - rt.longLoss) * 10) >= 10 ? (() => { const n = Math.round((rt.shortLoss - rt.longLoss) * 10) / 10; return `Longer rests keep about ${n} more rep${n === 1 ? '' : 's'} on the next set. Worth the extra time on this lift.`; })()
                      : Math.round((rt.longLoss - rt.shortLoss) * 10) >= 10 ? 'Shorter rests are holding up as well as long ones here. You can keep rests tight.'
                      : 'Rest length isn’t changing your reps much on this lift. Shorter rests save time without costing reps.'}
                  </p>
                </>
              ) : <p className="faint" style={{ fontSize: 12.5, margin: '8px 0 0' }}>Rep drop-off vs rest shows once a few back-to-back sets are at the same weight.</p>}
              <p className="faint" style={{ fontSize: 12, margin: '8px 0 0' }}>From {rt.sets} sets. Rep loss compares each set with the one before it at the same weight.</p>
            </div>
          )}

          <div>
            <div className="eyebrow" style={{ marginBottom: 8 }}>Heaviest by rep range</div>
            <div className="records">
              {REP_BUCKETS.map((range) => {
                const b = all.filter((x) => x.reps >= range[0] && x.reps <= range[1])
                  .reduce<SetLog | null>((a, x) => (!a || x.weight > a.weight || (x.weight === a.weight && x.reps > a.reps) ? x : a), null);
                return (
                  <div key={range[0]} className={b ? '' : 'none'}>
                    <span className="eyebrow">{bucketLabel(range)} reps</span>
                    <b>{b ? `${b.weight} × ${b.reps}` : '–'}</b>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="spread" style={{ marginBottom: 4 }}>
              <span className="eyebrow">{points.length} session{points.length === 1 ? '' : 's'}</span>
              <span className="faint" style={{ fontSize: 12 }}>Tap a set to fix it</span>
            </div>
            {[...points].reverse().map((p) => (
              <div key={p.session.id} className="histsession">
                <div className="spread">
                  <span className="nm">{fmtDate(p.session.startedAt, true)}</span>
                  <span className="faint" style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>est. {Math.round(p.e1)}{p === top ? ' · best' : ''}</span>
                </div>
                <div className="histsets">
                  {p.sets.map((x) => {
                    const idx = p.session.sets.indexOf(x);
                    return (
                      <button key={idx} className={x === p.best ? 'top' : ''} onClick={() => setEdit({ sid: p.session.id!, idx })}>
                        {setText(x)}{x.rir != null && <span className="faint"> · {effortLabel(x.rir).toLowerCase()}</span>}{x.dur != null && <span className="faint"> · {fmtDur(x.dur)}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}
