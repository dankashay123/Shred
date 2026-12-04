import { restTitle } from '../lib/rest-trend';
import { useEffect, useRef, useState } from 'react';
import { AB_EXERCISES, AB_TOTAL, AB_WORKOUTS, circuitTime, exOf, type AbExercise } from '../data/abs';
import { abStats, deleteAb, lastAbSets, saveAb, type AbSession, type AbSet } from '../lib/abs';
import { cue, keepAwake } from '../lib/feedback';
import { formatClock } from '../lib/logic';
import { Icon } from '../components/Icon';
import { Ring } from '../components/Ring';
import { Stepper } from '../components/Stepper';
import { Sheet } from '../components/Sheet';

const SETS = AB_WORKOUTS[1].sets;
const REST = AB_WORKOUTS[1].rest;
const ROUNDS = AB_WORKOUTS[2].rounds;
const ROUND_REST = AB_WORKOUTS[2].roundRest;

type Timer = { kind: 'rest' | 'hold' | 'work' | 'roundrest'; endsAt: number; total: number; paused?: number };

const setText = (x: AbSet) => x.reps != null ? `${x.weight ? `${x.weight} lb × ` : ''}${x.reps}` : `${x.seconds ?? 0} s`;
const repText = (e: AbExercise) => (e.reps ? `${e.reps[0]}–${e.reps[1]}${e.perSide ? ' each side' : ''}` : `${e.hold} s hold`);

