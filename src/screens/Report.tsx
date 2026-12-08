import { useAbs } from '../lib/abs';
import { AB_PER_WEEK, AB_TOTAL } from '../data/abs';
import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Session } from '../lib/db';
import { buildReport, mainGains, type Report as R } from '../lib/report';
import { capacity } from '../lib/logic';
import { H, W, shareImage, spaced } from '../lib/shareCard';
import { paintHorizon } from '../lib/prshare';
import { prEvents } from '../lib/prwall';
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
                <button className="btn sm ghost" style={{ marginTop: 12 }} disabled={busy} onClick={async () => {
                  setBusy(true);
                  try { await shareImage(await drawStrength(r), `shred-round-${r.round}-strength.png`); } finally { setBusy(false); }
                }}><Icon name="share" size={15} /> Share before → after card</button>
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
            try { await shareImage(await drawReport(r, withPhotos && photosOpen, prEvents(sessions).filter((e) => e.kind === 'max' && e.at >= r.start - 864e5 && e.at <= r.end + 864e5).length), `shred-round-${r.round}.png`); } finally { setBusy(false); }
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

/** Text centered on `cx`, with letter spacing. */
function spacedC(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, sp: number) {
  const w = [...text].reduce((a, ch) => a + ctx.measureText(ch).width + sp, -sp);
  const al = ctx.textAlign; ctx.textAlign = 'left'; spaced(ctx, text, cx - w / 2, y, sp); ctx.textAlign = al;
}

/**
 * The round as a 4:5 image, in the same language as the PR card: a black hole circled by a
 * ring of how much of the plan you did, the headline, four numbers, and the lifts that grew most.
 */
