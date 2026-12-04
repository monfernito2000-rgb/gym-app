// History + program → next prescription, with a short "why" (§4.5, §5.5). Pure: no UI, no I/O.

import type {
  Exercise, KnownLift, LoggedSet, PlannedSet, Prescription, Program, ProgramExercise, Session, Settings,
} from '../data/schema';
import { e1rm, weightForReps, workingSets } from './e1rm';
import {
  BREAK, CALIBRATION_RIR, CALIBRATION_START_KG, DELOAD, ONE_DAY_MS, SECONDS_STEP, STALL_DROP,
  STALL_SESSIONS_IN_A_ROW, STALL_SETS_BELOW_LOW,
} from './rules';
import { floorTo, incrementFor, roundTo } from './util';
import { warmupSets } from './warmup';

export interface PrescribeInput {
  pe: ProgramExercise;
  ex: Exercise;
  sessions: Session[];
  settings: Settings;
  knownLifts: KnownLift[];
  now: string;
  deload: boolean;
}

interface Past {
  date: string;
  sets: LoggedSet[];
}

const fmt = (kg: number) => `${+kg.toFixed(2)} kg`;
const unitWord = (ex: Exercise) => (ex.repUnit === 'sec' ? 's' : ex.repUnit === 'm' ? ' m' : '');

