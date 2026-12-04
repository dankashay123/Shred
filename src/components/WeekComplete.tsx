import { useMemo } from 'react';
import { roundOf, type Session } from '../lib/db';
import { fmtRange, sessionStats } from '../lib/logic';
import { weekOf } from '../lib/plan';
import { prEvents } from '../lib/prwall';
import { haptic } from '../lib/feedback';
import { Icon } from './Icon';
import { CountUp } from './Motion';

/** Rep ranges in a week, one per kind of day (multi-joint, single-joint). */
function ranges(week: number) {
  const seen = new Map<string, [number, number]>();
  for (const w of weekOf(week).workouts) if (w.exercises[0] && !seen.has(w.focus)) seen.set(w.focus, w.exercises[0].reps);
  return seen;
}

/**
 * The moment a week of the plan is finished: the event horizon flares, the week's numbers
 * count up, and the next week "unlocks" with what changes in it.
 */
export function WeekComplete({ sessions, round, week, onGo, onLater }: { sessions: Session[]; round: number; week: number; onGo: () => void; onLater: () => void }) {
  const next = week + 1;
  const data = useMemo(() => {
    const wk = sessions.filter((s) => s.finishedAt && !s.skipped && roundOf(s) === round && s.week === week && s.plan !== 'custom');
    const ids = new Set(wk.map((s) => s.id));
    const st = wk.map(sessionStats);
    const prs = prEvents(sessions).filter((e) => sessions.some((s) => ids.has(s.id) && s.sets.includes(e.set)));
    return {
      workouts: wk.length,
      sets: st.reduce((a, x) => a + x.sets, 0),
      volume: st.reduce((a, x) => a + x.volume, 0),
      minutes: st.reduce((a, x) => a + x.minutes, 0),
      prs,
    };
  }, [sessions, round, week]);
  const before = ranges(week), after = ranges(next);
  const phase2 = weekOf(next).phase === 2 && weekOf(week).phase !== 2;

  return (
    <div className="weekdone" role="dialog" aria-label={`Week ${week} complete`}>
      <div className="wd-sky" aria-hidden="true">
        <div className="wd-flare" />
        <div className="wd-hole"><i /></div>
        {Array.from({ length: 14 }, (_, i) => <b key={i} className="wd-ray" style={{ ['--r' as string]: `${i * (360 / 14)}deg`, animationDelay: `${0.35 + (i % 3) * 0.05}s` }} />)}
      </div>

      <div className="wd-body">
        <div className="eyebrow wd-in" style={{ animationDelay: '0.7s' }}>Round {round} · {week} of 6 weeks</div>
        <div className="wd-title wd-in" style={{ animationDelay: '0.8s' }}>Week {week}<br /><span>complete.</span></div>

        <div className="wd-weeks wd-in" style={{ animationDelay: '0.9s' }}>
          {Array.from({ length: 6 }, (_, i) => <i key={i} className={i < week - 1 ? 'on' : i === week - 1 ? 'now' : i === week ? 'next' : ''} />)}
        </div>

        <div className="wd-stats wd-in" style={{ animationDelay: '1s' }}>
          <div><b><CountUp value={data.workouts} delay={1000} /></b><span>workouts</span></div>
          <div><b><CountUp value={data.sets} delay={1080} /></b><span>sets</span></div>
          <div><b>{data.volume >= 1e5 ? <><CountUp value={Math.round(data.volume / 1000)} delay={1160} />k</> : <CountUp value={data.volume} delay={1160} ms={1300} />}</b><span>lb moved</span></div>
          <div><b><CountUp value={data.prs.length} delay={1240} /></b><span>PR{data.prs.length === 1 ? '' : 's'}</span></div>
        </div>
        {data.prs.length > 0 && (
          <div className="wd-prs wd-in" style={{ animationDelay: '1.3s' }}>
            {data.prs.slice(0, 3).map((p) => <span key={p.key + p.at} className="chip accent"><Icon name="trophy" size={12} /> {p.name} {p.set.weight}×{p.set.reps}</span>)}
            {data.prs.length > 3 && <span className="chip">+{data.prs.length - 3} more</span>}
          </div>
        )}

        <div className="wd-unlock wd-in" style={{ animationDelay: '1.5s' }}>
          <div className="spread">
            <span className="eyebrow" style={{ color: 'var(--accent-hi)' }}><Icon name="check" size={12} /> Week {next} unlocked</span>
            {phase2 && <span className="chip accent">Phase 2</span>}
          </div>
          {[...after].map(([focus, r]) => {
            const was = before.get(focus);
            return (
              <div key={focus} className="wd-range">
                <span>{focus}</span>
                <span className="faint">{was ? fmtRange(was) : ''}</span>
                <Icon name="chevron" size={14} />
                <b>{fmtRange(r)} reps</b>
              </div>
            );
          })}
          <p>{phase2
            ? 'Phase 2 adds dropsets on the last set of each exercise. Starting weights for the new ranges are ready.'
            : 'New rep ranges mean new weights. Each lift starts with a suggestion from what you lifted this week.'}</p>
        </div>
      </div>

      <div className="wd-foot wd-in" style={{ animationDelay: '1.7s' }}>
        <button className="btn big" onClick={() => { haptic(); onGo(); }}>Start week {next}</button>
        <button className="linkbtn" style={{ marginTop: 12, width: '100%', justifyContent: 'center', textAlign: 'center' }} onClick={onLater}>Back to Today</button>
      </div>
    </div>
  );
}
