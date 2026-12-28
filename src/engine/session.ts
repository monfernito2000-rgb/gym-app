// Session orchestration: build today's workout from the program, finish it into history.
// Pure functions: they take `now` and return new objects; the UI only stores the result.

import type { ActiveSession, Exercise, GymData, Prescription, Program, Session } from '../data/schema';
import { prsInSession, workingSets, type PRKind } from './e1rm';
import { deloadStatus, firstCompoundIndex, plannedSetsFor, prescribe, type DeloadStatus } from './progression';
import { REST, WORK_SECONDS_PER_SET, BREAK } from './rules';
import { estimateMinutes } from './volume';
import { daysOff } from './progression';

export interface DayPreview {
  dayIndex: number;
  dayId: string;
  name: string;
  items: { ex: Exercise; p: Prescription }[];
  minutes: number;
  deload: DeloadStatus;
  daysOff: number;
  returning: boolean;
}

function prescriptionsFor(data: GymData, lib: Map<string, Exercise>, dayIndex: number, now: string, deload: boolean) {
  const day = data.program!.days[dayIndex];
  return day.exercises
    .map((pe) => ({ pe, ex: lib.get(pe.exerciseId) }))
    .filter((x): x is { pe: typeof x.pe; ex: Exercise } => !!x.ex)
    .map(({ pe, ex }) => ({
      ex,
      p: prescribe({ pe, ex, sessions: data.sessions, settings: data.settings, knownLifts: data.knownLifts, now, deload }),
    }));
}

/** How many program exercises are currently stalled (for the deload trigger). */
export function stalledCount(data: GymData, lib: Map<string, Exercise>, now: string): number {
  if (!data.program) return 0;
  const seen = new Set<string>();
  let n = 0;
  data.program.days.forEach((_, i) => {
    for (const { ex, p } of prescriptionsFor(data, lib, i, now, false)) {
      if (seen.has(ex.id)) continue;
      seen.add(ex.id);
      if (p.kind === 'stall') n++;
    }
  });
  return n;
}

export function previewDay(data: GymData, lib: Map<string, Exercise>, now: string, dayIndex?: number): DayPreview | null {
  const prog = data.program;
  if (!prog || !prog.days.length) return null;
  const idx = (dayIndex ?? prog.nextDayIndex) % prog.days.length;
  const deload = deloadStatus(prog, data.settings, now, stalledCount(data, lib, now));
  const items = prescriptionsFor(data, lib, idx, now, deload.active);
  const fc = firstCompoundIndex(items.map((i) => i.ex));
  const warm = fc >= 0 ? plannedSetsFor(items[fc].p, items[fc].ex, true).filter((s) => s.warmup).length : 0;
  const off = daysOff(data.sessions, now);
  return {
    dayIndex: idx,
    dayId: prog.days[idx].id,
    name: prog.days[idx].name,
    items,
    minutes: estimateMinutes(items.map((i) => ({ sets: i.p.sets, restSec: i.p.restSec })), warm),
    deload,
    daysOff: off,
    returning: data.sessions.length > 0 && off > BREAK.shortGapDays,
  };
}

export function buildActiveSession(data: GymData, lib: Map<string, Exercise>, now: string, dayIndex?: number): ActiveSession {
  const pv = previewDay(data, lib, now, dayIndex);
  if (!pv) throw new Error('No program');
  if (!pv.items.length) throw new Error('This day has no exercises');
  const fc = firstCompoundIndex(pv.items.map((i) => i.ex));
  return {
    id: now,
    dayId: pv.dayId,
    dayName: pv.name,
    dayIndex: pv.dayIndex,
    startedAt: now,
    pausedAt: null,
    pausedTotalSec: 0,
    deload: pv.deload.active,
    bodyweightKg: null,
    currentEntry: 0,
    restTimer: null,
    entries: pv.items.map(({ ex, p }, i) => ({
      exerciseId: ex.id,
      sets: [],
      note: '',
      prescription: p,
      planned: plannedSetsFor(p, ex, i === fc),
    })),
  };
}

/** Where the day being trained sits in the program now, or -1 if the program was switched or the day deleted. */
export function sessionDayIndex(program: Program | null, a: Pick<ActiveSession, 'dayId'>): number {
  return program?.days.findIndex((d) => d.id === a.dayId) ?? -1;
}