export async function drawReport(r: R, withPhotos: boolean, prs = 0): Promise<Blob> {
  await Promise.all(['800 40px Unbounded', '600 60px Unbounded', '200 100px Unbounded', '500 24px "JetBrains Mono"']
    .map((f) => document.fonts.load(f).catch(() => null)));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const pad = 72, ink = '#ecebf3', mute = '#8b889e', hi = '#d4c8ff', gold = '#ffd479', green = '#8ef0b5';
  const photos = withPhotos && !!r.photos;
  const cx = W / 2, cy = photos ? 250 : 320, hr = photos ? 72 : 100;
  paintHorizon(ctx, cx, cy, hr, r.start);

  // ring of the plan: how many of the workouts you did
  const share = r.planned ? Math.min(1, r.trained / r.planned) : 1;
  const rr = hr * 1.62;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createLinearGradient(cx - rr, cy - rr, cx + rr, cy + rr);
  g.addColorStop(0, '#a78bfa'); g.addColorStop(1, share >= 1 ? gold : '#f0e9ff');
  ctx.strokeStyle = g; ctx.lineWidth = 8; ctx.shadowColor = share >= 1 ? 'rgba(255,212,121,0.8)' : 'rgba(167,139,250,0.9)'; ctx.shadowBlur = 22;
  ctx.beginPath(); ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * share); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.lineCap = 'butt';

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink; ctx.font = '800 30px Unbounded'; spaced(ctx, 'SHRED', pad, 100, 12);
  ctx.fillStyle = mute; ctx.font = '500 21px "JetBrains Mono"'; ctx.textAlign = 'right'; ctx.fillText(range(r).toUpperCase(), W - pad, 100); ctx.textAlign = 'center';

  let y = cy + rr + 62;
  ctx.fillStyle = mute; ctx.font = '500 22px "JetBrains Mono"';
  spacedC(ctx, r.planned ? `${r.trained} OF ${r.planned} WORKOUTS` : `${r.trained} WORKOUTS`, cx, y, 5);

  y += photos ? 70 : 90;
  ctx.fillStyle = share >= 1 ? gold : hi; ctx.font = '500 24px "JetBrains Mono"';
  ctx.shadowColor = share >= 1 ? 'rgba(255,212,121,0.6)' : 'rgba(167,139,250,0.6)'; ctx.shadowBlur = 16;
  spacedC(ctx, `ROUND ${r.round} · REPORT CARD`, cx, y, 8); ctx.shadowBlur = 0;

  const lost = r.weight && r.weight.to < r.weight.from ? `${sign(r.weight.to - r.weight.from)} LB.` : null;
  const line1 = r.planned && r.trained >= r.planned ? `${r.days} DAYS.` : `${r.trained} WORKOUTS.`;
  const line2 = lost ?? (r.planned && r.trained >= r.planned ? 'SHREDDED.' : 'IN PROGRESS.');
  const big = photos ? 64 : 84;
  y += big + 14;
  ctx.fillStyle = '#fff'; ctx.font = `600 ${big}px Unbounded`; ctx.fillText(line1, cx, y);
  y += big + 8;
  ctx.fillStyle = hi; ctx.shadowColor = 'rgba(167,139,250,0.9)'; ctx.shadowBlur = 36; ctx.fillText(line2, cx, y); ctx.shadowBlur = 0;

  if (photos && r.photos) {
    y += 40;
    const [b, a] = await Promise.all([loadImg(r.photos.before.blob), loadImg(r.photos.after.blob)]);
    const gw = (W - pad * 2 - 20) / 2, gh = 300;
    cover(ctx, b, pad, y, gw, gh, 20); cover(ctx, a, pad + gw + 20, y, gw, gh, 20);
    ctx.font = '500 18px "JetBrains Mono"'; ctx.fillStyle = 'rgba(2,2,3,0.65)';
    [[pad, 'BEFORE'], [pad + gw + 20, 'AFTER']].forEach(([x, t]) => {
      ctx.fillStyle = 'rgba(2,2,3,0.7)'; ctx.beginPath(); ctx.roundRect(Number(x) + 14, y + 14, 118, 34, 17); ctx.fill();
      ctx.fillStyle = ink; ctx.textAlign = 'left'; spaced(ctx, String(t), Number(x) + 30, y + 38, 3); ctx.textAlign = 'center';
    });
    y += gh;
  }

  // four numbers
  y += photos ? 70 : 92;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(pad, y - 52); ctx.lineTo(W - pad, y - 52); ctx.stroke();
  const cols: [string, string, string, string?][] = [
    ['SETS', r.sets.toLocaleString(), ''],
    ['VOLUME', fmtVol(r.volume), 'LB'],
    r.waist ? ['WAIST', sign(r.waist.to - r.waist.from, 1), 'IN', r.waist.to < r.waist.from ? green : undefined] : ['LIFTS UP', `${r.improved}`, `OF ${r.compared}`],
    ['PRS', String(prs), prs === 1 ? 'RECORD' : 'RECORDS', gold],
  ];
  const cw = (W - pad * 2) / cols.length;
  cols.forEach(([k, v, u, col], i) => {
    const x = pad + cw * i + cw / 2;
    ctx.fillStyle = mute; ctx.font = '500 19px "JetBrains Mono"'; spacedC(ctx, k, x, y - 10, 3);
    ctx.fillStyle = col ?? ink; ctx.font = `600 ${photos ? 44 : 50}px Unbounded`; ctx.fillText(v, x, y + 46);
    ctx.fillStyle = mute; ctx.font = '500 16px "JetBrains Mono"'; if (u) spacedC(ctx, u, x, y + 76, 2);
  });

  // the lifts that grew most, as bars
  const top = r.gains.filter((x) => x.pct > 0.5).slice(0, photos ? 2 : 3);
  y += photos ? 128 : 150;
  if (top.length && y < H - 120) {
    ctx.textAlign = 'left'; ctx.fillStyle = mute; ctx.font = '500 19px "JetBrains Mono"'; spaced(ctx, 'STRONGER', pad, y, 5);
    const maxPct = Math.max(...top.map((x) => x.pct));
    top.forEach((gn, i) => {
      const yy = y + 46 + i * 58;
      if (yy > H - 90) return;
      ctx.fillStyle = ink; ctx.font = '600 26px Unbounded'; ctx.textAlign = 'left';
      ctx.fillText(gn.name.length > 22 ? `${gn.name.slice(0, 21)}…` : gn.name, pad, yy);
      const bx = pad + 480, bw = W - pad * 2 - 480 - 110;
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); ctx.roundRect(bx, yy - 14, bw, 10, 5); ctx.fill();
      const bg = ctx.createLinearGradient(bx, 0, bx + bw, 0); bg.addColorStop(0, '#7c3aed'); bg.addColorStop(1, hi);
      ctx.fillStyle = bg; ctx.shadowColor = 'rgba(167,139,250,0.8)'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.roundRect(bx, yy - 14, Math.max(14, (gn.pct / maxPct) * bw), 10, 5); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = green; ctx.font = '500 26px "JetBrains Mono"'; ctx.textAlign = 'right'; ctx.fillText(`+${Math.round(gn.pct)}%`, W - pad, yy);
    });
  }

  ctx.textAlign = 'center'; ctx.fillStyle = '#4f4c60'; ctx.font = '500 18px "JetBrains Mono"';
  spacedC(ctx, '6-WEEK SHORTCUT TO SHRED', cx, H - 44, 5);
  return new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
}

