import type { Exercise, Settings } from '../data/schema';
import { BODYWEIGHT_LOAD_STEP_KG } from './rules';

/** Round to the nearest multiple of `step`, avoiding float noise. */
export function roundTo(x: number, step: number): number {
  if (step <= 0) return x;
  return Math.round(Math.round(x / step) * step * 1000) / 1000;
}

/** Round down to a multiple of `step` (used for load drops so we never round up). */
export function floorTo(x: number, step: number): number {
  if (step <= 0) return x;
  return Math.round(Math.floor(x / step + 1e-9) * step * 1000) / 1000;
}

/** Smallest load increment for an exercise (§5.5, configurable). */
export function incrementFor(ex: Exercise, settings: Settings): number {
  const inc = settings.incrementsKg;
  switch (ex.loadType) {
    case 'barbell_lower':
      return inc.barbell_lower;
    case 'barbell_upper':
      return inc.barbell_upper;
    case 'dumbbell':
      return inc.dumbbell;
    case 'machine':
    case 'cable':
      return inc.machine;
    case 'bodyweight':
      return BODYWEIGHT_LOAD_STEP_KG;
  }
}

export function daysBetween(aIso: string, bIso: string): number {
  return (new Date(bIso).getTime() - new Date(aIso).getTime()) / 86_400_000;
}
