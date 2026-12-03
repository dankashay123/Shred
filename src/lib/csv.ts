// Spreadsheet export: one CSV per kind of data, for Numbers / Excel / Google Sheets.
import { db, roundOf, type BodyEntry, type DayLog, type Session } from './db';
import { labelFor, planOf } from './plan';
import { mealPlan, nutriPhase, type DayType } from '../data/nutrition';
import { PLAN_ITEM_MACROS, kcalOf, sumMacros } from '../data/foods';
import type { CheckIn } from './checkin';
import type { AbSession } from './abs';
import { AB_EXERCISES, AB_WORKOUTS } from '../data/abs';

type Cell = string | number | null | undefined;

const esc = (v: Cell) => {
  if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return '';
  const s = typeof v === 'number' ? String(Math.round(v * 100) / 100) : v;
  return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (head: string[], rows: Cell[][]) => [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';

const pad = (n: number) => String(n).padStart(2, '0');
const date = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const time = (t: number) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function workoutsCsv(sessions: Session[]) {
  const rows: Cell[][] = [];
  for (const s of [...sessions].filter((x) => x.finishedAt).sort((a, b) => a.startedAt - b.startedAt)) {
    const base = [date(s.startedAt), roundOf(s), planOf(s) === 'custom' ? 'Own program' : '6-week plan', labelFor(s)];
    if (s.skipped || !s.sets.length) { rows.push([...base, s.skipped ? '(skipped)' : '(no sets)', null, null, null, null, null, null, null, null]); continue; }
    for (const x of s.sets) {
      const drop = (x.stages ?? []).map((g) => `${g.weight}x${g.reps}`).join(' ');
      rows.push([...base, x.name, x.set, x.weight, x.reps, x.rir != null ? (x.rir >= 3 ? '3+' : x.rir) : null, x.weight * x.reps + (x.stages ?? []).reduce((a, g) => a + g.weight * g.reps, 0), drop, x.dur ?? null, time(x.at)]);
    }
  }
  return toCsv(['Date', 'Round', 'Program', 'Workout', 'Exercise', 'Set', 'Weight (lb)', 'Reps', 'Reps left', 'Volume (lb)', 'Dropset stages', 'Set time (s)', 'Time'], rows);
}

export function bodyCsv(body: BodyEntry[]) {
  return toCsv(['Date', 'Time', 'Weight (lb)', 'Waist (in)', 'Chest (in)', 'Arm (in)', 'Hips (in)', 'Thigh (in)'],
    [...body].sort((a, b) => a.at - b.at).map((b) => [date(b.at), time(b.at), b.weight, b.waist, b.chest, b.arm, b.hips, b.thigh]));
}

/** Plan week on a given day, from the last 6-week-plan workout before it (for the nutrition phase). */
export function weekOn(day: string, sessions: Session[]) {
  const end = new Date(`${day}T23:59:59`).getTime();
  const last = sessions.filter((s) => s.startedAt <= end).sort((a, b) => b.startedAt - a.startedAt)[0];
  return !last ? 1 : planOf(last) === 'custom' ? 6 : last.week;
}

export function foodCsv(days: { day: string; log: DayLog }[], sessions: Session[]) {
  const rows: Cell[][] = [];
  for (const { day, log } of [...days].sort((a, b) => a.day.localeCompare(b.day))) {
    const type: DayType = log.type ?? 'workout';
    const plan = mealPlan(nutriPhase(weekOn(day, sessions)), type);
    for (const m of plan.filter((m) => !m.supp && log.eaten.includes(m.key))) {
      const t = sumMacros(m.items.flatMap((i) => (!i.supp && PLAN_ITEM_MACROS[i.text] ? [PLAN_ITEM_MACROS[i.text]] : [])));
      rows.push([day, type === 'rest' ? 'Rest' : 'Training', 'Plan meal', m.title, 1, t.p, t.c, t.f, t.kcal]);
    }
    for (const f of log.foods ?? []) rows.push([day, type === 'rest' ? 'Rest' : 'Training', 'Extra', f.name, f.n, f.p * f.n, f.c * f.n, f.f * f.n, kcalOf(f) * f.n]);
  }
  return toCsv(['Date', 'Day', 'Source', 'Food', 'Servings', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'kcal'], rows);
}

export function checkinsCsv(list: CheckIn[]) {
  return toCsv(['Date', 'Trend weight (lb)', 'Change per week (lb)', 'Rate (% per week)', 'Waist (in)', 'Waist change (in)', 'Result', 'Calorie change'],
    list.map((c) => [date(c.at), c.weight, c.change, c.rate, c.waist, c.waistChange, c.verdict, c.adjust || null]));
}

export function absCsv(list: AbSession[]) {
  const rows: Cell[][] = [];
  for (const s of [...list].filter((x) => x.finishedAt).sort((a, b) => a.startedAt - b.startedAt)) {
    const w = AB_WORKOUTS[s.kind].title;
    for (const x of s.sets) rows.push([date(s.startedAt), w, AB_EXERCISES.find((e) => e.id === x.ex)?.name ?? x.ex, s.kind === 2 ? `Round ${x.set}` : x.set, x.weight || null, x.reps, x.seconds, s.kind === 2 ? (s.easy ? 'Easy' : 'Tough') : null]);
  }
  return toCsv(['Date', 'Workout', 'Exercise', 'Set', 'Weight (lb)', 'Reps', 'Seconds', 'Felt'], rows);
}

export async function buildCsvFiles(): Promise<File[]> {
  const [sessions, body, kv] = await Promise.all([db.sessions.toArray(), db.body.toArray(), db.kv.toArray()]);
  const days = kv.filter((r) => r.key.startsWith('day:')).map((r) => ({ day: r.key.slice(4), log: r.value as DayLog }));
  const checkins = (kv.find((r) => r.key === 'checkins')?.value as CheckIn[] | undefined) ?? [];
  const stamp = date(Date.now());
  // A byte-order mark so Excel opens the files as UTF-8 (½, ×, accents).
  const file = (name: string, text: string) => new File(['﻿' + text], `shred-${name}-${stamp}.csv`, { type: 'text/csv' });
  return [
    file('workouts', workoutsCsv(sessions)),
    file('body', bodyCsv(body)),
    file('food', foodCsv(days, sessions)),
    file('checkins', checkinsCsv(checkins)),
    file('abs', absCsv((kv.find((r) => r.key === 'abs')?.value as AbSession[] | undefined) ?? [])),
  ];
}

/** Share sheet (Save to Files, AirDrop, Mail…) when available, otherwise downloads. */
export async function exportCsv(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const files = await buildCsvFiles();
  try {
    if (navigator.canShare?.({ files })) {
      await navigator.share({ files, title: 'Shred spreadsheets' });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'cancelled';
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url; a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  return 'downloaded';
}
