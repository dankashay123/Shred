// Automatic backup to a private GitHub repository through the GitHub REST API.
// The token is kept in IndexedDB on this phone only and is never put into a backup.
// Every backup is a commit, so the repository also keeps every earlier version.
import { db } from './db';
import { blobToDataUrl, buildBackup, parseBackup, restoreBackup, type BackupFile } from './backup';

export interface CloudConfig {
  token: string;
  repo: string; // "owner/name"
  lastAt: number | null; // last successful upload
  lastError: string | null;
  photosUp: string[]; // photo files already in the repo
  remoteSessions?: number; // workouts in the last uploaded backup
}

const API = 'https://api.github.com';
const DATA_PATH = 'shred-backup.json';
const photoPath = (p: { id?: number; at: number }) => `photos/${p.at}-${p.id ?? 0}.jpg`;

export async function getCloud(): Promise<CloudConfig | null> {
  return ((await db.kv.get('cloud'))?.value as CloudConfig | undefined) ?? null;
}

async function patchCloud(patch: Partial<CloudConfig>) {
  const cur = await getCloud();
  if (!cur) return;
  await db.kv.put({ key: 'cloud', value: { ...cur, ...patch } });
}

export const disconnectCloud = () => db.kv.delete('cloud');

class GitHubError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function gh(cfg: Pick<CloudConfig, 'token'>, path: string, init: RequestInit & { raw?: boolean } = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${cfg.token.trim()}`,
      Accept: init.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!res.ok) {
    let msg = `GitHub said ${res.status}`;
    try { msg = (await res.json()).message || msg; } catch { /* not json */ }
    if (res.status === 401) msg = 'The token was rejected. It may be expired or mistyped.';
    if (res.status === 403 && /permission|accessible/i.test(msg)) msg = 'The token can\'t write to that repository. Give it Contents: Read and write.';
    throw new GitHubError(res.status, msg);
  }
  return res;
}

const enc = (path: string) => path.split('/').map(encodeURIComponent).join('/');

function utf8ToBase64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function shaOf(cfg: CloudConfig, path: string): Promise<string | undefined> {
  try {
    const r = await gh(cfg, `/repos/${cfg.repo}/contents/${enc(path)}`);
    return (await r.json()).sha;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return undefined;
    throw e;
  }
}

async function putFile(cfg: CloudConfig, path: string, base64: string, message: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const sha = await shaOf(cfg, path);
    try {
      await gh(cfg, `/repos/${cfg.repo}/contents/${enc(path)}`, {
        method: 'PUT',
        body: JSON.stringify({ message, content: base64, ...(sha ? { sha } : {}) }),
      });
      return;
    } catch (e) {
      // Someone else (another phone) changed it between our read and write: read again.
      if (attempt === 0 && e instanceof GitHubError && (e.status === 409 || e.status === 422)) continue;
      throw e;
    }
  }
}

/** Check the token and repository. Returns what is already backed up there, if anything. */
export async function checkRepo(token: string, repo: string): Promise<{ isPrivate: boolean; remote: BackupFile | null }> {
  const cfg = { token };
  const clean = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(clean)) throw new Error('Repository should look like owner/name.');
  let info;
  try {
    info = await (await gh(cfg, `/repos/${clean}`)).json();
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) throw new Error('Repository not found. Check the name, and that the token has access to it.');
    throw e;
  }
  return { isPrivate: !!info.private, remote: await download({ token, repo: clean } as CloudConfig) };
}

export async function connectCloud(token: string, repo: string) {
  const clean = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  const cfg: CloudConfig = { token: token.trim(), repo: clean, lastAt: null, lastError: null, photosUp: [] };
  await db.kv.put({ key: 'cloud', value: cfg });
  return cfg;
}

async function download(cfg: CloudConfig): Promise<BackupFile | null> {
  try {
    const r = await gh(cfg, `/repos/${cfg.repo}/contents/${DATA_PATH}`, { raw: true });
    return parseBackup(await r.text());
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

let running: Promise<void> | null = null;

/** Upload everything: data as one JSON file, each progress photo as its own file (uploaded once). */
export function backupToCloud(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const cfg = await getCloud();
    if (!cfg) throw new Error('Cloud backup is not set up.');
    try {
      const data = await buildBackup(false);
      const photos = await db.photos.toArray();
      const up = new Set(cfg.photosUp);
      for (const p of photos) {
        const path = photoPath(p);
        if (up.has(path)) continue;
        const b64 = (await blobToDataUrl(p.blob)).split(',')[1];
        await putFile(cfg, path, b64, `Photo ${p.label}`);
        up.add(path);
        await patchCloud({ photosUp: [...up] });
      }
      data.photoFiles = photos.map((p) => ({ id: p.id, at: p.at, label: p.label, file: photoPath(p) }));
      const done = data.sessions.filter((s) => s.finishedAt).length;
      await putFile(cfg, DATA_PATH, utf8ToBase64(JSON.stringify(data)), `Backup ${data.exportedAt.slice(0, 16).replace('T', ' ')} · ${done} workouts`);
      await patchCloud({ lastAt: Date.now(), lastError: null, remoteSessions: done });
    } catch (e) {
      const msg = e instanceof TypeError ? 'No connection. Will try again later.' : (e as Error).message;
      await patchCloud({ lastError: msg });
      throw e;
    }
  })().finally(() => { running = null; });
  return running;
}

/** Replace everything on this phone with the cloud copy, photos included. */
export async function restoreFromCloud(): Promise<number> {
  const cfg = await getCloud();
  if (!cfg) throw new Error('Cloud backup is not set up.');
  const data = await download(cfg);
  if (!data) throw new Error('There is no backup in that repository yet.');
  const photos = [];
  for (const f of data.photoFiles ?? []) {
    try {
      const blob = await (await gh(cfg, `/repos/${cfg.repo}/contents/${enc(f.file)}`, { raw: true })).blob();
      photos.push({ id: f.id, at: f.at, label: f.label, blob: new Blob([blob], { type: 'image/jpeg' }) });
    } catch { /* a missing photo should not block the restore */ }
  }
  await restoreBackup(data, photos);
  await patchCloud({
    lastAt: Date.now(), lastError: null,
    photosUp: (data.photoFiles ?? []).map((f) => f.file),
    remoteSessions: data.sessions.filter((s) => s.finishedAt).length,
  });
  return data.sessions.filter((s) => s.finishedAt).length;
}

/**
 * Back up automatically when something changed since the last upload. Never runs before
 * the first manual sync, and never uploads a phone with fewer workouts than the cloud copy
 * (a fresh install would otherwise wipe the backup).
 */
export async function autoBackup(): Promise<void> {
  const cfg = await getCloud();
  if (!cfg || !cfg.lastAt) return;
  const local = await db.sessions.filter((s) => !!s.finishedAt).count();
  if (cfg.remoteSessions != null && local < cfg.remoteSessions) {
    await patchCloud({ lastError: `This phone has fewer workouts (${local}) than the cloud copy (${cfg.remoteSessions}), so auto backup is paused. Back up now to overwrite it, or restore.` });
    return;
  }
  try { await backupToCloud(); } catch { /* error saved on the config */ }
}
