import { useLiveQuery } from 'dexie-react-hooks';
import { PROGRAM } from '../data/program';
import { db, roundOf, saveSettings, type Session, type Settings } from '../lib/db';
import { labelFor, planOf, planState, weekOf, workoutFor } from '../lib/plan';
import { getCloud } from '../lib/cloud';
import type { Tab } from '../App';
import { fmtRange, key, position } from '../lib/logic';
import { comeback } from '../lib/pace';
import { isDeloadWeek } from '../lib/readiness';
import { weekCheck, workoutVolume, LOW, type LowGroup } from '../lib/weekcheck';
import { GROUP_LABEL, GROUPS } from '../lib/muscles';
import { absAsSessions } from '../lib/abs';
import { exportBackup } from '../lib/backup';
import { Icon } from '../components/Icon';
import { CheckInSheet, getCheckIns } from '../components/CheckInSheet';
import { isDue } from '../lib/checkin';
import { Ring } from '../components/Motion';
import { WeekComplete } from '../components/WeekComplete';
import { WeekPreviewCard } from '../components/WeekPreview';
import { RoundPlanSheet } from '../components/RoundPlanSheet';
import { ToolsSheet } from '../components/ToolsSheet';
import { WorkoutPreview } from '../components/WorkoutPreview';
import { ReviewSheet, getReviewSeen } from '../components/ReviewSheet';
import { defaultReviewWeek } from '../lib/review';
import { weekStart } from '../lib/abs';
import { useState } from 'react';
import { abPosition, type AbSession } from '../lib/abs';
import { AB_PER_WEEK, AB_QUIPS, AB_TOTAL, AB_WORKOUTS, AB_EXERCISES, circuitTime } from '../data/abs';

