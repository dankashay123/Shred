import { useMemo, useState } from 'react';
import type { Session } from '../lib/db';
import { defaultMonth, monthRecap, monthStart, shiftMonth } from '../lib/monthly';
import { Icon } from './Icon';

const vol = (n: number) => (n >= 1e4 ? `${(n / 1000).toFixed(1)}k` : n.toLocaleString());

/** A month of lifting at a glance: workouts, records and your three biggest strength gains. */
export function MonthRecapCard({ sessions, onLift }: { sessions: Session[]; onLift: (key: string, name: string) => void }) {
  const [start, setStart] = useState(() => defaultMonth(sessions));
  const r = useMemo(() => monthRecap(sessions, start), [sessions, start]);
  const first = useMemo(() => {
    const t = sessions.filter((s) => s.finishedAt && !s.skipped).map((s) => s.startedAt);
    return t.length ? monthStart(Math.min(...t)) : monthStart(Date.now());
  }, [sessions]);
  const cur = monthStart(Date.now());
  const max = r.top[0]?.pct ?? 1;

  return (
    <div className="card mrecap">
      <div className="spread">
        <button className="iconbtn" aria-label="Previous month" disabled={start <= first} onClick={() => setStart(shiftMonth(start, -1))}><span style={{ display: 'flex', transform: 'rotate(180deg)' }}><Icon name="chevron" size={16} /></span></button>
        <div style={{ textAlign: 'center' }}>
          <div className="eyebrow">{start === cur ? 'This month so far' : 'Month recap'}</div>
          <div className="display" style={{ fontSize: 17, marginTop: 4 }}>{r.label}</div>
        </div>
        <button className="iconbtn" aria-label="Next month" disabled={start >= cur} onClick={() => setStart(shiftMonth(start, 1))}><Icon name="chevron" size={16} /></button>
      </div>
      <div className="mr-stats">
        <div><b className="num">{r.workouts}</b><span>workouts</span></div>
        <div><b className="num">{r.prs}</b><span>records</span></div>
        <div><b className="num">{vol(r.volume)}</b><span>lb moved</span></div>
      </div>
      {r.top.length > 0 ? (
        <div className="mr-top">
          <div className="eyebrow" style={{ marginBottom: 8 }}>Biggest gains · est. max</div>
          {r.top.map((g, i) => (
            <button key={g.key} className="mr-row" onClick={() => onLift(g.key, g.name)}>
              <span className="mr-n">{i + 1}</span>
              <span className="mr-nm">{g.name}<small className="faint">{Math.round(g.from)} → {Math.round(g.to)} lb</small></span>
              <span className="mr-bar"><i className="growx" style={{ width: `${Math.max(8, (g.pct / max) * 100)}%` }} /></span>
              <b className="mr-pct num">+{g.pct < 10 ? g.pct.toFixed(1) : Math.round(g.pct)}%</b>
            </button>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ fontSize: 13.5, margin: '12px 0 0', lineHeight: 1.5 }}>
          {r.workouts === 0 ? 'No workouts this month.' : r.compared === 0 ? 'Gains show up once you repeat lifts you did in earlier months.' : 'No new highs yet. Held strength still counts on a cut.'}
        </p>
      )}
    </div>
  );
}