/** Name of the day being trained, also after its program was put away. */
export function sessionDayName(data: GymData, a: ActiveSession): string | undefined {
  for (const p of [data.program, ...data.savedPrograms]) {
    const name = p?.days.find((d) => d.id === a.dayId)?.name;
    if (name) return name;
  }
  return a.dayName;
}

/** Replace one exercise in the active session with a fresh prescription for another. */
export function swapInSession(
  data: GymData,
  lib: Map<string, Exercise>,
  entryIndex: number,
  newId: string,
  now: string,
): ActiveSession {
  const a = structuredClone(data.activeSession!);
  const old = a.entries[entryIndex];
  const ex = lib.get(newId)!;
  const p = prescribe({
    pe: { exerciseId: newId, sets: old.prescription.sets, repRange: old.prescription.repRange, targetRir: old.prescription.targetRir, restSec: old.prescription.restSec, nextWeightKg: null },
    ex,
    sessions: data.sessions,
    settings: data.settings,
    knownLifts: data.knownLifts,
    now,
    deload: a.deload,
  });
  // Keep sets already logged under the old exercise as their own entry.
  const keep = old.sets.length ? [{ ...old, planned: old.planned.slice(0, old.sets.length) }] : [];
  a.entries.splice(entryIndex, 1, ...keep, { exerciseId: newId, sets: [], note: '', prescription: p, planned: plannedSetsFor(p, ex, false) });
  a.currentEntry = entryIndex + keep.length;
  return a;
}

/** Rest actually taken: from the end of a set to when the timer was dismissed or the next set ended. */
export function restTakenSec(timerStartedAt: string, now: string, endedByNextSet: boolean): number {
  const raw = (new Date(now).getTime() - new Date(timerStartedAt).getTime()) / 1000;
  return Math.max(0, Math.round(endedByNextSet ? raw - WORK_SECONDS_PER_SET : raw));
}

export function restForSet(p: Prescription, warmup: boolean): number {
  return warmup ? REST.warmup : p.restSec;
}

export interface SessionSummary {
  durationMin: number;
  volumeKg: number;
  workingSets: number;
  prs: { exerciseId: string; kinds: PRKind[] }[];
  backupDue: boolean;
}

/** Turn the active session into a history record and advance the rotation. */
export function finishSession(data: GymData, now: string): { data: GymData; summary: SessionSummary; session: Session } {
  const a = data.activeSession!;
  const pausedExtra = a.pausedAt ? (new Date(now).getTime() - new Date(a.pausedAt).getTime()) / 1000 : 0;
  const dayIndex = sessionDayIndex(data.program, a);
  const dayName = sessionDayName(data, a);
  const session: Session = {
    id: a.id,
    dayId: a.dayId,
    ...(dayName ? { dayName } : {}),
    startedAt: a.startedAt,
    endedAt: now,
    bodyweightKg: a.bodyweightKg,
    ...(a.deload ? { deload: true } : {}),
    entries: a.entries
      .filter((e) => e.sets.length > 0)
      .map((e) => ({ exerciseId: e.exerciseId, sets: e.sets, note: e.note, ...(e.pain ? { pain: true } : {}) })),
  };
  const done = new Set(session.entries.map((e) => e.exerciseId));
  const program = structuredClone(data.program!);
  if (dayIndex >= 0) program.nextDayIndex = (dayIndex + 1) % program.days.length;
  const savedPrograms = structuredClone(data.savedPrograms);
  for (const pr of [program, ...savedPrograms])
    for (const d of pr.days) for (const x of d.exercises) if (done.has(x.exerciseId)) x.nextWeightKg = null;

  const prs = prsInSession(data.sessions, session);
  const sessions = [...data.sessions, session];
  const bodyweightLog = a.bodyweightKg
    ? [...data.bodyweightLog, { date: now.slice(0, 10), kg: a.bodyweightKg }]
    : data.bodyweightLog;
  const every = data.settings.backupReminderEverySessions;
  const ws = session.entries.flatMap((e) => workingSets(e.sets));
  const durationSec = (new Date(now).getTime() - new Date(a.startedAt).getTime()) / 1000 - a.pausedTotalSec - pausedExtra;
  return {
    session,
    data: { ...data, program, savedPrograms, sessions, bodyweightLog, activeSession: null },
    summary: {
      durationMin: Math.max(0, Math.round(durationSec / 60)),
      volumeKg: Math.round(ws.reduce((s, x) => s + x.weightKg * x.reps, 0)),
      workingSets: ws.length,
      prs,
      backupDue: every > 0 && sessions.length % every === 0,
    },
  };
}
