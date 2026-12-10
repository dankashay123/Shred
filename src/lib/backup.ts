import { migrateDayOrder } from './reorder';
import { db, saveSettings, type BodyEntry, type KV, type Photo, type Session } from './db';

/** kv rows that stay on this phone only (the cloud token) and never go into a backup. */
export const LOCAL_ONLY = new Set(['cloud']);

interface BackupPhoto { id?: number; at: number; label: string; dataUrl: string }

export interface BackupFile {
  app: 'shred';
  version: 1 | 2;
  exportedAt: string;
  sessions: Session[];
  kv: KV[];
  body?: BodyEntry[]; // v2
  photos?: BackupPhoto[]; // v2
  photoFiles?: { id?: number; at: number; label: string; file: string }[]; // cloud: photos stored as separate files
}

export const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

const dataUrlToBlob = async (u: string) => (await fetch(u)).blob();

export async function buildBackup(withPhotos = true): Promise<BackupFile> {
  const photos = withPhotos ? await db.photos.toArray() : [];
  return {
    app: 'shred',
    version: 2,
    exportedAt: new Date().toISOString(),
    sessions: await db.sessions.toArray(),
    kv: (await db.kv.toArray()).filter((r) => !LOCAL_ONLY.has(r.key)),
    body: await db.body.toArray(),
    photos: await Promise.all(photos.map(async (p) => ({ id: p.id, at: p.at, label: p.label, dataUrl: await blobToDataUrl(p.blob) }))),
  };
}

/** Uses the iOS share sheet ("Save to Files" → iCloud Drive) when available, otherwise downloads. */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const data = await buildBackup();
  const name = `shred-backup-${data.exportedAt.slice(0, 10)}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Shred backup' });
      await saveSettings({ lastBackupAt: Date.now() });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'cancelled';
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  await saveSettings({ lastBackupAt: Date.now() });
  return 'downloaded';
}

export function parseBackup(text: string): BackupFile {
  const data = JSON.parse(text);
  if (data?.app !== 'shred' || !Array.isArray(data.sessions) || !Array.isArray(data.kv)) {
    throw new Error('Not a Shred backup file');
  }
  return data as BackupFile;
}

export async function restoreBackup(data: BackupFile, extraPhotos: Photo[] = []) {
  const photos = [
    ...(await Promise.all(
      (data.photos ?? []).map(async (p) => ({ id: p.id, at: p.at, label: p.label, blob: await dataUrlToBlob(p.dataUrl) })),
    )),
    ...extraPhotos,
  ];
  await db.transaction('rw', [db.sessions, db.kv, db.body, db.photos], async () => {
    const keep = (await db.kv.toArray()).filter((r) => LOCAL_ONLY.has(r.key));
    await Promise.all([db.sessions.clear(), db.kv.clear(), db.body.clear(), db.photos.clear()]);
    await db.sessions.bulkPut(data.sessions);
    await db.kv.bulkPut([...data.kv.filter((r) => !LOCAL_ONLY.has(r.key)), ...keep]);
    await db.body.bulkPut(data.body ?? []);
    await db.photos.bulkPut(photos);
  });
  // An older backup still has the old day order.
  await migrateDayOrder();
}
