import { useLiveQuery } from 'dexie-react-hooks';
import { PROGRAM } from '../data/program';
import { db, roundOf, saveSettings, type Session, type Settings } from '../lib/db';
import { labelFor, planOf, planState, weekOf, workoutFor } from '../lib/plan';
import { getCloud } from '../lib/cloud';
import type { Tab } from '../App';
import { fmtRange, key, position } from '../lib/logic';
import { exportBackup } from '../lib/backup';
import { Icon } from '../components/Icon';
import { CheckInSheet, getCheckIns } from '../components/CheckInSheet';
import { isDue } from '../lib/checkin';
import { ToolsSheet } from '../components/ToolsSheet';
import { useState } from 'react';

interface Props {
  sessions: Session[];
  active: Session | undefined;
  settings: Settings;
  persisted: boolean | null;
  onStart: (week: number, workout: number) => void;
  onResume: () => void;
  onGo: (tab: Tab) => void;
  onReport: (round: number) => void;
}

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function Home({ sessions, active, settings, persisted, onStart, onResume, onGo, onReport }: Props) {
  const round = settings.round;
  const pos = position(sessions, round, settings.track);
  const isCustom = pos.plan === 'custom';
  const custom = planState().custom;
  const week = weekOf(pos.week, pos.plan);
  const next = week.workouts[pos.workout - 1];
  const totalSets = next ? next.exercises.reduce((t, e) => t + e.sets, 0) : 0;
  const finished = sessions.filter((s) => s.finishedAt && roundOf(s) === round && planOf(s) === pos.plan);
  const anyFinished = sessions.some((s) => s.finishedAt);
  const cloud = useLiveQuery(() => getCloud(), []);
  const checkins = useLiveQuery(() => getCheckIns(), []);
  const body = useLiveQuery(() => db.body.toArray(), []);
  const [ciOpen, setCiOpen] = useState(false);
  const [tools, setTools] = useState(false);
  const ciDue = !!checkins && !!body && !active && isDue(checkins, body);
  const lastSafe = Math.max(settings.lastBackupAt ?? 0, cloud?.lastAt ?? 0);
  const backupDue = anyFinished && (!lastSafe || Date.now() - lastSafe > 7 * 864e5);
  const lastDone = (w: number, i: number) =>
    finished.filter((s) => s.week === w && s.workout === i).sort((a, b) => b.finishedAt! - a.finishedAt!)[0];
  const newRound = (track: 'shred' | 'custom', what: string) => {
    if (confirm(`Start round ${round + 1}: ${what}? Your history is kept.`)) void saveSettings({ round: round + 1, track });
  };

  return (
    <div className="screen">
      <div className="topline">
        <div className="wordmark">SHR<span>E</span>D</div>
        <div className="row" style={{ gap: 6 }}>
          <button className="chip" onClick={() => setTools(true)} aria-label="Gym tools"><Icon name="gear" size={12} /> Tools</button>
          <div className="chip">{isCustom ? (week.dropset ? 'Own program · Dropsets' : 'Own program') : week.phase === 1 ? 'Phase 1' : 'Phase 2 · Dropsets'}</div>
        </div>
      </div>
      <ToolsSheet open={tools} onClose={() => setTools(false)} settings={settings} />

      {!isStandalone() && (
        <div className="banner warn">
          <Icon name="share" />
          <div><b>Install it.</b> In Safari tap Share → <b>Add to Home Screen</b>. Installed, iOS keeps your data and the app works offline.</div>
        </div>
      )}
      {isStandalone() && persisted === false && (
        <div className="banner warn">
          <Icon name="alert" />
          <div>iOS hasn't confirmed permanent storage yet. Back up regularly in Settings to be safe.</div>
        </div>
      )}
      {ciDue && (
        <button className="banner checkin" style={{ width: '100%', textAlign: 'left' }} onClick={() => setCiOpen(true)}>
          <Icon name="scale" />
          <div><b>Weekly check-in.</b> Weigh in, waist, photo, and see if your calories need a nudge. Two minutes.</div>
        </button>
      )}
      <CheckInSheet open={ciOpen} onClose={() => setCiOpen(false)} sessions={sessions} settings={settings} />
      {backupDue && (
        <button className="banner warn" style={{ width: '100%', textAlign: 'left' }} onClick={() => void exportBackup()}>
          <Icon name="cloud" />
          <div><b>Back up your progress.</b> Tap to save a copy to iCloud Drive. {settings.lastBackupAt ? 'Last backup over a week ago.' : 'No backup yet.'}</div>
        </button>
      )}

      {active ? (
        <div className="hero">
          <div className="stripes" />
          <div className="eyebrow" style={{ color: 'var(--accent)' }}>In progress</div>
          <div className="title">{workoutFor(active).title}</div>
          <div className="meta">
            <span className="chip">{labelFor(active)}</span>
            <span className="chip">{active.sets.length} sets logged</span>
          </div>
          <button className="btn big" onClick={onResume}><Icon name="play" /> Resume</button>
        </div>
      ) : pos.finished && isCustom ? (
        <div className="hero">
          <div className="stripes" />
          <div className="eyebrow" style={{ color: 'var(--accent)' }}>Your program</div>
          <div className="title">Nothing<br />in it yet.</div>
          <p className="muted" style={{ margin: '0 0 22px' }}>Add workouts to your program, or go back to the 6-week plan.</p>
          <button className="btn big" onClick={() => onGo('program')}>Build my program</button>
          <button className="btn ghost" style={{ marginTop: 10, width: '100%' }} onClick={() => newRound('shred', 'the 6-week plan from week 1')}>Back to the 6 weeks</button>
        </div>
      ) : pos.finished ? (
        <div className="hero">
          <div className="stripes" />
          <div className="eyebrow" style={{ color: 'var(--accent)' }}>Round {round} complete</div>
          <div className="title">36 for 36.<br />Shredded.</div>
          <p className="muted" style={{ margin: '0 0 22px' }}>
            Every workout of the 6 weeks is done. Run it back from week 1, or switch to your own program. Your history stays, and weight suggestions start from where you finished.
          </p>
          <button className="btn big" onClick={() => onReport(round)}><Icon name="trophy" /> See your report card</button>
          <button className="btn ghost" style={{ marginTop: 10, width: '100%' }} onClick={() => newRound('shred', 'the 6 weeks from week 1')}>Run the 6 weeks again</button>
          {custom?.workouts.length ? (
            <button className="btn ghost" style={{ marginTop: 10, width: '100%' }} onClick={() => newRound('custom', custom.name || 'your program')}>
              Start {custom.name || 'my program'}
            </button>
          ) : (
            <button className="btn ghost" style={{ marginTop: 10, width: '100%' }} onClick={() => onGo('program')}>Build my own program</button>
          )}
        </div>
      ) : (
        <div className="hero">
          <div className="stripes" />
          <div className="eyebrow">Up next · {isCustom ? '' : round > 1 ? `Round ${round} · ` : ''}{labelFor({ week: pos.week, workout: pos.workout, plan: isCustom ? 'custom' : undefined })}</div>
          <div className="title">{next.title}</div>
          <div className="meta">
            {next.exercises[0] && <span className="chip accent">{fmtRange(next.exercises[0].reps)} reps</span>}
            <span className="chip">{next.focus}</span>
            <span className="chip">{next.exercises.length} exercises · {totalSets} sets</span>
            {week.dropset && <span className="chip drop">Dropsets</span>}
          </div>
          <button className="btn big" onClick={() => onStart(pos.week, pos.workout)}>Start workout</button>
          <button className="muted" style={{ display: 'block', margin: '14px auto 0', fontSize: 14, fontWeight: 500 }}
            onClick={() => {
              if (!confirm(`Skip ${labelFor({ week: pos.week, workout: pos.workout, plan: isCustom ? 'custom' : undefined })}? It will be marked done with no sets logged.`)) return;
              const t = Date.now();
              void db.sessions.add({
                week: pos.week, workout: pos.workout, startedAt: t, finishedAt: t, sets: [], swaps: {}, cursor: 0,
                timer: null, drop: null, cardioSeconds: 0, cardioDone: [], round, skipped: true,
                ...(isCustom ? { plan: 'custom' as const } : {}),
              });
            }}>
            Skip this workout
          </button>
        </div>
      )}

      <div className="h2 spread">
        <span>{isCustom ? 'Cycle' : 'Week'} {pos.week}</span>
        <span className="muted" style={{ fontSize: 15 }}>{isCustom ? `${pos.doneCount} done` : `${pos.doneCount}/${pos.total}`}</span>
      </div>
      <div className="weekgrid">
        {week.workouts.map((w) => {
          const done = pos.doneSet.has(key(pos.week, w.index));
          const isNext = !active && !pos.finished && w.index === pos.workout;
          const d = lastDone(pos.week, w.index);
          return (
            <button key={w.index} className={`wtile ${done ? 'done' : ''} ${isNext ? 'next' : ''}`}
              disabled={!!active}
              onClick={() => {
                if (done && !confirm(`${isCustom ? 'Day' : 'Workout'} ${w.index} is done this ${isCustom ? 'cycle' : 'week'}. Do it again?`)) return;
                onStart(pos.week, w.index);
              }}>
              <div className="spread">
                <span className="n">{w.index}</span>
                {done && <Icon name="check" size={20} />}
              </div>
              <div className="t">
                {w.title.replace(/ · /g, ', ')}
                <br />
                <span className="faint">{d?.skipped ? 'Skipped' : d ? new Date(d.finishedAt!).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : w.exercises[0] ? fmtRange(w.exercises[0].reps) : ''}</span>
              </div>
            </button>
          );
        })}
      </div>

      {!isCustom && <>
      <div className="h2">6-week run</div>
      <div className="weeks6">
        {PROGRAM.map((wk) => {
          const n = wk.workouts.filter((w) => pos.doneSet.has(key(wk.week, w.index))).length;
          return <div key={wk.week}><i style={{ width: `${(n / 6) * 100}%` }} /></div>;
        })}
      </div>
      <div className="spread faint" style={{ fontSize: 12, marginTop: 8 }}>
        <span>Wk 1</span><span>Phase 2 starts wk 4</span><span>Wk 6</span>
      </div>
      </>}

      <div className="card" style={{ marginTop: 24 }}>
        <div className="row" style={{ marginBottom: 6 }}>
          <span className="chip cardio"><Icon name="flame" size={14} /> Cardio acceleration</span>
        </div>
        <div className="prose">
          No resting between sets. After each set you do {settings.cardioSeconds} s of cardio, and the timer starts on its own when you log the set.
        </div>
      </div>
    </div>
  );
}
