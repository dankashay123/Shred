import { useState } from 'react';
import { e1rm } from '../lib/logic';
import { plateMath, warmups } from '../lib/plates';
import { BAR, GYM, snapLoad } from '../lib/gear';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

type Tool = 'plates' | 'max' | 'warmup';

const num = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };

/** Bars you'll find at LA Fitness: Olympic, EZ curl (~25) and the lighter fixed/technique bars. */
const BARS: [number, string][] = [[45, 'Olympic'], [35, 'Women\'s'], [25, 'EZ curl'], [15, 'Light']];

/** Plates for one side, biggest first, with repeats grouped (45 ×2). */
export function PlateChips({ perSide }: { perSide: number[] }) {
  const groups: [number, number][] = [];
  for (const p of perSide) { const g = groups[groups.length - 1]; if (g && g[0] === p) g[1]++; else groups.push([p, 1]); }
  return <>{groups.map(([p, n], i) => <span key={i} className={`plate p${String(p).replace('.', '_')}`}>{p}{n > 1 && <i>×{n}</i>}</span>)}</>;
}

/** Plates as numbered squares either side of a plain line: [25][45×2] ——— [45×2][25]. One side only for a lever you load on one end. */
export function PlateRow({ perSide, oneSide, label }: { perSide: number[]; oneSide?: boolean; label?: string }) {
  const side = <PlateChips perSide={perSide} />;
  const left = <PlateChips perSide={[...perSide].reverse()} />;
  return (
    <div className="platerow">
      {!oneSide && <span className="pr-side l">{left}</span>}
      <span className="pr-bar">{label && <em>{label}</em>}</span>
      <span className="pr-side">{side}</span>
    </div>
  );
}

function Plates({ weight, bar, plates }: { weight: number; bar: number; plates: number[] }) {
  const m = plateMath(weight, bar, plates);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {m.perSide.length ? <PlateRow perSide={m.perSide} label={`${bar} lb bar`} /> : <p className="muted" style={{ fontSize: 13, margin: 0 }}>Just the {bar} lb bar.</p>}
      {!m.exact && <span style={{ color: 'var(--gold)', fontSize: 12, fontFamily: 'var(--mono)' }}>Closest load {m.loaded} lb</span>}
    </div>
  );
}

function WeightIn({ value, onChange, label, step = 5 }: { value: string; onChange: (v: string) => void; label: string; step?: number }) {
  const bump = (d: number) => onChange(String(Math.max(0, (num(value) || 0) + d * step)));
  return (
    <label className="toolin">
      <span className="eyebrow">{label}</span>
      <span className="row" style={{ gap: 8 }}>
        <button className="edicon" aria-label={`Less ${label}`} onClick={(e) => { e.preventDefault(); bump(-1); }}><Icon name="minus" size={16} /></button>
        <input className="textin" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
        <button className="edicon" aria-label={`More ${label}`} onClick={(e) => { e.preventDefault(); bump(1); }}><Icon name="plus" size={16} /></button>
      </span>
    </label>
  );
}

