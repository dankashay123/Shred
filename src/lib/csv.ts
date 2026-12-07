// Spreadsheet export: one CSV per kind of data, for Numbers / Excel / Google Sheets.
import { db, roundOf, type BodyEntry, type Session } from './db';
import { labelFor, planOf } from './plan';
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
  const stamp = date(Date.now());
  // A byte-order mark so Excel opens the files as UTF-8 (½, ×, accents).
  const file = (name: string, text: string) => new File(['﻿' + text], `shred-${name}-${stamp}.csv`, { type: 'text/csv' });
  return [
    file('workouts', workoutsCsv(sessions)),
    file('body', bodyCsv(body)),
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
