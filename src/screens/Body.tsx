import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveSettings, type BodyEntry, type Photo, type Session, type Settings } from '../lib/db';
import { position } from '../lib/logic';
import { weightTrend } from '../lib/stats';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';

const MEASURES: { key: keyof BodyEntry; label: string }[] = [
  { key: 'waist', label: 'Waist' },
  { key: 'chest', label: 'Chest' },
  { key: 'arm', label: 'Arm' },
  { key: 'hips', label: 'Hips' },
  { key: 'thigh', label: 'Thigh' },
];

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const signed = (n: number, d = 1) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n).toFixed(d)}`;

/** Downscale a camera photo to a ~1280px JPEG so storage and backups stay small. */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.82));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function usePhotoUrls(photos: Photo[] | undefined) {
  const urls = useMemo(() => new Map((photos ?? []).map((p) => [p.id!, URL.createObjectURL(p.blob)])), [photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

function WeightChart({ points }: { points: { at: number; weight: number; trend: number }[] }) {
  if (points.length < 2) return null;
  const W = 320, H = 130, P = 8;
  const vals = points.flatMap((p) => [p.weight, p.trend]);
  const min = Math.min(...vals) - 0.5, max = Math.max(...vals) + 0.5;
  const t0 = points[0].at, t1 = points[points.length - 1].at || t0 + 1;
  const x = (t: number) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (v: number) => P + (1 - (v - min) / (max - min)) * (H - 2 * P);
  const line = points.map((p) => `${x(p.at)},${y(p.trend)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', marginTop: 14, overflow: 'visible' }} aria-label="Weight trend chart">
      <defs>
        <linearGradient id="tfill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#a78bfa" stopOpacity="0.25" />
          <stop offset="1" stopColor="#a78bfa" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`${x(t0)},${H} ${line} ${x(t1)},${H}`} fill="url(#tfill)" />
      {points.map((p) => <circle key={p.at} cx={x(p.at)} cy={y(p.weight)} r="2.2" fill="#8b889e" opacity="0.7" />)}
      <polyline points={line} fill="none" stroke="#d4c8ff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
        style={{ filter: 'drop-shadow(0 0 5px rgba(167,139,250,0.8))' }} />
    </svg>
  );
}

