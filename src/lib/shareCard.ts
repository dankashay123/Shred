import { labelFor, workoutFor } from './plan';
import type { Session } from './db';
import { sessionStats } from './logic';

export const W = 1080;
export const H = 1350;

/** Deterministic pseudo-random so a workout's starfield is always the same. */
function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

export function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/** The void background: haze, stars and the black hole, top right. */
export function paintVoid(ctx: CanvasRenderingContext2D, seed: number) {
  // void
  ctx.fillStyle = '#020203';
  ctx.fillRect(0, 0, W, H);
  const haze = ctx.createRadialGradient(W / 2, -100, 0, W / 2, -100, 900);
  haze.addColorStop(0, 'rgba(91,33,182,0.35)');
  haze.addColorStop(1, 'rgba(91,33,182,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, W, H);
  const r = rng(seed);
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `rgba(${r() > 0.7 ? '212,200,255' : '255,255,255'},${0.15 + r() * 0.55})`;
    ctx.beginPath();
    ctx.arc(r() * W, r() * H, r() * 1.6 + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // black hole, top right
  const bx = W - 150, by = 190, br = 330;
  const ring = ctx.createRadialGradient(bx, by, 0, bx, by, br);
  ring.addColorStop(0, '#000');
  ring.addColorStop(0.42, '#000');
  ring.addColorStop(0.45, 'rgba(240,235,255,0.95)');
  ring.addColorStop(0.49, 'rgba(196,181,253,0.55)');
  ring.addColorStop(0.6, 'rgba(124,58,237,0.2)');
  ring.addColorStop(0.8, 'rgba(91,33,182,0.06)');
  ring.addColorStop(1, 'rgba(91,33,182,0)');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fill();

}

export async function drawShareCard(session: Session, prs: { name: string; weight: number; reps: number }[], wins?: { won: number; of: number }): Promise<Blob> {
  await Promise.all([
    '800 40px Unbounded', '600 60px Unbounded', '200 120px Unbounded', '500 24px "JetBrains Mono"',
  ].map((f) => document.fonts.load(f).catch(() => null)));

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const st = sessionStats(session);
  const wo = workoutFor(session);

  paintVoid(ctx, session.id ?? session.startedAt);

  const pad = 84;
  ctx.textBaseline = 'alphabetic';

  // wordmark
  ctx.fillStyle = '#ecebf3';
  ctx.font = '800 38px Unbounded';
  spaced(ctx, 'SHRED', pad, 130, 14);

  // eyebrow
  const date = new Date(session.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
  ctx.fillStyle = '#8b889e';
  ctx.font = '500 24px "JetBrains Mono"';
  spaced(ctx, `${labelFor(session).toUpperCase()} · ${date}`, pad, 420, 4);

  // title
  ctx.fillStyle = '#ecebf3';
  ctx.font = '600 66px Unbounded';
  const lines = wrap(ctx, wo.title.toUpperCase(), W - pad * 2);
  lines.forEach((l, i) => ctx.fillText(l, pad, 510 + i * 80));
  let yCur = 510 + lines.length * 80 + 40;

  // stats grid
  const stats: [string, string, string][] = [
    ['TIME', String(st.minutes), 'MIN'],
    ['CARDIO', String(Math.round(st.cardioMin)), 'MIN'],
    ['SETS', String(st.sets), ''],
    ['VOLUME', st.volume >= 10000 ? `${(st.volume / 1000).toFixed(1)}k` : st.volume.toLocaleString(), 'LB'],
  ];
  const colW = (W - pad * 2) / 2;
  stats.forEach(([label, val, unit], i) => {
    const x = pad + (i % 2) * colW;
    const y = yCur + Math.floor(i / 2) * 210;
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + colW - 30, y);
    ctx.stroke();
    ctx.fillStyle = '#8b889e';
    ctx.font = '500 22px "JetBrains Mono"';
    spaced(ctx, label, x, y + 46, 5);
    ctx.fillStyle = '#ecebf3';
    ctx.font = '200 112px Unbounded';
    ctx.fillText(val, x - 4, y + 170);
    if (unit) {
      const vw = ctx.measureText(val).width;
      ctx.fillStyle = '#8b889e';
      ctx.font = '500 24px "JetBrains Mono"';
      ctx.fillText(unit, x + vw + 14, y + 170);
    }
  });
  yCur += 2 * 210 + 30;

  // beat last time
  if (wins && wins.of > 0) {
    ctx.fillStyle = '#8b889e';
    ctx.font = '500 22px "JetBrains Mono"';
    spaced(ctx, 'BEAT LAST TIME', pad, yCur, 5);
    ctx.fillStyle = wins.won === wins.of ? '#d4c8ff' : '#ecebf3';
    ctx.font = '600 44px Unbounded';
    const t = `${wins.won}/${wins.of}`;
    ctx.fillText(t, W - pad - ctx.measureText(t).width, yCur + 8);
    yCur += 90;
  }

  // PRs
  if (prs.length) {
    ctx.fillStyle = '#d4c8ff';
    ctx.font = '500 22px "JetBrains Mono"';
    ctx.shadowColor = 'rgba(167,139,250,0.8)';
    ctx.shadowBlur = 18;
    spaced(ctx, '// NEW BESTS', pad, yCur, 5);
    ctx.shadowBlur = 0;
    prs.slice(0, 3).forEach((p, i) => {
      const y = yCur + 56 + i * 52;
      ctx.fillStyle = '#ecebf3';
      ctx.font = '600 30px Unbounded';
      const name = p.name.length > 26 ? `${p.name.slice(0, 25)}…` : p.name;
      ctx.fillText(name, pad, y);
      ctx.font = '500 28px "JetBrains Mono"';
      const t = `${p.weight} × ${p.reps}`;
      ctx.fillText(t, W - pad - ctx.measureText(t).width, y);
    });
  }

  // footer
  ctx.fillStyle = '#4f4c60';
  ctx.font = '500 20px "JetBrains Mono"';
  spaced(ctx, 'CARDIO ACCELERATION · NO REST BETWEEN SETS', pad, H - 70, 4);

  return new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
}

export async function shareCard(session: Session, prs: { name: string; weight: number; reps: number }[], wins?: { won: number; of: number }) {
  const blob = await drawShareCard(session, prs, wins);
  await shareImage(blob, `shred-w${session.week}-${session.workout}.png`);
}

/** Share sheet on iPhone, download elsewhere. */
export async function shareImage(blob: Blob, name: string) {
  const file = new File([blob], name, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