/** Before → after estimated maxes for the main lifts of a round, as a 4:5 image. */
export async function drawStrength(r: R): Promise<Blob> {
  await Promise.all(['600 60px Unbounded', '200 100px Unbounded', '500 24px "JetBrains Mono"'].map((f) => document.fonts.load(f).catch(() => null)));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const pad = 72, ink = '#ecebf3', mute = '#8b889e', hi = '#d4c8ff', green = '#8ef0b5', dim = '#4f4c60';
  paintHorizon(ctx, W / 2, 170, 62, r.start + 7);
  ctx.textAlign = 'center';
  ctx.fillStyle = mute; ctx.font = '500 22px "JetBrains Mono"';
  spacedC(ctx, `${r.custom ? 'OWN PROGRAM' : 'ROUND'} ${r.round} · ${r.days} DAYS`, W / 2, 312, 5);
  ctx.fillStyle = hi; ctx.font = '600 76px Unbounded'; ctx.shadowColor = 'rgba(167,139,250,0.9)'; ctx.shadowBlur = 32;
  ctx.fillText('STRONGER.', W / 2, 406); ctx.shadowBlur = 0;

  const rows = mainGains(r.gains, 5);
  const top = 486, rowH = Math.min(148, (H - 140 - top) / Math.max(1, rows.length));
  rows.forEach((g, i) => {
    const y = top + i * rowH;
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = mute; ctx.font = '500 20px "JetBrains Mono"';
    spaced(ctx, (g.name.length > 34 ? g.name.slice(0, 33) + '…' : g.name).toUpperCase(), pad, y + 42, 3);
    const a = Math.round(capacity(g.from)), b = Math.round(capacity(g.to));
    ctx.font = '200 64px Unbounded'; ctx.fillStyle = dim;
    const aw = ctx.measureText(String(a)).width;
    ctx.fillText(String(a), pad, y + 112);
    ctx.font = '500 34px "JetBrains Mono"'; ctx.fillStyle = mute; ctx.fillText('→', pad + aw + 20, y + 104);
    ctx.font = '600 64px Unbounded'; ctx.fillStyle = ink;
    const bx = pad + aw + 76; ctx.fillText(String(b), bx, y + 112);
    const bw = ctx.measureText(String(b)).width;
    ctx.font = '500 20px "JetBrains Mono"'; ctx.fillStyle = mute; spaced(ctx, 'LB', bx + bw + 14, y + 110, 3);
    ctx.textAlign = 'right'; ctx.font = '600 40px Unbounded';
    ctx.fillStyle = g.pct > 0.5 ? green : g.pct < -0.5 ? '#ff8a8a' : mute;
    ctx.fillText(`${g.pct > 0.5 ? '+' : g.pct < -0.5 ? '−' : '±'}${Math.abs(Math.round(g.pct))}%`, W - pad, y + 108);
  });
  if (!rows.length) { ctx.textAlign = 'center'; ctx.fillStyle = mute; ctx.font = '500 26px "JetBrains Mono"'; ctx.fillText('Log a lift twice to see it here', W / 2, 640); }

  ctx.textAlign = 'center'; ctx.fillStyle = mute; ctx.font = '500 17px "JetBrains Mono"';
  spacedC(ctx, 'ESTIMATED 1-REP MAX · FIRST → LATEST SESSION', W / 2, H - 92, 3);
  ctx.fillStyle = dim; ctx.font = '500 18px "JetBrains Mono"';
  spacedC(ctx, '6-WEEK SHORTCUT TO SHRED', W / 2, H - 44, 5);
  return new Promise<Blob>((res) => c.toBlob((bl) => res(bl!), 'image/png'));
}
