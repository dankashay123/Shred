import { PROGRAM, TOTAL_WORKOUTS, getWorkout } from '../data/program';
import { db, roundOf, saveSettings, type Session, type Settings } from '../lib/db';
import { fmtRange, key, position } from '../lib/logic';
import { exportBackup } from '../lib/backup';
import { Icon } from '../components/Icon';

interface Props {
  sessions: Session[];
  active: Session | undefined;
  settings: Settings;
  persisted: boolean | null;
  onStart: (week: number, workout: number) => void;
  onResume: () => void;
}

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

const repLabel = (week: number, idx: number) => {
  const ranges = getWorkout(week, idx).exercises.map((e) => e.reps);
  return `${fmtRange(ranges[0])} reps`;
};

export function Home({ sessions, active, settings, persisted, onStart, onResume }: Props) {
  const round = settings.round;
  const pos = position(sessions, round);
  const week = PROGRAM[pos.week - 1];
  const next = getWorkout(pos.week, pos.workout);
  const totalSets = next.exercises.reduce((t, e) => t + e.sets, 0);
  const finished = sessions.filter((s) => s.finishedAt && roundOf(s) === round);
  const anyFinished = sessions.some((s) => s.finishedAt);
  const backupDue = anyFinished && (!settings.lastBackupAt || Date.now() - settings.lastBackupAt > 7 * 864e5);
  const lastDone = (w: number, i: number) =>
    finished.filter((s) => s.week === w && s.workout === i).sort((a, b) => b.finishedAt! - a.finishedAt!)[0];

  return (
    <div className="screen">
      <div className="topline">
        <div className="wordmark">SHR<span>E</span>D</div>
        <div className="chip">{week.phase === 1 ? 'Phase 1' : 'Phase 2 · Dropsets'}</div>
      </div>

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
          <div className="title">{getWorkout(active.week, active.workout).title}</div>
          <div className="meta">
            <span className="chip">Week {active.week} · Workout {active.workout}</span>
            <span className="chip">{active.sets.length} sets logged</span>
          </div>
          <button className="btn big" onClick={onResume}><Icon name="play" /> Resume</button>
        </div>
      ) : pos.finished ? (
        <div className="hero">
          <div className="stripes" />
          <div className="eyebrow" style={{ color: 'var(--accent)' }}>Round {round} complete</div>
          <div className="title">36 for 36.<br />Shredded.</div>
          <p className="muted" style={{ margin: '0 0 22px' }}>
            Every workout of the 6 weeks is done. Run it back from week 1. Your history stays, and weight suggestions start from where you finished.
          </p>
          <button className="btn big" onClick={() => {
            if (confirm(`Start round ${round + 1} from week 1?`)) void saveSettings({ round: round + 1 });
          }}>Start round {round + 1}</button>
        </div>
      ) : (
        <div className="hero">
          <div className="stripes" />
          <div className="eyebrow">Up next · {round > 1 ? `Round ${round} · ` : ''}Week {pos.week} · Workout {pos.workout}</div>
          <div className="title">{next.title}</div>
          <div className="meta">
            <span className="chip accent">{repLabel(pos.week, pos.workout)}</span>
            <span className="chip">{next.focus}</span>
            <span className="chip">{next.exercises.length} exercises · {totalSets} sets</span>
            {week.dropset && <span className="chip drop">Dropsets</span>}
          </div>
          <button className="btn big" onClick={() => onStart(pos.week, pos.workout)}>Start workout</button>
          <button className="muted" style={{ display: 'block', margin: '14px auto 0', fontSize: 14, fontWeight: 500 }}
            onClick={() => {
              if (!confirm(`Skip Week ${pos.week} · Workout ${pos.workout}? It will be marked done with no sets logged.`)) return;
              const t = Date.now();
              void db.sessions.add({
                week: pos.week, workout: pos.workout, startedAt: t, finishedAt: t, sets: [], swaps: {}, cursor: 0,
                timer: null, drop: null, cardioSeconds: 0, cardioDone: [], round, skipped: true,
              });
            }}>
            Skip this workout
          </button>
        </div>
      )}

      <div className="h2 spread">
        <span>Week {pos.week}</span>
        <span className="muted" style={{ fontSize: 15 }}>{pos.doneCount}/{TOTAL_WORKOUTS}</span>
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
                if (done && !confirm(`Workout ${w.index} is done this week. Do it again?`)) return;
                onStart(pos.week, w.index);
              }}>
              <div className="spread">
                <span className="n">{w.index}</span>
                {done && <Icon name="check" size={20} />}
              </div>
              <div className="t">
                {w.title.replace(/ · /g, ', ')}
                <br />
                <span className="faint">{d?.skipped ? 'Skipped' : d ? new Date(d.finishedAt!).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : fmtRange(w.exercises[0].reps)}</span>
              </div>
            </button>
          );
        })}
      </div>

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
