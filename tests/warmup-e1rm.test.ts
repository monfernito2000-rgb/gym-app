import { describe, expect, it } from 'vitest';
import { computePRs, e1rm, prsInSession, weightForReps } from '../src/engine/e1rm';
import { warmupSets } from '../src/engine/warmup';
import { ex, session } from './helpers';

describe('e1RM (Epley)', () => {
  it('computes weight × (1 + reps/30)', () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.667, 2);
    expect(e1rm(100, 1)).toBe(100);
    expect(weightForReps(e1rm(100, 5), 5)).toBeCloseTo(100, 6);
  });
  it('finds PRs and new PRs in a session', () => {
    const hist = [session('2026-11-01T10:00:00Z', 'bench_press', [[60, 8], [60, 7]])];
    const pr = computePRs(hist, 'bench_press');
    expect(pr.heaviest?.weightKg).toBe(60);
    expect(pr.repsAtWeight.get(60)?.reps).toBe(8);
    const next = session('2026-11-03T10:00:00Z', 'bench_press', [[62.5, 6], [60, 9]]);
    const found = prsInSession(hist, next);
    expect(found[0].kinds.sort()).toEqual(['e1rm', 'reps', 'weight']);
  });
});

describe('warm-up', () => {
  it('builds bar → 60% → 75% → ~88% rounded to plates', () => {
    const w = warmupSets(ex('back_squat'), 100);
    expect(w.map((s) => s.weightKg)).toEqual([40, 60, 75, 87.5]);
    expect(w.map((s) => s.reps)).toEqual([8, 5, 3, 1]);
    expect(w.every((s) => s.warmup)).toBe(true);
  });
  it('uses the empty bar as the floor and skips duplicates', () => {
    const w = warmupSets(ex('bench_press'), 40);
    expect(w[0].weightKg).toBe(20);
    expect(new Set(w.map((s) => s.weightKg)).size).toBe(w.length);
    expect(Math.max(...w.map((s) => s.weightKg!))).toBeLessThan(40);
  });
  it('no warm-ups for isolations or bodyweight', () => {
    expect(warmupSets(ex('db_curl'), 15)).toEqual([]);
    expect(warmupSets(ex('pull_up'), 0)).toEqual([]);
  });
});
