import type { PrEvent } from './prwall';
import { H, W, shareImage, spaced, wrap } from './shareCard';
import { bucketLabel } from './stats';

function rng(seed: number) { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();

/** Centered black hole with an accretion ring, a gold glint (it's a PR) and light rays. */
export function paintHorizon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, seed: number) {
  ctx.fillStyle = '#020203'; ctx.fillRect(0, 0, W, H);
  const haze = ctx.createRadialGradient(cx, cy, 0, cx, cy, 900);
  haze.addColorStop(0, 'rgba(91,33,182,0.42)'); haze.addColorStop(0.5, 'rgba(46,16,101,0.18)'); haze.addColorStop(1, 'rgba(2,2,3,0)');
  ctx.fillStyle = haze; ctx.fillRect(0, 0, W, H);
  const rand = rng(seed);
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = `rgba(${rand() > 0.75 ? '212,200,255' : '255,255,255'},${0.12 + rand() * 0.55})`;
    ctx.beginPath(); ctx.arc(rand() * W, rand() * H, rand() * 1.7 + 0.3, 0, Math.PI * 2); ctx.fill();
  }
  // rays
  ctx.save(); ctx.translate(cx, cy);
  for (let i = 0; i < 18; i++) {
    ctx.rotate((Math.PI * 2) / 18);
    const g = ctx.createLinearGradient(0, r * 1.05, 0, r * 2.6);
    g.addColorStop(0, 'rgba(212,200,255,0.35)'); g.addColorStop(1, 'rgba(212,200,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-1.2, r * 1.05, 2.4, r * 1.6);
  }
  ctx.restore();
  // glow + photon ring
  const ring = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.1);
  ring.addColorStop(0, '#000'); ring.addColorStop(0.46, '#000'); ring.addColorStop(0.49, 'rgba(248,245,255,1)');
  ring.addColorStop(0.53, 'rgba(196,181,253,0.7)'); ring.addColorStop(0.64, 'rgba(124,58,237,0.28)'); ring.addColorStop(0.82, 'rgba(91,33,182,0.07)'); ring.addColorStop(1, 'rgba(91,33,182,0)');
  ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2); ctx.fill();
  // accretion disc highlight (conic where supported)
  const c = ctx as CanvasRenderingContext2D & { createConicGradient?: (a: number, x: number, y: number) => CanvasGradient };
  if (c.createConicGradient) {
    const cg = c.createConicGradient(-0.6, cx, cy);
    cg.addColorStop(0, 'rgba(255,255,255,0)'); cg.addColorStop(0.08, 'rgba(255,236,190,0.95)'); cg.addColorStop(0.2, 'rgba(255,255,255,0)');
    cg.addColorStop(0.6, 'rgba(255,255,255,0)'); cg.addColorStop(0.72, 'rgba(212,200,255,0.7)'); cg.addColorStop(0.85, 'rgba(255,255,255,0)');
    ctx.strokeStyle = cg; ctx.lineWidth = r * 0.09; ctx.beginPath(); ctx.arc(cx, cy, r * 1.06, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.97, 0, Math.PI * 2); ctx.fill();
}

