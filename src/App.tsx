import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings, requestPersistence, type Session } from './lib/db';
import { unlockAudio } from './lib/feedback';
import { setPlanState, workoutFor, type PlanState } from './lib/plan';
import { autoBackup } from './lib/cloud';
import { position } from './lib/logic';
import { Icon } from './components/Icon';
import { Home } from './screens/Home';
import { Program } from './screens/Program';
import { Progress } from './screens/Progress';
import { SettingsScreen } from './screens/SettingsScreen';
import { Workout } from './screens/Workout';
import { Summary } from './screens/Summary';
import { AbWorkout } from './screens/AbWorkout';
import { abPosition, saveAb, useAbs, type AbSession } from './lib/abs';
import { Report } from './screens/Report';
import { migrateDayOrder } from './lib/reorder';

export type Tab = 'home' | 'program' | 'progress' | 'settings';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Today', icon: 'home' },
  { id: 'program', label: 'Program', icon: 'calendar' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'settings', label: 'Settings', icon: 'gear' },
];

export default function App() {
  // Starfield parallax: the background drifts a little as you scroll.
  useEffect(() => {
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => document.documentElement.style.setProperty('--sy', String(Math.min(2000, window.scrollY)))); };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const settings = useLiveQuery(() => getSettings(), []);
  const plan = useLiveQuery(async () => ((await db.kv.get('plan'))?.value as PlanState | undefined) ?? null, []);
  const body = useLiveQuery(() => db.body.count(), []);
  const abs = useAbs();
  const [abId, setAbId] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [inWorkout, setInWorkout] = useState(true);
  const [summaryId, setSummaryId] = useState<number | null>(null);
  const [reportRound, setReportRound] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    void requestPersistence().then(setPersisted);
  }, []);
  // Move logged workouts to the new day order once, before anything reads them.
  const [migrated, setMigrated] = useState(false);
  useEffect(() => { void migrateDayOrder().catch(() => {}).finally(() => setMigrated(true)); }, []);

  // Auto cloud backup: whenever finished workouts or body data change (debounced),
  // and when the app comes back to the foreground.
  const fingerprint = sessions
    ? sessions.filter((s) => s.finishedAt).reduce((t, s) => t + s.finishedAt! + s.sets.length * 7 + s.sets.reduce((u, x) => u + x.weight + x.reps, 0), 0) + (body ?? 0) * 13
    : 0;
  const abPrint = (abs ?? []).reduce((t, a) => t + (a.finishedAt ?? 0) % 1e6 + a.sets.length * 3, 0);
  useEffect(() => {
    if (!sessions) return;
    const t = setTimeout(() => void autoBackup(), 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingerprint, abPrint]);
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') void autoBackup(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  if (!migrated || !sessions || !settings || plan === undefined || !abs) return null;
  setPlanState(plan);

  const active = sessions.find((s) => !s.finishedAt);
  const summary = summaryId != null ? sessions.find((s) => s.id === summaryId) : undefined;

  async function start(week: number, workout: number) {
    unlockAudio();
    const s: Session = {
      week, workout, startedAt: Date.now(), sets: [], swaps: {}, cursor: 0,
      timer: null, drop: null, round: settings!.round,
      ...(settings!.track === 'custom' ? { plan: 'custom' as const } : {}),
    };
    await db.sessions.add(s);
    setInWorkout(true);
  }

  async function reopen(id: number) {
    const s = sessions!.find((x) => x.id === id);
    if (!s || active) return;
    const w = workoutFor(s).exercises;
    const firstOpen = w.findIndex((e) => s.sets.filter((x) => x.exerciseId === e.id).length < e.sets);
    await db.sessions.update(id, {
      finishedAt: undefined, skipped: undefined, timer: null, drop: null,
      cursor: firstOpen >= 0 ? firstOpen : 0,
      ...(s.skipped ? { startedAt: Date.now() } : {}),
    });
    unlockAudio();
    setInWorkout(true);
  }

  if (summary) return <Summary session={summary} all={sessions} round={settings.round} track={settings.track} onClose={() => { setSummaryId(null); setTab('home'); }} />;

  if (reportRound != null) {
    return <Report round={reportRound} sessions={sessions} current={reportRound === settings.round && !position(sessions, settings.round, settings.track).finished} onClose={() => setReportRound(null)} />;
  }

  const abSession = abId != null ? abs.find((a) => a.id === abId) : undefined;
  if (abSession) {
    return <AbWorkout key={abSession.id} session={abSession} all={abs} number={abPosition(abs.filter((a) => a.id !== abSession.id)).number} onClose={() => { setAbId(null); setTab('home'); }} />;
  }

  async function startAbs() {
    unlockAudio();
    const pos = abPosition(abs!);
    if (pos.active) { setAbId(pos.active.id); return; }
    const t = Date.now();
    const s: AbSession = { id: t, kind: pos.kind, startedAt: t, sets: [], ...(pos.kind === 2 ? { work: pos.work, rounds: 0 } : {}) };
    await saveAb(s);
    setAbId(t);
  }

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
            onStart={start} onResume={() => { unlockAudio(); setInWorkout(true); }} onGo={(t) => { setTab(t); window.scrollTo(0, 0); }} onReport={setReportRound} abs={abs} onAbs={startAbs} />
        )}
        {tab === 'program' && <Program sessions={sessions} settings={settings} active={active} />}
        {tab === 'progress' && <Progress sessions={sessions} settings={settings} canReopen={!active} onReopen={reopen} onReport={setReportRound} />}
        {tab === 'settings' && <SettingsScreen settings={settings} persisted={persisted} sessionCount={sessions.filter((s) => s.finishedAt).length} />}
      </div>
      <nav className="tabbar" style={{ ['--i' as string]: String(Math.max(0, TABS.findIndex((t) => t.id === tab))) }}>
        <span className="tabpill" aria-hidden="true" />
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
