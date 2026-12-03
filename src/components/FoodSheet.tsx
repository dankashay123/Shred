import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { COMMON_FOODS, kcalOf, type Food } from '../data/foods';
import { db, type FoodEntry } from '../lib/db';
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import { ScanSheet } from './ScanSheet';

const num = (v: string) => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
export const macroLine = (f: { p: number; c: number; f: number; kcal?: number }, n = 1) =>
  `${fmt(f.p * n)}p · ${fmt(f.c * n)}c · ${fmt(f.f * n)}f · ${Math.round(kcalOf(f) * n)} kcal`;

export const getSavedFoods = async () => ((await db.kv.get('foods'))?.value as Food[] | undefined) ?? [];
const saveFoods = (list: Food[]) => db.kv.put({ key: 'foods', value: list });

/** Search your foods and common foods, or enter a custom one, and add it to today. */
export function FoodSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (e: FoodEntry) => void }) {
  const saved = useLiveQuery(() => getSavedFoods(), []) ?? [];
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [n, setN] = useState(1);
  const [custom, setCustom] = useState(false);
  const [form, setForm] = useState({ name: '', p: '', c: '', f: '', kcal: '' });
  const [keep, setKeep] = useState(true);
  const [scan, setScan] = useState(false);

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (f: Food) => words.every((w) => f.name.toLowerCase().includes(w));
    const mine = saved.filter(match).map((f) => ({ ...f, mine: true }));
    const names = new Set(saved.map((f) => f.name.toLowerCase()));
    const common = COMMON_FOODS.filter((f) => match(f) && !names.has(f.name.toLowerCase())).map((f) => ({ ...f, mine: false }));
    return [...mine, ...common];
  }, [q, saved]);

  const reset = () => { setQ(''); setPicked(null); setN(1); setCustom(false); setForm({ name: '', p: '', c: '', f: '', kcal: '' }); };
  const close = () => { reset(); onClose(); };
  const add = (food: Food, servings: number) => {
    const f: Food = { name: food.name, p: food.p, c: food.c, f: food.f, ...(food.kcal != null ? { kcal: food.kcal } : {}) };
    onAdd({ name: f.name, p: f.p, c: f.c, f: f.f, ...(f.kcal != null ? { kcal: f.kcal } : {}), n: servings, at: Date.now() });
    // Recently used foods float to the top of your list.
    if (saved.some((s) => s.name === f.name)) void saveFoods([f, ...saved.filter((s) => s.name !== f.name)]);
    close();
  };

  const cf: Food = { name: form.name.trim(), p: num(form.p), c: num(form.c), f: num(form.f), ...(form.kcal ? { kcal: num(form.kcal) } : {}) };

  return (
    <Sheet open={open} onClose={close} title="Add food">
      {!custom ? (
        <>
          <div className="row" style={{ gap: 8 }}>
            <input className="textin" placeholder="Search, e.g. rice" value={q} autoCorrect="off" onChange={(e) => { setQ(e.target.value); setPicked(null); }} />
            <button className="btn sm ghost scanbtn" aria-label="Scan barcode" onClick={() => setScan(true)}><Icon name="scan" size={20} /></button>
          </div>
          <div className="foodlist">
            {list.map((f) => {
              const isOpen = picked === f.name;
              return (
                <div key={f.name} className={`fooditem ${isOpen ? 'open' : ''}`}>
                  <button className="foodhead" onClick={() => { setPicked(isOpen ? null : f.name); setN(1); }}>
                    <span className="nm">{f.mine && <Icon name="check" size={12} />} {f.name}</span>
                    <span className="faint">{macroLine(f)}</span>
                  </button>
                  {isOpen && (
                    <div className="foodbody">
                      <div className="servings">
                        <button className="edicon" aria-label="Fewer servings" onClick={() => setN(Math.max(0.5, n - 0.5))}><Icon name="minus" size={14} /></button>
                        <b className="num">{fmt(n)}</b><span className="faint">serving{n === 1 ? '' : 's'}</span>
                        <button className="edicon" aria-label="More servings" onClick={() => setN(n + 0.5)}><Icon name="plus" size={14} /></button>
                        <span className="faint" style={{ marginLeft: 'auto', fontSize: 12 }}>{macroLine(f, n)}</span>
                      </div>
                      <div className="row" style={{ gap: 8, marginTop: 10 }}>
                        <button className="btn sm" onClick={() => add(f, n)}>Add</button>
                        {f.mine && <button className="btn sm ghost" onClick={() => void saveFoods(saved.filter((s) => s.name !== f.name))}>Remove from my foods</button>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {!list.length && <p className="muted" style={{ fontSize: 14 }}>Nothing matches. Add it as a custom food.</p>}
          </div>
          <button className="btn sm ghost" style={{ marginTop: 12 }} onClick={() => { setCustom(true); setForm({ ...form, name: q }); }}>
            <Icon name="plus" size={16} /> Custom food
          </button>
        </>
      ) : (
        <div className="stack">
          <input className="textin" placeholder="Name, e.g. Mom's chili, 1 bowl" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="macroform">
            {(['p', 'c', 'f'] as const).map((k) => (
              <label key={k}>
                <span className="eyebrow">{k === 'p' ? 'Protein' : k === 'c' ? 'Carbs' : 'Fat'} g</span>
                <input inputMode="decimal" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              </label>
            ))}
            <label>
              <span className="eyebrow">kcal</span>
              <input inputMode="decimal" placeholder={String(Math.round(cf.p * 4 + cf.c * 4 + cf.f * 9))} value={form.kcal} onChange={(e) => setForm({ ...form, kcal: e.target.value })} />
            </label>
          </div>
          <button className="spread" style={{ width: '100%', textAlign: 'left' }} onClick={() => setKeep(!keep)}>
            <span style={{ fontSize: 14 }}>Save to my foods</span>
            <span className={`toggle ${keep ? 'on' : ''}`} />
          </button>
          <button className="btn sm" disabled={!cf.name || !(cf.p || cf.c || cf.f || cf.kcal)} onClick={() => {
            if (keep) void saveFoods([cf, ...saved.filter((s) => s.name.toLowerCase() !== cf.name.toLowerCase())]);
            onAdd({ ...cf, n: 1, at: Date.now() });
            close();
          }}>Add</button>
          <button className="btn sm ghost" onClick={() => setCustom(false)}>Back to search</button>
        </div>
      )}
      <ScanSheet open={scan} onClose={() => setScan(false)} onPick={(f, servings) => {
        // Scanned products join your foods, so next time they're one tap (and work offline).
        void saveFoods([f, ...saved.filter((s) => s.name !== f.name)]);
        add(f, servings);
      }} />
    </Sheet>
  );
}
