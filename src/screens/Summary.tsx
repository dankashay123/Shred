import { getWorkout } from '../data/program';
import type { Session } from '../lib/db';
import { position, prsIn, sessionStats } from '../lib/logic';
import { Icon } from '../components/Icon';
import { shareCard } from '../lib/shareCard';

export function Summary({ session, all, round, onClose }: { session: Session; all: Session[]; round: number; onClose: () => void }) {
  const st = sessionStats(session);
  const prs = prsIn(session, all);
  const pos = position(all, round);
  const next = pos.finished ? null : getWorkout(pos.week, pos.workout);
  return (
    <div className="wk">
      <div className="wk-body">
        <div className="done-hero">
          <div className="eyebrow">Week {session.week} · Workout {session.workout}</div>
          <div className="big" style={{ marginTop: 12 }}>Workout<br /><span>done.</span></div>
        </div>
        <div className="stats" style={{ marginTop: 20 }}>
          <div className="stat"><div className="eyebrow">Time</div><div className="v">{st.minutes}<small>min</small></div></div>
          <div className="stat"><div className="eyebrow">Cardio</div><div className="v">{Math.round(st.cardioMin)}<small>min</small></div></div>
          <div className="stat"><div className="eyebrow">Sets</div><div className="v">{st.sets}</div></div>
          <div className="stat"><div className="eyebrow">Volume</div><div className="v">{st.volume.toLocaleString()}<small>lb</small></div></div>
        </div>
        {prs.length > 0 && (
          <>
            <div className="h2">New bests</div>
            {prs.map((p) => (
              <div className="pr" key={p.name}>
                <Icon name="trophy" />
                <div style={{ flex: 1, fontWeight: 600 }}>{p.name}</div>
                <div className="num">{p.weight} × {p.reps}</div>
              </div>
            ))}
          </>
        )}
        {next && (
          <div className="card" style={{ marginTop: 24 }}>
            <div className="eyebrow">Next up · Week {pos.week} · Workout {pos.workout}</div>
            <div className="display" style={{ fontSize: 17, marginTop: 8 }}>{next.title}</div>
          </div>
        )}
      </div>
      <div className="wk-foot">
        <button className="btn sm ghost" style={{ marginBottom: 10 }} onClick={() => shareCard(session, prs)}>
          <Icon name="share" size={18} /> Share card
        </button>
        <button className="btn big" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
