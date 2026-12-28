import type { Exercise, Muscle, ProgramDay, ProgramExercise, Session } from '../data/schema';
import {
  PRIMARY_SET_CREDIT,
  REST,
  SECONDARY_SET_CREDIT,
  WARMUP_MINUTES,
  WORK_SECONDS_PER_SET,
  ONE_DAY_MS,
} from './rules';

export type MuscleSets = Partial<Record<Muscle, number>>;

function credit(out: MuscleSets, ex: Exercise, sets: number) {
  for (const m of ex.primaryMuscles) out[m] = (out[m] ?? 0) + sets * PRIMARY_SET_CREDIT;
  for (const m of ex.secondaryMuscles) out[m] = (out[m] ?? 0) + sets * SECONDARY_SET_CREDIT;
}

/**
 * Planned weekly hard sets per muscle. By default one pass through the rotation is one week; pass
 * `sessionsPerWeek` when the program has more or fewer days than you train.
 */
export function plannedWeeklySets(days: ProgramDay[], lib: Map<string, Exercise>, sessionsPerWeek = days.length): MuscleSets {
  const out: MuscleSets = {};
  const passes = days.length ? sessionsPerWeek / days.length : 0;
  for (const d of days)
    for (const pe of d.exercises) {
      const ex = lib.get(pe.exerciseId);
      if (ex) credit(out, ex, pe.sets * passes);
    }
  return out;
}

/** Hard (non-warm-up) sets actually logged in the 7 days up to `nowIso`. */
export function actualWeeklySets(sessions: Session[], lib: Map<string, Exercise>, nowIso: string): MuscleSets {
  const out: MuscleSets = {};
  const now = new Date(nowIso).getTime();
  for (const s of sessions) {
    const t = new Date(s.startedAt).getTime();
    if (now - t > 7 * ONE_DAY_MS || t > now) continue;
    for (const en of s.entries) {
      const ex = lib.get(en.exerciseId);
      if (!ex) continue;
      credit(out, ex, en.sets.filter((x) => !x.warmup).length);
    }
  }
  return out;
}

/** §5.3: estimated minutes = warm-up + Σ sets × (work + rest). */
export function estimateMinutes(exs: Pick<ProgramExercise, 'sets' | 'restSec'>[], extraWarmupSets = 0): number {
  const sec = exs.reduce((a, x) => a + x.sets * (WORK_SECONDS_PER_SET + x.restSec), 0);
  return WARMUP_MINUTES + (sec + extraWarmupSets * (WORK_SECONDS_PER_SET + REST.warmup)) / 60;
}
