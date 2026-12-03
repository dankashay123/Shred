import { useAbs } from '../lib/abs';
import { AB_PER_WEEK, AB_TOTAL } from '../data/abs';
import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Session } from '../lib/db';
import { buildReport, type Report as R } from '../lib/report';
import { H, W, paintVoid, shareImage, spaced } from '../lib/shareCard';
import { Icon } from '../components/Icon';

const sign = (n: number, d = 1) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n).toFixed(d)}`;
const fmtVol = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${Math.round(v / 1000)}k` : v.toLocaleString());
const range = (r: R) => {
  const o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  return `${new Date(r.start).toLocaleDateString(undefined, o)} – ${new Date(r.end).toLocaleDateString(undefined, { ...o, year: 'numeric' })}`;
};
const setText = (s: { weight: number; reps: number }) => `${s.weight}×${s.reps}`;

import { LockedPhotos, usePhotoLock } from '../components/PhotoLock';
import { usePhotosOpen } from '../lib/lock';

export function Report({ round, sessions, current, onClose }: { round: number; sessions: Session[]; current: boolean; onClose: () => void }) {
  const body = useLiveQuery(() => db.body.toArray(), []);
  const abs = useAbs();
  const photos = useLiveQuery(() => db.photos.toArray(), []);
  const r = useMemo(() => (body && photos ? buildReport(round, sessions, body, photos) : null), [round, sessions, body, photos]);
  const urls = useMemo(() => (r?.photos ? { b: URL.createObjectURL(r.photos.before.blob), a: URL.createObjectURL(r.photos.after.blob) } : null), [r?.photos]);
  useEffect(() => () => { if (urls) { URL.revokeObjectURL(urls.a); URL.revokeObjectURL(urls.b); } }, [urls]);
  const [withPhotos, setWithPhotos] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = usePhotoLock();
  const photosOpen = usePhotosOpen(lock);

  if (!body || !photos) return null;
  const complete = !!r && !current;
  const absIn = r ? (abs ?? []).filter((a) => a.finishedAt && a.startedAt >= r.start - 864e5 && a.startedAt <= (current ? Date.now() : r.end + 864e5)).length : 0;
  const plannedDone = r?.planned && r.trained >= r.planned;

  return (
    <div className="wk report">
      <div className="wk-top">
        <button className="iconbtn" aria-label="Close report" onClick={onClose}><Icon name="x" /></button>
        <div className="mid"><div className="t">Report card</div></div>
        <span style={{ width: 44 }} />
      </div>
      <div className="wk-body">
        {!r ? <p className="muted">No finished workouts in this round yet.</p> : (
          <>
            <div className="done-hero">
              <div className="eyebrow">Round {r.round}{r.custom ? ' · own program' : ''} · {range(r)}</div>
              <div className="big" style={{ marginTop: 12 }}>
                {complete && plannedDone ? <>{r.days} days.<br /><span>Shredded.</span></> : complete ? <>Round<br /><span>{r.round} done.</span></> : <>So far<br /><span>this round.</span></>}
              </div>
            </div>

            <div className="stats" style={{ marginTop: 18 }}>
              <div className="stat"><div className="eyebrow">Workouts</div><div className="v">{r.trained}{r.planned ? <small>/{r.planned}</small> : null}</div></div>
              <div className="stat"><div className="eyebrow">{r.consistency != null ? 'Consistency' : 'Longest streak'}</div><div className="v">{r.consistency != null ? <>{r.consistency}<small>%</small></> : <>{r.longestStreak}<small>in a row</small></>}</div></div>
              <div className="stat"><div className="eyebrow">Cardio</div><div className="v">{r.cardioMin.toLocaleString()}<small>min</small></div></div>
              <div className="stat"><div className="eyebrow">Volume</div><div className="v">{fmtVol(r.volume)}<small>lb</small></div></div>
              <div className="stat"><div className="eyebrow">Sets</div><div className="v">{r.sets.toLocaleString()}</div></div>
              <div className="stat"><div className="eyebrow abs-c">Abs extra credit</div><div className="v">{absIn}<small>/{Math.min(AB_TOTAL, Math.round((r.days / 7) * AB_PER_WEEK))}</small></div></div>
              <div className="stat"><div className="eyebrow">Time lifting</div><div className="v">{(r.trainMin / 60).toFixed(1)}<small>h</small></div></div>
            </div>
            {r.skipped > 0 && <p className="faint" style={{ fontSize: 12.5, margin: '8px 2px 0' }}>{r.skipped} skipped {r.skipped === 1 ? 'workout' : 'workouts'} not counted.</p>}

            <div className="h2">Body</div>
            {r.weight || r.waist ? (
              <div className="stats">
                {r.weight && <div className="stat"><div className="eyebrow">Weight trend</div><div className="v">{sign(r.weight.to - r.weight.from)}<small>lb</small></div><div className="faint" style={{ fontSize: 12, marginTop: 6 }}>{r.weight.from.toFixed(1)} → {r.weight.to.toFixed(1)}</div></div>}
                {r.waist && <div className="stat"><div className="eyebrow">Waist</div><div className="v">{sign(r.waist.to - r.waist.from, 2)}<small>in</small></div><div className="faint" style={{ fontSize: 12, marginTop: 6 }}>{r.waist.from} → {r.waist.to}</div></div>}
              </div>
            ) : <p className="muted" style={{ fontSize: 13.5 }}>Log weigh-ins and a waist measurement in Progress → Body to see the change here.</p>}

            {r.photos && !photosOpen && <div style={{ marginTop: 10 }}><LockedPhotos count={2} lock={lock} /></div>}
            {urls && r.photos && photosOpen && (
              <div className="compare" style={{ marginTop: 10 }}>
                <figure style={{ margin: 0 }}><img src={urls.b} alt="Before" /><div className="eyebrow">{r.photos.before.label} · {new Date(r.photos.before.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</div></figure>
                <figure style={{ margin: 0 }}><img src={urls.a} alt="After" /><div className="eyebrow">{r.photos.after.label} · {new Date(r.photos.after.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</div></figure>
              </div>
            )}

            <div className="h2 spread"><span>Strength</span>{r.compared > 0 && <span className="muted" style={{ fontSize: 13 }}>{r.improved}/{r.compared} lifts up</span>}</div>
            {r.gains.length ? (
              <div className="card">
                {r.gains.slice(0, 8).map((g) => (
                  <div key={g.id} className="gainrow">
                    <span className="nm">{g.name}<span className="faint">{setText(g.from)} → {setText(g.to)}</span></span>
                    <span className={`pct ${g.pct > 0.5 ? 'up' : g.pct < -0.5 ? 'down' : ''}`}>{sign(g.pct, 0)}%</span>
                  </div>
                ))}
                <p className="faint" style={{ fontSize: 12, margin: '10px 0 0' }}>Estimated max from your first vs your latest session of each lift, counting reps left in the tank.</p>
              </div>
            ) : <p className="muted" style={{ fontSize: 13.5 }}>Do a lift in two or more sessions to see your strength change.</p>}

            <button className="spread card" style={{ width: '100%', textAlign: 'left', marginTop: 20 }} onClick={() => setWithPhotos(!withPhotos)} disabled={!r.photos || !photosOpen}>
              <div style={{ fontSize: 14 }}><b>Include photos in the image</b><div className="muted" style={{ fontSize: 12.5 }}>{!r.photos ? 'Needs two progress photos from this round' : !photosOpen ? 'Unlock photos first' : 'Off by default, since the image is meant for sharing'}</div></div>
              <span className={`toggle ${withPhotos && r.photos && photosOpen ? 'on' : ''}`} />
            </button>
          </>
        )}
      </div>
      {r && (
        <div className="wk-foot">
          <button className="btn big" disabled={busy} onClick={async () => {
            setBusy(true);
            try { await shareImage(await drawReport(r, withPhotos && photosOpen), `shred-round-${r.round}.png`); } finally { setBusy(false); }
          }}><Icon name="share" /> {busy ? 'Making image…' : 'Share report card'}</button>
        </div>
      )}
    </div>
  );
}

export async function loadImg(blob: Blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, rad: number) {
  const s = Math.max(w / img.width, h / img.height);
  const sw = w / s, sh = h / s;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
  ctx.clip();
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

export async function drawReport(r: R, withPhotos: boolean): Promise<Blob> {
  await Promise.all(['800 40px Unbounded', '600 60px Unbounded', '200 100px Unbounded', '500 24px "JetBrains Mono"']
    .map((f) => document.fonts.load(f).catch(() => null)));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  paintVoid(ctx, r.start);
  const pad = 84;
  const ink = '#ecebf3', mute = '#8b889e', hi = '#d4c8ff';

  ctx.fillStyle = ink;
  ctx.font = '800 38px Unbounded';
  spaced(ctx, 'SHRED', pad, 130, 14);
  ctx.fillStyle = mute;
  ctx.font = '500 24px "JetBrains Mono"';
  spaced(ctx, `ROUND ${r.round} · REPORT CARD`, pad, 300, 4);
  ctx.font = '500 22px "JetBrains Mono"';
  spaced(ctx, range(r).toUpperCase(), pad, 340, 3);

  ctx.fillStyle = ink;
  ctx.font = '600 70px Unbounded';
  ctx.fillText(r.planned && r.trained >= r.planned ? `${r.days} DAYS.` : `${r.trained} WORKOUTS.`, pad, 450);
  ctx.fillStyle = hi;
  ctx.shadowColor = 'rgba(167,139,250,0.8)';
  ctx.shadowBlur = 30;
  ctx.fillText(r.weight && r.weight.to < r.weight.from ? `${sign(r.weight.to - r.weight.from)} LB.` : 'DONE.', pad, 535);
  ctx.shadowBlur = 0;

  let y = 600;
  if (withPhotos && r.photos) {
    const [b, a] = await Promise.all([loadImg(r.photos.before.blob), loadImg(r.photos.after.blob)]);
    const gw = (W - pad * 2 - 24) / 2, gh = 370;
    cover(ctx, b, pad, y, gw, gh, 22);
    cover(ctx, a, pad + gw + 24, y, gw, gh, 22);
    ctx.fillStyle = mute;
    ctx.font = '500 20px "JetBrains Mono"';
    spaced(ctx, 'BEFORE', pad, y + gh + 34, 4);
    spaced(ctx, 'AFTER', pad + gw + 24, y + gh + 34, 4);
    y += gh + 80;
  }
  const compact = withPhotos && !!r.photos;

  const stats: [string, string, string][] = [
    ['WORKOUTS', String(r.trained), r.planned ? `/${r.planned}` : ''],
    ['CARDIO', r.cardioMin.toLocaleString(), 'MIN'],
    ['VOLUME', fmtVol(r.volume), 'LB'],
    r.waist ? ['WAIST', sign(r.waist.to - r.waist.from, 1), 'IN'] : ['LIFTS UP', `${r.improved}`, `/${r.compared}`],
  ];
  const cols = compact ? 4 : 2;
  const colW = (W - pad * 2) / cols;
  const rowH = compact ? 140 : 170;
  stats.forEach(([label, val, unit], i) => {
    const x = pad + (i % cols) * colW;
    const yy = y + Math.floor(i / cols) * rowH;
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + colW - 30, yy); ctx.stroke();
    ctx.fillStyle = mute;
    ctx.font = `500 ${compact ? 17 : 20}px "JetBrains Mono"`;
    spaced(ctx, label, x, yy + 40, compact ? 3 : 5);
    ctx.fillStyle = ink;
    ctx.font = `200 ${compact ? 52 : 88}px Unbounded`;
    ctx.fillText(val, x - 3, yy + rowH - 22);
    const vw = ctx.measureText(val).width;
    ctx.fillStyle = mute;
    ctx.font = `500 ${compact ? 17 : 22}px "JetBrains Mono"`;
    if (unit) ctx.fillText(unit, x + vw + 6, yy + rowH - 22);
  });
  y += rowH * (4 / cols) + 40;

  const top = r.gains.filter((g) => g.pct > 0.5).slice(0, compact ? 1 : 4);
  if (top.length && y < H - 160) {
    ctx.fillStyle = hi;
    ctx.font = '500 22px "JetBrains Mono"';
    ctx.shadowColor = 'rgba(167,139,250,0.8)';
    ctx.shadowBlur = 18;
    spaced(ctx, '// STRONGER', pad, y, 5);
    ctx.shadowBlur = 0;
    top.forEach((g, i) => {
      const yy = y + 54 + i * 50;
      if (yy > H - 120) return;
      ctx.fillStyle = ink;
      ctx.font = '600 28px Unbounded';
      ctx.fillText(g.name.length > 26 ? `${g.name.slice(0, 25)}…` : g.name, pad, yy);
      ctx.font = '500 28px "JetBrains Mono"';
      ctx.fillStyle = hi;
      const t = `+${Math.round(g.pct)}%`;
      ctx.fillText(t, W - pad - ctx.measureText(t).width, yy);
    });
  }

  ctx.fillStyle = '#4f4c60';
  ctx.font = '500 20px "JetBrains Mono"';
  spaced(ctx, 'CARDIO ACCELERATION · NO REST BETWEEN SETS', pad, H - 70, 4);
  return new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
}
