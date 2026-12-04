import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DayLog, type Session, type Settings } from '../lib/db';
import { getAbs, weekStart } from '../lib/abs';
import { getCheckIns } from './CheckInSheet';
import { defaultReviewWeek, headline, weekReview } from '../lib/review';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

const DAY = 864e5;
const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const vol = (n: number) => (n >= 1e4 ? `${(n / 1000).toFixed(1)}k` : n.toLocaleString());
const signed = (n: number, d = 1) => { const r = Number(n.toFixed(d)); return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r).toFixed(d)}`; };

export const markReviewSeen = (start: number) => db.kv.put({ key: 'reviewSeen', value: start });
export const getReviewSeen = async () => ((await db.kv.get('reviewSeen'))?.value as number | undefined) ?? 0;

export function ReviewSheet({ open, onClose, sessions, settings }: { open: boolean; onClose: () => void; sessions: Session[]; settings: Settings }) {
  const [start, setStart] = useState(() => defaultReviewWeek());
  const data = useLiveQuery(async () => {
    const [abs, body, kv, checkins] = await Promise.all([getAbs(), db.body.toArray(), db.kv.where('key').startsWith('day:').toArray(), getCheckIns()]);
    const days = Object.fromEntries(kv.map((r) => [r.key.slice(4), r.value as DayLog]));
    return { abs, body, days, checkins };
  }, []);
  if (!open || !data) return null;
  const r = weekReview(start, { sessions, settings, ...data });
  const thisWeek = weekStart(Date.now());
  const close = () => { void markReviewSeen(defaultReviewWeek()); onClose(); };

  return (
    <Sheet open={open} onClose={close} title="Week in review">
      <div className="spread" style={{ marginTop: -4 }}>
        <button className="iconbtn" aria-label="Previous week" onClick={() => setStart(start - 7 * DAY)}><span style={{ display: 'flex', transform: 'rotate(180deg)' }}><Icon name="chevron" size={18} /></span></button>
        <div style={{ textAlign: 'center' }}>
          <div className="display" style={{ fontSize: 15 }}>{fmt(r.start)} – {fmt(r.end - DAY)}</div>
          <div className="eyebrow" style={{ marginTop: 4 }}>{start === thisWeek ? 'This week so far' : start === thisWeek - 7 * DAY ? 'Last week' : `${Math.round((thisWeek - start) / (7 * DAY))} weeks ago`}</div>
        </div>
        <button className="iconbtn" aria-label="Next week" disabled={start >= thisWeek} onClick={() => setStart(start + 7 * DAY)}><Icon name="chevron" size={18} /></button>
      </div>

      <div className="rvhead">{headline(r)}</div>

      <div className="stats">
        <div className="stat"><div className="eyebrow">Workouts</div><div className="v">{r.workouts}</div>
          <div className="faint rvsub">{r.prevWorkouts ? `${r.prevWorkouts} the week before` : 'none the week before'}</div></div>
        <div className="stat"><div className="eyebrow abs-c">Abs extra credit</div><div className="v">{r.abs}<small>/{r.absGoal}</small></div>
          <div className="faint rvsub">{r.abs >= r.absGoal ? 'Full credit' : r.abs ? 'Partial credit' : 'No credit (yet)'}</div></div>
        <div className="stat"><div className="eyebrow">Volume</div><div className="v">{vol(r.volume)}<small>lb</small></div>
          <div className="faint rvsub">{r.volumeChange != null ? `${signed(r.volumeChange, 0)}% vs week before` : `${r.sets} sets`}</div></div>
        <div className="stat"><div className="eyebrow">Time lifting</div><div className="v">{r.minutes}<small>min</small></div>
          <div className="faint rvsub">{r.sets} sets</div></div>
      </div>

      <div className="h2">Strength</div>
      <div className="card stack" style={{ gap: 10 }}>
        {r.wins.of > 0 ? <div className="spread"><span>Lifts that beat last time</span><b className="num">{r.wins.won}/{r.wins.of}</b></div> : <div className="muted" style={{ fontSize: 14 }}>No lifts to compare this week.</div>}
        {r.topGain && <div className="spread"><span>Biggest jump</span><b className="num">{r.topGain.name} {signed(r.topGain.change, 0)}%</b></div>}
        {r.prs.map((p) => (
          <div key={p.name + p.weight} className="spread"><span className="row" style={{ gap: 8 }}><Icon name="trophy" size={16} /> {p.name}</span><b className="num">{p.weight} × {p.reps}</b></div>
        ))}
      </div>

      <div className="h2">Body & fuel</div>
      <div className="card stack" style={{ gap: 10 }}>
        <div className="spread"><span>Weight trend</span><b className="num">{r.weight ? `${signed(r.weight.to - r.weight.from)} lb` : '—'}</b></div>
        <div className="spread"><span>Days you hit protein</span><b className="num">{settings.bodyweight ? `${r.proteinDays}/7` : '—'}</b></div>
        <div className="spread"><span>Days with food logged</span><b className="num">{r.foodDays}/7</b></div>
        <div className="spread"><span>Weekly check-in</span><b>{r.checkedIn ? <span className="abs-c">Done</span> : <span className="faint">Not this week</span>}</b></div>
      </div>
      {r.notes.length > 0 && (
        <>
          <div className="h2">Your notes</div>
          <div className="card stack" style={{ gap: 10 }}>
            {r.notes.map((n) => <div key={n.at} className="spread" style={{ alignItems: 'flex-start', gap: 12 }}><span className="faint" style={{ fontFamily: 'var(--mono)', fontSize: 12, flex: 'none' }}>{new Date(n.at).toLocaleDateString(undefined, { weekday: 'short' })}</span><span style={{ flex: 1, fontSize: 14 }}>{n.text}</span></div>)}
          </div>
        </>
      )}
      <p className="faint" style={{ fontSize: 12, marginTop: 12 }}>Weeks run Monday to Sunday. Protein counts days at 90% or more of the target.</p>
    </Sheet>
  );
}
