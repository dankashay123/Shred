import { useState } from 'react';
import { db, saveSettings, type Session, type Settings } from '../lib/db';
import { position } from '../lib/logic';
import { weightTrend } from '../lib/stats';
import { ADJUST_LIMIT, adjustTargets, verdictFor, weekOfBody, type CheckIn, type Goal, type Verdict, type Week } from '../lib/checkin';
import { nutriPhase, targets } from '../data/nutrition';
import { addPhoto, photoLabel } from '../lib/photos';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

export const getCheckIns = async () => ((await db.kv.get('checkins'))?.value as CheckIn[] | undefined) ?? [];

const num = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const signed = (n: number, d = 1) => { const r = Number(n.toFixed(d)); return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r).toFixed(d)}`; };
export const kcalText = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)} kcal`;

/** Weigh in, waist, photo, then see the week and whether to nudge calories. */
export function CheckInSheet({ open, onClose, sessions, settings }: { open: boolean; onClose: () => void; sessions: Session[]; settings: Settings }) {
  const [w, setW] = useState('');
  const [waist, setWaist] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [goal, setGoal] = useState<Goal>(settings.goal);
  const [result, setResult] = useState<{ wk: Week; v: Verdict } | null>(null);
  const [busy, setBusy] = useState(false);
  const pos = position(sessions, settings.round, settings.track);

  const close = () => { setW(''); setWaist(''); setPhoto(null); setResult(null); onClose(); };

  const next = async () => {
    setBusy(true);
    try {
      const wt = num(w), ws = num(waist);
      const entry = { at: Date.now(), ...(wt > 50 && wt < 700 ? { weight: Math.round(wt * 10) / 10 } : {}), ...(ws > 15 && ws < 80 ? { waist: ws } : {}) };
      if (Object.keys(entry).length > 1) await db.body.add(entry);
      if (photo) await addPhoto(photo, photoLabel(pos));
      const body = await db.body.toArray();
      const t = weightTrend(body);
      if (t.length) await saveSettings({ bodyweight: Math.round(t[t.length - 1].trend) });
      if (goal !== settings.goal) await saveSettings({ goal });
      const wk = weekOfBody(body);
      const v = verdictFor(wk, goal, (await getCheckIns()).length === 0, settings.kcalAdjust);
      setResult({ wk, v });
    } finally { setBusy(false); }
  };

  const finish = async (adjust: number) => {
    if (!result) return;
    const { wk, v } = result;
    const rec: CheckIn = {
      at: Date.now(), weight: wk.now?.trend ?? null, change: wk.change, rate: wk.rate,
      waist: wk.waist, waistChange: wk.waistChange, verdict: v.kind, adjust,
    };
    await db.kv.put({ key: 'checkins', value: [...(await getCheckIns()), rec] });
    if (adjust) await saveSettings({ kcalAdjust: Math.max(-ADJUST_LIMIT, Math.min(ADJUST_LIMIT, settings.kcalAdjust + adjust)) });
    close();
  };

  // Today's targets before and after the suggested change, for the preview.
  const bw = settings.bodyweight;
  const phase = nutriPhase(pos.plan === 'custom' ? 6 : pos.week);
  const base = bw ? targets(bw, phase, 'workout') : null;
  const before = base && adjustTargets(base, settings.kcalAdjust);
  const after = base && result && adjustTargets(base, settings.kcalAdjust + result.v.suggest);

  return (
    <Sheet open={open} onClose={close} title="Weekly check-in">
      {!result ? (
        <div className="stack">
          <p className="muted" style={{ fontSize: 13.5, margin: '-6px 0 0', lineHeight: 1.5 }}>
            Two minutes, once a week. Best first thing in the morning, before eating. Everything is optional.
          </p>
          <div className="ciform">
            <label><span className="eyebrow">Weight · lb</span>
              <input className="textin" inputMode="decimal" placeholder={bw ? String(bw) : '—'} value={w} onChange={(e) => setW(e.target.value)} />
            </label>
            <label><span className="eyebrow">Waist · in</span>
              <input className="textin" inputMode="decimal" placeholder="at the navel" value={waist} onChange={(e) => setWaist(e.target.value)} />
            </label>
          </div>
          <label className={`btn sm ghost ${photo ? 'has' : ''}`}>
            <Icon name={photo ? 'check' : 'plus'} size={16} /> {photo ? 'Photo added' : `Progress photo (${photoLabel(pos)})`}
            <input type="file" accept="image/*" hidden onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          </label>
          <div>
            <div className="eyebrow" style={{ marginBottom: 8 }}>Goal</div>
            <div className="seg">
              <button className={goal === 'cut' ? 'on' : ''} onClick={() => setGoal('cut')}>Lose fat</button>
              <button className={goal === 'maintain' ? 'on' : ''} onClick={() => setGoal('maintain')}>Hold weight</button>
            </div>
          </div>
          <button className="btn" disabled={busy} onClick={next}>See my week</button>
        </div>
      ) : (
        <div className="stack">
          <div className="cistats">
            <div><div className="eyebrow">Trend</div><div className="v">{result.wk.now ? result.wk.now.trend.toFixed(1) : '—'}<small>lb</small></div></div>
            <div><div className="eyebrow">Per week</div><div className="v">{result.wk.change != null ? signed(result.wk.change) : '—'}<small>lb</small></div></div>
            <div><div className="eyebrow">Waist</div><div className="v">{result.wk.waistChange != null ? signed(result.wk.waistChange, 2) : result.wk.waist ?? '—'}<small>in</small></div></div>
          </div>
          <div className={`verdict ${result.v.kind}`}>
            <b>{result.v.title}</b>
            <p>{result.v.detail}</p>
          </div>
          {result.v.suggest !== 0 && before && after && (
            <div className="muted" style={{ fontSize: 13.5, fontFamily: 'var(--mono)' }}>
              Training day: {before.kcal.toLocaleString()} → <b style={{ color: 'var(--text)' }}>{after.kcal.toLocaleString()} kcal</b> · carbs {before.c}→{after.c} g · fat {before.f}→{after.f} g
            </div>
          )}
          {result.v.suggest !== 0 ? (
            <>
              <button className="btn" onClick={() => finish(result.v.suggest)}>Apply {kcalText(result.v.suggest)} a day</button>
              <button className="btn ghost" onClick={() => finish(0)}>Keep my targets</button>
            </>
          ) : (
            <button className="btn" onClick={() => finish(0)}>Done</button>
          )}
          {result.wk.weighIns < 3 && result.v.kind !== 'nodata' && (
            <p className="faint" style={{ fontSize: 12.5, margin: 0 }}>Only {result.wk.weighIns} weigh-in{result.wk.weighIns === 1 ? '' : 's'} this week. More make the trend more reliable.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}
