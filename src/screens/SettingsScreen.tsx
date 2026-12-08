import { useRef, useState } from 'react';
import { db, saveSettings, type Settings } from '../lib/db';
import { exportBackup, parseBackup, restoreBackup } from '../lib/backup';
import { exportCsv } from '../lib/csv';
import { askNotice, noticeAllowed, testNotice } from '../lib/restnotice';
import { Icon } from '../components/Icon';
import { CloudCard } from '../components/CloudCard';
import { PhotoLockCard } from '../components/PhotoLock';

const DURATIONS = [45, 60, 90, 120, 180];
const dur = (d: number) => (d < 60 ? `${d}s` : d % 60 ? `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}` : `${d / 60} min`);

export function SettingsScreen({ settings, persisted, sessionCount }: { settings: Settings; persisted: boolean | null; sessionCount: number }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="screen">
      <div className="topline"><h1 className="h1">Settings</h1></div>

      <div className="h2" style={{ marginTop: 0 }}>Rest timer</div>
      <div className="card">
        <div className="eyebrow" style={{ marginBottom: 10 }}>Rest between sets</div>
        <div className="seg">
          {DURATIONS.map((d) => (
            <button key={d} className={settings.restSeconds === d ? 'on' : ''} onClick={() => saveSettings({ restSeconds: d })}>{dur(d)}</button>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 13, margin: '10px 0 0' }}>Starts by itself after each set. Change it by 15 s or skip it any time.</p>
      </div>

      <div className="card">
        <div className="spread">
          <div>
            <div style={{ fontWeight: 600 }}>Rest by lift</div>
            <div className="muted" style={{ fontSize: 13, marginTop: 2, lineHeight: 1.45 }}>Heavy squats, deadlifts, presses and rows get 2–3 min. Curls, raises and other isolation moves get 60 s. Everything else uses the time above.</div>
          </div>
          <button className={`toggle ${settings.smartRest ? 'on' : ''}`} aria-label="Rest by lift" onClick={() => saveSettings({ smartRest: !settings.smartRest })} />
        </div>
        {Object.keys(settings.restByLift).length > 0 && (
          <div className="spread" style={{ marginTop: 12, fontSize: 13 }}>
            <span className="muted">Your own rest saved for {Object.keys(settings.restByLift).length} lift{Object.keys(settings.restByLift).length === 1 ? '' : 's'} (from −/+ 15 s)</span>
            <button className="linkbtn" style={{ fontSize: 13 }} onClick={() => saveSettings({ restByLift: {} })}>Reset</button>
          </div>
        )}
      </div>

      <div className="card spread">
        <div>
          <div style={{ fontWeight: 600 }}>Timer sounds</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>Countdown beeps at 3-2-1 and a go tone</div>
        </div>
        <button className={`toggle ${settings.sound ? 'on' : ''}`} aria-label="Timer sounds" onClick={() => saveSettings({ sound: !settings.sound })} />
      </div>
      <LockScreenCard on={!!settings.restNotice} />

      <div className="h2">Your data</div>
      <CloudCard />
      <PhotoLockCard />
      <div className="card stack">
        <div className="spread" style={{ alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontWeight: 600 }}>File backup</div>
            <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
              {sessionCount} workouts on this phone · {settings.lastBackupAt ? `last backup ${new Date(settings.lastBackupAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'no backup yet'}
            </div>
          </div>
          {persisted && <span style={{ color: 'var(--good)' }} title="Storage is persistent"><Icon name="check" /></span>}
        </div>
        {persisted === false && (
          <div className="row" style={{ alignItems: 'flex-start', fontSize: 13, color: 'var(--gold)', lineHeight: 1.45 }}>
            <Icon name="alert" size={16} /><span>iOS hasn't confirmed permanent storage. Installing to the Home Screen fixes this; keep backups either way.</span>
          </div>
        )}
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm" style={{ flex: 1 }} onClick={async () => {
            const r = await exportBackup();
            setMsg(r === 'cancelled' ? null : 'Backup saved.');
          }}><Icon name="cloud" /> Back up</button>
          <button className="btn sm ghost" style={{ flex: 1 }} onClick={() => fileRef.current?.click()}>Restore</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const data = parseBackup(await f.text());
            if (!confirm(`Replace everything on this phone with the backup from ${data.exportedAt.slice(0, 10)} (${data.sessions.length} workouts)?`)) return;
            await restoreBackup(data);
            setMsg('Backup restored.');
          } catch (err) {
            setMsg((err as Error).message || 'Could not read that file.');
          }
        }} />
        {msg && <div className="muted" style={{ fontSize: 14, textAlign: 'center' }}>{msg}</div>}
      </div>

      <div className="card stack">
        <div>
          <div style={{ fontWeight: 600 }}>Spreadsheets</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>Workouts, abs and body as CSV files for Numbers, Excel or Google Sheets.</div>
        </div>
        <button className="btn sm ghost" onClick={async () => {
          const r = await exportCsv();
          setMsg(r === 'cancelled' ? null : 'Spreadsheets exported.');
        }}><Icon name="share" size={18} /> Export</button>
      </div>

      <div className="h2">Program</div>
      <div className="card stack">
        <div style={{ fontSize: 14, lineHeight: 1.45 }}>
          You're on <b>round {settings.round}</b>{settings.track === 'custom' ? ', running your own program' : ''}. Starting over takes you back to week 1, workout 1 of the 6-week plan. Past workouts stay in your history, and weight suggestions still use them. Edit workouts or build your own program in the Program tab.
        </div>
        <button className="btn sm ghost" onClick={async () => {
          if (!confirm(`Start round ${settings.round + 1} from week 1? Your history is kept.`)) return;
          await saveSettings({ round: settings.round + 1, track: 'shred' });
          setMsg(`Round ${settings.round + 1} started.`);
        }}>Start over from week 1</button>
      </div>

      <div className="h2">Danger zone</div>
      <button className="btn sm danger" onClick={async () => {
        if (!confirm('Erase ALL workouts, body data and photos? This cannot be undone.')) return;
        if (!confirm('Really erase everything? Make a backup first if you might want it.')) return;
        await Promise.all([db.sessions.clear(), db.body.clear(), db.photos.clear()]);
        await saveSettings({ round: 1, track: 'shred' });
        setMsg('All data erased.');
      }}><Icon name="trash" size={18} /> Erase all data</button>

      <p className="faint" style={{ fontSize: 12, textAlign: 'center', marginTop: 30 }}>Shred · personal build · your data stays on this phone and your own backups</p>
    </div>
  );
}

/** Rest end time and next set on the lock screen, via a notification when you lock mid-rest. */
function LockScreenCard({ on }: { on: boolean }) {
  const [note, setNote] = useState<string | null>(null);
  const live = on && noticeAllowed();
  const toggle = async () => {
    if (live) { await saveSettings({ restNotice: false }); setNote(null); return; }
    const p = await askNotice();
    if (p === 'granted') { await saveSettings({ restNotice: true }); setNote('On. Lock your phone during a rest to see it.'); }
    else if (p === 'unsupported') setNote('Add Shred to your Home Screen first (Share › Add to Home Screen), then open it from there. iPhone only allows this for installed apps.');
    else setNote('Notifications are off for Shred. Turn them on in iPhone Settings › Notifications › Shred, then try again.');
  };
  return (
    <div className="card stack">
      <div className="spread">
        <div>
          <div style={{ fontWeight: 600 }}>Rest time on lock screen</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>Lock your phone mid-rest and a notice shows when it ends and what to load next, e.g. "Rest ends at 4:32 · load 185 lb × 9"</div>
        </div>
        <button className={`toggle ${live ? 'on' : ''}`} aria-label="Rest time on lock screen" onClick={() => void toggle()} />
      </div>
      {live && (
        <button className="btn sm ghost" onClick={async () => {
          const r = await testNotice();
          setNote(r === 'sent' ? 'Sent. Lock your phone now: if it isn\'t on the lock screen, open iPhone Settings › Notifications › Shred and turn on Lock Screen and Banners.' : r === 'blocked' ? 'Notifications are off for Shred in iPhone Settings › Notifications.' : 'This phone can\'t show notifications from Shred. Open it from the Home Screen icon.');
        }}>Send a test notification</button>
      )}
      {note && <div className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>{note}</div>}
    </div>
  );
}
