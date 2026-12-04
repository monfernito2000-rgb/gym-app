import type { Exercise, PlannedSet } from '../data/schema';
import { BAR_KG, PLATE_STEP_KG, WARMUP_MIN_WORKING_KG, WARMUP_SCHEME } from './rules';
import { roundTo } from './util';

/**
 * Warm-up sets for the first compound of the day (§5.6), as percentages of the first working weight,
 * rounded to available plates. Returns [] when warm-ups make no sense (bodyweight, light, unknown weight).
 */
export function warmupSets(ex: Exercise, workingKg: number | null): PlannedSet[] {
  if (ex.type !== 'compound' || ex.loadType === 'bodyweight') return [];
  const isBarbell = ex.loadType === 'barbell_lower' || ex.loadType === 'barbell_upper';
  if (workingKg === null) {
    // Calibration day: an empty-bar set is still useful for barbell lifts.
    return isBarbell ? [{ weightKg: BAR_KG, reps: 10, warmup: true }] : [];
  }
  if (workingKg < WARMUP_MIN_WORKING_KG) return [];
  const step = isBarbell ? PLATE_STEP_KG : ex.loadType === 'dumbbell' ? 2 : PLATE_STEP_KG;
  const floor = isBarbell ? BAR_KG : 0;
  const out: PlannedSet[] = [];
  WARMUP_SCHEME.forEach(({ pct, reps }, i) => {
    let w = roundTo(workingKg * pct, step);
    if (i === 0) w = Math.max(w, floor);
    if (w < floor || w >= workingKg) return;
    if (out.length && w <= out[out.length - 1].weightKg!) return;
    out.push({ weightKg: w, reps, warmup: true });
  });
  return out;
}
