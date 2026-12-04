import { useMemo } from 'react';
import type { Session } from '../lib/db';
import { timelineOf } from '../lib/timeline';
import { fmtDur } from '../lib/weekcheck';

const HUES = ['#a78bfa', '#7dd3fc', '#f0abfc', '#86efac', '#fcd34d', '#fda4af', '#c4b5fd', '#67e8f9'];
const mins = (s: number) => (s < 60 ? `${Math.round(s)}s` : `${Math.round(s / 60)} min`);

/**
 * The workout laid out in time: a lane of exercises, then every set and rest to scale.
 * Rests that ran long are gold, rushed ones are coral, and sets done too fast are marked.
 */
export function SessionTimeline({ session }: { session: Session }) {
  const tl = useMemo(() => timelineOf(session), [session]);
  if (!tl) return null;
  const total = (tl.t1 - tl.t0) / 1000;
  const pps = Math.max(0.32, 330 / total); // pixels per second: fill the card, scroll if long
  const width = Math.ceil(total * pps);
  const X = (t: number) => ((t - tl.t0) / 1000) * pps;
  const tickEvery = total > 3600 ? 600 : total > 1500 ? 300 : 120;
  const ticks = Array.from({ length: Math.floor(total / tickEvery) + 1 }, (_, i) => i * tickEvery);
  const notes = [
    tl.long && `${tl.long} rest${tl.long === 1 ? '' : 's'} ran long`,
    tl.short && `${tl.short} rest${tl.short === 1 ? '' : 's'} cut short`,
    tl.rushedSets && `${tl.rushedSets} set${tl.rushedSets === 1 ? '' : 's'} rushed`,
  ].filter(Boolean) as string[];
  const restShare = tl.restSec / Math.max(1, tl.restSec + tl.liftSec);

  return (
    <div className="card tlcard">
      <div className="tl-head">
        <div><b>{mins(tl.liftSec)}</b><span>lifting</span></div>
        <div><b>{mins(tl.restSec)}</b><span>resting</span></div>
        <div><b>{fmtDur(Math.round(tl.medianRest))}</b><span>typical rest</span></div>
      </div>
      <div className="tl-split" aria-hidden="true"><i style={{ width: `${(1 - restShare) * 100}%` }} /></div>

      <div className="tl-scroll">
        <div className="tl-canvas" style={{ width }}>
          <div className="tl-lane">
            {tl.blocks.map((b, i) => (
              <span key={i} style={{ left: X(b.start), width: Math.max(3, X(b.end) - X(b.start)), ['--h' as string]: HUES[b.ex % HUES.length] }}>
                <em>{b.name}</em>
              </span>
            ))}
          </div>
          <div className="tl-track">
            {tl.items.map((it, i) => it.kind === 'set' ? (
              <i key={i} className={`tl-set ${it.rushed ? 'rushed' : ''} ${it.guessed ? 'guess' : ''}`}
                style={{ left: X(it.start), width: Math.max(3, X(it.end) - X(it.start)), ['--h' as string]: HUES[it.ex % HUES.length], animationDelay: `${(i / tl.items.length) * 0.9}s` }}
                title={it.label} />
            ) : (
              <i key={i} className={`tl-rest ${it.flag ?? ''}`} style={{ left: X(it.start), width: Math.max(1, X(it.end) - X(it.start)), animationDelay: `${(i / tl.items.length) * 0.9}s` }}
                title={fmtDur(Math.round((it.end - it.start) / 1000))} />
            ))}
          </div>
          <div className="tl-axis">
            {ticks.map((t) => <span key={t} style={{ left: t * pps }}>{t === 0 ? '0' : `${Math.round(t / 60)}m`}</span>)}
          </div>
        </div>
      </div>

      <div className="tl-legend">
        <span><i className="k set" />set</span>
        <span><i className="k rest" />rest</span>
        <span><i className="k long" />ran long</span>
        <span><i className="k short" />cut short</span>
      </div>
      <p className="tl-note">{notes.length ? `${notes.join(' · ')}. ` : 'Steady pacing all the way through. '}
        {tl.long > 1 ? 'Long gaps usually mean waiting on equipment or the phone. Worth a look if sessions run over.' : tl.short > 1 ? 'Short rests can cost reps on the next set on heavy days.' : ''}</p>
    </div>
  );
}
