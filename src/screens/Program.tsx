import { useState } from 'react';
import { CARDIO_OPTIONS, DROPSET_HOW, PROGRAM, type Workout } from '../data/program';
import { saveSettings, type Session, type Settings } from '../lib/db';
import { fmtRange, key, position } from '../lib/logic';
import {
  EMPTY_PLAN, editedCount, isEdited, planState, savePlan, shredWeek, slotKey,
  withRenamesEverywhere, withSlotEdit, type CustomProgram,
} from '../lib/plan';
import { Icon } from '../components/Icon';
import { GuideSheet } from '../components/GuideSheet';
import { Sheet } from '../components/Sheet';
import { WorkoutEditor, type EditorResult } from '../components/WorkoutEditor';

type Editing = { kind: 'shred'; week: number; workout: number } | { kind: 'custom'; index: number } | null;

export function Program({ sessions, settings, active }: { sessions: Session[]; settings: Settings; active: Session | undefined }) {
  const round = settings.round;
  const [view, setView] = useState<'shred' | 'custom'>(settings.track);
  const [editing, setEditing] = useState<Editing>(null);
  const [guide, setGuide] = useState<{ id: string; name: string } | null>(null);
  const plan = planState();

  async function saveEdit(r: EditorResult) {
    if (!editing) return;
    if (editing.kind === 'shred') {
      let next = withSlotEdit(plan, editing.week, editing.workout, r.exercises);
      if (r.everyWeek) next = withRenamesEverywhere(next, r.renames);
      await savePlan(next);
    } else if (plan.custom) {
      const workouts = [...plan.custom.workouts];
      workouts[editing.index] = { title: r.title || `Day ${editing.index + 1}`, exercises: r.exercises };
      await savePlan({ ...plan, custom: { ...plan.custom, workouts } });
    }
    setEditing(null);
  }

  const editorFor = (): { title: string; wo: Workout | { title: string; exercises: Workout['exercises'] } } | null => {
    if (!editing) return null;
    if (editing.kind === 'shred') {
      const wo = shredWeek(editing.week).workouts[editing.workout - 1];
      return { title: `Week ${editing.week} · ${wo.title}`, wo };
    }
    const wo = plan.custom?.workouts[editing.index];
    return wo ? { title: `Day ${editing.index + 1}`, wo } : null;
  };
  const ed = editorFor();

  return (
    <div className="screen">
      <div className="topline">
        <h1 className="h1">Program</h1>
        <span className="chip">{settings.track === 'custom' ? 'Own program' : 'Shortcut to Shred'}</span>
      </div>

      <div className="seg">
        <button className={view === 'shred' ? 'on' : ''} onClick={() => setView('shred')}>6-week plan</button>
        <button className={view === 'custom' ? 'on' : ''} onClick={() => setView('custom')}>My program</button>
      </div>

      {view === 'shred'
        ? <ShredView sessions={sessions} round={round} track={settings.track} onEdit={(week, workout) => setEditing({ kind: 'shred', week, workout })} onGuide={setGuide} />
        : <CustomView sessions={sessions} settings={settings} active={active} onEdit={(index) => setEditing({ kind: 'custom', index })} onGuide={setGuide} />}

      <GuideSheet exId={guide?.id ?? null} name={guide?.name ?? ''} onClose={() => setGuide(null)} />

      <Sheet open={!!ed} onClose={() => setEditing(null)} title={ed?.title}>
        {ed && editing && (
          <WorkoutEditor
            key={JSON.stringify(editing)}
            title={ed.wo.title}
            exercises={ed.wo.exercises}
            editTitle={editing.kind === 'custom'}
            everyWeekOption={editing.kind === 'shred'}
            onSave={saveEdit}
            onCancel={() => setEditing(null)}
            onReset={editing.kind === 'shred' && isEdited(editing.week, editing.workout) ? async () => {
              const slots = { ...plan.slots };
              delete slots[slotKey(editing.week, editing.workout)];
              await savePlan({ ...plan, slots });
              setEditing(null);
            } : undefined}
            onDelete={editing.kind === 'custom' && plan.custom ? async () => {
              if (!confirm('Delete this workout from your program?')) return;
              await savePlan({ ...plan, custom: { ...plan.custom!, workouts: plan.custom!.workouts.filter((_, i) => i !== editing.index) } });
              setEditing(null);
            } : undefined}
          />
        )}
      </Sheet>

      <div className="h2">Cardio moves</div>
      <div className="chips">
        {CARDIO_OPTIONS.map((c) => <span key={c} className="chip">{c}</span>)}
      </div>
    </div>
  );
}

