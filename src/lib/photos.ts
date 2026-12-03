import { db, type BodyEntry, type Photo } from './db';
import { weightTrend } from './stats';
import type { position } from './logic';

/** Downscale a camera photo to a ~1280px JPEG so storage and backups stay small. */
export async function shrink(file: File): Promise<Blob> {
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

export async function addPhoto(file: File, label: string) {
  await db.photos.add({ at: Date.now(), label, blob: await shrink(file) });
}

/** Default label for a new photo: the week you're in. */
export const photoLabel = (pos: ReturnType<typeof position>) =>
  pos.plan === 'custom' ? `Cycle ${pos.week}` : `Week ${Math.min(6, Math.floor(pos.doneCount / 6))}`;

const DAY = 864e5;

export interface PhotoBody { weight?: number; waist?: number }

/** Trend weight and waist around when a photo was taken (within 10 days). */
export function bodyAt(body: BodyEntry[], t: number): PhotoBody {
  const near = (k: 'weight' | 'waist') => body.filter((e) => e[k] != null && Math.abs(e.at - t) <= 10 * DAY)
    .sort((a, b) => Math.abs(a.at - t) - Math.abs(b.at - t))[0];
  const trend = weightTrend(body);
  const w = near('weight');
  const tp = w && trend.find((p) => p.at === w.at);
  const waist = near('waist')?.waist;
  return { ...(tp ? { weight: Math.round(tp.trend * 10) / 10 } : {}), ...(waist != null ? { waist } : {}) };
}

export interface Comparison { before: Photo; after: Photo; days: number; a: PhotoBody; b: PhotoBody; weight?: number; waist?: number }

/** Older photo first, with what changed between them. */
export function comparePhotos(x: Photo, y: Photo, body: BodyEntry[]): Comparison {
  const [before, after] = x.at <= y.at ? [x, y] : [y, x];
  const a = bodyAt(body, before.at), b = bodyAt(body, after.at);
  return {
    before, after, a, b,
    days: Math.round((after.at - before.at) / DAY),
    ...(a.weight != null && b.weight != null ? { weight: Math.round((b.weight - a.weight) * 10) / 10 } : {}),
    ...(a.waist != null && b.waist != null ? { waist: Math.round((b.waist - a.waist) * 100) / 100 } : {}),
  };
}

/** Quick picks: first vs latest, about 4 weeks back vs latest, last two. */
export function comparePresets(photos: Photo[]) {
  const l = [...photos].sort((a, b) => a.at - b.at);
  if (l.length < 2) return [];
  const last = l[l.length - 1];
  const month = [...l].reverse().find((p) => p.at <= last.at - 25 * DAY);
  const out: { label: string; ids: [number, number] }[] = [{ label: 'First → latest', ids: [l[0].id!, last.id!] }];
  if (month && month !== l[0]) out.push({ label: '~4 weeks', ids: [month.id!, last.id!] });
  if (l.length > 2) out.push({ label: 'Last two', ids: [l[l.length - 2].id!, last.id!] });
  return out;
}
