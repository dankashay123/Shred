import { useState } from 'react';
import type { BodyEntry, Photo } from '../lib/db';
import { comparePhotos, comparePresets, type Comparison, type PhotoBody } from '../lib/photos';
import { H, W, paintVoid, shareImage, spaced } from '../lib/shareCard';
import { cover, loadImg } from '../screens/Report';
import { Icon } from './Icon';

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const signed = (n: number, d = 1) => { const r = Number(n.toFixed(d)); return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r).toFixed(d)}`; };
const bodyText = (b: PhotoBody) => [b.weight != null && `${b.weight.toFixed(1)} lb`, b.waist != null && `${b.waist}" waist`].filter(Boolean).join(' · ') || 'No weigh-in nearby';
const daysText = (d: number) => (d === 0 ? 'Same day' : d < 14 ? `${d} day${d === 1 ? '' : 's'} apart` : `${Math.round(d / 7)} weeks apart`);

/** Side-by-side or slider comparison of two progress photos, with weight and waist at each. */
export function PhotoCompare({ photos, body, urls, initial }: { photos: Photo[]; body: BodyEntry[]; urls: Map<number, string>; initial: [number, number] }) {
  const [ids, setIds] = useState(initial);
  const [mode, setMode] = useState<'side' | 'slide'>('side');
  const [slot, setSlot] = useState<0 | 1>(1);
  const [cut, setCut] = useState(50);
  const [busy, setBusy] = useState(false);
  const x = photos.find((p) => p.id === ids[0]), y = photos.find((p) => p.id === ids[1]);
  if (!x || !y) return null;
  const c = comparePhotos(x, y, body);
  const sides: [Photo, PhotoBody, string][] = [[c.before, c.a, 'Before'], [c.after, c.b, 'After']];
  const sorted = [...photos].sort((a, b) => a.at - b.at);
  const presets = comparePresets(photos);
  // Slots follow the on-screen order (older on the left).
  const slotId = (s: 0 | 1) => (s === 0 ? c.before.id! : c.after.id!);

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="seg">
        <button className={mode === 'side' ? 'on' : ''} onClick={() => setMode('side')}>Side by side</button>
        <button className={mode === 'slide' ? 'on' : ''} onClick={() => setMode('slide')}>Slider</button>
      </div>

      {presets.length > 0 && (
        <div className="chips" style={{ margin: 0 }}>
          {presets.map((p) => (
            <button key={p.label} className={(p.ids[0] === c.before.id && p.ids[1] === c.after.id) ? 'on' : ''} onClick={() => setIds(p.ids)}>{p.label}</button>
          ))}
        </div>
      )}

      {mode === 'side' ? (
        <div className="pcmp">
          {sides.map(([p, b, tag], i) => (
            <button key={tag} className={`pcside ${slot === i ? 'on' : ''}`} onClick={() => setSlot(i as 0 | 1)} aria-label={`Change the ${tag.toLowerCase()} photo`}>
              <img src={urls.get(p.id!)} alt={`${tag}: ${p.label}`} />
              <span className="pctag">{tag}</span>
              <span className="pccap"><b>{p.label} · {fmtDate(p.at)}</b>{bodyText(b)}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="pcslide">
          <img src={urls.get(c.after.id!)} alt={`After: ${c.after.label}`} />
          <img src={urls.get(c.before.id!)} alt={`Before: ${c.before.label}`} style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }} />
          <div className="pcline" style={{ left: `${cut}%` }} />
          <span className="pctag" style={{ left: 10 }}>{fmtDate(c.before.at)}</span>
          <span className="pctag" style={{ left: 'auto', right: 10 }}>{fmtDate(c.after.at)}</span>
          <input type="range" min={0} max={100} value={cut} onChange={(e) => setCut(Number(e.target.value))} aria-label="Slide between before and after" />
        </div>
      )}

      <div className="pcdelta">
        <div><span className="eyebrow">Time</span><b>{daysText(c.days)}</b></div>
        <div><span className="eyebrow">Weight</span><b>{c.weight != null ? `${signed(c.weight)} lb` : '—'}</b></div>
        <div><span className="eyebrow">Waist</span><b>{c.waist != null ? `${signed(c.waist, 2)}"` : '—'}</b></div>
      </div>

      <div>
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          {mode === 'side' ? `Tap a photo to change the ${slot === 0 ? 'before' : 'after'} side` : `Changing the ${slot === 0 ? 'before' : 'after'} photo`}
          {mode === 'slide' && <button className="linkbtn" style={{ marginLeft: 8, fontSize: 11 }} onClick={() => setSlot(slot === 0 ? 1 : 0)}>switch</button>}
        </div>
        <div className="pcstrip">
          {sorted.map((p) => (
            <button key={p.id} className={p.id === slotId(slot) ? 'on' : p.id === slotId(slot === 0 ? 1 : 0) ? 'other' : ''}
              onClick={() => { if (p.id !== slotId(slot === 0 ? 1 : 0)) { setIds(slot === 0 ? [p.id!, c.after.id!] : [c.before.id!, p.id!]); } }}
              aria-label={`${p.label}, ${fmtDate(p.at)}`}>
              <img src={urls.get(p.id!)} alt="" />
              <span>{fmtDate(p.at)}</span>
            </button>
          ))}
        </div>
      </div>

      <button className="btn sm ghost" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await shareImage(await drawCompare(c), `shred-compare-${new Date(c.after.at).toISOString().slice(0, 10)}.png`); } finally { setBusy(false); }
      }}><Icon name="share" size={16} /> {busy ? 'Making image…' : 'Save comparison image'}</button>
      <p className="faint" style={{ fontSize: 12, margin: 0 }}>The image includes both photos, so it's only made when you tap. Weight is the trend within 10 days of each photo.</p>
    </div>
  );
}