interface Props {
  sessions: Session[];
  active: Session | undefined;
  settings: Settings;
  persisted: boolean | null;
  onStart: (week: number, workout: number) => void;
  onResume: () => void;
  onGo: (tab: Tab) => void;
  onReport: (round: number) => void;
  abs: AbSession[];
  onAbs: () => void;
}

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function Home({ sessions, active, settings, persisted, onStart, onResume, onGo, onReport, abs, onAbs }: Props) {
  const round = settings.round;
  const pos = position(sessions, round, settings.track);
  const isCustom = pos.plan === 'custom';
  const custom = planState().custom;
  const week = weekOf(pos.week, pos.plan);
  const next = week.workouts[pos.workout - 1];
  const totalSets = next ? next.exercises.reduce((t, e) => t + e.sets, 0) : 0;
  const cb = !pos.finished && next ? comeback(sessions, week.workouts.filter((w) => !pos.doneSet.has(key(pos.week, w.index))), next) : null;
  const remainingWk = week.workouts.filter((w) => !pos.doneSet.has(key(pos.week, w.index)));
  const trainedGroups = GROUPS.filter((g) => g === 'abs' || week.workouts.some((w) => workoutVolume(w)[g] >= 3));
  const wc = !pos.finished ? weekCheck([...sessions, ...absAsSessions(abs ?? [])], remainingWk, trainedGroups) : null;
  const finished = sessions.filter((s) => s.finishedAt && roundOf(s) === round && planOf(s) === pos.plan);
  const anyFinished = sessions.some((s) => s.finishedAt);
  const cloud = useLiveQuery(() => getCloud(), []);
  const checkins = useLiveQuery(() => getCheckIns(), []);
  const body = useLiveQuery(() => db.body.toArray(), []);
  const [ciOpen, setCiOpen] = useState(false);
  const [tools, setTools] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [peek, setPeek] = useState<number | null>(null);
  // Just finished every workout of a week (within the last day)? Mark the moment once.
  const doneWeek = (() => {
    if (isCustom || pos.finished || active || pos.week < 2) return null;
    const w = pos.week - 1;
    const last = finished.filter((s) => !s.skipped).sort((a, b) => b.finishedAt! - a.finishedAt!)[0];
    if (!last || last.week !== w || Date.now() - last.finishedAt! > 864e5) return null;
    return settings.weekSeen === `${round}:${w}` ? null : w;
  })();
  // Start of a week (nothing done in it yet, and you've trained before): preview it until closed.
  const showPreview = !isCustom && !pos.finished && !active && doneWeek == null
    && !week.workouts.some((w) => pos.doneSet.has(key(pos.week, w.index)))
    && sessions.some((s) => s.finishedAt && !s.skipped)
    && settings.previewSeen !== `${round}:${pos.week}`;
  const [review, setReview] = useState(false);
  const seen = useLiveQuery(() => getReviewSeen(), []);
  const rvWeek = defaultReviewWeek();
  const rvDue = seen !== undefined && seen < rvWeek && rvWeek < weekStart(Date.now()) && anyFinished && !active;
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
      {doneWeek != null && (
        <WeekComplete sessions={sessions} round={round} week={doneWeek}
          onGo={() => { void saveSettings({ weekSeen: `${round}:${doneWeek}` }); onStart(pos.week, pos.workout); }}
          onLater={() => void saveSettings({ weekSeen: `${round}:${doneWeek}` })} />
      )}
      {(() => {
        const w = peek != null ? week.workouts.find((x) => x.index === peek) ?? null : null;
        const d = w ? lastDone(pos.week, w.index) : undefined;
        return (
          <WorkoutPreview open={w != null} onClose={() => setPeek(null)} workout={w} sessions={sessions} blocked={!!active}
            label={w ? `${isCustom ? 'Cycle' : 'Week'} ${pos.week} · ${isCustom ? 'Day' : 'Workout'} ${w.index}` : ''}
            doneOn={d && !d.skipped ? d.finishedAt : undefined}
            onStart={() => { if (w) { setPeek(null); onStart(pos.week, w.index); } }} />
        );
      })()}
      <ToolsSheet open={tools} onClose={() => setTools(false)} />
      <RoundPlanSheet open={planOpen} onClose={() => setPlanOpen(false)} sessions={sessions} round={round}
        onStart={(weights) => { setPlanOpen(false); void saveSettings({ round: round + 1, track: 'shred', roundPlan: { round: round + 1, weights } }); }} />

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
          <button className="btn ghost" style={{ marginTop: 10, width: '100%' }} onClick={() => setPlanOpen(true)}>Plan round {round + 1}</button>
          {custom?.workouts.length ? (
            <button className="btn ghost" style={{ marginTop: 10, width: '100%' }} onClick={() => newRound('custom', custom.name || 'your program')}>
              Start {custom.name || 'my program'}
            </button>
          ) : (
            <button className="btn ghost" style={{ marginTop: 10, width: '100%' }} onClick={() => onGo('program')}>Build my own program</button>
          )}
        </div>
      ) : (
        <div className="hero" style={{ ['--charge' as string]: String(week.workouts.length ? week.workouts.filter((w) => pos.doneSet.has(key(pos.week, w.index))).length / week.workouts.length : 0) }}>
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
                timer: null, drop: null, round, skipped: true,
                ...(isCustom ? { plan: 'custom' as const } : {}),
              });
            }}>
            Skip this workout
          </button>
        </div>
      )}

      {showPreview && <WeekPreviewCard sessions={sessions} week={pos.week} onClose={() => void saveSettings({ previewSeen: `${round}:${pos.week}` })} />}
      <div className="banners">
      {!isStandalone() && (
        <div className="banner slim warn">
          <Icon name="share" />
          <div><b>Install it:</b> Share → Add to Home Screen, so iOS keeps your data.</div>
        </div>
      )}
      {isStandalone() && persisted === false && (
        <div className="banner slim warn">
          <Icon name="alert" />
          <div>Storage not confirmed permanent yet. Back up regularly.</div>
        </div>
      )}
      {rvDue && (
        <button className="banner slim checkin" style={{ width: '100%', textAlign: 'left' }} onClick={() => setReview(true)}>
          <Icon name="chart" />
          <div><b>Your week in review is ready.</b></div>
        </button>
      )}
      <ReviewSheet open={review} onClose={() => setReview(false)} sessions={sessions} settings={settings} />
      {ciDue && (
        <button className="banner slim checkin" style={{ width: '100%', textAlign: 'left' }} onClick={() => setCiOpen(true)}>
          <Icon name="scale" />
          <div><b>Weekly check-in is due.</b> Two minutes.</div>
        </button>
      )}
      <CheckInSheet open={ciOpen} onClose={() => setCiOpen(false)} sessions={sessions} settings={settings} />
      {backupDue && (
        <button className="banner slim warn" style={{ width: '100%', textAlign: 'left' }} onClick={() => void exportBackup()}>
          <Icon name="cloud" />
          <div><b>Back up your progress.</b> {settings.lastBackupAt ? 'Last one over a week ago.' : 'No backup yet.'}</div>
        </button>
      )}

      </div>

      {cb && !active && (
        <div className="card comeback" style={{ marginTop: 14 }}>
          <div className="eyebrow">Welcome back · {cb.daysOff} days off</div>
          {cb.pick.index !== cb.planned.index ? (
            <>
              <div className="why">Start with <b>{isCustom ? 'Day' : 'Workout'} {cb.pick.index}</b> ({cb.pick.title.replace(/ · /g, ', ')}) instead. {cb.why} Order within the {isCustom ? 'cycle' : 'week'} doesn't matter.</div>
              <button className="btn sm" style={{ marginTop: 12 }} onClick={() => onStart(pos.week, cb.pick.index)}>Start {isCustom ? 'Day' : 'Workout'} {cb.pick.index}</button>
            </>
          ) : (
            <div className="why">{isCustom ? 'Day' : 'Workout'} {cb.planned.index} is the right one to come back with. {cb.why} Ease in: aim for the low end of the rep range.</div>
          )}
        </div>
      )}

      {!pos.finished && (isDeloadWeek(settings.deloadWeek) ? (
        <div className="card deloadcard" style={{ marginTop: 14 }}>
          <div className="spread">
            <div>
              <div className="eyebrow" style={{ color: '#9fd8ff' }}>Deload week</div>
              <div className="muted" style={{ fontSize: 13, marginTop: 4, lineHeight: 1.45 }}>Workouts started this week have fewer sets, about 10% less weight and no dropsets. Back to normal on Monday.</div>
            </div>
            <button className="chip" onClick={() => { if (confirm('End the deload now? Workouts you start from here are back to normal.')) void saveSettings({ deloadWeek: undefined }); }}>End</button>
          </div>
        </div>
      ) : (
        <button className="linkbtn" style={{ marginTop: 14 }} onClick={() => {
          if (confirm('Make this week a deload? Workouts you start until Sunday get fewer sets and about 10% less weight, then it switches off by itself. Your plan position doesn’t change.')) void saveSettings({ deloadWeek: weekStart(Date.now()) });
        }}><Icon name="down" size={13} /> Deload this week</button>
      ))}

      <div className="h2 spread">
        <span>{isCustom ? 'Cycle' : 'Week'} {pos.week}</span>
        <span className="muted" style={{ fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>{!isCustom && <Ring value={pos.doneCount} max={pos.total} />}{isCustom ? `${pos.doneCount} done` : `${pos.doneCount}/${pos.total}`}</span>
      </div>
      <div className="weekgrid">
        {week.workouts.map((w) => {
          const done = pos.doneSet.has(key(pos.week, w.index));
          const isNext = !active && !pos.finished && w.index === pos.workout;
          const d = lastDone(pos.week, w.index);
          return (
            <button key={w.index} className={`wtile ${done ? 'done' : ''} ${isNext ? 'next' : ''}`}
              onClick={() => setPeek(w.index)}>
              <div className="spread">
                <span className="n">{w.index}</span>
                {done && <span className="orbit"><Icon name="check" size={20} /><i /></span>}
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

      {wc && wc.show && wc.low.length > 0 && <WeekCheckCard low={wc.low} custom={isCustom} canStart={!active} onStart={(i) => onStart(pos.week, i)} onAbs={onAbs} />}

      <div className="h2">Extra credit</div>
      <AbsCard abs={abs} onAbs={onAbs} disabled={!!active} />
    </div>
  );
}

/** "Abs extra credit": the at-home ab program, separate from the main workouts. */
function AbsCard({ abs, onAbs, disabled }: { abs: AbSession[]; onAbs: () => void; disabled: boolean }) {
  const p = abPosition(abs);
  const w = AB_WORKOUTS[p.active?.kind ?? p.kind];
  const circuit = w.kind === 2;
  const work = p.active?.work ?? p.work;
  const mins = circuit ? Math.round((AB_EXERCISES.reduce((a, e) => a + circuitTime(work, e.id), 0) * 3 + 240) / 60) : 15;
  const weekDone = p.thisWeek >= AB_PER_WEEK;
  return (
    <div className="hero abscard">
      <div className="stripes" />
      <div className="spread">
        <div className="eyebrow abs-c">Abs extra credit · {p.number}/{AB_TOTAL}{p.run > 1 ? ` · run ${p.run}` : ''}</div>
        <span className={`chip ${weekDone ? 'abs-on' : ''}`}>This week {p.thisWeek}/{AB_PER_WEEK}</span>
      </div>
      <div className="title">{w.title}</div>
      <div className="muted" style={{ fontSize: 13.5, marginTop: 6 }}>{AB_QUIPS[p.done % AB_QUIPS.length]}</div>
      <div className="meta">
        <span className="chip abs-chip">{circuit ? `3 rounds · ${work} s each` : '5 moves · 3 sets'}</span>
        <span className="chip">~{mins} min</span>
        <span className="chip">At home · week {p.week}/8</span>
      </div>
      <div className="abprog">{Array.from({ length: AB_TOTAL }, (_, i) => <i key={i} className={i < p.number - 1 ? 'done' : i === p.number - 1 ? 'cur' : ''} />)}</div>
      <button className="btn big abs-btn" disabled={disabled} onClick={onAbs}>
        {p.active ? 'Resume extra credit' : weekDone ? 'Bonus round anyway' : 'Start extra credit'}
      </button>
      {disabled && <div className="faint" style={{ fontSize: 12.5, textAlign: 'center', marginTop: 8 }}>Finish the main workout first.</div>}
    </div>
  );
}

/** Muscles under 10 sets this week: the 3 that need it most and are still fixable, the rest behind "Show all". */
function WeekCheckCard({ low, custom, canStart, onStart, onAbs }: { low: LowGroup[]; custom: boolean; canStart: boolean; onStart: (i: number) => void; onAbs: () => void }) {
  const [all, setAll] = useState(false);
  const fixable = low.filter((l) => l.fix || l.group === 'abs').sort((a, b) => a.sets - b.sets);
  const shown = all ? [...fixable, ...low.filter((l) => !l.fix && l.group !== 'abs')] : fixable.slice(0, 3);
  const hidden = low.length - shown.length;
  if (!shown.length && !all) return null;
  return (
    <div className="card weekcheck" style={{ marginTop: 14 }}>
      <div className="spread"><span className="eyebrow">This week · under {LOW} sets</span>
        {(hidden > 0 || all) && <button className="minibtn" onClick={() => setAll(!all)}>{all ? 'Less' : `Show all ${low.length}`}</button>}</div>
      {shown.map((l) => {
        const isAbs = l.group === 'abs';
        const go = isAbs ? onAbs : l.fix && canStart ? () => onStart(l.fix!.index) : undefined;
        return (
          <div key={l.group} className="spread wcrow">
            <span><b>{GROUP_LABEL[l.group]}</b> <span className="faint num">{l.sets}/{LOW}</span>
              <span className="faint" style={{ marginLeft: 6 }}>{isAbs ? '→ Abs extra credit' : l.fix ? `→ ${custom ? 'Day' : 'Workout'} ${l.fix.index}` : '· none left this week'}</span></span>
            {go && <button className="minibtn" onClick={go}>Start</button>}
          </div>
        );
      })}
    </div>
  );
}
