import { useMemo, useState } from 'react';
import type { Session } from '../lib/db';
import { fmtRange } from '../lib/logic';
import { weekPreview } from '../lib/weekpreview';
import { Icon } from './Icon';

/** Start-of-week card: the week's rep ranges and which lifts earned more weight. */
export function WeekPreviewCard({ sessions, week, onClose }: { sessions: Session[]; week: number; onClose: () => void }) {
  const p = useMemo(() => weekPreview(sessions, week), [sessions, week]);
  const [more, setMore] = useState(false);
  const due = more ? p.due : p.due.slice(0, 3);
  return (
    <div className="wkprev">
      <div className="wp-glow" aria-hidden="true" />
      <div className="spread">
        <span className="eyebrow" style={{ color: 'var(--accent-hi)' }}>Week {week} preview</span>
        <button className="edicon" aria-label="Close preview" onClick={onClose}><Icon name="x" size={14} /></button>
      </div>
      <div className="wp-ranges">
        {p.ranges.map((r) => (
          <div key={r.focus}>
            <span>{r.focus}</span>
            <b>{fmtRange(r.reps)}</b>
            <small>reps</small>
          </div>
        ))}
        {p.dropsets && <div className="drop"><span>Last set</span><b>Drop</b><small>set</small></div>}
      </div>
      {p.due.length > 0 ? (
        <>
          <div className="eyebrow" style={{ marginTop: 14 }}><Icon name="up" size={11} /> Due more weight · {p.due.length}</div>
          <div className="wp-due">
            {due.map((d) => (
              <div key={d.id}>
                <span className="nm">{d.name}<span className="faint">{d.why}</span></span>
                {d.start != null && <b>{d.start}<small>lb</small></b>}
              </div>
            ))}
          </div>
          {p.due.length > 3 && <button className="minibtn" style={{ marginTop: 8 }} onClick={() => setMore(!more)}>{more ? 'Fewer' : `All ${p.due.length}`}</button>}
        </>
      ) : (
        <p className="muted" style={{ fontSize: 13, margin: '12px 0 0', lineHeight: 1.45 }}>
          {p.ready ? `Starting weights are ready for ${p.ready} lift${p.ready === 1 ? '' : 's'}, from what you lifted before.` : 'Pick weights you can take close to failure in these ranges. The app learns from there.'}
        </p>
      )}
    </div>
  );
}