/** Past performances of an exercise, newest first, ignoring deload sessions and empty entries. */
export function exerciseHistory(sessions: Session[], exerciseId: string): Past[] {
  const out: Past[] = [];
  for (const s of sessions) {
    if (s.deload) continue;
    const sets = s.entries
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => workingSets(e.sets))
      .filter((x) => x.reps > 0);
    if (sets.length) out.push({ date: s.startedAt, sets });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export function lastSessionDate(sessions: Session[]): string | null {
  let best: string | null = null;
  for (const s of sessions) if (!best || s.startedAt > best) best = s.startedAt;
  return best;
}

export function daysOff(sessions: Session[], now: string): number {
  const last = lastSessionDate(sessions);
  if (!last) return 0;
  return (new Date(now).getTime() - new Date(last).getTime()) / ONE_DAY_MS;
}

const topWeight = (sets: LoggedSet[]) => Math.max(...sets.map((s) => s.weightKg));
const atTop = (sets: LoggedSet[]) => {
  const w = topWeight(sets);
  return sets.filter((s) => s.weightKg === w);
};

/** Was this past performance a miss (≥ 2 sets below the range floor)? */
function missed(p: Past, low: number): boolean {
  return atTop(p.sets).filter((s) => s.reps < low).length >= STALL_SETS_BELOW_LOW;
}

function fill(n: number, v: number) {
  return Array.from({ length: n }, () => v);
}

export function prescribe(inp: PrescribeInput): Prescription {
  const { pe, ex, sessions, settings, knownLifts, now, deload } = inp;
  const [low, high] = pe.repRange;
  const step = incrementFor(ex, settings);
  const history = exerciseHistory(sessions, ex.id);
  const last = history[0];
  const gap = daysOff(sessions, now);
  const base: Omit<Prescription, 'kind' | 'why' | 'weightKg' | 'targetReps'> = {
    exerciseId: ex.id,
    sets: pe.sets,
    repRange: [low, high],
    targetRir: pe.targetRir,
    restSec: pe.restSec,
  };
  const repStep = ex.repUnit === 'sec' ? SECONDS_STEP : 1;
  const u = unitWord(ex);

  // 1. A weight you typed in wins.
  if (pe.nextWeightKg !== null && ex.loadType !== 'bodyweight') {
    return { ...base, weightKg: pe.nextWeightKg, targetReps: fill(pe.sets, low), kind: 'override', why: 'Weight set by you.' };
  }

  // 2. Return from a break.
  if (last && gap > BREAK.shortGapDays) {
    const drop = gap > BREAK.longGapDays ? BREAK.longDrop : BREAK.shortDrop;
    const w = topWeight(last.sets);
    const weightKg = ex.loadType === 'bodyweight' ? w : floorTo(w * (1 - drop), step);
    return {
      ...base,
      weightKg,
      targetReps: fill(pe.sets, low),
      kind: 'return',
      why: `${Math.floor(gap)} days off: ${ex.loadType === 'bodyweight' ? 'reps reset to the bottom of the range' : `−${drop * 100}% for the first session back`}.`,
    };
  }

  // 3. Deload week: ~50% of the sets, load −10%.
  if (deload) {
    const sets = Math.max(1, Math.round(pe.sets * DELOAD.setsFactor));
    const w = last ? topWeight(last.sets) : null;
    const weightKg = w === null ? null : ex.loadType === 'bodyweight' ? w : floorTo(w * (1 - DELOAD.loadDrop), step);
    return {
      ...base,
      sets,
      weightKg,
      targetReps: fill(sets, low),
      kind: 'deload',
      why: `Deload week: ${sets} sets, ${ex.loadType === 'bodyweight' ? 'easy reps' : `load −${DELOAD.loadDrop * 100}%`}. Recover, then push again.`,
    };
  }

  // 4. Bodyweight: progress reps to the top, then add load or a harder variant.
  if (ex.loadType === 'bodyweight') {
    if (!last)
      return { ...base, weightKg: 0, targetReps: fill(pe.sets, low), kind: 'start', why: `First time: aim for ${low}–${high}${u} per set.` };
    const w = topWeight(last.sets);
    const sets = atTop(last.sets);
    if (sets.length >= 1 && sets.every((s) => s.reps >= high)) {
      if (w > 0)
        return { ...base, weightKg: w + step, targetReps: fill(pe.sets, low), kind: 'increase', why: `+${fmt(step)} added load: you hit ${high}${u} on every set.` };
      return {
        ...base,
        weightKg: 0,
        targetReps: fill(pe.sets, high),
        kind: 'hold',
        why: `Top of the range: add load (vest, backpack) or swap to a harder variant.`,
      };
    }
    return { ...base, weightKg: w, targetReps: nudgeReps(sets, pe.sets, low, high, repStep), kind: 'bodyweight', why: `Same load; aim for +${repStep}${u || ' rep'} on some sets.` };
  }

  // 5. No history: known lift → start from e1RM, else calibration.
  if (!last) {
    const kl = knownLifts.filter((k) => k.exerciseId === ex.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (kl) {
      const one = e1rm(kl.weightKg, kl.reps);
      const weightKg = Math.max(step, floorTo(weightForReps(one, low, pe.targetRir), step));
      return {
        ...base,
        weightKg,
        targetReps: fill(pe.sets, low),
        kind: 'start',
        why: `From your ${fmt(kl.weightKg)} × ${kl.reps} (e1RM ≈ ${fmt(roundTo(one, 0.5))}).`,
      };
    }
    return {
      ...base,
      targetRir: CALIBRATION_RIR,
      weightKg: null,
      targetReps: fill(pe.sets, low),
      kind: 'calibration',
      why: `Calibration: pick a weight you can do for ${low} reps with about ${CALIBRATION_RIR} left in the tank.`,
    };
  }

  // 6. Double progression.
  const w = topWeight(last.sets);
  const top = atTop(last.sets);
  const rirOk = top.every((s) => s.rir === null || s.rir >= pe.targetRir);
  const allHigh = top.length > 0 && top.every((s) => s.reps >= high) && rirOk;
  const allCompleted = top.every((s) => s.reps >= low);

  if (allHigh || (settings.linearProgression && allCompleted)) {
    const why = allHigh
      ? `+${fmt(step)}: you hit ${top.length}×${high} last time.`
      : `+${fmt(step)}: linear progression, all sets completed.`;
    return { ...base, weightKg: roundTo(w + step, 0.001), targetReps: fill(pe.sets, low), kind: 'increase', why };
  }

  if (missed(last, low)) {
    const prev = history[1];
    const streak = history.slice(0, STALL_SESSIONS_IN_A_ROW);
    const stalled =
      streak.length === STALL_SESSIONS_IN_A_ROW &&
      streak.every((p) => missed(p, low) && topWeight(p.sets) === w) &&
      prev !== undefined;
    if (stalled) {
      const weightKg = Math.max(step, floorTo(w * (1 - STALL_DROP), step));
      return {
        ...base,
        weightKg,
        targetReps: fill(pe.sets, low),
        kind: 'stall',
        why: `Stalled ${STALL_SESSIONS_IN_A_ROW} sessions at ${fmt(w)}: −${STALL_DROP * 100}% to ${fmt(weightKg)}, then build back up.`,
      };
    }
    return { ...base, weightKg: w, targetReps: fill(pe.sets, low), kind: 'hold', why: `Missed reps last time: same weight, aim for ${low}.` };
  }

  return {
    ...base,
    weightKg: w,
    targetReps: nudgeReps(top, pe.sets, low, high, 1),
    kind: 'hold',
    why: `Same weight; aim for +1 rep on some sets (top of range ${high} → then add load).`,
  };
}

/** Last reps clamped to the range, +step on up to half the sets (the ones with fewest reps). */
function nudgeReps(last: LoggedSet[], n: number, low: number, high: number, step: number): number[] {
  const t = Array.from({ length: n }, (_, i) => Math.min(high, Math.max(low, last[i]?.reps ?? low)));
  const order = t.map((r, i) => ({ r, i })).filter((x) => x.r < high).sort((a, b) => a.r - b.r || a.i - b.i);
  order.slice(0, Math.ceil(n / 2)).forEach(({ i }) => (t[i] = Math.min(high, t[i] + step)));
  return t;
}

// ---------- session building ----------

export function plannedSetsFor(p: Prescription, ex: Exercise, withWarmup: boolean): PlannedSet[] {
  const startW = p.weightKg ?? (CALIBRATION_START_KG[ex.loadType] ?? 0);
  const work: PlannedSet[] = p.targetReps.map((reps) => ({ weightKg: startW, reps, warmup: false }));
  return withWarmup ? [...warmupSets(ex, p.weightKg), ...work] : work;
}

/** Index of the first compound in the day (gets auto warm-ups), or -1. */
export function firstCompoundIndex(exs: Exercise[]): number {
  return exs.findIndex((e) => e.type === 'compound' && e.loadType !== 'bodyweight');
}

// ---------- deload status ----------

export interface DeloadStatus {
  active: boolean;
  due: boolean;
  weeksSince: number;
  reason: string;
}

export function deloadStatus(
  program: Program,
  settings: Settings,
  now: string,
  stalledExercises: number,
): DeloadStatus {
  const active = !!program.deloadUntil && now < program.deloadUntil;
  const weeksSince = (new Date(now).getTime() - new Date(program.lastDeloadAt).getTime()) / (7 * ONE_DAY_MS);
  let reason = '';
  if (!active) {
    if (weeksSince >= settings.deloadEveryWeeks)
      reason = `${Math.floor(weeksSince)} weeks since your last deload.`;
    // Stall-triggered deloads: not right after a deload, nor in the week after a postponed one.
    else if (stalledExercises >= DELOAD.stalledExercisesInWeek && weeksSince >= 1 && weeksSince < settings.deloadEveryWeeks - 1)
      reason = `${stalledExercises} exercises have stalled.`;
  }
  return { active, due: !active && reason !== '', weeksSince, reason };
}

export function startDeload(program: Program, now: string): Program {
  return {
    ...program,
    lastDeloadAt: now,
    deloadUntil: new Date(new Date(now).getTime() + DELOAD.lengthDays * ONE_DAY_MS).toISOString(),
  };
}

/** Postpone a due deload by one week. */
export function skipDeload(program: Program, settings: Settings, now: string): Program {
  const back = (settings.deloadEveryWeeks - 1) * 7 * ONE_DAY_MS;
  return { ...program, lastDeloadAt: new Date(new Date(now).getTime() - back).toISOString() };
}
