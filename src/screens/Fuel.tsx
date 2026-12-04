import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  PHASE_NOTES, SAMPLE_TOTALS, SUPPLEMENT_NOTE, SWAPS, mealPlan, nutriPhase, targets,
  type DayType, type Item, type SwapGroup,
} from '../data/nutrition';
import { db, saveSettings, today, type DayLog, type Session, type Settings } from '../lib/db';
import { position } from '../lib/logic';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { FoodSheet, macroLine } from '../components/FoodSheet';
import { PLAN_ITEM_MACROS, sumMacros } from '../data/foods';
import { adjustTargets } from '../lib/checkin';
import { kcalText } from '../components/CheckInSheet';

const ROMAN = ['', 'I', 'II', 'III'];
const PHASE_WEEKS = ['', 'Week 1', 'Weeks 2–3', 'Weeks 4–6'];

export function Fuel({ sessions, settings }: { sessions: Session[]; settings: Settings }) {
  const date = today();
  const log = useLiveQuery(async () => ((await db.kv.get(`day:${date}`))?.value as DayLog | undefined) ?? { eaten: [] }, [date]);
  const [bwDraft, setBwDraft] = useState('');
  const [editBw, setEditBw] = useState(false);
  const [swapFor, setSwapFor] = useState<{ group: SwapGroup; text: string } | null>(null);
  const [openMeal, setOpenMeal] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  if (!log) return null;

  const pos = position(sessions, settings.round, settings.track);
  // Your own program after the 6 weeks follows the Phase III numbers.
  const phase = nutriPhase(pos.plan === 'custom' ? 6 : pos.week);
  // No fixed rest day: assume training unless you mark today as a rest day.
  const day: DayType = log.type ?? 'workout';
  const saveLog = (patch: Partial<DayLog>) => db.kv.put({ key: `day:${date}`, value: { ...log, ...patch } });

  const bw = settings.bodyweight;
  const t = bw ? adjustTargets(targets(bw, phase, day), settings.kcalAdjust) : null;
  const meals = mealPlan(phase, day).filter((m) => settings.showSupps || !m.supp);
  const eaten = new Set(log.eaten);
  const doneCount = meals.filter((m) => eaten.has(m.key)).length;
  const sample = SAMPLE_TOTALS[`${phase}-${day}`];

  // What you've eaten today: checked plan meals (food swaps count as the original) plus extras.
  const planEaten = mealPlan(phase, day)
    .filter((m) => eaten.has(m.key))
    .flatMap((m) => m.items)
    .flatMap((i) => (!i.supp && PLAN_ITEM_MACROS[i.text] ? [PLAN_ITEM_MACROS[i.text]] : []));
  const foods = log.foods ?? [];
  const got = sumMacros([...planEaten, ...foods]);
  const mealMacros = (key: string) => sumMacros(mealPlan(phase, day).find((m) => m.key === key)!.items.flatMap((i) => (!i.supp && PLAN_ITEM_MACROS[i.text] ? [PLAN_ITEM_MACROS[i.text]] : [])));
  const pct = (a: number, b: number) => `${Math.min(100, (a / Math.max(1, b)) * 100)}%`;

  const caffeinePlanned = mealPlan(phase, day).flatMap((m) => m.items).reduce((a, i) => a + (i.caffeineMg ?? 0), 0);
  const caffeineTaken = mealPlan(phase, day)
    .filter((m) => eaten.has(m.key))
    .flatMap((m) => m.items)
    .reduce((a, i) => a + (i.caffeineMg ?? 0), 0);

  const swapKey = (i: Item) => `${i.swap}:${i.text}`;
  const toggleMeal = (k: string) =>
    saveLog({ eaten: eaten.has(k) ? log.eaten.filter((x) => x !== k) : [...log.eaten, k] });

  const saveBw = () => {
    const n = parseFloat(bwDraft);
    if (n > 50 && n < 700) {
      void saveSettings({ bodyweight: Math.round(n) });
      setEditBw(false);
    }
  };

  return (
    <div className="screen">
      <div className="topline">
        <h1 className="h1">Fuel</h1>
        <span className="chip">Nutrition Phase {ROMAN[phase]} · {PHASE_WEEKS[phase]}</span>
      </div>

      {(!bw || editBw) && (
        <div className="card bwline">
          <div className="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>
            {bw ? 'Update your body weight.' : 'Enter your body weight to set your targets.'} Weighing in on Progress › Body updates it too.
          </div>
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <input className="textin" inputMode="decimal" placeholder={bw ? String(bw) : 'e.g. 185'} value={bwDraft} autoFocus={!!bw}
              onChange={(e) => setBwDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveBw()} />
            <span className="muted">lb</span>
            <button className="btn sm" style={{ width: 'auto', padding: '0 18px' }} onClick={saveBw}>Save</button>
          </div>
        </div>
      )}

      <div className="seg" style={{ marginTop: 14 }}>
        {(['workout', 'rest'] as DayType[]).map((d) => (
          <button key={d} className={day === d ? 'on' : ''} onClick={() => saveLog({ type: d })}>
            {d === 'workout' ? 'Training day' : phase === 3 ? 'High-carb rest day' : 'Rest day'}
          </button>
        ))}
      </div>
      <p className="faint segnote">{PHASE_NOTES[phase][day]}</p>

      {t && (
        <div className="hero" style={{ marginTop: 14 }}>
          <div className="stripes" />
          <div className="spread">
            <div className="eyebrow">Today's targets</div>
            <button className="chip" onClick={() => { setBwDraft(''); setEditBw(true); }}>{bw} lb · edit</button>
          </div>
          <div className="macros">
            {([['Protein', got.p, t.p, ''], ['Carbs', got.c, t.c, t.cMin ? '≥' : ''], ['Fat', got.f, t.f, '']] as const).map(([l, g, goal, pre]) => (
              <div key={l}>
                <div className="v">{Math.round(g)}<small>g</small></div>
                <div className={`mbar ${g > goal * 1.1 && !pre ? 'over' : ''}`}><i style={{ width: pct(g, goal) }} /></div>
                <div className="l">{l} <span className="goal">/ {pre}{goal}</span></div>
              </div>
            ))}
          </div>
          <div className="spread" style={{ marginTop: 14 }}>
            <span className="muted" style={{ fontSize: 14 }}>{Math.round(got.kcal).toLocaleString()} / {t.kcal.toLocaleString()} kcal</span>
            <span className="muted" style={{ fontSize: 14 }}>{doneCount}/{meals.length} {settings.showSupps ? 'items' : 'meals'} done</span>
          </div>
          <div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${(doneCount / Math.max(1, meals.length)) * 100}%` }} /></div>
          {settings.kcalAdjust !== 0 && (
            <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>Includes {kcalText(settings.kcalAdjust)} a day from your weekly check-ins (carbs and fat; protein unchanged).</div>
          )}
        </div>
      )}

      {settings.showSupps && caffeinePlanned > 0 && (
        <div className={`banner ${caffeineTaken > 400 ? 'warn' : ''}`}>
          <Icon name="alert" />
          <div><b>Caffeine today: {caffeineTaken} mg</b> of {caffeinePlanned} mg planned. Most guidance puts the safe daily limit around 400 mg.</div>
        </div>
      )}

      <div className="h2 spread">
        <span>Extras</span>
        <button className="chip accent" onClick={() => setAdding(true)}><Icon name="plus" size={14} /> Add food</button>
      </div>
      {foods.length ? (
        <div className="card">
          {foods.map((f, i) => (
            <div key={f.at + '-' + i} className="foodrow">
              <span className="nm">{f.n !== 1 ? `${f.n} × ` : ''}{f.name}<span className="faint">{macroLine(f, f.n)}</span></span>
              <button className="edicon danger" aria-label={`Remove ${f.name}`} onClick={() => saveLog({ foods: foods.filter((_, j) => j !== i) })}><Icon name="x" size={14} /></button>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ fontSize: 13.5, margin: 0 }}>Ate something off the plan? Add it and it counts toward today's macros. Checked meals below count automatically.</p>
      )}
      {!t && (got.kcal > 0) && <p className="muted" style={{ fontSize: 13.5 }}>Today so far: {macroLine(got)}. Add your body weight above to see targets.</p>}

      <div className="h2 spread">
        <span>{day === 'rest' && phase === 3 ? 'High-carb day' : 'Meals'}</span>
        <span className="muted" style={{ fontSize: 13, fontFamily: 'var(--body)', textTransform: 'none', fontWeight: 500 }}>Tap a food to swap it</span>
      </div>

      {meals.map((m) => {
        const done = eaten.has(m.key);
        const items = m.items.filter((i) => settings.showSupps || !i.supp);
        const collapsed = done && openMeal !== m.key;
        return (
          <div key={m.key} className={`card meal ${done ? 'done' : ''} ${m.supp ? 'supp' : ''}`}>
            <div className="spread" style={{ alignItems: 'flex-start' }}>
              <button style={{ flex: 1, textAlign: 'left' }} onClick={() => (done ? setOpenMeal(openMeal === m.key ? null : m.key) : toggleMeal(m.key))}>
                <div className="display" style={{ fontSize: 20 }}>{m.title}</div>
                {m.when && <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{m.when}</div>}
                {!m.supp && mealMacros(m.key).kcal > 0 && <div className="faint" style={{ fontSize: 11.5, marginTop: 3, fontFamily: 'var(--mono)' }}>≈ {macroLine(mealMacros(m.key))}</div>}
                <div className="mealhint">{done ? (collapsed ? 'Eaten · tap to show' : 'Eaten · tap to hide') : 'Tap to mark eaten'}</div>
              </button>
              <button className={`check ${done ? 'on' : ''}`} aria-label={`Mark ${m.title} ${done ? 'not done' : 'done'}`} onClick={() => toggleMeal(m.key)}>
                <Icon name="check" size={20} stroke={3} />
              </button>
            </div>
            {!collapsed && (
              <ul className="items">
                {items.map((i, n) => {
                  const replaced = i.swap ? settings.foodSwaps[swapKey(i)] : undefined;
                  return (
                    <li key={n} className={i.supp ? 'suppitem' : ''}>
                      {i.swap ? (
                        <button className="swapitem" onClick={() => setSwapFor({ group: i.swap!, text: i.text })}>
                          {replaced ? <><s className="faint">{i.text}</s> {replaced}</> : i.text}
                          <Icon name="swap" size={14} />
                        </button>
                      ) : i.text}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}

      {sample && (
        <p className="faint" style={{ fontSize: 12, lineHeight: 1.5, marginTop: 14 }}>
          Plan's sample day: {sample.kcal.toLocaleString()} kcal · {sample.p}p · {sample.c}c · {sample.f}f. Scale portions to your targets above.
        </p>
      )}

      <div className="h2">Supplements</div>
      <div className="card stack">
        <div className="spread">
          <div>
            <div style={{ fontWeight: 600 }}>Show supplement schedule</div>
            <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>Adds the plan's supplement doses to the meal list</div>
          </div>
          <button className={`toggle ${settings.showSupps ? 'on' : ''}`} aria-label="Show supplements" onClick={() => saveSettings({ showSupps: !settings.showSupps })} />
        </div>
        {settings.showSupps && (
          <div className="banner warn" style={{ margin: 0 }}>
            <Icon name="alert" />
            <div style={{ fontSize: 13 }}>{SUPPLEMENT_NOTE}</div>
          </div>
        )}
      </div>

      <FoodSheet open={adding} onClose={() => setAdding(false)} onAdd={(e) => void saveLog({ foods: [...foods, e] })} />

      <Sheet open={!!swapFor} onClose={() => setSwapFor(null)} title={swapFor ? `Swap: ${SWAPS[swapFor.group].title}` : ''}>
        {swapFor && (() => {
          const g = SWAPS[swapFor.group];
          const k = `${swapFor.group}:${swapFor.text}`;
          const cur = settings.foodSwaps[k];
          const pick = (v: string | null) => {
            const next = { ...settings.foodSwaps };
            if (v) next[k] = v; else delete next[k];
            void saveSettings({ foodSwaps: next });
            setSwapFor(null);
          };
          return (
            <>
              <div className="muted" style={{ fontSize: 14, marginTop: -6 }}>Replacing <b style={{ color: 'var(--text)' }}>{swapFor.text}</b>. Your choice is remembered.</div>
              {g.note && <p className="prose" style={{ fontSize: 13.5, marginTop: 10 }}>{g.note}</p>}
              <div className="chips" style={{ marginTop: 12 }}>
                {g.options.map((o) => (
                  <button key={o} className={cur === o ? 'on' : ''} onClick={() => pick(o)}>{o}</button>
                ))}
              </div>
              {cur && <button className="btn sm ghost" style={{ marginTop: 16 }} onClick={() => pick(null)}>Back to {swapFor.text}</button>}
            </>
          );
        })()}
      </Sheet>
    </div>
  );
}
