import { db, saveSettings, type KV, type Session } from './db';

interface BackupFile {
  app: 'shred';
  version: 1;
  exportedAt: string;
  sessions: Session[];
  kv: KV[];
}

export async function buildBackup(): Promise<BackupFile> {
  return {
    app: 'shred',
    version: 1,
    exportedAt: new Date().toISOString(),
    sessions: await db.sessions.toArray(),
    kv: await db.kv.toArray(),
  };
}

/** Uses the iOS share sheet ("Save to Files" → iCloud Drive) when available, otherwise downloads. */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const data = await buildBackup();
  const name = `shred-backup-${data.exportedAt.slice(0, 10)}.json`;
  const file = new File([JSON.stringify(data, null, 1)], name, { type: 'application/json' });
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

export async function restoreBackup(data: BackupFile) {
  await db.transaction('rw', db.sessions, db.kv, async () => {
    await db.sessions.clear();
    await db.kv.clear();
    await db.sessions.bulkPut(data.sessions);
    await db.kv.bulkPut(data.kv);
  });
}