/** Plate calculator, max estimate and warm-up ramp, usable any time. */
export function ToolsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tool, setTool] = useState<Tool>('plates');
  const [bar, setBar] = useState(BAR);
  const [pw, setPw] = useState('135');
  const [mw, setMw] = useState('185');
  const [mr, setMr] = useState('8');
  const [rir, setRir] = useState(0);
  const [ww, setWw] = useState('225');
  const [range, setRange] = useState<5 | 8 | 12>(8);
  const [isBar, setIsBar] = useState(true);
  const plates = GYM.plates;
  const snap = (w: number) => snapLoad(w, 'barbell', GYM, bar);

  const reps = Math.round(num(mr));
  const max = num(mw) && reps ? e1rm(num(mw), reps + rir) : 0;

  return (
    <Sheet open={open} onClose={onClose} title="Gym tools">
      <div className="seg" style={{ marginBottom: 16 }}>
        <button className={tool === 'plates' ? 'on' : ''} onClick={() => setTool('plates')}>Plates</button>
        <button className={tool === 'max' ? 'on' : ''} onClick={() => setTool('max')}>Max</button>
        <button className={tool === 'warmup' ? 'on' : ''} onClick={() => setTool('warmup')}>Warm-up</button>
      </div>

      {tool !== 'max' && (tool === 'plates' || isBar) && (
        <div className="row" style={{ gap: 8, marginBottom: 14, alignItems: 'center' }}>
          <span className="eyebrow" style={{ flex: 'none' }}>Bar</span>
          <div className="seg barseg" style={{ flex: 1 }}>
            {BARS.map(([b, l]) => <button key={b} className={bar === b ? 'on' : ''} onClick={() => setBar(b)}><b>{b}</b><small>{l}</small></button>)}
          </div>
        </div>
      )}

      {tool === 'plates' && (
        <div className="stack">
          <WeightIn label="Total weight · lb" value={pw} onChange={setPw} step={Math.min(...plates) * 2 || 5} />
          {num(pw) > 0 && <Plates weight={num(pw)} bar={bar} plates={plates} />}
          {num(pw) > 0 && num(pw) < bar && <p className="muted" style={{ fontSize: 13, margin: 0 }}>Lighter than the bar.</p>}
        </div>
      )}

      {tool === 'max' && (
        <div className="stack">
          <div className="ciform">
            <WeightIn label="Weight · lb" value={mw} onChange={setMw} />
            <WeightIn label="Reps" value={mr} onChange={setMr} step={1} />
          </div>
          <div>
            <div className="eyebrow" style={{ marginBottom: 8 }}>Reps left in the tank</div>
            <div className="seg">
              {[0, 1, 2, 3].map((r) => <button key={r} className={rir === r ? 'on' : ''} onClick={() => setRir(r)}>{r === 3 ? '3+' : r === 0 ? 'None' : r}</button>)}
            </div>
          </div>
          {max > 0 && (
            <>
              <div className="toolbig"><span className="eyebrow">Estimated 1-rep max</span><b>{Math.round(max)}<small>lb</small></b></div>
              <div className="card">
                {[1, 3, 5, 8, 10, 12, 15].map((r) => {
                  const w = max / (1 + (r <= 1 ? 0 : r / 30));
                  return (
                    <div key={r} className="maxrow">
                      <span>{r} rep{r === 1 ? '' : 's'}</span>
                      <span className="faint">{Math.round((w / max) * 100)}%</span>
                      <b>{snap(w)} lb</b>
                    </div>
                  );
                })}
              </div>
              <p className="faint" style={{ fontSize: 12, margin: 0 }}>Epley formula. Most accurate from sets of 3–10 reps taken close to failure. Weights are rounded to loads you can make.</p>
            </>
          )}
        </div>
      )}

      {tool === 'warmup' && (
        <div className="stack">
          <WeightIn label="Working weight · lb" value={ww} onChange={setWw} />
          <div className="seg">
            {([[5, 'Heavy ≤5'], [8, '6–8 reps'], [12, '9+ reps']] as const).map(([r, l]) => (
              <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{l}</button>
            ))}
          </div>
          <button className="spread" style={{ width: '100%', textAlign: 'left' }} onClick={() => setIsBar(!isBar)}>
            <span style={{ fontSize: 14 }}>Barbell lift</span>
            <span className={`toggle ${isBar ? 'on' : ''}`} />
          </button>
          {num(ww) > 0 && (
            <div className="card">
              {[...warmups(num(ww), range, isBar, bar).map((s) => ({ ...s, weight: isBar ? snap(s.weight) : s.weight, work: false })), { weight: num(ww), reps: 0, work: true }]
                .filter((s, i, a) => s.work || (s.weight < num(ww) && (i === 0 || s.weight > a[i - 1].weight)))
                .map((s, i) => (
                  <div key={i} className={`toolwu ${s.work ? 'work' : ''}`}>
                    <div className="spread">
                      <span>{s.work ? 'Working sets' : `Warm-up ${i + 1}`}</span>
                      <b>{s.weight} lb{s.work ? '' : ` × ${s.reps}`}</b>
                    </div>
                    {isBar && s.weight >= bar && <Plates weight={s.weight} bar={bar} plates={plates} />}
                  </div>
                ))}
            </div>
          )}
          <p className="faint" style={{ fontSize: 12, margin: 0 }}>Same ramp the workout screen uses: bigger jumps for lighter work, more small steps before heavy sets.</p>
        </div>
      )}
    </Sheet>
  );
}