function ShredView({ sessions, round, track, onEdit, onGuide }: {
  sessions: Session[]; round: number; track: string;
  onEdit: (week: number, workout: number) => void;
  onGuide: (g: { id: string; name: string }) => void;
}) {
  const pos = position(sessions, round, 'shred');
  const [week, setWeek] = useState(pos.week);
  const [open, setOpen] = useState<number | null>(null);
  const wk = shredWeek(week);
  const edits = editedCount();
  const plan = planState();

  return (
    <>
      <div className="seg" style={{ marginTop: 10 }}>
        {PROGRAM.map((w) => (
          <button key={w.week} className={w.week === week ? 'on' : ''} onClick={() => { setWeek(w.week); setOpen(null); }}>
            W{w.week}
          </button>
        ))}
      </div>

      {wk.dropset && (
        <div className="banner" style={{ marginTop: 14 }}>
          <span className="chip drop" style={{ flexShrink: 0 }}><Icon name="flame" size={14} /></span>
          <div><b>Last set of every exercise:</b> cardio-accelerated rest-pause dropset. {DROPSET_HOW}</div>
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        {wk.workouts.map((w) => {
          const done = track === 'shred' && pos.doneSet.has(key(week, w.index));
          const isOpen = open === w.index;
          const edited = isEdited(week, w.index);
          return (
            <div className="card" key={w.index}>
              <button className="wo-head" onClick={() => setOpen(isOpen ? null : w.index)}>
                <span className={`idx ${done ? 'done' : ''}`}>{done ? <Icon name="check" /> : w.index}</span>
                <span style={{ flex: 1 }}>
                  <span className="display" style={{ fontSize: 15, display: 'block', lineHeight: 1.25 }}>{w.title}</span>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {w.focus} · {w.exercises.length} exercises{w.exercises[0] ? ` · ${fmtRange(w.exercises[0].reps)}` : ''}
                    {edited && <span className="edited"> · edited</span>}
                  </span>
                </span>
                <span style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }}><Icon name="chevron" /></span>
              </button>
              {isOpen && (
                <>
                  <ExTable wo={w} onGuide={onGuide} />
                  <button className="linkbtn" style={{ marginTop: 10 }} onClick={() => onEdit(week, w.index)}>
                    <Icon name="edit" size={13} /> Edit this workout
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>

      <p className="faint" style={{ fontSize: 12.5, textAlign: 'center', marginTop: 10 }}>Tap any exercise for form cues. Open a workout to edit it.</p>
      {edits > 0 && (
        <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={async () => {
          if (!confirm(`Undo your edits to ${edits} workout${edits === 1 ? '' : 's'} and go back to the original 6 weeks?`)) return;
          await savePlan({ ...plan, slots: {} });
        }}>Reset all plan edits ({edits})</button>
      )}

      <div className="h2">How it works</div>
      <div className="card prose">
        <p><b>Cardio acceleration</b> replaces rest. Lift one set, then immediately do a minute of cardio (running in place, jump rope, step-ups…) before the next set. If a full minute is too much at first, start at 30 s and build up in Settings.</p>
        <p><b>Rep ranges rotate weekly.</b> Multi-joint days go 9–11 → 6–8 → 2–5. Single-joint days go 12–15 → 16–20 → 21–30. The app suggests a starting weight for each new range from what you lifted before.</p>
        <p style={{ marginBottom: 0 }}><b>No fixed rest day.</b> Do the workouts in order and take a day off whenever you need it.</p>
      </div>
    </>
  );
}

function ExTable({ wo, onGuide }: { wo: { exercises: Workout['exercises'] }; onGuide: (g: { id: string; name: string }) => void }) {
  if (!wo.exercises.length) return <p className="muted" style={{ fontSize: 14, margin: '12px 0 0' }}>No exercises yet.</p>;
  return (
    <table className="extable">
      <tbody>
        {wo.exercises.map((e) => (
          <tr key={e.id} onClick={() => onGuide({ id: e.id, name: e.name })} style={{ cursor: 'pointer' }}>
            <td>{e.name}{e.note && <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>{e.note}</div>}</td>
            <td className="r"><b>{e.sets}</b> × {fmtRange(e.reps)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function NameField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <input className="textin" aria-label="Program name" value={v} onChange={(e) => setV(e.target.value)}
      onBlur={() => { const t = v.trim() || 'My program'; setV(t); if (t !== value) onSave(t); }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

function CustomView({ sessions, settings, active, onEdit, onGuide }: {
  sessions: Session[]; settings: Settings; active: Session | undefined;
  onEdit: (index: number) => void;
  onGuide: (g: { id: string; name: string }) => void;
}) {
  const plan = planState();
  const custom = plan.custom;
  const [copyWeek, setCopyWeek] = useState(4);
  const [open, setOpen] = useState<number | null>(null);
  const onTrack = settings.track === 'custom';
  const pos = position(sessions, settings.round, 'custom');
  const save = (c: CustomProgram | null) => savePlan({ ...(plan ?? EMPTY_PLAN), custom: c });

  if (!custom) {
    return (
      <>
        <div className="card prose" style={{ marginTop: 14 }}>
          <p><b>Build your own program</b> for after the 6 weeks, or any time. It runs on the same engine: cardio acceleration between sets, weight suggestions, effort tracking and optional rest-pause dropsets. The workouts repeat in order, one cycle after another.</p>
          <p style={{ marginBottom: 0 }}>Start from a week of the plan and change what you want, or start empty.</p>
        </div>
        <div className="eyebrow" style={{ margin: '18px 0 8px' }}>Copy a week of the plan</div>
        <div className="seg">
          {PROGRAM.map((w) => (
            <button key={w.week} className={w.week === copyWeek ? 'on' : ''} onClick={() => setCopyWeek(w.week)}>W{w.week}</button>
          ))}
        </div>
        <div className="stack" style={{ marginTop: 12 }}>
          <button className="btn" onClick={() => {
            const wk = shredWeek(copyWeek);
            void save({ name: 'My program', dropset: wk.dropset, workouts: wk.workouts.map((w) => ({ title: w.title, exercises: w.exercises })) });
          }}>Start from week {copyWeek}</button>
          <button className="btn ghost" onClick={() => void save({ name: 'My program', dropset: false, workouts: [{ title: 'Day 1', exercises: [] }] })}>Start empty</button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="card" style={{ marginTop: 14 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>Name</div>
        <NameField value={custom.name} onSave={(name) => void save({ ...custom, name })} />
        <button className="spread" style={{ width: '100%', textAlign: 'left', marginTop: 14 }} onClick={() => void save({ ...custom, dropset: !custom.dropset })}>
          <div style={{ fontSize: 14, lineHeight: 1.4 }}>
            <b>Rest-pause dropsets</b>
            <div className="muted" style={{ fontSize: 12.5 }}>On the last set of every exercise, like weeks 4–6</div>
          </div>
          <span className={`toggle ${custom.dropset ? 'on' : ''}`} />
        </button>
      </div>

      {onTrack && <div className="banner" style={{ marginTop: 12 }}><Icon name="play" /><div>You're running this program. Up next: <b>cycle {pos.week}, day {pos.workout}</b>.</div></div>}

      <div style={{ marginTop: 12 }}>
        {custom.workouts.map((w, i) => {
          const isOpen = open === i;
          return (
            <div className="card" key={i}>
              <button className="wo-head" onClick={() => setOpen(isOpen ? null : i)}>
                <span className="idx">{i + 1}</span>
                <span style={{ flex: 1 }}>
                  <span className="display" style={{ fontSize: 15, display: 'block', lineHeight: 1.25 }}>{w.title || `Day ${i + 1}`}</span>
                  <span className="muted" style={{ fontSize: 13 }}>{w.exercises.length} exercises · {w.exercises.reduce((t, e) => t + e.sets, 0)} sets</span>
                </span>
                <span style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }}><Icon name="chevron" /></span>
              </button>
              {isOpen && (
                <>
                  <ExTable wo={w} onGuide={onGuide} />
                  <button className="linkbtn" style={{ marginTop: 10 }} onClick={() => onEdit(i)}><Icon name="edit" size={13} /> Edit this workout</button>
                </>
              )}
            </div>
          );
        })}
      </div>
      <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={async () => {
        await save({ ...custom, workouts: [...custom.workouts, { title: `Day ${custom.workouts.length + 1}`, exercises: [] }] });
        onEdit(custom.workouts.length);
      }}><Icon name="plus" size={18} /> Add workout</button>

      <div className="stack" style={{ marginTop: 22 }}>
        {!onTrack ? (
          <button className="btn" disabled={!custom.workouts.some((w) => w.exercises.length) || !!active} onClick={async () => {
            if (!confirm(`Switch to ${custom.name || 'your program'}? This starts round ${settings.round + 1}. Your history is kept, and you can go back to the 6 weeks any time.`)) return;
            await saveSettings({ round: settings.round + 1, track: 'custom' });
          }}>Start {custom.name || 'this program'}</button>
        ) : (
          <button className="btn ghost" disabled={!!active} onClick={async () => {
            if (!confirm(`Go back to the 6-week plan from week 1? This starts round ${settings.round + 1}. Your history is kept.`)) return;
            await saveSettings({ round: settings.round + 1, track: 'shred' });
          }}>Back to the 6-week plan</button>
        )}
        {active && <p className="faint" style={{ fontSize: 12.5, textAlign: 'center', margin: 0 }}>Finish the workout in progress before switching programs.</p>}
        <button className="btn sm danger" disabled={onTrack} onClick={async () => {
          if (!confirm('Delete your program? Workouts you already did stay in your history.')) return;
          await save(null);
        }}><Icon name="trash" size={16} /> Delete program</button>
      </div>
    </>
  );
}
