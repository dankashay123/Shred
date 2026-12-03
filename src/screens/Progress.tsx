import { useMemo, useState } from 'react';
import { TOTAL_WORKOUTS, getWorkout } from '../data/program';
import { db, roundOf, type Session } from '../lib/db';
import { SetEditor, removeSet } from '../components/SetEditor';
import { e1rm, sessionStats } from '../lib/logic';
import { Sheet } from '../components/Sheet';

interface ExHistory {
  id: string;
  name: string;
  points: { at: number; e1rm: number; best: { weight: number; reps: number } }[];
}

function Spark({ values, w = 84, h = 28 }: { values: number[]; w?: number; h?: number }) {
  if (values.length < 2) return <svg width={w} height={h} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (w - 4) + 2},${h - 3 - ((v - min) / span) * (h - 6)}`);
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline points={pts.join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1].split(',')[0]} cy={pts[pts.length - 1].split(',')[1]} r="3" fill="var(--accent)" />
    </svg>
  );
}

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function Progress({ sessions, round, canReopen, onReopen }: { sessions: Session[]; round: number; canReopen: boolean; onReopen: (id: number) => void }) {
  const done = useMemo(() => sessions.filter((s) => s.finishedAt).sort((a, b) => a.startedAt - b.startedAt), [sessions]);
  const [exOpen, setExOpen] = useState<ExHistory | null>(null);
  const [sesId, setSesId] = useState<number | null>(null);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const sesOpen = sesId != null ? sessions.find((s) => s.id === sesId) ?? null : null;
  const closeSes = () => { setSesId(null); setEditIdx(null); };

  const totals = done.reduce(
    (t, s) => {
      const st = sessionStats(s);
      return { sets: t.sets + st.sets, volume: t.volume + st.volume, cardio: t.cardio + s.cardioSeconds };
    },
    { sets: 0, volume: 0, cardio: 0 },
  );
  const unique = new Set(done.filter((s) => roundOf(s) === round).map((s) => `${s.week}-${s.workout}`)).size;

  const exercises = useMemo(() => {
    const map = new Map<string, ExHistory>();
    for (const s of done) {
      const byEx = new Map<string, typeof s.sets>();
      for (const x of s.sets) {
        if (x.weight <= 0 || x.reps <= 0) continue;
        byEx.set(x.exerciseId, [...(byEx.get(x.exerciseId) ?? []), x]);
      }
      for (const [id, sets] of byEx) {
        const best = sets.reduce((a, b) => (e1rm(b.weight, b.reps) > e1rm(a.weight, a.reps) ? b : a));
        const h = map.get(id) ?? { id, name: getWorkout(s.week, s.workout).exercises.find((e) => e.id === id)?.name ?? best.name, points: [] };
        h.points.push({ at: s.startedAt, e1rm: e1rm(best.weight, best.reps), best });
        map.set(id, h);
      }
    }
    return [...map.values()].sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));
  }, [done]);

  return (
    <div className="screen">
      <div className="topline"><h1 className="h1">Progress</h1></div>

      <div className="stats">
        <div className="stat"><div className="eyebrow">{round > 1 ? `Round ${round}` : 'Workouts'}</div><div className="v">{unique}<small>/{TOTAL_WORKOUTS}</small></div></div>
        <div className="stat"><div className="eyebrow">Cardio accel.</div><div className="v">{Math.round(totals.cardio / 60)}<small>min</small></div></div>
        <div className="stat"><div className="eyebrow">Sets logged</div><div className="v">{totals.sets}</div></div>
        <div className="stat"><div className="eyebrow">Volume</div><div className="v">{totals.volume >= 1e5 ? `${(totals.volume / 1000).toFixed(0)}k` : totals.volume.toLocaleString()}<small>lb</small></div></div>
      </div>

      <div className="h2">Strength</div>
      {exercises.length === 0 ? (
        <div className="empty">Estimated maxes show up here once you've logged weighted sets.</div>
      ) : (
        <div>
          {exercises.map((h) => {
            const last = h.points[h.points.length - 1];
            return (
              <button key={h.id} className="exrow" onClick={() => setExOpen(h)}>
                <span className="nm">{h.name}</span>
                <Spark values={h.points.map((p) => p.e1rm)} />
                <span className="val">{Math.round(last.e1rm)}<small>est. max</small></span>
              </button>
            );
          })}
        </div>
      )}

      <div className="h2">History</div>
      {done.length === 0 ? (
        <div className="empty">Finished workouts are listed here.</div>
      ) : (
        [...done].reverse().map((s) => {
          const st = sessionStats(s);
          return (
            <button key={s.id} className="exrow" onClick={() => setSesId(s.id!)}>
              <span className="nm">
                {roundOf(s) > 1 ? `R${roundOf(s)} · ` : ''}W{s.week} · {getWorkout(s.week, s.workout).title}
                <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
                  {s.skipped ? `${fmtDate(s.startedAt)} · Skipped` : `${fmtDate(s.startedAt)} · ${st.minutes} min · ${st.sets} sets · ${Math.round(st.cardioMin)} min cardio`}
                </div>
              </span>
              <span className="faint" style={{ fontSize: 13 }}>Edit</span>
            </button>
          );
        })
      )}

      <Sheet open={!!exOpen} onClose={() => setExOpen(null)} title={exOpen?.name}>
        {exOpen && (
          <>
            <Spark values={exOpen.points.map((p) => p.e1rm)} w={320} h={90} />
            <div style={{ marginTop: 12 }}>
              {[...exOpen.points].reverse().map((p, i) => (
                <div key={i} className="exrow" style={{ cursor: 'default' }}>
                  <span className="nm">{fmtDate(p.at)}<div className="faint" style={{ fontSize: 12.5 }}>Best set {p.best.weight} × {p.best.reps}</div></span>
                  <span className="val">{Math.round(p.e1rm)}<small>est. max</small></span>
                </div>
              ))}
            </div>
          </>
        )}
      </Sheet>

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
                </span>
              </button>
            ))}
            <div className="stack" style={{ marginTop: 18 }}>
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
