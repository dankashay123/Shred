import { useMemo, useState } from 'react';
import { prEvents, prHistory, rangeText } from '../lib/prwall';
import { sharePr } from '../lib/prshare';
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

/**
 * Estimated max over time. PRs are gold. Drag across it to read any session.
 */
function Chart({ points, prIds }: { points: HistPoint[]; prIds: Set<number> }) {
  const [pick, setPick] = useState<number | null>(null);
  if (points.length < 2) return null;
  const W = 340, H = 170, L = 34, R = 10, T = 30, B = 22;
  const vals = points.map((p) => p.e1);
  const lo = Math.floor((Math.min(...vals) * 0.97) / 5) * 5, hi = Math.ceil((Math.max(...vals) * 1.02) / 5) * 5;
  const t0 = points[0].session.startedAt, t1 = points[points.length - 1].session.startedAt;
  const x = (t: number) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - T - B);
  const pts = points.map((p) => [x(p.session.startedAt), y(p.e1)] as const);
  const line = pts.map((q) => q.join(',')).join(' ');
  const area = `${L},${H - B} ${line} ${pts[pts.length - 1][0]},${H - B}`;
  const sel = pick != null ? points[pick] : null;
  const scrub = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    pts.forEach((q, i) => { if (Math.abs(q[0] - px) < Math.abs(pts[best][0] - px)) best = i; });
    if (best !== pick) setPick(best);
  };
  return (
    <div className="liftchart">
      <div className="lc-read">
        {sel ? (
          <><b>{Math.round(sel.e1)} lb</b><span>{fmtDate(sel.session.startedAt, true)} · best {sel.best ? setText(sel.best) : '—'}{prIds.has(sel.session.id!) ? ' · PR' : ''}</span></>
        ) : (
          <><b className="faint" style={{ fontWeight: 400 }}>Estimated max</b><span>Drag across the chart to read a session</span></>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="histchart" role="img" aria-label="Estimated max over time"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrub(e); }} onPointerMove={(e) => e.buttons && scrub(e)} onPointerUp={() => setPick(null)} onPointerCancel={() => setPick(null)}>
        <defs>
          <linearGradient id="lcfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgba(167,139,250,0.32)" /><stop offset="1" stopColor="rgba(167,139,250,0)" /></linearGradient>
        </defs>
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.06)" />
            <text x={L - 6} y={y(v) + 3.5} textAnchor="end">{Math.round(v)}</text>
          </g>
        ))}
        <text x={L} y={H - 4}>{fmtDate(t0)}</text>
        <text x={W - R} y={H - 4} textAnchor="end">{fmtDate(t1)}</text>
        <polygon points={area} fill="url(#lcfill)" className="lc-area" />
        <polyline className="sparkline" pathLength={1} points={line} fill="none" stroke="#d4c8ff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 5px rgba(167,139,250,0.7))' }} />
        {points.map((p, i) => prIds.has(p.session.id!) ? (
          <g key={p.session.id} className="lc-pr" style={{ animationDelay: `${0.4 + (i / points.length) * 0.8}s` }}>
            <circle cx={pts[i][0]} cy={pts[i][1]} r={7} fill="none" stroke="rgba(255,212,121,0.45)" />
            <circle cx={pts[i][0]} cy={pts[i][1]} r={3.6} fill="#ffd479" />
          </g>
        ) : <circle key={p.session.id} cx={pts[i][0]} cy={pts[i][1]} r={2.4} fill="#8b889e" />)}
        {sel && (
          <g pointerEvents="none">
            <line x1={pts[pick!][0]} x2={pts[pick!][0]} y1={T - 6} y2={H - B} stroke="rgba(212,200,255,0.5)" strokeDasharray="3 3" />
            <circle cx={pts[pick!][0]} cy={pts[pick!][1]} r={6} fill="#020203" stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>
    </div>
  );
}

export function PlateauCard({ p, onSwap, fix, onUndo }: { p: Plateau; onSwap?: (name: string) => void; fix?: { weight: number; kind: 'deload' | 'push' } | null; onUndo?: () => void }) {
  return (
    <div className={`plateau ${p.kind}`}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <Icon name="alert" size={16} />
        <b>Stuck {p.sessions} sessions · {p.title}</b>
      </div>
      <p>{p.advice}</p>
      <div className="faint" style={{ fontSize: 12 }}>Best still {setText(p.best)} from {fmtDate(p.since)}.</div>
      {fix && (
        <div className="stallfix">
          <span><Icon name="check" size={13} /> {fix.kind === 'deload' ? <>Set to <b>{fix.weight} lb</b> for today's reset</> : <>Set to <b>{fix.weight} lb</b>. Push every set</>}</span>
          {onUndo && <button className="linkbtn" onClick={onUndo}>Use my usual</button>}
        </div>
      )}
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
  const [span, setSpan] = useState<0 | 42 | 84>(0);
  const allPoints = exerciseHistory(sessions, exKey);
  const points = allPoints;
  const shown = span ? allPoints.filter((p) => p.session.startedAt > Date.now() - span * 864e5) : allPoints;
  const prs = useMemo(() => prEvents(sessions).filter((e) => e.key === exKey), [sessions, exKey]);
  const prIds = useMemo(() => new Set(sessions.filter((s) => prs.some((e) => e.kind === 'max' && s.sets.includes(e.set))).map((s) => s.id!)), [sessions, prs]);
  const [sharing, setSharing] = useState<number | null>(null);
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
          {allPoints.length > 3 && (
            <div className="seg mini" style={{ alignSelf: 'flex-start' }}>
              {([[0, 'All'], [84, '12 wk'], [42, '6 wk']] as const).map(([d, l]) => <button key={d} className={span === d ? 'on' : ''} onClick={() => setSpan(d)}>{l}</button>)}
            </div>
          )}
          <Chart key={span} points={shown.length >= 2 ? shown : allPoints} prIds={prIds} />
          {prs.length > 0 && (
            <div>
              <div className="spread" style={{ marginBottom: 8 }}>
                <span className="eyebrow">PRs on this lift · {prs.length}</span>
                <span className="faint" style={{ fontSize: 12 }}>Tap the image icon to share</span>
              </div>
              <div className="prlist">
                {prs.map((e) => (
                  <div key={`${e.at}-${e.kind}-${e.bucket[0]}`} className="prline">
                    <span className="medal sm"><Icon name="trophy" size={12} /></span>
                    <span className="d">{fmtDate(e.at, true)}</span>
                    <b>{e.set.weight} × {e.set.reps}</b>
                    <span className="g">{e.kind === 'max' ? `+${(((e.to - e.from) / e.from) * 100).toFixed(1)}%` : rangeText(e)}</span>
                    <button className="edicon" aria-label="Share this PR as an image" disabled={sharing === e.at} onClick={async () => {
                      setSharing(e.at);
                      try { await sharePr(e, prHistory(sessions, e)); } finally { setSharing(null); }
                    }}><Icon name="share" size={14} /></button>
                  </div>
                ))}
              </div>
            </div>
          )}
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