/** Beeps for the last 3 seconds and at zero. */
function useCountdown(timer: Timer | null, onEnd: () => void) {
  const [now, setNow] = useState(Date.now());
  const beeped = useRef(-1);
  const ended = useRef<number | null>(null);
  useEffect(() => {
    if (!timer || timer.paused != null) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [timer]);
  const left = timer ? (timer.paused != null ? timer.paused : (timer.endsAt - now) / 1000) : 0;
  useEffect(() => {
    if (!timer || timer.paused != null) return;
    const s = Math.ceil(left);
    if (s <= 3 && s > 0 && beeped.current !== s) { beeped.current = s; cue.tick(); }
    if (left <= 0 && ended.current !== timer.endsAt) { ended.current = timer.endsAt; beeped.current = -1; cue.go(); onEnd(); }
  });
  return Math.max(0, left);
}

export function AbWorkout({ session, all, number, onClose }: { session: AbSession; all: AbSession[]; number: number; onClose: () => void }) {
  const [s, setS] = useState(session);
  const [timer, setTimer] = useState<Timer | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [howTo, setHowTo] = useState<AbExercise | null>(null);
  const [phase, setPhase] = useState<'go' | 'feel' | 'done'>(session.finishedAt ? 'done' : 'go');
  const save = (n: AbSession) => { setS(n); void saveAb(n); };

  useEffect(() => { void keepAwake(true); return () => { void keepAwake(false); }; }, []);

  const finish = (patch: Partial<AbSession> = {}) => { save({ ...s, ...patch, finishedAt: Date.now() }); setTimer(null); setPhase('done'); };
  const quit = async () => {
    if (s.sets.length === 0) { await deleteAb(s.id); onClose(); return; }
    if (confirm('End here? The sets you did count. Cancel keeps going.')) finish();
  };

  const head = (sub: string) => (
    <div className="wk-top">
      <button className="iconbtn" aria-label="Close" onClick={onClose}><Icon name="down" /></button>
      <div className="mid">
        <div className="t abs-t">Abs extra credit · {number}/{AB_TOTAL}</div>
        <div className="c">{sub}</div>
      </div>
      <button className="iconbtn" aria-label="End session" onClick={quit}><Icon name="x" /></button>
    </div>
  );

  if (phase === 'done') return <AbSummary s={s} all={all} onClose={onClose} />;
  return s.kind === 1
    ? <Straight s={s} all={all} save={save} timer={timer} setTimer={setTimer} cursor={cursor} setCursor={setCursor} head={head} finish={finish} howTo={howTo} setHowTo={setHowTo} />
    : <Circuit s={s} save={save} timer={timer} setTimer={setTimer} head={head} phase={phase} setPhase={setPhase} finish={finish} setHowTo={setHowTo} howTo={howTo} />;
}

interface Common {
  s: AbSession;
  save: (n: AbSession) => void;
  timer: Timer | null;
  setTimer: (t: Timer | null) => void;
  head: (sub: string) => JSX.Element;
  finish: (patch?: Partial<AbSession>) => void;
  howTo: AbExercise | null;
  setHowTo: (e: AbExercise | null) => void;
}

function HowTo({ ex, onClose }: { ex: AbExercise | null; onClose: () => void }) {
  return (
    <Sheet open={!!ex} onClose={onClose} title={ex?.name}>
      {ex && <><div className="muted" style={{ fontSize: 13, marginTop: -6 }}>{ex.muscles} · {repText(ex)}</div><ol className="guide-cues">{ex.cues.map((c) => <li key={c}>{c}</li>)}</ol></>}
    </Sheet>
  );
}

// ---------- Workout 1: straight sets ----------

function Straight({ s, all, save, timer, setTimer, cursor, setCursor, head, finish, howTo, setHowTo }: Common & { all: AbSession[]; cursor: number | null; setCursor: (n: number | null) => void }) {
  const done = (id: string) => s.sets.filter((x) => x.ex === id).length;
  const auto = AB_EXERCISES.findIndex((e) => done(e.id) < SETS);
  const idx = cursor != null && done(AB_EXERCISES[cursor].id) < SETS ? cursor : auto;
  const ex = AB_EXERCISES[Math.max(0, idx)];
  const logged = s.sets.filter((x) => x.ex === ex.id);
  const setNum = logged.length + 1;
  const last = lastAbSets(all, ex.id, s.startedAt);
  const lastSame = last.find((x) => x.set === setNum) ?? last[last.length - 1];
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(12);
  const [list, setList] = useState(false);

  useEffect(() => {
    const prev = logged[logged.length - 1] ?? lastSame;
    setWeight(prev?.weight ?? 0);
    setReps(prev?.reps ?? ex.reps?.[1] ?? 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex.id, setNum]);

  const log = (extra: Partial<AbSet>) => {
    const n: AbSession = { ...s, sets: [...s.sets, { ex: ex.id, set: setNum, at: Date.now(), ...extra }] };
    save(n);
    setCursor(null);
    const remaining = AB_EXERCISES.some((e) => n.sets.filter((x) => x.ex === e.id).length < SETS);
    if (remaining) setTimer({ kind: 'rest', endsAt: Date.now() + REST * 1000, total: REST });
    else setTimer(null);
  };

  const left = useCountdown(timer, () => {
    if (timer?.kind === 'hold') log({ seconds: timer.total });
    else setTimer(null);
  });

  const allDone = idx < 0;
  const elapsed = formatClock((Date.now() - s.startedAt) / 1000);
  const restLeft = timer?.kind === 'rest' ? Math.ceil(left) : null;
  useEffect(() => { restTitle(restLeft); }, [restLeft]);
  useEffect(() => () => restTitle(null), []);

  if (timer?.kind === 'hold') {
    return (
      <div className="takeover abs">
        <div className="lab">{ex.name} · set {setNum}</div>
        <div className="what">Hold it.<br />Don’t sag.</div>
        <div className="center">
          <Ring fraction={left / timer.total} color="#9fd8ff"><div className={`clock ${left <= 3.5 ? 'pulse' : ''}`}>{Math.ceil(left)}</div></Ring>
        </div>
        <button className="btn white big" onClick={() => { const held = Math.round(timer.total - left); setTimer(null); log({ seconds: held }); }}>Dropped early · log {Math.round(timer.total - left)} s</button>
      </div>
    );
  }

  return (
    <div className="wk abs">
      {head(`${elapsed} · ${AB_WORKOUTS[1].title}`)}
      <div className="segs">{AB_EXERCISES.map((e, i) => <i key={e.id} className={done(e.id) >= SETS ? 'done' : i === idx ? 'cur' : ''} />)}</div>
      {allDone ? (
        <div className="wk-body"><div className="done-hero"><div className="eyebrow">Every set logged</div><div className="big" style={{ marginTop: 10 }}>Core:<br /><span>destroyed.</span></div></div></div>
      ) : (
        <div className="wk-body">
          <div className="spread">
            <div className="eyebrow">Exercise {idx + 1} of {AB_EXERCISES.length}</div>
            <button className="chip" onClick={() => setHowTo(ex)}><Icon name="info" size={14} /> How to</button>
          </div>
          <h1 className="exname">{ex.name}</h1>
          <div className="target">
            <div className="set num">{setNum}<small>/{SETS}</small></div>
            <div>
              <div className="reps abs-c">{repText(ex)}</div>
              <div className="dots" style={{ marginTop: 6 }}>{Array.from({ length: SETS }, (_, i) => <i key={i} className={i < logged.length ? 'done' : i === logged.length ? 'cur' : ''} />)}</div>
            </div>
          </div>
          {lastSame && (
            <div className="beat">
              <span className="eyebrow">Beat last time</span>
              <span><span className="faint">Set {lastSame.set}: {setText(lastSame)}</span><b>→ {lastSame.reps != null ? `${lastSame.weight ? `${lastSame.weight} lb × ` : ''}${lastSame.reps + 1}` : `${(lastSame.seconds ?? 0) + 5} s`}</b></span>
            </div>
          )}
          {ex.reps ? (
            <div className="steppers">
              {ex.weighted && <Stepper label="Weight · lb" value={weight} onChange={setWeight} step={5} decimal />}
              <Stepper label={ex.perSide ? 'Reps · each side' : 'Reps'} value={reps} onChange={setReps} step={1} />
            </div>
          ) : (
            <p className="hint">Press start and hold for {ex.hold} s. It logs on its own when the time is up.</p>
          )}
          {ex.weighted && <p className="hint" style={{ marginTop: 8 }}>{ex.id === 'seated-twist' ? 'Weight is optional. Leave 0 for bodyweight.' : 'A dumbbell or plate on your chest. 0 = bodyweight.'}</p>}
          {logged.length > 0 && (
            <div className="logged">
              {logged.map((x, i) => (
                <button key={i} onClick={() => { if (confirm(`Delete set ${x.set}?`)) save({ ...s, sets: s.sets.filter((y) => y !== x).map((y) => (y.ex === x.ex && y.set > x.set ? { ...y, set: y.set - 1 } : y)) }); }}>
                  <span className="s">Set {x.set}</span><span className="v">{setText(x)}</span><Icon name="check" size={18} />
                </button>
              ))}
            </div>
          )}
          <button className="linkbtn" style={{ marginTop: 14 }} onClick={() => setList(true)}><Icon name="list" size={14} /> All exercises</button>
        </div>
      )}
      <div className="wk-foot">
        {timer?.kind === 'rest' && (
          <div className={`restbar abs ${left <= 3.5 ? 'ending' : ''}`}>
            <div className="fill" style={{ width: `${(1 - left / timer.total) * 100}%` }} />
            <div className="rb-main">
              <div className="rb-clock">
                <b className={left <= 3.5 ? 'pulse' : ''}>{formatClock(left)}</b>
                <span className="faint">of {formatClock(timer.total)} · shake it out</span>
              </div>
              <div className="rb-btns">
                <button aria-label="15 seconds more" onClick={() => setTimer({ ...timer, endsAt: timer.endsAt + 15000, total: timer.total + 15 })}>+15</button>
                <button aria-label="Skip rest" onClick={() => setTimer(null)}><Icon name="skip" size={16} /></button>
              </div>
            </div>
          </div>
        )}
        {allDone ? <button className="btn big abs-btn" onClick={() => finish()}>Finish · claim extra credit</button>
          : ex.reps ? <button className="btn big abs-btn" onClick={() => log({ reps, ...(ex.weighted && weight > 0 ? { weight } : {}) })}>Log set</button>
          : <button className="btn big abs-btn" onClick={() => setTimer({ kind: 'hold', endsAt: Date.now() + ex.hold! * 1000, total: ex.hold! })}><Icon name="play" size={18} /> Start {ex.hold} s hold</button>}
      </div>
      <Sheet open={list} onClose={() => setList(false)} title={AB_WORKOUTS[1].title}>
        {AB_EXERCISES.map((e, i) => (
          <button key={e.id} className={`listbtn ${i === idx ? 'cur' : ''} ${done(e.id) >= SETS ? 'complete' : ''}`} onClick={() => { setCursor(i); setList(false); }}>
            <span className="ix">{done(e.id) >= SETS ? <Icon name="check" size={20} /> : i + 1}</span>
            <span className="nm">{e.name}</span>
            <span className="ct">{done(e.id)}/{SETS} · {repText(e)}</span>
          </button>
        ))}
      </Sheet>
      <HowTo ex={howTo} onClose={() => setHowTo(null)} />
    </div>
  );
}

// ---------- Workout 2: the circuit ----------

function Circuit({ s, save, timer, setTimer, head, phase, setPhase, finish, howTo, setHowTo }: Common & { phase: 'go' | 'feel' | 'done'; setPhase: (p: 'go' | 'feel' | 'done') => void }) {
  const base = s.work ?? AB_WORKOUTS[2].work;
  const round = (s.rounds ?? 0) + 1;
  const [step, setStep] = useState(0); // exercise index within the round
  const ex = AB_EXERCISES[step];
  const secs = (e: AbExercise) => circuitTime(base, e.id);
  const roundTime = AB_EXERCISES.reduce((a, e) => a + secs(e), 0);

  const startWork = (i: number) => { setStep(i); setTimer({ kind: 'work', endsAt: Date.now() + secs(AB_EXERCISES[i]) * 1000, total: secs(AB_EXERCISES[i]) }); };

  const left = useCountdown(timer, () => {
    if (!timer) return;
    if (timer.kind === 'roundrest') { startWork(0); return; }
    if (timer.kind !== 'work') return;
    const n: AbSession = { ...s, sets: [...s.sets, { ex: ex.id, set: round, seconds: timer.total, at: Date.now() }] };
    if (step < AB_EXERCISES.length - 1) { save(n); startWork(step + 1); return; }
    const r = round;
    save({ ...n, rounds: r });
    if (r < ROUNDS) { setStep(0); setTimer({ kind: 'roundrest', endsAt: Date.now() + ROUND_REST * 1000, total: ROUND_REST }); }
    else { setTimer(null); setPhase('feel'); }
  });

  const pause = () => timer && setTimer(timer.paused != null ? { ...timer, endsAt: Date.now() + timer.paused * 1000, paused: undefined } : { ...timer, paused: left });

  if (phase === 'feel') {
    return (
      <div className="wk abs">
        {head(`${ROUNDS} rounds done`)}
        <div className="wk-body">
          <div className="done-hero"><div className="eyebrow">Circuit complete</div><div className="big" style={{ marginTop: 10 }}>How did<br /><span>that feel?</span></div></div>
          <p className="prose" style={{ marginTop: 18 }}>The program says: once three rounds feel easy, add 5 seconds to every exercise. Be honest. Nobody's watching.</p>
        </div>
        <div className="wk-foot stack">
          <button className="btn big abs-btn" onClick={() => finish({ easy: true })}>Easy · add 5 s next time</button>
          <button className="btn big ghost" onClick={() => finish({ easy: false })}>Tough · keep {base} s</button>
        </div>
      </div>
    );
  }

  if (timer?.kind === 'roundrest') {
    return (
      <div className="takeover abs">
        <div className="lab">Round {round - 1} of {ROUNDS} done</div>
        <div className="what">Rest 2 min.<br />You earned it.</div>
        <div className="center"><Ring fraction={left / timer.total} color="#9fd8ff"><div className={`clock ${left <= 3.5 ? 'pulse' : ''}`}>{formatClock(left)}</div></Ring></div>
        <div className="actions">
          <button className="tbtn" onClick={pause}><Icon name={timer.paused != null ? 'play' : 'minus'} size={18} /> {timer.paused != null ? 'Resume' : 'Pause'}</button>
          <button className="tbtn" onClick={() => startWork(0)}><Icon name="skip" size={18} /> Start round {round}</button>
        </div>
        <div className="next">Up next: <b>{AB_EXERCISES[0].name}</b> · {secs(AB_EXERCISES[0])} s</div>
      </div>
    );
  }

  if (timer?.kind === 'work') {
    const nx = AB_EXERCISES[step + 1];
    return (
      <div className="takeover abs work">
        <div className="lab">Round {round}/{ROUNDS} · {step + 1} of {AB_EXERCISES.length}</div>
        <button className="what" style={{ textAlign: 'left' }} onClick={() => setHowTo(ex)}>{ex.name}</button>
        <div style={{ marginTop: 8, fontSize: 14, opacity: 0.85 }}>{ex.cues[0]}</div>
        <div className="center"><Ring fraction={left / timer.total} color="#9fd8ff"><div><div className={`clock ${left <= 3.5 ? 'pulse' : ''}`}>{Math.ceil(left)}</div><div className="lab" style={{ marginTop: 6 }}>{timer.paused != null ? 'Paused' : 'Go'}</div></div></Ring></div>
        <div className="actions">
          <button className="tbtn" onClick={pause}><Icon name={timer.paused != null ? 'play' : 'minus'} size={18} /> {timer.paused != null ? 'Resume' : 'Pause'}</button>
        </div>
        <div className="next">{nx ? <>Next: <b>{nx.name}</b> · {secs(nx)} s, no rest</> : round < ROUNDS ? <>Then: 2 min rest</> : <>Last one. Finish strong.</>}</div>
        <HowTo ex={howTo} onClose={() => setHowTo(null)} />
      </div>
    );
  }

  // Ready screen (before round 1, or resuming)
  return (
    <div className="wk abs">
      {head(`${AB_WORKOUTS[2].title} · ${ROUNDS} rounds`)}
      <div className="wk-body">
        <div className="eyebrow">Round {round} of {ROUNDS}</div>
        <h1 className="exname">Ab Blasting Circuit</h1>
        <p className="hint" style={{ marginTop: 0 }}>Back-to-back, no rest between moves. 2 minutes between rounds. The timer runs everything and beeps you through.</p>
        <div className="card" style={{ marginTop: 16 }}>
          {AB_EXERCISES.map((e) => (
            <button key={e.id} className="spread abrow" onClick={() => setHowTo(e)}>
              <span>{e.name}{e.perSide ? <span className="faint"> · alternate sides</span> : null}</span>
              <b className="num">{secs(e)} s</b>
            </button>
          ))}
          <div className="spread faint" style={{ fontSize: 12.5, marginTop: 8 }}><span>Per round</span><span>{formatClock(roundTime)}</span></div>
        </div>
        {base > AB_WORKOUTS[2].work && <p className="hint">Up {base - AB_WORKOUTS[2].work} s from the start, because the last circuits felt easy.</p>}
      </div>
      <div className="wk-foot"><button className="btn big abs-btn" onClick={() => startWork(0)}><Icon name="play" size={18} /> Start round {round}</button></div>
      <HowTo ex={howTo} onClose={() => setHowTo(null)} />
    </div>
  );
}

// ---------- summary ----------

function AbSummary({ s, all, onClose }: { s: AbSession; all: AbSession[]; onClose: () => void }) {
  const st = abStats(s);
  const wins = s.kind === 1 ? AB_EXERCISES.map((e) => {
    const mine = s.sets.filter((x) => x.ex === e.id);
    const prev = lastAbSets(all, e.id, s.startedAt);
    if (!mine.length || !prev.length) return null;
    const score = (l: AbSet[]) => l.reduce((a, x) => a + (x.reps ?? 0) * (1 + (x.weight ?? 0) / 50) + (x.seconds ?? 0) / 5, 0);
    return { e, won: score(mine) > score(prev) + 0.01 };
  }).filter((x): x is { e: AbExercise; won: boolean } => !!x) : [];
  return (
    <div className="wk abs">
      <div className="wk-body">
        <div className="done-hero">
          <div className="eyebrow abs-c">Abs extra credit · {s.kind === 1 ? AB_WORKOUTS[1].title : AB_WORKOUTS[2].title}</div>
          <div className="big" style={{ marginTop: 12 }}>Extra credit<br /><span className="abs-c">earned.</span></div>
        </div>
        <div className="stats" style={{ marginTop: 20 }}>
          <div className="stat"><div className="eyebrow">Time</div><div className="v">{st.minutes}<small>min</small></div></div>
          <div className="stat"><div className="eyebrow">{s.kind === 2 ? 'Rounds' : 'Sets'}</div><div className="v">{s.kind === 2 ? s.rounds ?? 0 : st.sets}</div></div>
          <div className="stat"><div className="eyebrow">Reps</div><div className="v">{st.reps}</div></div>
          <div className="stat"><div className="eyebrow">Under tension</div><div className="v">{formatClock(st.hold)}</div></div>
        </div>
        {wins.length > 0 && (
          <div className={`wins ${wins.every((w) => w.won) ? 'all' : ''}`}>
            <b>{wins.filter((w) => w.won).length}/{wins.length}</b>
            <span>moves beat last time.</span>
          </div>
        )}
        {s.kind === 2 && s.easy && <p className="prose" style={{ marginTop: 16 }}>Next circuit: <b>{(s.work ?? 30) + 5} s</b> per move.</p>}
        <div className="card" style={{ marginTop: 16 }}>
          {AB_EXERCISES.map((e) => {
            const l = s.sets.filter((x) => x.ex === exOf(e.id).id);
            if (!l.length) return null;
            return <div key={e.id} className="spread abrow"><span>{e.name}</span><span className="faint num">{l.map(setText).join(' · ')}</span></div>;
          })}
        </div>
      </div>
      <div className="wk-foot"><button className="btn big abs-btn" onClick={onClose}>Done</button></div>
    </div>
  );
}
