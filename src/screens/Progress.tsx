import { useMemo, useState } from 'react';
import { TOTAL_WORKOUTS, getWorkout } from '../data/program';
import { db, type Session } from '../lib/db';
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

export function Progress({ sessions }: { sessions: Session[] }) {
  const done = useMemo(() => sessions.filter((s) => s.finishedAt).sort((a, b) => a.startedAt - b.startedAt), [sessions]);
  const [exOpen, setExOpen] = useState<ExHistory | null>(null);
  const [sesOpen, setSesOpen] = useState<Session | null>(null);

  const totals = done.reduce(
    (t, s) => {
      const st = sessionStats(s);
      return { sets: t.sets + st.sets, volume: t.volume + st.volume, cardio: t.cardio + s.cardioSeconds };
    },
    { sets: 0, volume: 0, cardio: 0 },
  );
  const unique = new Set(done.map((s) => `${s.week}-${s.workout}`)).size;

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
        <div className="stat"><div className="eyebrow">Workouts</div><div className="v">{unique}<small>/{TOTAL_WORKOUTS}</small></div></div>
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
            <button key={s.id} className="exrow" onClick={() => setSesOpen(s)}>
              <span className="nm">
                W{s.week} · {getWorkout(s.week, s.workout).title}
                <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
                  {fmtDate(s.startedAt)} · {st.minutes} min · {st.sets} sets · {Math.round(st.cardioMin)} min cardio
                </div>
              </span>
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

      <Sheet open={!!sesOpen} onClose={() => setSesOpen(null)} title={sesOpen ? `Week ${sesOpen.week} · Workout ${sesOpen.workout}` : ''}>
        {sesOpen && (
          <>
            <div className="muted" style={{ fontSize: 14, marginTop: -8, marginBottom: 10 }}>
              {new Date(sesOpen.startedAt).toLocaleString(undefined, { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            </div>
            {sesOpen.sets.map((x, i) => (
              <div key={i} className="exrow" style={{ cursor: 'default', padding: '9px 0' }}>
                <span className="nm" style={{ fontSize: 14 }}>{x.name} <span className="faint">· set {x.set}</span></span>
                <span className="num" style={{ fontSize: 14, fontWeight: 600 }}>
                  {x.weight || 'BW'} × {x.reps}{x.stages?.length ? ` → ${x.stages.map((s) => `${s.weight || 'BW'}×${s.reps}`).join(' → ')}` : ''}
                </span>
              </div>
            ))}
            <button className="btn sm danger" style={{ marginTop: 18 }} onClick={async () => {
              if (confirm('Delete this workout from history?')) { await db.sessions.delete(sesOpen.id!); setSesOpen(null); }
            }}>Delete workout</button>
          </>
        )}
      </Sheet>
    </div>
  );
}
