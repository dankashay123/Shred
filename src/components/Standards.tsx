import { saveSettings, type Session, type Settings } from '../lib/db';
import { LEVELS, standings, standardOf, standingFor, type Standing } from '../lib/standards';

function Row({ s, onOpen }: { s: Standing; onOpen?: () => void }) {
  const label = s.level < 0 ? 'Below beginner' : LEVELS[s.level];
  return (
    <button className="stdrow" onClick={onOpen} disabled={!onOpen}>
      <div className="spread">
        <b>{s.name}</b>
        <span className={`stdlvl l${s.level}`}>{label}</span>
      </div>
      <div className="stdbar">
        {LEVELS.map((_, i) => <i key={i} className={i <= s.level ? 'on' : i === s.level + 1 ? 'next' : ''} style={i === s.level + 1 ? { ['--p' as string]: `${s.progress * 100}%` } : undefined} />)}
      </div>
      <div className="faint stdsub">
        {Math.round(s.e1)} lb est. max · {s.ratio.toFixed(2)}× body weight
        {s.next ? ` · ${Math.max(5, Math.ceil((s.next.weight - s.e1) / 5) * 5)} lb to ${LEVELS[s.next.level]}` : ' · top of the chart'}
      </div>
    </button>
  );
}

function SexPick({ settings }: { settings: Settings }) {
  return (
    <div>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Compare with standards for</div>
      <div className="seg">
        <button className={settings.sex === 'm' ? 'on' : ''} onClick={() => saveSettings({ sex: 'm' })}>Men</button>
        <button className={settings.sex === 'f' ? 'on' : ''} onClick={() => saveSettings({ sex: 'f' })}>Women</button>
      </div>
    </div>
  );
}

/** Progress card: each big lift's level for your body weight. */
export function StandardsCard({ sessions, settings, onOpen }: { sessions: Session[]; settings: Settings; onOpen: (key: string, name: string) => void }) {
  const bw = settings.bodyweight;
  if (!bw) return <div className="card muted" style={{ fontSize: 14 }}>Log your body weight (Progress → body) to see how your lifts compare with strength standards.</div>;
  if (!settings.sex) return <div className="card stack"><div className="muted" style={{ fontSize: 14 }}>See where your bench, squat, deadlift, press, row and curl stand for a {bw} lb lifter.</div><SexPick settings={settings} /></div>;
  const list = standings(sessions, bw, settings.sex);
  return (
    <div className="card">
      {list.length ? list.map((s) => <Row key={s.key} s={s} onOpen={() => onOpen(s.key, s.name)} />) : (
        <div className="muted" style={{ fontSize: 14 }}>Log bench, squat, deadlift, shoulder press, rows or curls to see where you stand.</div>
      )}
      <div className="spread faint stdfoot">
        <span>At {bw} lb · last 8 weeks</span>
        <div className="seg mini">
          <button className={settings.sex === 'm' ? 'on' : ''} onClick={() => saveSettings({ sex: 'm' })}>Men</button>
          <button className={settings.sex === 'f' ? 'on' : ''} onClick={() => saveSettings({ sex: 'f' })}>Women</button>
        </div>
      </div>
    </div>
  );
}

/** One-line standing for an exercise history page (when the lift has a standard). */
export function StandingLine({ exKey, e1, settings }: { exKey: string; e1: number; settings: Settings | undefined }) {
  const std = standardOf(exKey);
  if (!std || !settings?.bodyweight || !settings.sex) return null;
  return <Row s={standingFor(std, e1, settings.bodyweight, settings.sex)} />;
}
