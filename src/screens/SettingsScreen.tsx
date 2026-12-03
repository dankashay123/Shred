import { useRef, useState } from 'react';
import { CARDIO_OPTIONS } from '../data/program';
import { db, saveSettings, type Settings } from '../lib/db';
import { exportBackup, parseBackup, restoreBackup } from '../lib/backup';
import { exportCsv } from '../lib/csv';
import { Icon } from '../components/Icon';
import { CloudCard } from '../components/CloudCard';
import { PhotoLockCard } from '../components/PhotoLock';
import { ALL_PLATES, DEFAULT_GEAR, type Gear } from '../lib/gear';

const DURATIONS = [30, 45, 60, 75, 90];

export function SettingsScreen({ settings, persisted, sessionCount }: { settings: Settings; persisted: boolean | null; sessionCount: number }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [movesOpen, setMovesOpen] = useState(false);
  const toggleFav = (c: string) => {
    const favs = settings.favorites.includes(c) ? settings.favorites.filter((f) => f !== c) : [...settings.favorites, c];
    void saveSettings({ favorites: favs });
  };

  return (
    <div className="screen">
      <div className="topline"><h1 className="h1">Settings</h1></div>

      <div className="h2" style={{ marginTop: 0 }}>Cardio acceleration</div>
      <div className="card">
        <div className="eyebrow" style={{ marginBottom: 10 }}>Duration between sets</div>
        <div className="seg">
          {DURATIONS.map((d) => (
            <button key={d} className={settings.cardioSeconds === d ? 'on' : ''} onClick={() => saveSettings({ cardioSeconds: d })}>{d}s</button>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 13, margin: '10px 0 0' }}>The plan calls for 60 s. If you're new to it, start at 30 s and work up.</p>
      </div>

      <div className="card">
        <div className="spread">
          <button className="spread" style={{ flex: 1, textAlign: 'left' }} aria-expanded={movesOpen} onClick={() => setMovesOpen(!movesOpen)}>
            <div>
              <div className="eyebrow">Your moves</div>
              <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                {settings.favorites.length ? `Rotating ${settings.favorites.length} picks` : `None picked, so all ${CARDIO_OPTIONS.length} rotate`}
              </div>
            </div>
            <span className="muted" style={{ display: 'flex', transform: movesOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}><Icon name="down" size={18} /></span>
          </button>
          {movesOpen && settings.favorites.length > 0 && <button className="chip" style={{ marginLeft: 10 }} onClick={() => saveSettings({ favorites: [] })}>Clear</button>}
        </div>
        {movesOpen && (
          <div className="chips" style={{ marginTop: 12 }}>
            {CARDIO_OPTIONS.map((c) => (
              <button key={c} className={settings.favorites.includes(c) ? 'on' : ''} onClick={() => toggleFav(c)}>{c}</button>
            ))}
          </div>
        )}
      </div>

      <GymCard settings={settings} />

      <div className="card spread">
        <div>
          <div style={{ fontWeight: 600 }}>Timer sounds</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>Countdown beeps at 3-2-1 and a go tone</div>
        </div>
        <button className={`toggle ${settings.sound ? 'on' : ''}`} aria-label="Timer sounds" onClick={() => saveSettings({ sound: !settings.sound })} />
      </div>

      <div className="h2">Your data</div>
      <CloudCard />
      <PhotoLockCard />
      <div className="card stack">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <span style={{ color: persisted ? 'var(--good)' : 'var(--gold)' }}><Icon name={persisted ? 'check' : 'alert'} /></span>
          <div style={{ fontSize: 14, lineHeight: 1.45 }}>
            {persisted
              ? <>Storage is <b>persistent</b>. iOS won't clear it automatically.</>
              : <>Storage isn't confirmed persistent yet. Installing to the Home Screen fixes this. Keep backups either way.</>}
            <div className="muted" style={{ marginTop: 4 }}>
              {sessionCount} workouts stored on this phone.
              {settings.lastBackupAt ? ` Last file backup ${new Date(settings.lastBackupAt).toLocaleDateString()}.` : ' No file backup yet.'}
            </div>
          </div>
        </div>
        <button className="btn sm" onClick={async () => {
          const r = await exportBackup();
          setMsg(r === 'cancelled' ? null : 'Backup saved.');
        }}><Icon name="cloud" /> Back up to Files / iCloud</button>
        <button className="btn sm ghost" onClick={() => fileRef.current?.click()}>Restore from backup</button>
        <button className="btn sm ghost" onClick={async () => {
          const r = await exportCsv();
          setMsg(r === 'cancelled' ? null : 'Spreadsheets exported: workouts, body, food and check-ins.');
        }}><Icon name="share" size={18} /> Export spreadsheets (CSV)</button>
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

/** Your gym's equipment: suggestions, warm-ups and dropsets snap to loads you can set up. */
function GymCard({ settings }: { settings: Settings }) {
  const gear: Gear = { ...DEFAULT_GEAR, ...(settings.gear ?? {}) };
  const set = (patch: Partial<Gear>) => saveSettings({ gear: { ...gear, ...patch } });
  const togglePlate = (p: number) => {
    const has = gear.plates.includes(p);
    if (has && gear.plates.length === 1) return;
    void set({ plates: has ? gear.plates.filter((x) => x !== p) : [...gear.plates, p].sort((a, b) => b - a) });
  };
  return (
    <>
      <div className="h2">Your gym</div>
      <div className="card stack">
        <p className="muted" style={{ fontSize: 13, margin: 0, lineHeight: 1.45 }}>
          Suggested weights, warm-ups, dropsets and the +/− buttons snap to loads you can actually set up here.
        </p>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Barbell</div>
          <div className="seg">
            {[45, 35, 33].map((b) => (
              <button key={b} className={settings.barWeight === b ? 'on' : ''} onClick={() => saveSettings({ barWeight: b })}>{b} lb</button>
            ))}
          </div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Plates you have</div>
          <div className="chips">
            {ALL_PLATES.map((p) => (
              <button key={p} className={gear.plates.includes(p) ? 'on' : ''} onClick={() => togglePlate(p)}>{p} lb</button>
            ))}
          </div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Dumbbells go up by</div>
          <div className="seg">
            {[2.5, 5].map((v) => (
              <button key={v} className={gear.dbStep === v ? 'on' : ''} onClick={() => set({ dbStep: v })}>{v} lb</button>
            ))}
          </div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Heaviest dumbbell</div>
          <div className="seg">
            {[50, 75, 100, 120, 150].map((v) => (
              <button key={v} className={gear.dbMax === v ? 'on' : ''} onClick={() => set({ dbMax: v })}>{v}</button>
            ))}
          </div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Cable &amp; machine stacks go up by</div>
          <div className="seg">
            {[5, 7.5, 10, 12.5, 15].map((v) => (
              <button key={v} className={gear.stackStep === v ? 'on' : ''} onClick={() => set({ stackStep: v })}>{v}</button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
