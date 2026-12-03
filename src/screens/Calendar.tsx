import { abStats, type AbSession } from '../lib/abs';
import { AB_WORKOUTS } from '../data/abs';
import { useState } from 'react';
import { PROGRAM } from '../data/program';
import { shortLabelFor, workoutFor } from '../lib/plan';
import { roundOf, type Session } from '../lib/db';
import { key, position } from '../lib/logic';
import { averages, dayStart, streaks } from '../lib/stats';
import { Icon } from '../components/Icon';

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function Calendar({ sessions, round, track, abs = [] }: { sessions: Session[]; round: number; track: 'shred' | 'custom'; abs?: AbSession[] }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [picked, setPicked] = useState<number | null>(null);
  const done = sessions.filter((s) => s.finishedAt);
  const st = streaks(done);
  const av = averages(done);
  const pos = position(sessions, round, 'shred');
  const skippedSet = new Set(done.filter((s) => s.skipped && roundOf(s) === round && s.plan !== 'custom').map((s) => key(s.week, s.workout)));

  const byDay = new Map<number, Session[]>();
  for (const s of done) {
    const d = dayStart(s.startedAt);
    byDay.set(d, [...(byDay.get(d) ?? []), s]);
  }

  const abDay = new Map<number, AbSession[]>();
  for (const a of abs.filter((x) => x.finishedAt)) { const d = dayStart(a.startedAt); abDay.set(d, [...(abDay.get(d) ?? []), a]); }

  const y = month.getFullYear(), m = month.getMonth();
  const daysIn = new Date(y, m + 1, 0).getDate();
  const lead = new Date(y, m, 1).getDay();
  const todayStart = dayStart(Date.now());
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(y, m, i + 1).getTime())];
  const monthCount = cells.filter((c) => c && byDay.get(c)?.some((s) => !s.skipped)).length;
  const monthAbs = cells.filter((c) => c && abDay.has(c)).reduce<number>((n, c) => n + abDay.get(c!)!.length, 0);
  const pickedSessions = picked ? byDay.get(picked) ?? [] : [];
  const pickedAbs = picked ? abDay.get(picked) ?? [] : [];

  return (
    <div>
      <div className="stats">
        <div className="stat"><div className="eyebrow">Streak</div><div className="v">{st.current}<small>workouts</small></div></div>
        <div className="stat"><div className="eyebrow">Longest</div><div className="v">{st.longest}<small>workouts</small></div></div>
        <div className="stat"><div className="eyebrow">Avg session</div><div className="v">{av.minutes || '–'}<small>min</small></div></div>
        <div className="stat"><div className="eyebrow">Avg cardio</div><div className="v">{av.cardioMin || '–'}<small>min</small></div></div>
      </div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 10 }}>One rest day between workouts keeps a streak going. Two in a row ends it.</p>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="spread">
          <button className="iconbtn" aria-label="Previous month" onClick={() => { setMonth(new Date(y, m - 1, 1)); setPicked(null); }}>
            <span style={{ transform: 'rotate(180deg)', display: 'grid' }}><Icon name="chevron" size={18} /></span>
          </button>
          <div style={{ textAlign: 'center' }}>
            <div className="display" style={{ fontSize: 15 }}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>
            <div className="eyebrow" style={{ marginTop: 4 }}>{monthCount} training {monthCount === 1 ? 'day' : 'days'}{monthAbs ? <span className="abs-c"> · {monthAbs} abs ●</span> : null}</div>
          </div>
          <button className="iconbtn" aria-label="Next month" onClick={() => { setMonth(new Date(y, m + 1, 1)); setPicked(null); }}>
            <Icon name="chevron" size={18} />
          </button>
        </div>
        <div className="cal">
          {DOW.map((d, i) => <div key={i} className="dow">{d}</div>)}
          {cells.map((c, i) => {
            if (!c) return <div key={i} />;
            const list = byDay.get(c) ?? [];
            const trained = list.some((s) => !s.skipped);
            const skipped = !trained && list.length > 0;
            const ab = abDay.has(c);
            return (
              <button key={i} className={`day ${trained ? 'trained' : ''} ${skipped ? 'skipped' : ''} ${ab ? 'abday' : ''} ${c === todayStart ? 'today' : ''} ${picked === c ? 'picked' : ''}`}
                onClick={() => setPicked(list.length || ab ? c : null)}>
                {new Date(c).getDate()}
              </button>
            );
          })}
        </div>
        {(pickedSessions.length > 0 || pickedAbs.length > 0) && (
          <div style={{ marginTop: 12 }}>
            {pickedAbs.map((a) => (
              <div key={a.id} className="exrow" style={{ cursor: 'default' }}>
                <span className="nm" style={{ fontSize: 14 }}>
                  <span className="abs-c">Abs extra credit</span> · {AB_WORKOUTS[a.kind].title}
                  <div className="faint" style={{ fontSize: 12.5 }}>{abStats(a).minutes} min · {a.kind === 2 ? `${a.rounds ?? 0} rounds` : `${a.sets.length} sets`}</div>
                </span>
              </div>
            ))}
            {pickedSessions.map((s) => (
              <div key={s.id} className="exrow" style={{ cursor: 'default' }}>
                <span className="nm" style={{ fontSize: 14 }}>
                  {shortLabelFor(s)} · {workoutFor(s).title}
                  <div className="faint" style={{ fontSize: 12.5 }}>
                    {s.skipped ? 'Skipped' : `${Math.round((s.finishedAt! - s.startedAt) / 60000)} min · ${s.sets.length} sets · ${Math.round(s.cardioSeconds / 60)} min cardio`}
                  </div>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {track === 'shred' && <>
      <div className="h2">{round > 1 ? `Round ${round}` : 'The 6 weeks'}</div>
      <div className="card">
        {PROGRAM.map((wk) => (
          <div key={wk.week} className="sixrow">
            <span className="eyebrow">W{wk.week}</span>
            {wk.workouts.map((w) => {
              const k = key(wk.week, w.index);
              const cls = skippedSet.has(k) ? 'skipped' : pos.doneSet.has(k) ? 'done' : !pos.finished && pos.week === wk.week && pos.workout === w.index ? 'next' : '';
              return <i key={w.index} className={cls} title={`Week ${wk.week} · Workout ${w.index}`} />;
            })}
          </div>
        ))}
        <div className="row faint" style={{ fontSize: 11.5, marginTop: 12, gap: 14, fontFamily: 'var(--mono)', letterSpacing: '0.06em' }}>
          <span><i className="legend done" /> DONE</span>
          <span><i className="legend skipped" /> SKIPPED</span>
          <span><i className="legend next" /> NEXT</span>
        </div>
      </div>
      </>}
    </div>
  );
}
