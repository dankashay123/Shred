import { useState } from 'react';
import { slug, type Exercise } from '../data/program';
import { Icon } from './Icon';

interface Row { key: number; origId?: string; origName?: string; name: string; sets: number; lo: number; hi: number }

let nextKey = 1;
const toRow = (e: Exercise): Row => ({ key: nextKey++, origId: e.id, origName: e.name, name: e.name, sets: e.sets, lo: e.reps[0], hi: e.reps[1] });
const num = (v: string, fallback: number) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
};

export interface EditorResult {
  title: string;
  exercises: Exercise[];
  renames: Record<string, string>; // original id -> new name
  everyWeek: boolean;
}

/** Edit one workout: rename/replace exercises, sets, rep ranges, order, add and remove. */
export function WorkoutEditor({ title, exercises, editTitle, everyWeekOption, onSave, onCancel, onReset, onDelete }: {
  title: string;
  exercises: Exercise[];
  editTitle?: boolean;
  everyWeekOption?: boolean; // 6-week plan: offer to apply renames to every week
  onSave: (r: EditorResult) => void;
  onCancel: () => void;
  onReset?: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(title);
  const [rows, setRows] = useState<Row[]>(() => exercises.map(toRow));
  const [everyWeek, setEveryWeek] = useState(true);
  const [adding, setAdding] = useState('');

  const patch = (k: number, p: Partial<Row>) => setRows(rows.map((r) => (r.key === k ? { ...r, ...p } : r)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };
  const add = () => {
    const n = adding.trim();
    if (!n) return;
    const ref = rows[rows.length - 1];
    setRows([...rows, { key: nextKey++, name: n, sets: ref?.sets ?? 3, lo: ref?.lo ?? 8, hi: ref?.hi ?? 12 }]);
    setAdding('');
  };

  const renamedCount = rows.filter((r) => r.origName && r.name.trim() && r.name.trim() !== r.origName).length;
  const ids = rows.map((r) => (r.origId && r.name.trim() === r.origName ? r.origId : slug(r.name)));
  const dupe = ids.find((id, i) => ids.indexOf(id) !== i);
  const blank = rows.some((r) => !slug(r.name));

  function save() {
    const renames: Record<string, string> = {};
    const out: Exercise[] = rows.map((r, i) => {
      const nm = r.name.trim();
      if (r.origId && r.origName && nm !== r.origName) renames[r.origId] = nm;
      const lo = Math.max(1, Math.min(r.lo, r.hi));
      const hi = Math.max(lo, r.hi);
      const keepNote = r.origId && nm === r.origName ? exercises.find((e) => e.id === r.origId)?.note : undefined;
      return { id: ids[i], name: nm, sets: Math.max(1, r.sets), reps: [lo, hi], ...(keepNote ? { note: keepNote } : {}) };
    });
    onSave({ title: name.trim(), exercises: out, renames, everyWeek: !!everyWeekOption && everyWeek });
  }

  return (
    <div>
      {editTitle && (
        <input className="textin" aria-label="Workout name" placeholder="e.g. Push" value={name} onChange={(e) => setName(e.target.value)} style={{ marginBottom: 14 }} />
      )}
      <div className="edlist">
        {rows.map((r, i) => (
          <div key={r.key} className="edrow">
            <div className="row" style={{ gap: 6 }}>
              <input className="edname" aria-label={`Exercise ${i + 1} name`} value={r.name} onChange={(e) => patch(r.key, { name: e.target.value })} />
              <button className="edicon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><span style={{ display: 'grid', transform: 'rotate(180deg)' }}><Icon name="down" size={16} /></span></button>
              <button className="edicon" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}><Icon name="down" size={16} /></button>
              <button className="edicon danger" aria-label={`Remove ${r.name}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><Icon name="x" size={16} /></button>
            </div>
            {r.origName && r.name.trim() !== r.origName && <div className="edwas">was {r.origName}</div>}
            <div className="edctl">
              <span className="eyebrow">Sets</span>
              <button className="edicon" aria-label="Fewer sets" onClick={() => patch(r.key, { sets: Math.max(1, r.sets - 1) })}><Icon name="minus" size={14} /></button>
              <b className="num">{r.sets}</b>
              <button className="edicon" aria-label="More sets" onClick={() => patch(r.key, { sets: Math.min(12, r.sets + 1) })}><Icon name="plus" size={14} /></button>
              <span className="eyebrow" style={{ marginLeft: 'auto' }}>Reps</span>
              <input className="ednum" aria-label="Reps from" inputMode="numeric" value={r.lo} onFocus={(e) => e.currentTarget.select()} onChange={(e) => patch(r.key, { lo: num(e.target.value, r.lo) })} />
              <span className="faint">–</span>
              <input className="ednum" aria-label="Reps to" inputMode="numeric" value={r.hi} onFocus={(e) => e.currentTarget.select()} onChange={(e) => patch(r.key, { hi: num(e.target.value, r.hi) })} />
            </div>
          </div>
        ))}
        {!rows.length && <p className="muted" style={{ fontSize: 14 }}>No exercises. Add one below.</p>}
      </div>

      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        <input className="textin" placeholder="Add exercise, e.g. Cable Fly" value={adding} onChange={(e) => setAdding(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') add(); }} style={{ flex: 1 }} />
        <button className="btn sm" style={{ width: 'auto', padding: '0 18px' }} onClick={add} disabled={!adding.trim()}><Icon name="plus" size={18} /></button>
      </div>

      {everyWeekOption && renamedCount > 0 && (
        <button className="card spread" style={{ marginTop: 14, width: '100%', textAlign: 'left' }} onClick={() => setEveryWeek(!everyWeek)}>
          <div style={{ fontSize: 14, lineHeight: 1.4 }}>
            <b>Replace in every week</b>
            <div className="muted" style={{ fontSize: 12.5 }}>Swap the renamed {renamedCount === 1 ? 'exercise' : 'exercises'} everywhere in the 6 weeks, not just here</div>
          </div>
          <span className={`toggle ${everyWeek ? 'on' : ''}`} />
        </button>
      )}

      {dupe && <div className="banner warn" style={{ marginTop: 12 }}><Icon name="alert" /><div>Two exercises have the same name. Rename one.</div></div>}
      <div className="stack" style={{ marginTop: 16 }}>
        <button className="btn sm" disabled={!!dupe || blank} onClick={save}>Save</button>
        <button className="btn sm ghost" onClick={onCancel}>Cancel</button>
        {onReset && <button className="btn sm ghost" onClick={onReset}>Reset to the original</button>}
        {onDelete && <button className="btn sm danger" onClick={onDelete}><Icon name="trash" size={16} /> Delete workout</button>}
      </div>
    </div>
  );
}