/** A 4:5 share image for one PR: the set huge, what it did to your estimated max, and its history. */
export async function drawPrCard(e: PrEvent, history: number[]): Promise<Blob> {
  await Promise.all(['800 40px Unbounded', '600 60px Unbounded', '200 200px Unbounded', '500 24px "JetBrains Mono"'].map((f) => document.fonts.load(f).catch(() => null)));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  const pad = 72, ink = '#ecebf3', mute = '#8b889e', hi = '#d4c8ff', gold = '#ffd479';
  paintHorizon(ctx, W / 2, 330, 120, Math.round(e.at / 1000));

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink; ctx.font = '800 30px Unbounded'; spaced(ctx, 'SHRED', pad, 100, 12);
  ctx.fillStyle = mute; ctx.font = '500 22px "JetBrains Mono"';
  const d = fmtDate(e.at); ctx.textAlign = 'right'; ctx.fillText(d, W - pad, 100); ctx.textAlign = 'left';

  // headline
  ctx.font = '500 26px "JetBrains Mono"'; ctx.fillStyle = gold;
  const label = e.kind === 'range' ? `${bucketLabel(e.bucket).replace('–', '-')} REP RECORD` : e.nth > 1 ? `PERSONAL RECORD · #${e.nth}` : 'PERSONAL RECORD';
  const lw = [...label].reduce((a, ch) => a + ctx.measureText(ch).width + 8, -8);
  ctx.shadowColor = 'rgba(255,212,121,0.6)'; ctx.shadowBlur = 18; spaced(ctx, label, (W - lw) / 2, 640, 8); ctx.shadowBlur = 0;

  ctx.textAlign = 'center'; ctx.fillStyle = ink; ctx.font = '600 52px Unbounded';
  const lines = wrap(ctx, e.name.toUpperCase(), W - pad * 2).slice(0, 2);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 720 + i * 62));
  const y0 = 720 + (lines.length - 1) * 62;

  // the set
  ctx.font = '200 210px Unbounded'; ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(167,139,250,0.9)'; ctx.shadowBlur = 50;
  const wTxt = String(e.set.weight), rTxt = String(e.set.reps);
  ctx.font = '200 210px Unbounded'; const ww = ctx.measureText(wTxt).width;
  ctx.font = '200 90px Unbounded'; const xw = ctx.measureText(' × ').width;
  ctx.font = '200 210px Unbounded'; const rw = ctx.measureText(rTxt).width;
  let x = W / 2 - (ww + xw + rw) / 2; const by = y0 + 250;
  ctx.textAlign = 'left'; ctx.fillText(wTxt, x, by); x += ww;
  ctx.shadowBlur = 0; ctx.font = '200 90px Unbounded'; ctx.fillStyle = mute; ctx.fillText(' × ', x, by - 20); x += xw;
  ctx.font = '200 210px Unbounded'; ctx.fillStyle = '#fff'; ctx.shadowBlur = 50; ctx.fillText(rTxt, x, by); ctx.shadowBlur = 0;
  ctx.textAlign = 'center'; ctx.font = '500 22px "JetBrains Mono"'; ctx.fillStyle = mute;
  ctx.fillText('LB  ×  REPS', W / 2, by + 48);

  // stats row
  const gain = ((e.to - e.from) / e.from) * 100;
  const dw = e.prev ? e.set.weight - e.prev.weight : 0;
  const cols: [string, string, string][] = e.kind === 'range' && e.prev ? [
    ['WAS', `${e.prev.weight}×${e.prev.reps}`, 'LB × REPS'],
    ['UP', dw > 0 ? `+${dw}` : `+${e.set.reps - e.prev.reps}`, dw > 0 ? 'LB' : `REP${e.set.reps - e.prev.reps === 1 ? '' : 'S'}`],
    ['EST. MAX', `${Math.round(e.to)}`, 'LB'],
  ] : [
    ['EST. MAX', `${Math.round(e.to)}`, 'LB'],
    ['UP', `+${gain < 10 ? gain.toFixed(1) : Math.round(gain)}`, '%'],
    ['FROM', `${Math.round(e.from)}`, 'LB'],
  ];
  const sy = by + 140, cw = (W - pad * 2) / 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(pad, sy - 60); ctx.lineTo(W - pad, sy - 60); ctx.stroke();
  cols.forEach(([k, v, u], i) => {
    const cx = pad + cw * i + cw / 2;
    ctx.fillStyle = mute; ctx.font = '500 20px "JetBrains Mono"'; ctx.fillText(k, cx, sy - 14);
    ctx.fillStyle = i === 1 ? '#8ef0b5' : hi; ctx.font = '600 54px Unbounded'; ctx.fillText(v, cx, sy + 50);
    ctx.fillStyle = mute; ctx.font = '500 18px "JetBrains Mono"'; ctx.fillText(u, cx, sy + 82);
  });

  // est. max history, PR point in gold
  if (history.length >= 2) {
    const gx = pad, gw = W - pad * 2, gy = H - 92, gh = 56;
    const lo = Math.min(...history), hiV = Math.max(...history), span = hiV - lo || 1;
    const px = (i: number) => gx + (i / (history.length - 1)) * gw, py = (v: number) => gy + gh - ((v - lo) / span) * gh;
    const area = ctx.createLinearGradient(0, gy, 0, gy + gh);
    area.addColorStop(0, 'rgba(167,139,250,0.28)'); area.addColorStop(1, 'rgba(167,139,250,0)');
    ctx.beginPath(); history.forEach((v, i) => (i ? ctx.lineTo(px(i), py(v)) : ctx.moveTo(px(i), py(v))));
    ctx.lineTo(px(history.length - 1), gy + gh); ctx.lineTo(gx, gy + gh); ctx.closePath(); ctx.fillStyle = area; ctx.fill();
    ctx.beginPath(); history.forEach((v, i) => (i ? ctx.lineTo(px(i), py(v)) : ctx.moveTo(px(i), py(v))));
    ctx.strokeStyle = hi; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(167,139,250,0.8)'; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
    const i = history.length - 1;
    ctx.fillStyle = gold; ctx.shadowColor = 'rgba(255,212,121,0.9)'; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.arc(px(i), py(history[i]), 9, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.textAlign = 'left'; ctx.fillStyle = mute; ctx.font = '500 18px "JetBrains Mono"'; ctx.fillText(e.kind === 'max' ? 'ESTIMATED MAX OVER TIME' : `HEAVIEST AT ${bucketLabel(e.bucket).replace('–', '-')} REPS OVER TIME`, gx, gy - 14);
  }
  return await new Promise<Blob>((res) => cv.toBlob((b) => res(b!), 'image/png'));
}

export async function sharePr(e: PrEvent, history: number[]) {
  const blob = await drawPrCard(e, history);
  await shareImage(blob, `shred-pr-${e.key}-${new Date(e.at).toISOString().slice(0, 10)}.png`);
}
