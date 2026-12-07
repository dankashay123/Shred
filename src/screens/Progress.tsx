import { useMemo, useState } from 'react';
import { TOTAL_WORKOUTS } from '../data/program';
import { shortLabelFor, workoutFor } from '../lib/plan';
import { db, roundOf, type Session, type Settings } from '../lib/db';
import { shareCard } from '../lib/shareCard';
import { prsIn } from '../lib/logic';
import { effortLabel } from '../components/Effort';
import { Body } from './Body';
import { Muscles } from './Muscles';
import { roundsWithData } from '../lib/report';
import { Calendar } from './Calendar';
import { Icon } from '../components/Icon';
import { CountUp } from '../components/Motion';
import { prEvents, prHistory, rangeText } from '../lib/prwall';
import { sharePr } from '../lib/prshare';
import { SessionTimeline } from '../components/Timeline';
import { SetEditor, removeSet } from '../components/SetEditor';
import { sessionStats } from '../lib/logic';
import { Sheet } from '../components/Sheet';
import { ExerciseHistory } from '../components/ExerciseHistory';
import { absAsSessions, useAbs } from '../lib/abs';
import { ReviewSheet } from '../components/ReviewSheet';
import { StandardsCard } from '../components/Standards';
import { loggedExercises, plateauOf } from '../lib/history';
import { MonthRecapCard } from '../components/MonthRecap';

