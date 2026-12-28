import type { Exercise, Prescription, Program } from '../data/schema';
import { SPLITS } from '../engine/rules';

export function programTitle(p: Program): string {
  return p.name || (Object.values(SPLITS).find((s) => s.id === p.split)?.label ?? 'Program');
}

export function fmtKg(kg: number | null | undefined): string {
  if (kg === null || kg === undefined) return '—';
  return `${+kg.toFixed(2)} kg`;
}

export function fmtNum(n: number): string {
  return `${+n.toFixed(2)}`;
}

export function mmss(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function unitLabel(ex: Exercise): string {
  return ex.repUnit === 'sec' ? 's' : ex.repUnit === 'm' ? 'm' : 'reps';
}

/** `3 × 6–8 @ 82.5 kg, RIR 2, rest 2:30` */
export function fmtPrescription(p: Prescription, ex: Exercise): string {
  const u = ex.repUnit === 'sec' ? ' s' : ex.repUnit === 'm' ? ' m' : '';
  const load =
    ex.loadType === 'bodyweight'
      ? p.weightKg
        ? ` @ BW + ${fmtKg(p.weightKg)}`
        : ' @ bodyweight'
      : p.weightKg === null
        ? ' @ pick a weight'
        : ` @ ${fmtKg(p.weightKg)}`;
  return `${p.sets} × ${p.repRange[0]}–${p.repRange[1]}${u}${load}, RIR ${p.targetRir}, rest ${mmss(p.restSec)}`;
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function fmtDateLong(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export const MUSCLE_LABELS: Record<string, string> = {
  chest: 'Chest', lats: 'Lats', upper_back: 'Upper back', front_delts: 'Front delts', side_delts: 'Side delts',
  rear_delts: 'Rear delts', biceps: 'Biceps', triceps: 'Triceps', quads: 'Quads', hamstrings: 'Hamstrings',
  glutes: 'Glutes', calves: 'Calves', abs: 'Abs', lower_back: 'Lower back', adductors: 'Adductors',
};

export const GOAL_LABELS = { strength: 'Strength', hypertrophy: 'Muscle size', general: 'General fitness' } as const;
export const EXP_LABELS = { beginner: 'Beginner (< 1 year)', intermediate: 'Intermediate (1–3 years)', advanced: 'Advanced (3+ years)' } as const;
