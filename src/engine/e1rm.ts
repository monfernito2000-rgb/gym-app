import type { LoggedSet, Session } from '../data/schema';

/** Epley estimated 1RM: weight × (1 + reps / 30). A single is its own 1RM. */
export function e1rm(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

/** Weight for `reps` reps with `rir` reps in reserve, from an estimated 1RM (inverse Epley). */
export function weightForReps(oneRm: number, reps: number, rir = 0): number {
  const total = reps + rir;
  if (total <= 1) return oneRm;
  return oneRm / (1 + total / 30);
}

export function workingSets(sets: LoggedSet[]): LoggedSet[] {
  return sets.filter((s) => !s.warmup);
}

export interface ExercisePRs {
  heaviest: { weightKg: number; reps: number; date: string } | null;
  bestE1rm: { value: number; weightKg: number; reps: number; date: string } | null;
  /** Most reps at each weight. */
  repsAtWeight: Map<number, { reps: number; date: string }>;
}

export function computePRs(sessions: Session[], exerciseId: string): ExercisePRs {
  const out: ExercisePRs = { heaviest: null, bestE1rm: null, repsAtWeight: new Map() };
  for (const s of [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    for (const en of s.entries) {
      if (en.exerciseId !== exerciseId) continue;
      for (const st of workingSets(en.sets)) {
        if (st.reps <= 0) continue;
        if (!out.heaviest || st.weightKg > out.heaviest.weightKg)
          out.heaviest = { weightKg: st.weightKg, reps: st.reps, date: s.startedAt };
        const v = e1rm(st.weightKg, st.reps);
        if (!out.bestE1rm || v > out.bestE1rm.value)
          out.bestE1rm = { value: v, weightKg: st.weightKg, reps: st.reps, date: s.startedAt };
        const prev = out.repsAtWeight.get(st.weightKg);
        if (!prev || st.reps > prev.reps) out.repsAtWeight.set(st.weightKg, { reps: st.reps, date: s.startedAt });
      }
    }
  }
  return out;
}

export type PRKind = 'weight' | 'e1rm' | 'reps';

/** PRs a new session set compared with everything before it. */
export function prsInSession(history: Session[], session: Session): { exerciseId: string; kinds: PRKind[] }[] {
  const res: { exerciseId: string; kinds: PRKind[] }[] = [];
  for (const en of session.entries) {
    const before = computePRs(history, en.exerciseId);
    if (!before.heaviest) continue; // first time doing it is not a PR
    const kinds = new Set<PRKind>();
    for (const st of workingSets(en.sets)) {
      if (st.reps <= 0) continue;
      if (st.weightKg > before.heaviest.weightKg) kinds.add('weight');
      if (before.bestE1rm && e1rm(st.weightKg, st.reps) > before.bestE1rm.value + 1e-9) kinds.add('e1rm');
      const r = before.repsAtWeight.get(st.weightKg);
      if (r && st.reps > r.reps) kinds.add('reps');
    }
    if (kinds.size) res.push({ exerciseId: en.exerciseId, kinds: [...kinds] });
  }
  return res;
}