function Spark({ values, w = 84, h = 28 }: { values: number[]; w?: number; h?: number }) {
  if (values.length < 2) return <svg width={w} height={h} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (w - 4) + 2},${h - 3 - ((v - min) / span) * (h - 6)}`);
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline className="sparkline" pathLength={1} points={pts.join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle className="sparkdot" cx={pts[pts.length - 1].split(',')[0]} cy={pts[pts.length - 1].split(',')[1]} r="3" fill="var(--accent)" />
    </svg>
  );
}

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

type View = 'lifts' | 'muscles' | 'body' | 'calendar';

export function Progress({ sessions, settings, canReopen, onReopen, onReport }: { sessions: Session[]; settings: Settings; canReopen: boolean; onReopen: (id: number) => void; onReport: (round: number) => void }) {
  const round = settings.round;
  const abs = useAbs();
  const [review, setReview] = useState(false);
  const [view, setView] = useState<View>(() => {
    try { return (localStorage.getItem('shred:progressView') as View) || 'lifts'; } catch { return 'lifts'; }
  });
  const pickView = (v: View) => { setView(v); try { localStorage.setItem('shred:progressView', v); } catch { /* ignore */ } };
  const done = useMemo(() => sessions.filter((s) => s.finishedAt).sort((a, b) => a.startedAt - b.startedAt), [sessions]);
  const [exOpen, setExOpen] = useState<{ key: string; name: string } | null>(null);
  const [sesId, setSesId] = useState<number | null>(null);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const sesOpen = sesId != null ? sessions.find((s) => s.id === sesId) ?? null : null;
  const closeSes = () => { setSesId(null); setEditIdx(null); };

  const totals = done.reduce(
    (t, s) => {
      const st = sessionStats(s);
      return { sets: t.sets + st.sets, volume: t.volume + st.volume, min: t.min + st.minutes };
    },
    { sets: 0, volume: 0, min: 0 },
  );
  const custom = settings.track === 'custom';
  const unique = new Set(done.filter((s) => roundOf(s) === round && (s.plan === 'custom') === custom).map((s) => `${s.week}-${s.workout}`)).size;

  const exercises = useMemo(() => loggedExercises(done).map((e) => ({ ...e, plateau: plateauOf(e.points) })), [done]);

  return (
    <div className="screen">
      <div className="topline"><h1 className="h1">Progress</h1></div>

      <div className="seg" style={{ marginBottom: 16 }}>
        {(['lifts', 'muscles', 'body', 'calendar'] as View[]).map((v) => (
          <button key={v} className={view === v ? 'on' : ''} onClick={() => pickView(v)}>{v}</button>
        ))}
      </div>

      {view === 'muscles' && <Muscles sessions={[...sessions, ...absAsSessions(abs ?? [], round)]} round={round} />}
      {view === 'body' && <Body sessions={sessions} settings={settings} />}
      {view === 'calendar' && <Calendar sessions={sessions} round={round} track={settings.track} abs={abs ?? []} />}
      {view === 'lifts' && (<>

      {done.length === 0 && totals.sets === 0 ? (
        <div className="card firstrun">
          <Icon name="chart" />
          <div><b>Your first workout fills this in.</b><span className="muted">Workouts, time, sets, volume, estimated maxes and strength standards all show up here once you've logged sets.</span></div>
        </div>
      ) : (<>
      <div className="stats">
        <div className="stat"><div className="eyebrow">{round > 1 ? `Round ${round}` : 'Workouts'}</div><div className="v"><CountUp value={unique} />{!custom && <small>/{TOTAL_WORKOUTS}</small>}</div></div>
        <div className="stat"><div className="eyebrow">Time lifting</div><div className="v">{totals.min < 60 ? <><CountUp value={Math.round(totals.min)} delay={80} /><small>min</small></> : <><CountUp value={totals.min / 60} decimals={1} delay={80} /><small>h</small></>}</div></div>
        <div className="stat"><div className="eyebrow">Sets logged</div><div className="v"><CountUp value={totals.sets} delay={160} /></div></div>
        <div className="stat"><div className="eyebrow">Volume</div><div className="v">{totals.volume >= 1e5 ? <><CountUp value={Math.round(totals.volume / 1000)} delay={240} />k</> : <CountUp value={totals.volume} delay={240} />}<small>lb</small></div></div>
      </div>

      <ReviewSheet open={review} onClose={() => setReview(false)} sessions={sessions} settings={settings} />
      <div className="reports">
        <button className="chip accent" onClick={() => setReview(true)}><Icon name="chart" size={14} /> Week in review</button>
        {roundsWithData(sessions).map((r) => (
            <button key={r} className="chip accent" onClick={() => onReport(r)}>
              <Icon name="trophy" size={14} /> Round {r}{r === round ? ' so far' : ' report'}
            </button>
          ))}
      </div>

      <MonthRecapCard sessions={sessions} onLift={(key, name) => setExOpen({ key, name })} />

      <div className="h2">Strength · tap for history</div>
      {exercises.length === 0 ? (
        <div className="empty">Estimated maxes show up here once you've logged weighted sets.</div>
      ) : (
        <div>
          {exercises.map((h) => {
            const last = h.points[h.points.length - 1];
            return (
              <button key={h.key} className="exrow" onClick={() => setExOpen({ key: h.key, name: h.name })}>
                <span className="nm">{h.name}{h.plateau && <span className="stuck"><Icon name="alert" size={11} /> stuck {h.plateau.sessions}</span>}</span>
                <Spark values={h.points.map((p) => p.e1)} />
                <span className="val">{Math.round(last.e1)}<small>est. max</small></span>
              </button>
            );
          })}
        </div>
      )}

      <PrWall sessions={sessions} onOpen={(key, name) => setExOpen({ key, name })} />

      <div className="h2">Strength standards</div>
      <StandardsCard sessions={done} settings={settings} onOpen={(key, name) => setExOpen({ key, name })} />
      </>)}

      {done.length > 0 && <div className="h2">History</div>}
      {done.length === 0 ? null : (
        [...done].reverse().map((s) => {
          const st = sessionStats(s);
          return (
            <button key={s.id} className="exrow" onClick={() => setSesId(s.id!)}>
              <span className="nm">
                {roundOf(s) > 1 ? `R${roundOf(s)} · ` : ''}{shortLabelFor(s)} · {workoutFor(s).title}
                <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
                  {s.skipped ? `${fmtDate(s.startedAt)} · Skipped` : `${fmtDate(s.startedAt)} · ${st.minutes} min · ${st.sets} sets`}
                </div>
              </span>
              <span className="minibtn">Edit</span>
            </button>
          );
        })
      )}
      </>)}

      <ExerciseHistory open={!!exOpen} onClose={() => setExOpen(null)} name={exOpen?.name ?? ''} exKey={exOpen?.key ?? ''} sessions={sessions} />

      <Sheet open={!!sesOpen} onClose={closeSes} title={sesOpen ? `Week ${sesOpen.week} · Workout ${sesOpen.workout}` : ''}>
        {sesOpen && editIdx != null && sesOpen.sets[editIdx] ? (
          <SetEditor
            key={editIdx}
            set={sesOpen.sets[editIdx]}
            onCancel={() => setEditIdx(null)}
            onSave={async (edited) => {
              await db.sessions.update(sesOpen.id!, { sets: sesOpen.sets.map((x, i) => (i === editIdx ? edited : x)) });
              setEditIdx(null);
            }}
            onDelete={async () => {
              if (!confirm('Delete this set?')) return;
              await db.sessions.update(sesOpen.id!, { sets: removeSet(sesOpen.sets, editIdx) });
              setEditIdx(null);
            }}
          />
        ) : sesOpen && (
          <>
            <div className="muted" style={{ fontSize: 14, marginTop: -8, marginBottom: 10 }}>
              {new Date(sesOpen.startedAt).toLocaleString(undefined, { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
              {sesOpen.skipped ? ' · Skipped' : ' · Tap a set to fix it'}
            </div>
            {sesOpen.sets.map((x, i) => (
              <button key={i} className="exrow" style={{ padding: '10px 0' }} onClick={() => setEditIdx(i)}>
                <span className="nm" style={{ fontSize: 14 }}>{x.name} <span className="faint">· set {x.set}</span></span>
                <span className="num" style={{ fontSize: 14, fontWeight: 600 }}>
                  {x.weight || 'BW'} × {x.reps}{x.stages?.length ? ` → ${x.stages.map((s) => `${s.weight || 'BW'}×${s.reps}`).join(' → ')}` : ''}
                  {x.rir != null && <span className="faint" style={{ fontWeight: 400 }}> · {effortLabel(x.rir)}</span>}
                </span>
              </button>
            ))}
            {!sesOpen.skipped && sesOpen.sets.length > 1 && <div style={{ marginTop: 16 }}><SessionTimeline session={sesOpen} /></div>}
            <div className="stack" style={{ marginTop: 18 }}>
              {!sesOpen.skipped && sesOpen.sets.length > 0 && (
                <button className="btn sm" onClick={() => shareCard(sesOpen, prsIn(sesOpen, sessions))}>
                  <Icon name="share" size={18} /> Share card
                </button>
              )}
              <button className="btn sm ghost" disabled={!canReopen} onClick={() => {
                if (!confirm(sesOpen.skipped ? 'Do this workout now instead of skipping it?' : 'Reopen this workout to log more sets?')) return;
                onReopen(sesOpen.id!);
                closeSes();
              }}>{sesOpen.skipped ? 'Do it now' : 'Reopen to add sets'}</button>
              {!canReopen && <div className="faint" style={{ fontSize: 12.5, textAlign: 'center' }}>Finish or discard the workout in progress first.</div>}
              <button className="btn sm danger" onClick={async () => {
                if (confirm('Delete this workout from history? It will count as not done.')) { await db.sessions.delete(sesOpen.id!); closeSes(); }
              }}>Delete workout</button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}

/** Every all-time best, newest first, as a wall of medallions. Tap one for that lift's history. */
function PrWall({ sessions, onOpen }: { sessions: Session[]; onOpen: (key: string, name: string) => void }) {
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const events = useMemo(() => prEvents(sessions), [sessions]);
  if (!events.length) return null;
  const shown = all ? events : events.slice(0, 6);
  const lifts = new Set(events.map((e) => e.key)).size;
  const fresh = Date.now() - 7 * 864e5;
  return (
    <>
      <div className="h2 spread">
        <span>PR wall</span>
        <span className="muted" style={{ fontSize: 12, fontFamily: 'var(--mono)', letterSpacing: '0.1em' }}>{events.length} PR{events.length === 1 ? '' : 's'} · {lifts} lift{lifts === 1 ? '' : 's'}</span>
      </div>
      <div className="prwall">
        {shown.map((e, i) => {
          const gain = ((e.to - e.from) / e.from) * 100;
          return (
            <div key={`${e.key}-${e.at}`} className={`prtile ${e.at > fresh ? 'fresh' : ''}`} style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
              <button className="prhit" aria-label={`${e.name} history`} onClick={() => onOpen(e.key, e.name)} />
              <button className="prshare" aria-label={`Share ${e.name} PR as an image`} disabled={busy === e.at} onClick={async () => {
                setBusy(e.at);
                try { await sharePr(e, prHistory(sessions, e)); } finally { setBusy(null); }
              }}><Icon name="share" size={13} /></button>
              <span className="medal" aria-hidden="true"><Icon name="trophy" size={15} />{e.nth > 1 && <i>{e.nth}</i>}</span>
              <span className="when">{e.at > fresh ? 'New · ' : ''}{fmtDate(e.at)}</span>
              <span className={`kind ${e.kind}`}>{e.kind === 'max' ? 'Best ever' : rangeText(e)}</span>
              <span className="lift">{e.name}</span>
              <span className="set">{e.set.weight}<small>×</small>{e.set.reps}</span>
              <span className="gain">{e.kind === 'max' ? `+${gain < 10 ? gain.toFixed(1) : Math.round(gain)}% · ${Math.round(e.to)} est. max` : `was ${e.prev!.weight}×${e.prev!.reps}`}</span>
            </div>
          );
        })}
      </div>
      {events.length > 6 && <button className="minibtn" style={{ marginTop: 10 }} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${events.length}`}</button>}
    </>
  );
}
