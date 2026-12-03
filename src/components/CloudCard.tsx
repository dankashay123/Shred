import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { backupToCloud, checkRepo, connectCloud, disconnectCloud, getCloud, restoreFromCloud } from '../lib/cloud';
import { Icon } from './Icon';

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/** Settings card: automatic backup to a private GitHub repository. */
export function CloudCard() {
  const cloud = useLiveQuery(() => getCloud(), []);
  const [repo, setRepo] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [help, setHelp] = useState(false);

  async function run(label: string, fn: () => Promise<string | null | void>) {
    setBusy(label);
    setMsg(null);
    try {
      const m = await fn();
      if (m) setMsg(m);
    } catch (e) {
      setMsg(e instanceof TypeError ? 'No connection to GitHub. Try again when you have signal.' : (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function connect() {
    const { isPrivate, remote } = await checkRepo(token, repo);
    if (!isPrivate && !confirm('That repository is PUBLIC. Anyone could see your workouts, body data and photos. Use it anyway?')) return 'Not connected. Make the repository private, then try again.';
    await connectCloud(token, repo);
    setToken('');
    const local = await db.sessions.filter((s) => !!s.finishedAt).count();
    if (remote) {
      const n = remote.sessions.filter((s) => s.finishedAt).length;
      const when = new Date(remote.exportedAt).toLocaleString();
      if (confirm(`Found a backup from ${when} with ${n} workouts.\n\nRestore it onto this phone? (Replaces what's here: ${local} workouts.)`)) {
        const got = await restoreFromCloud();
        return `Connected and restored ${got} workouts.`;
      }
      if (!confirm(`Overwrite the cloud backup with this phone's data (${local} workouts) instead?\n\nEarlier versions stay in the repository's history.`)) {
        await disconnectCloud();
        return 'Not connected. Nothing was changed.';
      }
    }
    await backupToCloud();
    return 'Connected. First backup done. From now on it backs up by itself after each workout.';
  }

  if (cloud === undefined) return null;

  if (!cloud) {
    return (
      <div className="card stack">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <span style={{ color: 'var(--accent-hi)' }}><Icon name="cloud" /></span>
          <div style={{ fontSize: 14, lineHeight: 1.45 }}>
            <b>Automatic cloud backup</b>
            <div className="muted" style={{ marginTop: 2 }}>Backs up everything, photos included, to a private GitHub repository after every workout. Restore onto a new phone in one tap.</div>
          </div>
        </div>
        <input className="textin" placeholder="owner/repository" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={repo} onChange={(e) => setRepo(e.target.value)} />
        <input className="textin" type="password" placeholder="Fine-grained access token" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} />
        <button className="btn sm" disabled={!repo.trim() || !token.trim() || !!busy} onClick={() => run('connect', connect)}>
          {busy ? 'Connecting…' : 'Connect'}
        </button>
        <button className="linkbtn" style={{ alignSelf: 'center' }} onClick={() => setHelp(!help)}>{help ? 'Hide setup steps' : 'How to set it up (2 min)'}</button>
        {help && (
          <ol className="prose steps">
            <li>On github.com, create a new repository, for example <b>shred-backup</b>, and set it to <b>Private</b>.</li>
            <li>Go to Settings → Developer settings → Personal access tokens → <b>Fine-grained tokens</b> → Generate new token.</li>
            <li>Repository access: <b>Only select repositories</b> → pick the backup repo. Permissions: <b>Contents → Read and write</b>. Pick a long expiration.</li>
            <li>Paste <b>your-username/shred-backup</b> and the token above. The token stays on this phone only and is never put in a backup file.</li>
          </ol>
        )}
        {msg && <div className="muted" style={{ fontSize: 14, textAlign: 'center' }}>{msg}</div>}
      </div>
    );
  }

  return (
    <div className="card stack">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span style={{ color: cloud.lastError ? 'var(--warn)' : 'var(--good)' }}><Icon name={cloud.lastError ? 'alert' : 'check'} /></span>
        <div style={{ fontSize: 14, lineHeight: 1.45, minWidth: 0 }}>
          <b>Cloud backup on</b>
          <div className="muted" style={{ marginTop: 2, overflowWrap: 'anywhere' }}>
            {cloud.repo} · {cloud.lastAt ? `last backup ${ago(cloud.lastAt)}` : 'not backed up yet'}
          </div>
          {cloud.lastError && <div style={{ marginTop: 6, color: 'var(--warn)', fontSize: 13 }}>{cloud.lastError}</div>}
        </div>
      </div>
      <button className="btn sm" disabled={!!busy} onClick={() => run('up', async () => { await backupToCloud(); return 'Backed up.'; })}>
        <Icon name="cloud" /> {busy === 'up' ? 'Backing up…' : 'Back up now'}
      </button>
      <button className="btn sm ghost" disabled={!!busy} onClick={() => run('down', async () => {
        if (!confirm('Replace everything on this phone with the cloud backup?')) return null;
        const n = await restoreFromCloud();
        return `Restored ${n} workouts from the cloud.`;
      })}>{busy === 'down' ? 'Restoring…' : 'Restore from cloud'}</button>
      <button className="btn sm ghost" disabled={!!busy} onClick={async () => {
        if (!confirm('Turn off cloud backup on this phone? The backup in GitHub stays where it is.')) return;
        await disconnectCloud();
        setMsg('Cloud backup turned off.');
      }}>Disconnect</button>
      {msg && <div className="muted" style={{ fontSize: 14, textAlign: 'center' }}>{msg}</div>}
    </div>
  );
}
