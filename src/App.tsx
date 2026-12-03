import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings, requestPersistence, type Session } from './lib/db';
import { unlockAudio } from './lib/feedback';
import { getWorkout } from './data/program';
import { Icon } from './components/Icon';
import { Home } from './screens/Home';
import { Program } from './screens/Program';
import { Progress } from './screens/Progress';
import { SettingsScreen } from './screens/SettingsScreen';
import { Workout } from './screens/Workout';
import { Summary } from './screens/Summary';
import { Fuel } from './screens/Fuel';

type Tab = 'home' | 'program' | 'fuel' | 'progress' | 'settings';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Today', icon: 'home' },
  { id: 'program', label: 'Program', icon: 'calendar' },
  { id: 'fuel', label: 'Fuel', icon: 'fork' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'settings', label: 'Settings', icon: 'gear' },
];

export default function App() {
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const settings = useLiveQuery(() => getSettings(), []);
  const [tab, setTab] = useState<Tab>('home');
  const [inWorkout, setInWorkout] = useState(true);
  const [summaryId, setSummaryId] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    void requestPersistence().then(setPersisted);
  }, []);

  if (!sessions || !settings) return null;

  const active = sessions.find((s) => !s.finishedAt);
  const summary = summaryId != null ? sessions.find((s) => s.id === summaryId) : undefined;

  async function start(week: number, workout: number) {
    unlockAudio();
    const s: Session = {
      week, workout, startedAt: Date.now(), sets: [], swaps: {}, cursor: 0,
      timer: null, drop: null, cardioSeconds: 0, cardioDone: [], round: settings!.round,
    };
    await db.sessions.add(s);
    setInWorkout(true);
  }

  async function reopen(id: number) {
    const s = sessions!.find((x) => x.id === id);
    if (!s || active) return;
    const w = getWorkout(s.week, s.workout).exercises;
    const firstOpen = w.findIndex((e) => s.sets.filter((x) => x.exerciseId === e.id).length < e.sets);
    await db.sessions.update(id, {
      finishedAt: undefined, skipped: undefined, timer: null, drop: null,
      cursor: firstOpen >= 0 ? firstOpen : 0,
      ...(s.skipped ? { startedAt: Date.now() } : {}),
    });
    unlockAudio();
    setInWorkout(true);
  }

  if (summary) return <Summary session={summary} all={sessions} round={settings.round} onClose={() => { setSummaryId(null); setTab('home'); }} />;

  if (active && inWorkout) {
    return (
      <Workout
        session={active}
        history={sessions.filter((s) => s.finishedAt)}
        settings={settings}
        onMinimize={() => setInWorkout(false)}
        onFinished={(id) => setSummaryId(id)}
      />
    );
  }

  return (
    <>
      <div key={tab}>
        {tab === 'home' && (
          <Home sessions={sessions} active={active} settings={settings} persisted={persisted}
            onStart={start} onResume={() => { unlockAudio(); setInWorkout(true); }} />
        )}
        {tab === 'program' && <Program sessions={sessions} round={settings.round} />}
        {tab === 'fuel' && <Fuel sessions={sessions} settings={settings} />}
        {tab === 'progress' && <Progress sessions={sessions} round={settings.round} canReopen={!active} onReopen={reopen} />}
        {tab === 'settings' && <SettingsScreen settings={settings} persisted={persisted} sessionCount={sessions.filter((s) => s.finishedAt).length} />}
      </div>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} onClick={() => { setTab(t.id); window.scrollTo(0, 0); }}>
            <Icon name={t.icon} size={24} />
            {t.label}
          </button>
        ))}
      </nav>
    </>
  );
}
