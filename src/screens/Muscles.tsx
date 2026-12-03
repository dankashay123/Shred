import { useMemo, useState } from 'react';
import { roundOf, type Session } from '../lib/db';
import { GROUPS, GROUP_LABEL, SWEET_SPOT, musclesFor, volume, weeklyVolume, type Group, type Volume } from '../lib/muscles';

const DAY = 864e5;
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Color for a weekly set count: dim → violet → bright (sweet spot) → hot (a lot). */
function heat(sets: number) {
  if (sets <= 0) return { fill: 'rgba(255,255,255,0.05)', glow: false };
  if (sets > SWEET_SPOT[1]) return { fill: 'rgba(255,51,88,0.75)', glow: true };
  const t = Math.min(1, sets / SWEET_SPOT[1]);
  return { fill: `rgba(167,139,250,${(0.16 + 0.7 * t).toFixed(2)})`, glow: sets >= SWEET_SPOT[0] };
}

export function Muscles({ sessions, round }: { sessions: Session[]; round: number }) {
  const [period, setPeriod] = useState<'week' | 'round'>('week');
  const [picked, setPicked] = useState<Group | null>(null);
  const done = useMemo(() => sessions.filter((s) => s.finishedAt && !s.skipped), [sessions]);
  const weeks = useMemo(() => weeklyVolume(done, 6), [done]);

  const roundSessions = done.filter((s) => roundOf(s) === round);
  const roundDays = roundSessions.length
    ? Math.max(7, (Date.now() - Math.min(...roundSessions.map((s) => s.startedAt))) / DAY)
    : 7;
  const v: Volume = useMemo(() => {
    if (period === 'week') return weeks[weeks.length - 1].v;
    const total = volume(roundSessions);
    const per = 7 / roundDays;
    return Object.fromEntries(GROUPS.map((g) => [g, Math.round(total[g] * per * 10) / 10])) as Volume;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, weeks, roundSessions.length, roundDays]);

  const low = GROUPS.filter((g) => v[g] < SWEET_SPOT[0]);
  const high = GROUPS.filter((g) => v[g] > SWEET_SPOT[1]);
  const any = GROUPS.some((g) => v[g] > 0);

  return (
    <div>
      <div className="seg">
        <button className={period === 'week' ? 'on' : ''} onClick={() => setPeriod('week')}>Last 7 days</button>
        <button className={period === 'round' ? 'on' : ''} onClick={() => setPeriod('round')}>Round avg / wk</button>
      </div>

      <div className="card bodymap" style={{ marginTop: 14 }}>
        <BodyFigure side="front" v={v} picked={picked} onPick={setPicked} />
        <BodyFigure side="back" v={v} picked={picked} onPick={setPicked} />
      </div>
      <div className="heat-legend">
        <span><i style={{ background: heat(0).fill }} />0</span>
        <span><i style={{ background: heat(5).fill }} />1–9</span>
        <span><i style={{ background: heat(15).fill }} />{SWEET_SPOT[0]}–{SWEET_SPOT[1]}</span>
        <span><i style={{ background: heat(25).fill }} />{SWEET_SPOT[1]}+</span>
        <span className="faint">sets / week</span>
      </div>

      {picked && <MuscleDetail group={picked} weeks={weeks} sessions={done} onClose={() => setPicked(null)} />}

      {any && (
        <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.5, margin: '14px 2px 0' }}>
          {low.length === 0 && high.length === 0
            ? 'Every muscle group is in the 10–20 sets a week range.'
            : <>
                {low.length > 0 && <>Under 10 sets: <b style={{ color: 'var(--text)' }}>{low.map((g) => GROUP_LABEL[g]).join(', ')}</b>. </>}
                {high.length > 0 && <>Over 20: <b style={{ color: '#ff7d95' }}>{high.map((g) => GROUP_LABEL[g]).join(', ')}</b>. </>}
              </>}
          {' '}A set counts fully for the main muscle and half for helpers. About 10–20 hard sets a week per muscle is a common range for building and keeping muscle.
        </p>
      )}
      {!any && <p className="muted" style={{ fontSize: 14, marginTop: 14 }}>No workouts in this period yet. Log some sets and the map lights up.</p>}

      <div className="h2">By muscle</div>
      <div className="card">
        {[...GROUPS].sort((a, b) => v[b] - v[a]).map((g) => (
          <button key={g} className={`volrow ${picked === g ? 'on' : ''}`} onClick={() => setPicked(picked === g ? null : g)}>
            <span className="nm">{GROUP_LABEL[g]}</span>
            <span className="track">
              <span className="sweet" style={{ left: `${(SWEET_SPOT[0] / 30) * 100}%`, width: `${((SWEET_SPOT[1] - SWEET_SPOT[0]) / 30) * 100}%` }} />
              <span className="fill" style={{ width: `${Math.min(100, (v[g] / 30) * 100)}%`, background: heat(v[g]).fill }} />
            </span>
            <span className="val num">{fmt(v[g])}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function MuscleDetail({ group, weeks, sessions, onClose }: {
  group: Group; weeks: ReturnType<typeof weeklyVolume>; sessions: Session[]; onClose: () => void;
}) {
  const vals = weeks.map((w) => w.v[group]);
  const max = Math.max(SWEET_SPOT[1] * 1.25, ...vals);
  const last = weeks[weeks.length - 1];
  const from = weeks[0].from;
  const by = new Map<string, number>();
  for (const s of sessions) {
    if (s.startedAt < from) continue;
    for (const set of s.sets) {
      const t = musclesFor(set.exerciseId, set.name);
      const w = t.primary.includes(group) ? 1 : t.secondary.includes(group) ? 0.5 : 0;
      if (w) by.set(set.name, (by.get(set.name) ?? 0) + w);
    }
  }
  const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="spread">
        <div className="display" style={{ fontSize: 16 }}>{GROUP_LABEL[group]}</div>
        <button className="chip" onClick={onClose}>Close</button>
      </div>
      <div className="eyebrow" style={{ marginTop: 12 }}>Sets per week · last 6 weeks</div>
      <div className="volbars">
        {weeks.map((w, i) => (
          <div key={w.from} className="col">
            <span className="num">{w.v[group] ? fmt(w.v[group]) : ''}</span>
            <span className="bar">
              <span className="band" style={{ bottom: `${(SWEET_SPOT[0] / max) * 100}%`, height: `${((SWEET_SPOT[1] - SWEET_SPOT[0]) / max) * 100}%` }} />
              <i style={{ height: `${(w.v[group] / max) * 100}%`, background: heat(w.v[group]).fill }} />
            </span>
            <span className="faint">{i === weeks.length - 1 ? 'now' : `-${weeks.length - 1 - i}w`}</span>
          </div>
        ))}
      </div>
      {top.length > 0 ? (
        <>
          <div className="eyebrow" style={{ marginTop: 14 }}>Where the sets came from</div>
          {top.map(([name, n]) => (
            <div key={name} className="spread" style={{ fontSize: 14, padding: '7px 0', borderTop: '1px solid var(--line)' }}>
              <span>{name}</span><span className="num muted">{fmt(n)}</span>
            </div>
          ))}
        </>
      ) : <p className="muted" style={{ fontSize: 13.5 }}>No sets for this muscle in the last 6 weeks.</p>}
      <div className="faint" style={{ fontSize: 12, marginTop: 8 }}>This week: {fmt(last.v[group])} sets.</div>
    </div>
  );
}

// ---------- stylized figure ----------
type Shape = { g?: Group; d?: string; e?: [number, number, number, number, number?] };

const BASE: Shape[] = [
  { e: [60, 17, 10, 12] }, // head
  { d: 'M54 28h12v8H54z' }, // neck
  { d: 'M40 116q20 10 40 0l2 16q-22 8-44 0z' }, // hips
  { e: [19, 134, 4, 6] }, { e: [101, 134, 4, 6] }, // hands
  { e: [50, 180, 6, 6] }, { e: [70, 180, 6, 6] }, // knees
  { e: [49, 244, 6, 4] }, { e: [71, 244, 6, 4] }, // feet
];

const FRONT: Shape[] = [
  { g: 'traps', d: 'M48 36q12 6 24 0l6 8H42z' },
  { g: 'shoulders', e: [33, 50, 10, 9] }, { g: 'shoulders', e: [87, 50, 10, 9] },
  { g: 'chest', d: 'M43 46q8-4 16 0v22q-9 4-17-3z' }, { g: 'chest', d: 'M77 46q-8-4-16 0v22q9 4 17-3z' },
  { g: 'biceps', e: [28, 77, 6, 13, -8] }, { g: 'biceps', e: [92, 77, 6, 13, 8] },
  { g: 'forearms', e: [22, 108, 5, 15, -10] }, { g: 'forearms', e: [98, 108, 5, 15, 10] },
  { g: 'abs', d: 'M49 72h22v40q-11 6-22 0z' },
  { g: 'quads', e: [50, 150, 9, 25, 3] }, { g: 'quads', e: [70, 150, 9, 25, -3] },
  { g: 'calves', e: [49, 212, 6, 22] }, { g: 'calves', e: [71, 212, 6, 22] },
];

const BACK: Shape[] = [
  { g: 'traps', d: 'M60 32l20 14-20 26-20-26z' },
  { g: 'shoulders', e: [33, 50, 10, 9] }, { g: 'shoulders', e: [87, 50, 10, 9] },
  { g: 'back', d: 'M42 56q6 2 16 18v32q-10 0-14-10z' }, { g: 'back', d: 'M78 56q-6 2-16 18v32q10 0 14-10z' },
  { g: 'triceps', e: [28, 77, 6, 13, -8] }, { g: 'triceps', e: [92, 77, 6, 13, 8] },
  { g: 'forearms', e: [22, 108, 5, 15, -10] }, { g: 'forearms', e: [98, 108, 5, 15, 10] },
  { g: 'glutes', e: [51, 126, 10, 11] }, { g: 'glutes', e: [69, 126, 10, 11] },
  { g: 'hamstrings', e: [50, 158, 8, 21, 3] }, { g: 'hamstrings', e: [70, 158, 8, 21, -3] },
  { g: 'calves', e: [49, 210, 7, 22] }, { g: 'calves', e: [71, 210, 7, 22] },
];

type ShapeProps = Omit<React.SVGProps<SVGElement>, 'ref'>;

function draw(s: Shape, props: ShapeProps, key: number) {
  if (s.e) {
    const [cx, cy, rx, ry, rot] = s.e;
    return <ellipse key={key} cx={cx} cy={cy} rx={rx} ry={ry} transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined} {...(props as React.SVGProps<SVGEllipseElement>)} />;
  }
  return <path key={key} d={s.d} {...(props as React.SVGProps<SVGPathElement>)} />;
}

function BodyFigure({ side, v, picked, onPick }: { side: 'front' | 'back'; v: Volume; picked: Group | null; onPick: (g: Group | null) => void }) {
  const shapes = side === 'front' ? FRONT : BACK;
  return (
    <figure>
      <svg viewBox="0 0 120 252" role="img" aria-label={`${side} muscle map`}>
        <defs>
          <filter id={`glow-${side}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {BASE.map((s, i) => draw(s, { fill: 'rgba(255,255,255,0.045)', stroke: 'rgba(255,255,255,0.08)', strokeWidth: 0.6 }, i))}
        {shapes.map((s, i) => {
          const h = heat(v[s.g!]);
          const on = picked === s.g;
          return draw(s, {
            fill: h.fill,
            stroke: on ? '#f1effa' : 'rgba(255,255,255,0.1)',
            strokeWidth: on ? 1.4 : 0.6,
            filter: h.glow ? `url(#glow-${side})` : undefined,
            style: { cursor: 'pointer', transition: 'fill 0.3s' },
            onClick: () => onPick(on ? null : s.g!),
          }, 100 + i);
        })}
      </svg>
      <figcaption>{side}</figcaption>
    </figure>
  );
}