export function Body({ sessions, settings }: { sessions: Session[]; settings: Settings }) {
  const entries = useLiveQuery(() => db.body.orderBy('at').toArray(), []);
  const photos = useLiveQuery(() => db.photos.orderBy('at').toArray(), []);
  const urls = usePhotoUrls(photos);
  const [w, setW] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [mOpen, setMOpen] = useState(false);
  const [mDraft, setMDraft] = useState<Record<string, string>>({});
  const [view, setView] = useState<Photo | null>(null);
  const [compare, setCompare] = useState<[number, number] | null>(null);
  const [label, setLabel] = useState<string | null>(null);

  if (!entries || !photos) return null;

  const trend = weightTrend(entries);
  const last = trend[trend.length - 1];
  const first = trend[0];
  const weekAgo = [...trend].reverse().find((p) => last && p.at <= last.at - 6.5 * 864e5);
  const pos = position(sessions, settings.round, settings.track);
  const suggestedLabel = pos.plan === 'custom' ? `Cycle ${pos.week}` : `Week ${Math.min(6, Math.floor(pos.doneCount / 6))}`;
  const measured = entries.filter((e) => MEASURES.some((m) => e[m.key] != null));

  async function saveWeight() {
    const n = parseFloat(w.replace(',', '.'));
    if (!(n > 50 && n < 700)) return;
    await db.body.add({ at: Date.now(), weight: Math.round(n * 10) / 10 });
    const t = weightTrend(await db.body.toArray());
    const newBw = Math.round(t[t.length - 1].trend);
    await saveSettings({ bodyweight: newBw });
    setW('');
    setMsg(`Saved. Fuel targets now use ${newBw} lb.`);
  }

  async function saveMeasures() {
    const e: BodyEntry = { at: Date.now() };
    let any = false;
    for (const m of MEASURES) {
      const n = parseFloat((mDraft[m.key] ?? '').replace(',', '.'));
      if (n > 0) { (e as unknown as Record<string, number>)[m.key] = n; any = true; }
    }
    if (!any) return;
    await db.body.add(e);
    setMDraft({});
    setMOpen(false);
  }

  async function addPhoto(file: File, lbl: string) {
    const blob = await shrink(file);
    await db.photos.add({ at: Date.now(), label: lbl, blob });
  }

  const firstOf = (k: keyof BodyEntry) => measured.find((e) => e[k] != null)?.[k] as number | undefined;
  const lastOf = (k: keyof BodyEntry) => [...measured].reverse().find((e) => e[k] != null)?.[k] as number | undefined;

  return (
    <div>
      {/* weight */}
      <div className="hero">
        <div className="stripes" />
        <div className="eyebrow">Weight trend</div>
        {last ? (
          <>
            <div className="row" style={{ alignItems: 'baseline', marginTop: 10, gap: 10 }}>
              <span className="bigstat" style={{ fontSize: 44 }}>{last.trend.toFixed(1)}</span>
              <span className="eyebrow">lb</span>
            </div>
            <div className="muted" style={{ fontSize: 13.5, marginTop: 6 }}>
              {first && first !== last ? `${signed(last.trend - first.trend)} lb since ${fmtDate(first.at)}` : 'First weigh-in logged'}
              {weekAgo ? ` · ${signed(last.trend - weekAgo.trend)} this week` : ''}
            </div>
            <WeightChart points={trend} />
          </>
        ) : (
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.5, margin: '10px 0 0' }}>
            Weigh in a few times a week, ideally in the morning before eating. The trend line smooths out water swings, and each weigh-in updates your Fuel targets.
          </p>
        )}
        <div className="row" style={{ marginTop: 16 }}>
          <input className="textin" inputMode="decimal" placeholder="Today's weight" value={w}
            onChange={(e) => setW(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveWeight()} />
          <button className="btn sm" style={{ width: 'auto', padding: '0 22px' }} onClick={saveWeight}>Log</button>
        </div>
        {msg && <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>{msg}</div>}
      </div>

      {/* measurements */}
      <div className="h2 spread">
        <span>Measurements · in</span>
        <button className="chip" onClick={() => setMOpen(true)}><Icon name="plus" size={12} /> Log</button>
      </div>
      {measured.length === 0 ? (
        <div className="card muted" style={{ fontSize: 14, lineHeight: 1.5 }}>
          Measure once a week, at the same spots. Waist usually shows fat loss before the scale does.
        </div>
      ) : (
        <div className="stats">
          {MEASURES.filter((m) => lastOf(m.key) != null).map((m) => {
            const a = firstOf(m.key)!, b = lastOf(m.key)!;
            return (
              <div className="stat" key={m.key}>
                <div className="eyebrow">{m.label}</div>
                <div className="v">{b}<small>in</small></div>
                {a !== b && <div className="muted" style={{ fontSize: 12, marginTop: 6, fontFamily: 'var(--mono)' }}>{signed(b - a)} in</div>}
              </div>
            );
          })}
        </div>
      )}

      {/* photos */}
      <div className="h2 spread">
        <span>Progress photos</span>
        {photos.length >= 2 && (
          <button className="chip" onClick={() => setCompare([photos[0].id!, photos[photos.length - 1].id!])}>Compare</button>
        )}
      </div>
      <div className="photogrid">
        {photos.map((p) => (
          <button key={p.id} className="photo" onClick={() => setView(p)}>
            <img src={urls.get(p.id!)} alt={`${p.label} progress photo`} />
            <span>{p.label} · {fmtDate(p.at)}</span>
          </button>
        ))}
        <button className="photo add" onClick={() => setLabel(suggestedLabel)}>
          <Icon name="plus" size={26} />
          <span>Add photo</span>
        </button>
      </div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 10 }}>Photos stay on this phone and are included in your backups.</p>

      {/* history */}
      {entries.length > 0 && (
        <>
          <div className="h2">Log</div>
          {[...entries].reverse().slice(0, 30).map((e) => (
            <div key={e.id} className="exrow">
              <span className="nm" style={{ fontSize: 14 }}>
                {fmtDate(e.at)}
                <div className="faint" style={{ fontSize: 12.5 }}>
                  {[e.weight != null && `${e.weight} lb`, ...MEASURES.filter((m) => e[m.key] != null).map((m) => `${m.label.toLowerCase()} ${e[m.key]}"`)].filter(Boolean).join(' · ')}
                </div>
              </span>
              <button className="linkbtn" aria-label="Delete entry" onClick={() => { if (confirm('Delete this entry?')) void db.body.delete(e.id!); }}>
                <Icon name="trash" size={15} />
              </button>
            </div>
          ))}
        </>
      )}

      {/* sheets */}
      <Sheet open={mOpen} onClose={() => setMOpen(false)} title="Measurements">
        <p className="muted" style={{ fontSize: 13.5, marginTop: -6 }}>Inches. Fill in any you measured.</p>
        <div className="measuregrid">
          {MEASURES.map((m) => (
            <label key={m.key}>
              <span className="eyebrow">{m.label}</span>
              <input className="textin" inputMode="decimal" placeholder={String(lastOf(m.key) ?? '–')}
                value={mDraft[m.key] ?? ''} onChange={(e) => setMDraft({ ...mDraft, [m.key]: e.target.value })} />
            </label>
          ))}
        </div>
        <button className="btn sm" style={{ marginTop: 16 }} onClick={saveMeasures}>Save</button>
      </Sheet>

      <Sheet open={label !== null} onClose={() => setLabel(null)} title="Add progress photo">
        <div className="eyebrow" style={{ marginBottom: 10 }}>Label</div>
        <div className="chips">
          {['Week 0', 'Week 3', 'Week 6', 'Check-in'].map((l) => (
            <button key={l} className={label === l ? 'on' : ''} onClick={() => setLabel(l)}>{l}</button>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>Same spot, same lighting, same pose each time makes the comparison honest.</p>
        <label className="btn sm" style={{ marginTop: 8 }}>
          <Icon name="plus" size={18} /> Take or choose photo
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f && label) { await addPhoto(f, label); setLabel(null); }
          }} />
        </label>
      </Sheet>

      <Sheet open={!!view} onClose={() => setView(null)} title={view ? `${view.label} · ${fmtDate(view.at)}` : ''}>
        {view && (
          <>
            <img src={urls.get(view.id!)} alt="" style={{ width: '100%', borderRadius: 18, display: 'block' }} />
            <button className="btn sm danger" style={{ marginTop: 14 }} onClick={async () => {
              if (confirm('Delete this photo?')) { await db.photos.delete(view.id!); setView(null); }
            }}>Delete photo</button>
          </>
        )}
      </Sheet>

      <Sheet open={!!compare} onClose={() => setCompare(null)} title="Compare">
        {compare && (() => {
          const pick = (side: 0 | 1, id: number) => setCompare(side === 0 ? [id, compare[1]] : [compare[0], id]);
          return (
            <>
              <div className="compare">
                {compare.map((id, side) => {
                  const p = photos.find((x) => x.id === id)!;
                  return (
                    <div key={side}>
                      <img src={urls.get(id)} alt="" />
                      <select className="textin" value={id} onChange={(e) => pick(side as 0 | 1, Number(e.target.value))}>
                        {photos.map((x) => <option key={x.id} value={x.id}>{x.label} · {fmtDate(x.at)}</option>)}
                      </select>
                      <div className="eyebrow" style={{ textAlign: 'center', marginTop: 6 }}>{p.label}</div>
                    </div>
                  );
                })}
              </div>
            </>
          );
        })()}
      </Sheet>
    </div>
  );
}
