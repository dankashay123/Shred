import { db } from './db';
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
