import { useEffect, useMemo, useRef, useState } from 'react';
import { DROPSET_HOW, slug, type Exercise } from '../data/program';
import { swapOptions } from '../data/alternatives';
import { BAR, FIXED_BARS, FIXED_NAME, GYM, LOAD_LABEL, equipFromLoad, equipOf, isFixed, isTwoSided, loadGuess, snapLoad, stepFor, stepLoad, type LoadAs } from '../lib/gear';
import { paceOf, usualMinutes } from '../lib/pace';
import { fmtDur, rushed, setSeconds, tutTarget } from '../lib/weekcheck';
import { restBefore } from '../lib/rest-trend';
import { LIGHTER, READY_ROWS, deloadSets, isDeloadWeek, isRoughDay, type Level, type Readiness } from '../lib/readiness';
import { restAfter, restFor, restWhy } from '../lib/rest';
import { labelFor, planOf, renameEverywhere, weekOf, workoutFor } from '../lib/plan';
import { db, roundOf, saveSettings, type Session, type SetLog, type Settings, type Stage } from '../lib/db';
import { beatTarget, beats, capacity, fmtRange, formatClock, isExercise, nextSetAdvice, suggestWeight } from '../lib/logic';
import { cue, haptic, keepAwake, unlockAudio } from '../lib/feedback';
import { clearRestNotice, endsAtText, showRestNotice } from '../lib/restnotice';
import { bucketOf } from '../lib/prwall';
import { bucketLabel } from '../lib/stats';
import { Icon } from '../components/Icon';
import { PlateRow } from '../components/ToolsSheet';
import { ExerciseHistory, PlateauCard } from '../components/ExerciseHistory';
import { exerciseHistory, plateauOf } from '../lib/history';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { SetEditor, removeSet } from '../components/SetEditor';
import { GuideSheet } from '../components/GuideSheet';
import { EffortPicker, effortLabel } from '../components/Effort';
import { useLiveQuery } from 'dexie-react-hooks';
import { plateMath, warmups } from '../lib/plates';

const PAUSE_SECONDS = 20; // rest-pause: run in place 15-20 s
const EMPTY_EX: Exercise = { id: '-', name: 'No exercises', sets: 0, reps: [0, 0] };
const slugOk = (n: string) => /[a-z0-9]/i.test(n);

interface Props {
  session: Session;
  history: Session[];
  settings: Settings;
  onMinimize: () => void;
  onFinished: (id: number) => void;
}

const fmtSet = (s: { weight: number; reps: number }) => `${s.weight > 0 ? `${s.weight} lb` : 'BW'} × ${s.reps}`;