export async function drawCompare(c: Comparison): Promise<Blob> {
  await Promise.all(['800 40px Unbounded', '600 60px Unbounded', '500 24px "JetBrains Mono"'].map((f) => document.fonts.load(f).catch(() => null)));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  paintVoid(ctx, c.after.at);
  const pad = 64, ink = '#ecebf3', mute = '#8b889e', hi = '#d4c8ff';
  ctx.fillStyle = ink;
  ctx.font = '800 34px Unbounded';
  spaced(ctx, 'SHRED', pad, 110, 12);
  ctx.fillStyle = mute;
  ctx.font = '500 22px "JetBrains Mono"';
  spaced(ctx, daysText(c.days).toUpperCase(), pad, 160, 4);

  const [a, b] = await Promise.all([loadImg(c.before.blob), loadImg(c.after.blob)]);
  const gw = (W - pad * 2 - 20) / 2, gh = gw * 4 / 3, top = 210;
  cover(ctx, a, pad, top, gw, gh, 22);
  cover(ctx, b, pad + gw + 20, top, gw, gh, 22);
  ([[c.before, c.a, pad], [c.after, c.b, pad + gw + 20]] as const).forEach(([p, bd, x]) => {
    ctx.fillStyle = ink;
    ctx.font = '600 30px Unbounded';
    ctx.fillText(fmtDate(p.at).toUpperCase(), x, top + gh + 54);
    ctx.fillStyle = mute;
    ctx.font = '500 20px "JetBrains Mono"';
    spaced(ctx, bodyText(bd).toUpperCase(), x, top + gh + 90, 2);
  });

  const parts = [c.weight != null && `${signed(c.weight)} LB`, c.waist != null && `${signed(c.waist, 2)}" WAIST`].filter(Boolean) as string[];
  if (parts.length) {
    ctx.fillStyle = hi;
    ctx.shadowColor = 'rgba(167,139,250,0.8)';
    ctx.shadowBlur = 30;
    ctx.font = '600 48px Unbounded';
    ctx.fillText(parts.join('  ·  '), pad, top + gh + 200);
    ctx.shadowBlur = 0;
  }
  return await new Promise<Blob>((res) => cv.toBlob((x) => res(x!), 'image/png'));
}