export function Workout({ session, history: allHistory, settings, onMinimize, onFinished }: Props) {
  // Deload sessions are deliberately light, so they never drive suggestions or targets.
  const history = useMemo(() => allHistory.filter((s) => !s.deload), [allHistory]);
  const id = session.id!;
  const plan = planOf(session);
  const week = weekOf(session.week, plan);
  const workout = workoutFor(session);
  const deload = session.deload ?? (session.sets.length === 0 && isDeloadWeek(settings.deloadWeek));
  const exercises = useMemo(() => (deload ? workout.exercises.map((e) => ({ ...e, sets: deloadSets(e.sets) })) : workout.exercises), [workout, deload]);
  const easy = !!session.easy;
  const lighten = deload || easy ? LIGHTER : 1;
  // An edited program can leave the cursor past the end; fall back safely.
  const ex = exercises[session.cursor] ?? exercises[0] ?? EMPTY_EX;
  const nameOf = (e: Exercise) => session.swaps[e.id] ?? e.name;
  const setsFor = (e: Exercise) => session.sets.filter((s) => s.exerciseId === e.id);
  const skippedEx = session.skippedEx ?? [];
  /** Done = all sets logged, or skipped this workout. */
  const isDoneEx = (e: Exercise, sets = session.sets, sk = skippedEx) => sk.includes(e.id) || sets.filter((s) => s.exerciseId === e.id).length >= e.sets;
  const logged = setsFor(ex);
  const setNum = logged.length + 1;
  const exSkipped = skippedEx.includes(ex.id);
  const exDone = logged.length >= ex.sets || exSkipped;
  const allDone = exercises.every((e) => isDoneEx(e));
  const isLastSet = setNum === ex.sets;
  const dropHere = week.dropset && !deload && !easy && isLastSet && !exDone;

  const update = (patch: Partial<Session>) => db.sessions.update(id, patch);

  // ---------- clock ----------
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), session.timer ? 200 : 1000);
    return () => clearInterval(t);
  }, [session.timer]);

  useEffect(() => {
    void keepAwake(true);
    const onVis = () => document.visibilityState === 'visible' && keepAwake(true);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void keepAwake(false);
    };
  }, []);

  // ---------- inputs ----------
  // What you're actually doing (a swap changes it) decides history, equipment and plate math.
  const perfName = nameOf(ex);
  const perfKey = slug(perfName) || ex.id;
  const plateau = useMemo(() => {
    // Already did the lighter "reset" session last time? Give it a chance to work.
    const lastWith = history.filter((s) => s.id !== id && !s.skipped && s.sets.some((x) => isExercise(x, perfKey))).sort((a, b) => b.startedAt - a.startedAt)[0];
    if (lastWith?.lightLifts?.includes(perfKey)) return null;
    return plateauOf(exerciseHistory(history, perfKey), ex.id);
  }, [history, perfKey, ex.id, id]);
  const swapped = !!session.swaps[ex.id];
  const gear = GYM;
  const bar = BAR;
  const equipFor = (name: string) => { const k = slug(name); const l = settings.loadAs[k]; return l ? equipFromLoad(l) : equipOf(k, name); };
  const equip = equipFor(perfName);
  const snap = (w: number) => snapLoad(w, equip, gear, bar);
  const step = stepFor(equip, gear);
  const nextLoad = (v: number, dir: 1 | -1) => stepLoad(v, dir, equip, gear, bar);

  // Starting weight you set when planning this round, until you've logged the lift in it.
  const planned = useMemo(() => {
    const rp = settings.roundPlan;
    if (!rp || rp.round !== roundOf(session) || perfKey !== ex.id || rp.weights[ex.id] == null) return null;
    const done = history.some((s) => s.id !== id && roundOf(s) === rp.round && s.sets.some((x) => isExercise(x, perfKey)));
    return done ? null : rp.weights[ex.id];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.roundPlan, history, perfKey, ex.id, id]);
  const suggestion = useMemo(() => {
    const s = suggestWeight(history, perfKey, ex.reps, id, step);
    if (planned != null && s) return { ...s, weight: snap(planned * lighten), bumped: undefined, planned: true };
    return s ? { ...s, weight: snap(s.weight * lighten), planned: false } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, perfKey, ex.reps, id, gear, bar, lighten, planned]);
  /** Starting weight for a swap you have no history on, scaled from the original lift. */
  const swapInfo = useMemo(() => swapOptions(ex.id, ex.name), [ex.id, ex.name]);
  const baseWeight = useMemo(() => suggestWeight(history, ex.id, ex.reps, id)?.weight ?? null, [history, ex.id, ex.reps, id]);
  const estimateFor = (name: string): number | null => {
    const opt = swapInfo?.options.find((o) => o.id === slug(name));
    if (!opt || opt.ratio == null || !swapInfo?.ratio || !baseWeight) return null;
    return snapLoad(baseWeight * (opt.ratio / swapInfo.ratio), equipFor(name), gear, bar);
  };
  const swapEstimate = swapped && !suggestion ? estimateFor(perfName) : null;
  const beatRaw = useMemo(() => beatTarget(history, perfKey, setNum, ex.reps, id, step), [history, perfKey, setNum, ex.reps, id, step]);
  const beat = lighten < 1 ? null : beatRaw && beatRaw.weight !== beatRaw.last.weight ? { ...beatRaw, weight: Math.max(snap(beatRaw.weight), beatRaw.last.weight + step) } : beatRaw;
  const lastLogged = [...logged].reverse().find((x) => isExercise(x, perfKey));
  const advice = lastLogged && lastLogged === logged[logged.length - 1] ? nextSetAdvice(lastLogged, ex.reps, snap, step) : null;
  // Stall breaker: when stuck, start from the fix (a lighter reset session, or a push up) automatically.
  const [fixOff, setFixOff] = useState<string | null>(null);
  const stallFix = useMemo(() => {
    if (!plateau || swapped || lighten < 1 || fixOff === perfKey || logged.some((x) => isExercise(x, perfKey))) return null;
    if (plateau.kind === 'deload' && plateau.lighter) return { kind: 'deload' as const, weight: snap(plateau.lighter) };
    if (plateau.kind === 'push') return { kind: 'push' as const, weight: Math.max(suggestion?.weight ?? 0, snap(plateau.best.weight + step)) };
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plateau, swapped, lighten, fixOff, perfKey, suggestion?.weight, step]);
  const resetLift = useRef<{ key: string; weight: number } | null>(null);
  const midReps = Math.round((ex.reps[0] + ex.reps[1]) / 2);
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(midReps);
  const prefill = useRef<{ weight: number; reps: number } | null>(null);
  const [rir, setRir] = useState<number | undefined>(undefined);
  useEffect(() => {
    setRir(undefined);
    if (prefill.current) {
      setWeight(prefill.current.weight);
      setReps(prefill.current.reps);
      prefill.current = null;
      return;
    }
    const last = [...logged].reverse().find((x) => isExercise(x, perfKey));
    const adv = last ? nextSetAdvice(last, ex.reps, snap, step) : null;
    setWeight(adv?.weight ?? last?.weight ?? stallFix?.weight ?? suggestion?.weight ?? swapEstimate ?? 0);
    resetLift.current = stallFix?.kind === 'deload' ? { key: perfKey, weight: stallFix.weight } : resetLift.current;
    setReps(easy ? ex.reps[0] : midReps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex.id, setNum, perfKey, lighten]);

  // Lock in deload for this session once it starts, so ending the deload week mid-workout changes nothing.
  useEffect(() => {
    if (session.deload === undefined && session.sets.length === 0 && isDeloadWeek(settings.deloadWeek)) void update({ deload: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- timers ----------
  const remaining = session.timer ? (session.timer.endsAt - now) / 1000 : 0;
  const lastCue = useRef<number | null>(null);
  const [late, setLate] = useState<{ by: number; at: number } | null>(null);
  const finishing = useRef<number | null>(null);
  const [pr, setPr] = useState<{ at: number; text: string } | null>(null);
  const [restFlash, setRestFlash] = useState(0);
  // Lock screen: when the app goes to the background mid-rest, post when the rest ends.
  const restInfo = useRef<{ endsAt: number; body: string } | null>(null);
  useEffect(() => {
    const on = () => {
      const r = restInfo.current;
      if (document.visibilityState === 'hidden' && r && settings.restNotice) showRestNotice(r.endsAt, r.body);
      else void clearRestNotice();
    };
    document.addEventListener('visibilitychange', on);
    window.addEventListener('pagehide', on);
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('pagehide', on); void clearRestNotice(); };
  }, [settings.restNotice]);
  useEffect(() => { if (!pr) return; const h = setTimeout(() => setPr(null), 2200); return () => clearTimeout(h); }, [pr]);
  useEffect(() => { if (!restFlash) return; const h = setTimeout(() => setRestFlash(0), 1200); return () => clearTimeout(h); }, [restFlash]);

  useEffect(() => {
    const t = session.timer;
    if (!t) return;
    const sec = Math.ceil(remaining);
    if (settings.sound && sec <= 3 && sec >= 1 && lastCue.current !== sec) {
      lastCue.current = sec;
      cue.tick();
    }
    if (remaining <= 0 && finishing.current !== t.endsAt) {
      finishing.current = t.endsAt;
      lastCue.current = null;
      if (settings.sound) cue.go();
      if (remaining > -2) setRestFlash(Date.now());
      void clearRestNotice();
      // Came back after the rest ran out (the phone pauses the app in the background): say how long ago.
      if (t.kind === 'rest' && remaining < -5) setLate({ by: Math.round(-remaining), at: Date.now() });
      void endTimer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, session.timer]);

  async function endTimer() {
    if (!session.timer) return;
    // Rest over: the next set's clock starts now (a dropset pause keeps its set's clock).
    await update({ timer: null, ...(session.timer.kind !== 'pause' ? { setStartedAt: Date.now() } : {}) });
  }

  const startRest = (sets: SetLog[], cursor: number) => {
    const base = restFor(perfName, perfKey, ex.reps, settings);
    const last = sets[sets.length - 1];
    const r = restAfter(base, last?.stages?.length ? undefined : last?.rir, settings.smartRest);
    setLate(null);
    return update({ sets, cursor, drop: null, setStartedAt: undefined, timer: { kind: 'rest', endsAt: Date.now() + r.seconds * 1000, total: r.seconds, label: perfName, key: perfKey, why: restWhy[base.kind] + r.note } });
  };

  // ---------- logging ----------
  async function commit(raw: SetLog) {
    unlockAudio();
    const dur = setSeconds(session.setStartedAt, raw.at);
    const rest = restBefore(session.sets[session.sets.length - 1], raw, session.setStartedAt);
    const log = { ...raw, ...(dur ? { dur } : {}), ...(rest ? { rest } : {}) };
    const sets = [...session.sets, log];
    const count = (e: Exercise) => sets.filter((s) => s.exerciseId === e.id).length;
    let cursor = session.cursor;
    if (count(ex) >= ex.sets) {
      const order = exercises.map((_, i) => (session.cursor + 1 + i) % exercises.length);
      const next = order.find((i) => !isDoneEx(exercises[i], sets));
      if (next !== undefined) cursor = next;
    }
    const done = exercises.every((e) => isDoneEx(e, sets));
    if (done) await update({ sets, cursor, drop: null, timer: null, setStartedAt: undefined });
    else await startRest(sets, cursor);
  }

  async function logSet() {
    unlockAudio();
    const w = Math.max(0, weight || 0);
    const r = Math.max(0, reps || 0);
    if (dropHere) {
      await update({
        drop: { stage: 2, weight: w, reps: r, stages: [] },
        timer: { kind: 'pause', endsAt: Date.now() + PAUSE_SECONDS * 1000, total: PAUSE_SECONDS, label: 'Run in place' },
      });
      return;
    }
    haptic();
    // Best ever on this lift (estimated max, counting reps left)? Light sets and deloads don't count.
    const earlier = [...history.filter((s) => s.id !== id).flatMap((s) => s.sets), ...session.sets].filter((x) => isExercise(x, perfKey) && x.weight > 0 && x.reps > 0);
    if (w > 0 && r > 0 && lighten === 1 && earlier.length) {
      const b = bucketOf(r);
      const inRange = earlier.filter((x) => bucketOf(x.reps)[0] === b[0]);
      const rangeBest = inRange.reduce<SetLog | null>((a, x) => (!a || x.weight > a.weight || (x.weight === a.weight && x.reps > a.reps) ? x : a), null);
      const label = capacity({ weight: w, reps: r, rir }) > Math.max(...earlier.map(capacity)) + 0.5 ? `New PR · ${w} × ${r}`
        : rangeBest && (w > rangeBest.weight || (w === rangeBest.weight && r > rangeBest.reps)) ? `${bucketLabel(b)} rep best · ${w} × ${r}` : null;
      if (label) { setPr({ at: Date.now(), text: label }); setTimeout(() => haptic(), 140); }
    }
    const rl = resetLift.current;
    if (rl && rl.key === perfKey && w > 0 && w <= rl.weight && !session.lightLifts?.includes(perfKey)) await update({ lightLifts: [...(session.lightLifts ?? []), perfKey] });
    await commit({ exerciseId: ex.id, name: nameOf(ex), set: setNum, weight: w, reps: r, at: Date.now(), ...(rir != null ? { rir } : {}) });
  }

  // ---------- backups (when a station is taken) ----------
  const backups = settings.backups[ex.id] ?? [];
  const isBackup = (name: string) => backups.includes(name);
  const toggleBackup = (name: string) => saveSettings({ backups: { ...settings.backups, [ex.id]: isBackup(name) ? backups.filter((b) => b !== name) : [...backups, name].slice(-3) } });
  /** Swap to another exercise for today, with a starting weight from its own history or an estimate. */
  function swapToday(name: string) {
    const own = suggestWeight(history, slug(name), ex.reps, id);
    const est = own ? snapLoad(own.weight, equipFor(name), gear, bar) : estimateFor(name);
    void update({ swaps: { ...session.swaps, [ex.id]: name }, setStartedAt: Date.now() });
    if (est && !logged.length) prefill.current = { weight: est, reps: midReps };
  }

  /** Skip this exercise for today: it counts as done here and the next one comes up. */
  async function skipExercise() {
    const sk = [...skippedEx, ex.id];
    const order = exercises.map((_, i) => (session.cursor + 1 + i) % exercises.length);
    const next = order.find((i) => !isDoneEx(exercises[i], session.sets, sk));
    await update({ skippedEx: sk, cursor: next ?? session.cursor, timer: null, drop: null, setStartedAt: Date.now() });
  }
  const unskip = (eid: string) => update({ skippedEx: skippedEx.filter((x) => x !== eid) });

  async function finishDrop(stages: Stage[]) {
    const d = session.drop!;
    await commit({ exerciseId: ex.id, name: nameOf(ex), set: setNum, weight: d.weight, reps: d.reps, stages, at: Date.now(), rir: 0 });
  }

  /**
   * Restart set: throw away the set you just logged (or the dropset in progress)
   * and go back to it with the same weight and reps filled in. Any running timer is cancelled.
   */
  async function restartSet() {
    if (session.timer) finishing.current = session.timer.endsAt;
    if (session.drop) {
      setWeight(session.drop.weight);
      setReps(session.drop.reps);
      await update({ drop: null, timer: null });
      return;
    }
    const last = session.sets[session.sets.length - 1];
    if (!last) return;
    prefill.current = { weight: last.weight, reps: last.reps };
    const idx = exercises.findIndex((e) => e.id === last.exerciseId);
    await update({ sets: session.sets.slice(0, -1), cursor: idx >= 0 ? idx : session.cursor, timer: null, drop: null, setStartedAt: Date.now() });
  }

  async function finishWorkout() {
    await update({ finishedAt: Date.now(), timer: null, drop: null });
    onFinished(id);
  }

  // ---------- sheets ----------
  const [histOpen, setHistOpen] = useState(false);
  const [sheet, setSheet] = useState<null | 'list' | 'swap' | 'guide' | 'note' | 'load' | { edit: number }>(null);
  const note = useLiveQuery(async () => ((await db.kv.get(`note:${ex.id}`))?.value as string | undefined) ?? '', [ex.id]);
  const [noteDraft, setNoteDraft] = useState('');
  const openNote = () => { setNoteDraft(note ?? ''); setSheet('note'); };
  const [swapName, setSwapName] = useState('');
  const [altOpen, setAltOpen] = useState<string | null>(null);
  /** Make a swap permanent: every week of the plan (or your program), from now on. */
  async function makePermanent(name: string) {
    const where = plan === 'custom' ? 'your program' : 'every week of the plan';
    if (!confirm(`Replace ${ex.name} with ${name} in ${where}? You can change it back in Program.`)) return;
    const newId = await renameEverywhere(plan, ex.id, name);
    const swaps = { ...session.swaps };
    delete swaps[ex.id];
    const est = estimateFor(name);
    if (est && !logged.length) prefill.current = { weight: est, reps: midReps };
    await update({ swaps, sets: session.sets.map((x) => (x.exerciseId === ex.id ? { ...x, exerciseId: newId, name } : x)) });
    setSheet(null);
  }
  const openEdit = (i: number) => setSheet({ edit: i });

  const barbell = equip === 'barbell';
  const loadSaid = settings.loadAs[perfKey];
  const loadNow: LoadAs = loadSaid ?? loadGuess(perfKey, perfName);
  const twoSided = equip === 'plates' && (loadSaid === 'both' || isTwoSided(perfName));
  const oneSide = equip === 'oneside';
  const plateBar = twoSided || oneSide ? 0 : bar;
  const showPlates = barbell || twoSided || oneSide;
  // Barbell lifts can also be done with the pre-weighted bars on the rack.
  const fixed = isFixed(equip) ? (equip as 'fixedStraight' | 'fixedEz') : null;
  const barLift = barbell || !!fixed || loadGuess(perfKey, perfName) === 'barbell';
  const setLoad = (l: LoadAs) => {
    void saveSettings({ loadAs: { ...settings.loadAs, [perfKey]: l } });
    setWeight(snapLoad(weight, equipFromLoad(l), gear, bar));
  };
  const plates = [...gear.plates].sort((a, b) => b - a);
  const showWarmup = !exDone && logged.length === 0 && workout.focus === 'Multi-joint' && weight > 0
    && (session.cursor === 0 || ex.reps[1] <= 8);
  const warm = showWarmup
    ? warmups(weight, ex.reps[1], barbell, bar)
      .map((w) => ({ ...w, weight: snap(w.weight) }))
      .filter((w, i, a) => w.weight < weight && (i === 0 || w.weight > a[i - 1].weight))
    : [];

  const elapsedSec = (now - session.startedAt) / 1000;
  // Reopened older workouts would show a meaningless clock, so hide it past 6 hours.
  const elapsed = elapsedSec < 6 * 3600 ? formatClock(elapsedSec) : 'Reopened';
  const longName = nameOf(ex).length > 22;
  const usual = useMemo(() => usualMinutes(allHistory, session), [allHistory, session.workout, session.id]);
  const totalSets = exercises.reduce((a, e) => a + (skippedEx.includes(e.id) ? Math.min(e.sets, setsFor(e).length) : e.sets), 0);
  const pace = elapsedSec < 6 * 3600 ? paceOf(usual, elapsedSec / 60, session.sets.length, totalSets) : null;

  // ---------- render: timers ----------
  if (session.timer?.kind === 'pause') {
    const t = session.timer;
    return (
      <div className="takeover drop">
        <div className="lab">Rest-pause · stage 1 done</div>
        <div className="what">Rack it.<br />Run in place.</div>
        <div className="center">
          <Ring fraction={remaining / t.total} color="#ff6b85">
            <div className={`clock ${remaining <= 3.5 ? 'pulse' : ''}`}>{Math.max(0, Math.ceil(remaining))}</div>
          </Ring>
        </div>
        <button className="btn white big" onClick={() => { finishing.current = t.endsAt; void endTimer(); }}>
          Back to the bar
        </button>
        <button className="linkbtn" style={{ alignSelf: 'center', marginTop: 8 }} onClick={restartSet}>
          <Icon name="undo" size={14} /> Restart set
        </button>
      </div>
    );
  }

  if (session.drop) {
    return (
      <DropStage
        key={session.drop.stage}
        name={nameOf(ex)}
        drop={session.drop}
        onStage2={(r) => update({ drop: { ...session.drop!, stage: 3, stages: [{ weight: session.drop!.weight, reps: r }] } })}
        onFinish={finishDrop}
        onRestart={restartSet}
        snap={snap}
        next={nextLoad}
        step={step}
      />
    );
  }

  // ---------- rest bar (sits above the Log set button) ----------
  const restT = session.timer ?? null; // the pause timer returned above; older saved timers show as rest too
  let restBar: JSX.Element | null = null;
  restInfo.current = null;
  if (restT) {
    const t = restT;
    const last = session.sets[session.sets.length - 1];
    const key = t.kind === 'rest' ? t.key : undefined;
    /** Change this rest by `d` seconds, and remember it for this lift next time. */
    const adjust = (d: number) => {
      const total = Math.max(15, t.total + d);
      const endsAt = t.endsAt + (total - t.total) * 1000;
      void update({ timer: { ...t, endsAt, total } });
      if (key) void saveSettings({ restByLift: { ...settings.restByLift, [key]: total } });
    };
    const showSame = last && isExercise(last, perfKey) && (weight !== last.weight || reps !== last.reps);
    const own = key ? settings.restByLift[key] : undefined;
    const left = Math.max(0, remaining);
    restInfo.current = { endsAt: t.endsAt, body: `Next: ${perfName} · set ${Math.min(setNum, ex.sets)} of ${ex.sets}${weight ? ` · load ${weight} lb × ${reps}` : ` · ${reps} reps`}` };
    restBar = (
      <div className={`restbar ${left <= 3.5 ? 'ending' : ''}`}>
        <div className="fill" style={{ width: `${(1 - left / t.total) * 100}%` }} />
        <div className="rb-main">
          <div className="rb-clock">
            <span className="eyebrow">Rest</span>
            <b className={left <= 3.5 ? 'pulse' : ''}>{formatClock(left)}</b>
            <span className="faint">ends {endsAtText(t.endsAt)}{t.kind === 'rest' && t.why ? ` · ${t.why}` : ''}</span>
          </div>
          <div className="rb-btns">
            <button aria-label="15 seconds less" onClick={() => adjust(-15)}>−15</button>
            <button aria-label="15 seconds more" onClick={() => adjust(15)}>+15</button>
            <button aria-label="Skip rest" onClick={() => { finishing.current = t.endsAt; void endTimer(); }}><Icon name="skip" size={16} /></button>
          </div>
        </div>
        {(showSame || own != null) && (
          <div className="rb-extra">
            {showSame && <button className="chip accent" onClick={() => { setWeight(last.weight); setReps(last.reps); }}>Same again · {last.weight || 'BW'} × {last.reps}</button>}
            {own != null && t.kind === 'rest' && (
              <span className="faint">Saved for this lift <button className="minibtn" style={{ marginLeft: 6 }} onClick={() => { const r = { ...settings.restByLift }; delete r[key!]; void saveSettings({ restByLift: r }); }}>Default</button></span>
            )}
          </div>
        )}
      </div>
    );
  }

  // ---------- render: main ----------
  return (
    <div className="wk">
      <div className="wk-top">
        <button className="iconbtn" aria-label="Minimize workout" onClick={onMinimize}><Icon name="down" /></button>
        <div className="mid">
          <div className="t">{labelFor(session)}</div>
          <div className="c">{elapsed} · {session.sets.length} set{session.sets.length === 1 ? '' : 's'}{pace && <span className={`pace ${pace.state}`}> · {pace.state === 'on' ? 'on pace' : `${pace.by} min ${pace.state}`}</span>}</div>
        </div>
        <button className="iconbtn" aria-label="All exercises" onClick={() => setSheet('list')}><Icon name="list" /></button>
      </div>
      <div className="segs">
        {exercises.map((e, i) => (
          <i key={e.id} className={isDoneEx(e) ? 'done' : i === session.cursor ? 'cur' : ''} />
        ))}
      </div>

      {allDone ? (
        <div className="wk-body">
          <div className="done-hero">
            <div className="eyebrow">Every set logged</div>
            <div className="big" style={{ marginTop: 10 }}>That's<br /><span>the work.</span></div>
          </div>
        </div>
      ) : (
        <div className="wk-body">
          {deload && <div className="modebar deload"><Icon name="info" size={14} /> Deload week · fewer sets, about 10% lighter, no dropsets</div>}
          {!deload && easy && (
            <div className="modebar easy"><span><Icon name="info" size={14} /> Easy day · low end of the reps, about 10% lighter</span>
              <button className="minibtn" onClick={() => void update({ easy: false })}>Feel fine</button></div>
          )}
          {!session.readiness && session.sets.length === 0 && <ReadyCard onDone={(r) => void update({ setStartedAt: Date.now(), ...(r === 'skip' ? { readiness: 'skip' as const } : { readiness: r, easy: isRoughDay(r) }) })} />}
          <div className="spread">
            <div className="eyebrow">Exercise {session.cursor + 1} of {exercises.length}</div>
            <div className="row" style={{ gap: 6 }}>
              <button className="chip" aria-label="Exercise history" onClick={() => setHistOpen(true)}><Icon name="chart" size={14} /></button>
              <button className="chip" onClick={() => setSheet('guide')}><Icon name="info" size={14} /> How to</button>
              <button className="chip" onClick={() => { const cur = session.swaps[ex.id]; setSwapName(cur && !swapInfo?.options.some((o) => o.name === cur) ? cur : ''); setAltOpen(null); setSheet('swap'); }}>
                <Icon name="swap" size={14} /> Swap
              </button>
            </div>
          </div>
          {late && now - late.at < 15000 && <div className="latebar">Rest ended {formatClock(late.by)} ago. Ready when you are.</div>}
          <h1 className={`exname ${longName ? 'long' : ''}`}>{nameOf(ex)}</h1>
          {session.swaps[ex.id] && <div className="hint" style={{ marginTop: 0 }}>Swapped for {ex.name}</div>}
          {!exDone && backups.filter((n) => n !== nameOf(ex)).length > 0 && (
            <div className="backups">
              <span className="eyebrow">Taken?</span>
              {backups.filter((n) => n !== nameOf(ex)).map((n) => <button key={n} className="chip" onClick={() => swapToday(n)}><Icon name="swap" size={12} /> {n}</button>)}
              {session.swaps[ex.id] && <button className="chip" onClick={() => { const sw = { ...session.swaps }; delete sw[ex.id]; void update({ swaps: sw }); }}>Back to {ex.name}</button>}
            </div>
          )}

          <div className="target">
            <div className="set num">{exDone ? ex.sets : setNum}<small>/{ex.sets}</small></div>
            <div>
              <div className="reps">{fmtRange(ex.reps)} reps</div>
              <div className="dots" style={{ marginTop: 6 }}>
                {Array.from({ length: ex.sets }, (_, i) => (
                  <i key={i} className={i < logged.length ? 'done' : i === logged.length ? 'cur' : ''} />
                ))}
              </div>
              {!exDone && session.setStartedAt && now - session.setStartedAt < 600000 && (
                <div className="setclock">Set clock {formatClock((now - session.setStartedAt) / 1000)}{(() => { const tt = tutTarget(ex.reps, reps); return tt ? <span className="tut"> · aim {tt[0]}–{tt[1]}s</span> : null; })()}</div>
              )}
            </div>
          </div>

          {dropHere && <div className="chip drop" style={{ marginTop: 8 }}><Icon name="flame" size={14} /> Last set: rest-pause dropset</div>}

          {!exDone && advice && advice.dir !== 'hold' && (
            <div className={`advice ${advice.dir}`}>
              <Icon name={advice.dir === 'up' ? 'arrowup' : 'arrowdown'} size={16} />
              <span>{advice.why} → <b>{advice.weight} lb</b> for set {setNum}</span>
            </div>
          )}
          {!exDone && beat && !suggestion?.planned && !dropHere && stallFix?.kind !== 'deload' && (
            <div className="beat">
              <span className="eyebrow">Beat last time</span>
              <span>
                <span className="faint">{new Date(beat.when).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · set {beat.last.set}: {fmtSet(beat.last)}</span>
                <b>→ {fmtSet(beat)}</b>
              </span>
            </div>
          )}
          {plateau && logged.length === 0 && !session.swaps[ex.id] && (
            <PlateauCard p={plateau} onSwap={(name) => {
              const o = swapInfo?.options.find((x) => x.name === name);
              setSwapName(''); setAltOpen(o?.id ?? null); setSheet('swap');
            }} fix={stallFix ? { weight: stallFix.weight, kind: stallFix.kind } : null} onUndo={() => {
              setFixOff(perfKey); resetLift.current = null;
              setWeight(suggestion?.weight ?? weight);
            }} />
          )}
          <div className="hint">
            {logged.length > 0 ? null : suggestion ? (
              suggestion.planned ? <>Round {roundOf(session)} plan: <b>{suggestion.weight} lb</b> for {fmtRange(ex.reps)}, from your best in the last round.</> : suggestion.bumped ? <>Last time <b>{fmtSet(suggestion.basis)}</b> with {suggestion.bumped === 'sets' ? '3+ reps left on 2 sets' : 'reps still left on your last set'}. Too light, so up a step: <b>{suggestion.weight} lb</b></> : <>Last time <b>{fmtSet(suggestion.basis)}</b>{suggestion.basis.rir != null ? ` (${effortLabel(suggestion.basis.rir).toLowerCase()})` : ''} → suggested <b>{suggestion.weight} lb</b> for {fmtRange(ex.reps)}</>
            ) : swapEstimate ? (
              <>No history on this one yet. From your {ex.name}, try about <b>{swapEstimate} lb</b> for {fmtRange(ex.reps)}, then let the next-set advice adjust it.</>
            ) : (
              <>First time on this one. Pick a weight you can take close to failure in {fmtRange(ex.reps)} reps. Use 0 for bodyweight.</>
            )}
            {ex.note && <div style={{ marginTop: logged.length ? 0 : 6 }}>{ex.note}</div>}
          </div>

          {note ? (
            <button className="notecard" onClick={openNote}>
              <span className="eyebrow">Your note</span>
              <span>{note}</span>
            </button>
          ) : (
            <button className="linkbtn" onClick={openNote}><Icon name="plus" size={13} /> Add a note for next time</button>
          )}

          {exDone ? (
            <div className="card spread" style={{ marginTop: 20 }}>
              <span>{exSkipped ? 'Skipped today.' : 'All sets done here. Pick another exercise from the list.'}</span>
              {exSkipped && <button className="chip" onClick={() => void unskip(ex.id)}>Undo</button>}
            </div>
          ) : (
            <div className="steppers">
              <Stepper label="Weight · lb" value={weight} onChange={setWeight} step={step} next={nextLoad} decimal />
              <Stepper label="Reps" value={reps} onChange={setReps} step={1} />
            </div>
          )}
          {!exDone && !dropHere && <EffortPicker value={rir} onChange={setRir} />}

          {!exDone && barLift && (
            <div className="seg mini barpick" role="group" aria-label="Which bar">
              {([['barbell', 'Plates'], ['fixedStraight', 'Fixed bar'], ['fixedEz', 'Fixed EZ']] as const).map(([l, t]) => (
                <button key={l} className={(l === 'barbell' ? barbell : equip === l) ? 'on' : ''} onClick={() => setLoad(l)}>{t}</button>
              ))}
            </div>
          )}
          {!exDone && fixed && weight > 0 && (
            <div className="platebar fixedbar">
              <span className="plate fixed">{weight}</span>
              <span>Grab the <b>{weight} lb {FIXED_NAME[fixed]}</b></span>
              {weight >= FIXED_BARS[FIXED_BARS.length - 1] && <span className="faint">· heaviest on the rack. Switch to Plates to go up</span>}
            </div>
          )}
          {!exDone && showPlates && weight > 0 && <Plates weight={weight} bar={plateBar} plates={plates} oneSide={oneSide} />}

          {!exDone && (
            <div className="spread wkmini">
              <button className="minibtn" onClick={() => setSheet('load')}><Icon name="info" size={13} /> {LOAD_LABEL[loadNow].split(',')[0]}</button>
              <button className="minibtn" onClick={() => { if (confirm(`Skip ${nameOf(ex)} today?`)) void skipExercise(); }}><Icon name="skip" size={13} /> Skip exercise</button>
            </div>
          )}

          {showWarmup && (
            <details className="card warmup">
              <summary className="spread">
                <span><b>Warm-up</b> <span className="muted" style={{ fontSize: 13.5 }}>· {warm.length} sets before your first working set</span></span>
                <Icon name="down" size={18} />
              </summary>
              <div style={{ marginTop: 10 }}>
                {warm.map((w, i) => (
                  <div className="wurow" key={i}>
                    <span>{w.weight} lb × {w.reps}</span>
                    {showPlates && <span className="muted" style={{ fontSize: 13 }}>{plateText(oneSide ? w.weight * 2 : w.weight, plateBar, plates)}</span>}
                  </div>
                ))}
                <div className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>Not logged. Short rests between warm-up sets.</div>
              </div>
            </details>
          )}

          {logged.length > 0 && (
            <div className="logged">
              {logged.map((s) => {
                const i = session.sets.indexOf(s);
                const prev = beatTarget(history, slug(s.name), s.set, ex.reps, id)?.last;
                const won = prev && beats(s, prev);
                return (
                  <button key={i} onClick={() => openEdit(i)}>
                    <span className="s">Set {s.set}</span>
                    <span className="v">
                      {fmtSet(s)}{s.stages?.length ? ` → ${s.stages.map((x) => x.reps).join(' → ')}` : ''}
                      {s.rir != null && !s.stages?.length && <span className="faint" style={{ fontWeight: 400 }}> · {effortLabel(s.rir)}</span>}
                      {s.dur != null && (rushed(ex.reps, s.reps, s.dur)
                        ? <span style={{ fontWeight: 400, color: 'var(--gold)' }}> · {fmtDur(s.dur)} · rushed</span>
                        : <span className="faint" style={{ fontWeight: 400 }}> · {fmtDur(s.dur)}</span>)}
                    </span>
                    {won ? <span className="won" title="Beat last time"><Icon name="arrowup" size={14} /> Beat</span> : <Icon name="check" size={18} />}
                  </button>
                );
              })}
              {session.sets[session.sets.length - 1]?.exerciseId === ex.id && (
                <button className="linkbtn" onClick={restartSet} style={{ background: 'none', border: 0, width: 'auto', padding: '10px 2px' }}>
                  <Icon name="undo" size={14} /> Restart set {logged[logged.length - 1].set}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="wk-foot">
        {pr && (
          <div className="prflash" key={pr.at} aria-live="polite">
            <i className="r1" /><i className="r2" />
            <span className="prbadge"><Icon name="trophy" size={14} /> {pr.text}</span>
          </div>
        )}
        {restFlash > 0 && !restBar && <div className="restdone" key={restFlash}><span>Go</span></div>}
        {restBar}
        {allDone ? (
          <button className="btn big" onClick={finishWorkout}>Finish workout</button>
        ) : exDone ? (
          <button className="btn big ghost" onClick={() => setSheet('list')}>Choose exercise</button>
        ) : (
          <button className={`btn big logbtn ${dropHere ? 'drop' : ''}`} onClick={logSet}>
            <span>{dropHere ? 'Log · start dropset' : 'Log set'}</span>
            {!dropHere && beat && weight > 0 && stallFix?.kind !== 'deload' && (
              beats({ weight, reps }, beat.last)
                ? <small className="lb-win"><Icon name="check" size={12} /> beats {fmtSet(beat.last)}</small>
                : <small>to beat: {fmtSet(beat)}</small>
            )}
          </button>
        )}
      </div>

      {/* exercise list */}
      <Sheet open={sheet === 'list'} onClose={() => setSheet(null)} title={workout.title}>
        {exercises.map((e, i) => {
          const n = setsFor(e).length;
          const sk = skippedEx.includes(e.id);
          return (
            <button key={e.id} className={`listbtn ${i === session.cursor ? 'cur' : ''} ${n >= e.sets || sk ? 'complete' : ''}`}
              onClick={() => { void update({ cursor: i, setStartedAt: Date.now(), ...(sk ? { skippedEx: skippedEx.filter((x) => x !== e.id) } : {}) }); setSheet(null); }}>
              <span className="ix">{sk ? <Icon name="skip" size={18} /> : n >= e.sets ? <Icon name="check" size={20} /> : i + 1}</span>
              <span className="nm">{nameOf(e)}</span>
              <span className="ct">{sk ? 'Skipped · tap to do it' : `${n}/${e.sets} · ${fmtRange(e.reps)}`}</span>
            </button>
          );
        })}
        <div className="stack" style={{ marginTop: 18 }}>
          <button className="btn sm ghost" onClick={async () => {
            if (!confirm('Restart this workout from the first set? Everything logged so far will be cleared.')) return;
            await update({ sets: [], cursor: 0, timer: null, drop: null, swaps: {}, startedAt: Date.now() });
            setSheet(null);
          }}>
            Restart workout
          </button>
          <button className="btn sm ghost" onClick={() => { if (confirm('Finish now? Unlogged sets will be left blank.')) void finishWorkout(); }}>
            Finish workout now
          </button>
          <button className="btn sm danger" onClick={async () => {
            if (confirm('Discard this workout? Its logged sets will be deleted.')) { await db.sessions.delete(id); onMinimize(); }
          }}>
            Discard workout
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet === 'load'} onClose={() => setSheet(null)} title={`How is ${nameOf(ex)} loaded?`}>
        <p className="muted" style={{ fontSize: 13.5, marginTop: -6 }}>Sets the weight steps and the plate math for this lift. Saved for next time.</p>
        <div className="stack" style={{ gap: 8 }}>
          {(Object.keys(LOAD_LABEL) as LoadAs[]).map((l) => (
            <button key={l} className={`listbtn ${loadNow === l ? 'cur' : ''}`} onClick={() => { setLoad(l); setSheet(null); }}>
              <span className="ix">{loadNow === l ? <Icon name="check" size={18} /> : ''}</span>
              <span className="nm">{LOAD_LABEL[l]}</span>
            </button>
          ))}
        </div>
        {loadSaid && <button className="btn sm ghost" style={{ marginTop: 14 }} onClick={() => {
          const m = { ...settings.loadAs }; delete m[perfKey];
          void saveSettings({ loadAs: m }); setSheet(null);
        }}>Go back to the app's guess ({LOAD_LABEL[loadGuess(perfKey, perfName)]})</button>}
      </Sheet>

      <Sheet open={sheet === 'note'} onClose={() => setSheet(null)} title={`Note · ${ex.name}`}>
        <p className="muted" style={{ fontSize: 13.5, marginTop: -6 }}>Shows up every time you do this exercise. Seat height, grip, which rack, what hurt…</p>
        <textarea className="textin" rows={4} style={{ borderRadius: 18, resize: 'none' }} value={noteDraft}
          placeholder="e.g. Seat on notch 4. Left shoulder tight, warm up more." onChange={(e) => setNoteDraft(e.target.value)} />
        <div className="stack" style={{ marginTop: 12 }}>
          <button className="btn sm" onClick={async () => {
            if (noteDraft.trim()) await db.kv.put({ key: `note:${ex.id}`, value: noteDraft.trim() });
            else await db.kv.delete(`note:${ex.id}`);
            setSheet(null);
          }}>Save note</button>
          {note && <button className="btn sm danger" onClick={async () => { await db.kv.delete(`note:${ex.id}`); setSheet(null); }}>Delete note</button>}
        </div>
      </Sheet>

      <ExerciseHistory open={histOpen} onClose={() => setHistOpen(false)} name={perfName} exKey={perfKey} exerciseId={ex.id} sessions={allHistory} />
      <GuideSheet exId={sheet === 'guide' ? ex.id : null} name={ex.name} onClose={() => setSheet(null)} />

      {/* swap */}
      <Sheet open={sheet === 'swap'} onClose={() => setSheet(null)} title={`Swap · ${ex.name}`}>
        <p className="muted" style={{ fontSize: 13.5, marginTop: -6 }}>
          Station taken? Pick a substitute that hits the same muscles. Weights carry over from your history, or are estimated from your {ex.name}.
        </p>
        {swapInfo && swapInfo.options.length > 0 && (
          <div className="altlist">
            {[...swapInfo.options].sort((a, b) => Number(settings.favSwaps.includes(b.name)) - Number(settings.favSwaps.includes(a.name))).map((o) => {
              const own = suggestWeight(history, o.id, ex.reps, id);
              const ownW = own ? snapLoad(own.weight, equipFor(o.name), gear, bar) : null;
              const est = ownW ?? estimateFor(o.name);
              const isCur = session.swaps[ex.id] === o.name;
              const open = altOpen === o.id;
              return (
                <div key={o.id} className={`alt ${isCur ? 'cur' : ''} ${open ? 'open' : ''}`}>
                  <button className="althead" onClick={() => setAltOpen(open ? null : o.id)}>
                    <span className="nm">{settings.favSwaps.includes(o.name) && <span className="favstar" aria-label="Favorite">★ </span>}{o.name}{isBackup(o.name) && <span className="chip accent" style={{ marginLeft: 6, padding: '2px 7px', fontSize: 9.5 }}>Backup</span>}<span className="faint">{o.muscles}</span></span>
                    <span className="w num">{est ? `${ownW ? '' : '≈'}${est} lb` : o.ratio == null ? 'BW' : ''}</span>
                  </button>
                  {open && (
                    <div className="altbody">
                      {o.cues.length > 0 && <ol className="guide-cues">{o.cues.map((c) => <li key={c}>{c}</li>)}</ol>}
                      <div className="faint" style={{ fontSize: 12.5, margin: '8px 0 10px' }}>
                        {ownW ? `From your own ${o.name} history.` : est ? `Estimate from your ${ex.name}. Adjust after the first set.` : 'Bodyweight or no estimate. Pick a weight you can take close to failure.'}
                      </div>
                      <div className="row" style={{ gap: 8 }}>
                        <button className="btn sm" onClick={() => { swapToday(o.name); setSheet(null); }}>{isCur ? 'Using today' : 'Use today'}</button>
                        <button className="btn sm ghost" onClick={() => void makePermanent(o.name)}>From now on</button>
                      </div>
                      <button className="linkbtn" style={{ marginTop: 10, marginRight: 14 }} onClick={() => void saveSettings({ favSwaps: settings.favSwaps.includes(o.name) ? settings.favSwaps.filter((n) => n !== o.name) : [...settings.favSwaps, o.name] })}>
                        {settings.favSwaps.includes(o.name) ? '★ Favorite · remove' : '☆ Favorite'}
                      </button>
                      <button className="linkbtn" style={{ marginTop: 10 }} onClick={() => void toggleBackup(o.name)}>
                        <Icon name={isBackup(o.name) ? 'check' : 'plus'} size={13} /> {isBackup(o.name) ? 'Backup for ' + ex.name + ' · remove' : 'Save as a backup for ' + ex.name}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="eyebrow" style={{ margin: '18px 0 8px' }}>Something else</div>
        <input className="textin" placeholder="e.g. Machine Chest Press" value={swapName} onChange={(e) => setSwapName(e.target.value)} />
        <div className="stack" style={{ marginTop: 12 }}>
          <button className="btn sm" disabled={!swapName.trim()} onClick={() => {
            const swaps = { ...session.swaps };
            if (swapName.trim()) swaps[ex.id] = swapName.trim(); else delete swaps[ex.id];
            void update({ swaps });
            setSheet(null);
          }}>Use today</button>
          {swapName.trim() && slugOk(swapName) && (
            <button className="btn sm ghost" onClick={() => void makePermanent(swapName.trim())}>Use it from now on</button>
          )}
          {swapName.trim() && slugOk(swapName) && !isBackup(swapName.trim()) && (
            <button className="btn sm ghost" onClick={() => { void toggleBackup(swapName.trim()); setSwapName(''); }}>Save as a backup for {ex.name}</button>
          )}
          {backups.length > 0 && (
            <div className="faint" style={{ fontSize: 12.5 }}>Backups: {backups.join(', ')}. They show as one-tap swaps under the exercise name.</div>
          )}
          {session.swaps[ex.id] && (
            <button className="btn sm ghost" onClick={() => {
              const swaps = { ...session.swaps };
              delete swaps[ex.id];
              void update({ swaps });
              setSheet(null);
            }}>Back to {ex.name}</button>
          )}
        </div>
      </Sheet>

      {/* edit set */}
      <Sheet open={typeof sheet === 'object' && sheet !== null} onClose={() => setSheet(null)} title="Edit set">
        {typeof sheet === 'object' && sheet !== null && (
          <>
            <SetEditor
              key={sheet.edit}
              set={session.sets[sheet.edit]}
              onSave={(edited) => {
                void update({ sets: session.sets.map((x, i) => (i === sheet.edit ? edited : x)) });
                setSheet(null);
              }}
              onDelete={() => {
                const removed = session.sets[sheet.edit];
                void update({ sets: removeSet(session.sets, sheet.edit), cursor: exercises.findIndex((e) => e.id === removed.exerciseId) });
                setSheet(null);
              }}
            />
          </>
        )}
      </Sheet>
    </div>
  );
}

function DropStage({ name, drop, onStage2, onFinish, onRestart, snap, next, step }: {
  name: string;
  snap: (w: number) => number;
  next: (v: number, dir: 1 | -1) => number;
  step: number;
  drop: NonNullable<Session['drop']>;
  onStage2: (reps: number) => void;
  onFinish: (stages: Stage[]) => void;
  onRestart: () => void;
}) {
  const stage3 = drop.stage === 3;
  // Drop 20-30%, snapped to a load you can set up (and always actually lighter).
  const dropTo = (pct: number) => Math.min(snap(drop.weight * (1 - pct)), Math.max(0, drop.weight - step));
  const [w, setW] = useState(stage3 ? dropTo(0.25) : drop.weight);
  const [r, setR] = useState(Math.max(1, Math.round(drop.reps / 2)));
  return (
    <div className="takeover dropin">
      <div className="spread">
        <div className="lab" style={{ color: 'var(--drop)', opacity: 1 }}>Dropset · stage {drop.stage} of 3</div>
        <button className="chip" onClick={() => onFinish(drop.stages)}>Skip rest</button>
      </div>
      <div className="what" style={{ fontSize: 24 }}>{name}</div>
      <div className="hint" style={{ color: '#d9b8c0' }}>
        {stage3 && drop.weight === 0 ? (
          <>Bodyweight move. Make it easier (partials, assistance, or bent knees) and go to failure.</>
        ) : stage3 ? (
          <>Drop the weight 20–30%. <b>{dropTo(0.3)}–{dropTo(0.2)} lb</b> from {drop.weight}. Go to failure.</>
        ) : (
          <>Same weight, <b>{drop.weight > 0 ? `${drop.weight} lb` : 'bodyweight'}</b>. Rep out to failure again.</>
        )}
      </div>
      <div style={{ flex: 1 }} />
      <div className="steppers">
        {stage3 ? <Stepper label="Weight · lb" value={w} onChange={setW} step={step} next={next} decimal /> : (
          <div className="stepper" style={{ display: 'grid', placeItems: 'center' }}>
            <div className="lbl">Stage 1</div>
            <div className="display" style={{ fontSize: 24, fontWeight: 300, marginTop: 10 }}>{drop.weight || 'BW'} × {drop.reps}</div>
          </div>
        )}
        <Stepper label="Reps" value={r} onChange={setR} step={1} />
      </div>
      <button className="btn big drop" style={{ marginTop: 14 }}
        onClick={() => (stage3 ? onFinish([...drop.stages, { weight: w, reps: r }]) : onStage2(r))}>
        {stage3 ? 'Finish dropset' : 'Log · drop weight'}
      </button>
      <button className="linkbtn" style={{ alignSelf: 'center', marginTop: 6 }} onClick={onRestart}>
        <Icon name="undo" size={14} /> Restart set from stage 1
      </button>
      <details className="hint" style={{ marginTop: 6, color: '#b99aa2' }}>
        <summary>How it works</summary>
        {DROPSET_HOW}
      </details>
    </div>
  );
}

const plateText = (w: number, bar: number, plates: number[]) => {
  const m = plateMath(w, bar, plates);
  return m.perSide.length ? `${m.perSide.join(' + ')} / side` : bar ? 'empty bar' : 'no plates';
};

function Plates({ weight, bar, plates, oneSide }: { weight: number; bar: number; plates: number[]; oneSide?: boolean }) {
  const m = plateMath(oneSide ? weight * 2 : weight, bar, plates);
  return (
    <div className="platebar">
      {m.perSide.length ? <PlateRow perSide={m.perSide} oneSide={oneSide} /> : <span>{bar ? `Empty ${bar} lb bar` : 'No plates'}</span>}
      {!m.exact && <span style={{ color: 'var(--gold)' }}>closest {oneSide ? m.loaded / 2 : m.loaded} lb</span>}
    </div>
  );
}

/** Before the first set: a one-line prompt that opens to sleep, soreness and energy. Picks all three and it's done. */
function ReadyCard({ onDone }: { onDone: (r: Readiness | 'skip') => void }) {
  const [open, setOpen] = useState(false);
  const [r, setR] = useState<Partial<Readiness>>({});
  const pick = (k: keyof Readiness, v: Level) => {
    const n = { ...r, [k]: v };
    setR(n);
    if (READY_ROWS.every((row) => n[row.key])) onDone(n as Readiness);
  };
  if (!open) {
    return (
      <div className="readyline">
        <button className="readyopen" onClick={() => setOpen(true)}><Icon name="info" size={14} /> How are you today?</button>
        <button className="minibtn" onClick={() => onDone('skip')}>Skip</button>
      </div>
    );
  }
  return (
    <div className="card readycard">
      <div className="spread"><span className="eyebrow">How are you today?</span><button className="minibtn" onClick={() => onDone('skip')}>Skip</button></div>
      {READY_ROWS.map((row) => (
        <div key={row.key} className="readyrow">
          <span>{row.label}</span>
          <div className="seg">
            {row.opts.map((o, i) => <button key={o} className={r[row.key] === i + 1 ? 'on' : ''} onClick={() => pick(row.key, (i + 1) as Level)}>{o}</button>)}
          </div>
        </div>
      ))}
      <div className="faint" style={{ fontSize: 11.5 }}>A rough day makes today lighter. Pick all three.</div>
    </div>
  );
}
