import { describe, expect, it } from 'vitest';
import type { ProgramExercise } from '../src/data/schema';
import { deloadStatus, plannedSetsFor, prescribe, skipDeload, startDeload } from '../src/engine/progression';
import { generateProgram } from '../src/engine/generator';
import { LIBRARY } from '../src/data/library';
import { ex, profile, session, settings } from './helpers';

const squat: ProgramExercise = { exerciseId: 'back_squat', sets: 3, repRange: [6, 8], targetRir: 2, restSec: 150, nextWeightKg: null };
const bench: ProgramExercise = { ...squat, exerciseId: 'bench_press' };
const NOW = '2026-12-04T10:00:00Z';
const run = (pe: ProgramExercise, sessions: ReturnType<typeof session>[], extra: Partial<Parameters<typeof prescribe>[0]> = {}) =>
  prescribe({ pe, ex: ex(pe.exerciseId), sessions, settings, knownLifts: [], now: NOW, deload: false, ...extra });

describe('double progression', () => {
  it('increase: all sets at the top of the range → + smallest increment, reps reset to low', () => {
    const p = run(squat, [session('2026-12-02T18:00:00Z', 'back_squat', [[80, 8, 2], [80, 8, 2], [80, 8, 3]])]);
    expect(p.kind).toBe('increase');
    expect(p.weightKg).toBe(85); // barbell lower body: +5 kg
    expect(p.targetReps).toEqual([6, 6, 6]);
    expect(p.why).toContain('3×8');
    const b = run(bench, [session('2026-12-02T18:00:00Z', 'bench_press', [[60, 8], [60, 8], [60, 8]])]);
    expect(b.weightKg).toBe(62.5); // barbell upper body: +2.5 kg
  });

  it('no increase when the top was reached below target RIR (too hard)', () => {
    const p = run(squat, [session('2026-12-02T18:00:00Z', 'back_squat', [[80, 8, 0], [80, 8, 0], [80, 8, 0]])]);
    expect(p.kind).toBe('hold');
    expect(p.weightKg).toBe(80);
  });

  it('hold: reps inside the range → same load, +1 rep on some sets', () => {
    const p = run(squat, [session('2026-12-02T18:00:00Z', 'back_squat', [[80, 7], [80, 6], [80, 6]])]);
    expect(p.kind).toBe('hold');
    expect(p.weightKg).toBe(80);
    expect(p.targetReps.reduce((a, b) => a + b, 0)).toBeGreaterThan(19);
    expect(Math.max(...p.targetReps)).toBeLessThanOrEqual(8);
  });

  it('one miss (2+ sets below low) → hold the load', () => {
    const p = run(squat, [session('2026-12-02T18:00:00Z', 'back_squat', [[80, 6], [80, 5], [80, 4]])]);
    expect(p.kind).toBe('hold');
    expect(p.weightKg).toBe(80);
  });

  it('stall: misses 2 sessions in a row at the same load → −10%', () => {
    const p = run(squat, [
      session('2026-11-30T18:00:00Z', 'back_squat', [[100, 5], [100, 5], [100, 6]]),
      session('2026-12-02T18:00:00Z', 'back_squat', [[100, 6], [100, 5], [100, 4]]),
    ]);
    expect(p.kind).toBe('stall');
    expect(p.weightKg).toBe(90);
  });

  it('beginner linear progression adds load whenever all sets are completed', () => {
    const p = run(squat, [session('2026-12-02T18:00:00Z', 'back_squat', [[60, 6], [60, 6], [60, 7]])], {
      settings: { ...settings, linearProgression: true },
    });
    expect(p.kind).toBe('increase');
    expect(p.weightKg).toBe(65);
  });

  it('dumbbells use the dumbbell increment', () => {
    const pe = { ...squat, exerciseId: 'db_bench' };
    const p = run(pe, [session('2026-12-02T18:00:00Z', 'db_bench', [[24, 8], [24, 8], [24, 8]])]);
    expect(p.weightKg).toBe(26);
  });
});

describe('deload', () => {
  it('deload session: ~50% of the sets, load −10%', () => {
    const p = run(squat, [session('2026-12-02T18:00:00Z', 'back_squat', [[100, 8], [100, 8], [100, 8]])], { deload: true });
    expect(p.kind).toBe('deload');
    expect(p.sets).toBe(2);
    expect(p.weightKg).toBe(90);
  });

  it('deload sessions are ignored by progression', () => {
    const p = run(squat, [
      session('2026-11-25T18:00:00Z', 'back_squat', [[100, 7], [100, 7], [100, 7]]),
      session('2026-12-02T18:00:00Z', 'back_squat', [[90, 6], [90, 6]], { deload: true }),
    ]);
    expect(p.weightKg).toBe(100);
  });

  it('is due after N weeks, or when 3 exercises stall; can start or be postponed', () => {
    const prog = generateProgram({ profile: profile(), equipment: ['barbell', 'squat_rack', 'bench', 'dumbbells'], library: LIBRARY, now: '2026-10-01T00:00:00Z' });
    const due = deloadStatus(prog, settings, NOW, 0);
    expect(due.due).toBe(true);
    const fresh = { ...prog, lastDeloadAt: '2026-11-20T00:00:00Z' };
    expect(deloadStatus(fresh, settings, NOW, 0).due).toBe(false);
    expect(deloadStatus(fresh, settings, NOW, 3).due).toBe(true);
    const started = startDeload(prog, NOW);
    const st = deloadStatus(started, settings, '2026-12-06T00:00:00Z', 0);
    expect(st.active).toBe(true);
    expect(deloadStatus(started, settings, '2026-12-12T00:00:00Z', 0).active).toBe(false);
    const postponed = skipDeload(prog, settings, NOW);
    expect(deloadStatus(postponed, settings, NOW, 0).due).toBe(false);
    expect(deloadStatus(postponed, settings, '2026-12-12T00:00:00Z', 0).due).toBe(true);
  });
});

describe('return from a break', () => {
  it('14–28 days off → −10%', () => {
    const p = run(squat, [session('2026-11-15T18:00:00Z', 'back_squat', [[100, 8], [100, 8], [100, 8]])]);
    expect(p.kind).toBe('return');
    expect(p.weightKg).toBe(90);
  });
  it('more than 28 days off → −20%', () => {
    const p = run(squat, [session('2026-10-20T18:00:00Z', 'back_squat', [[100, 8], [100, 8], [100, 8]])]);
    expect(p.kind).toBe('return');
    expect(p.weightKg).toBe(80);
  });
  it('the gap is measured from the last session of any exercise', () => {
    const p = run(squat, [
      session('2026-11-01T18:00:00Z', 'back_squat', [[100, 7], [100, 7], [100, 7]]),
      session('2026-12-02T18:00:00Z', 'bench_press', [[60, 8]]),
    ]);
    expect(p.kind).toBe('hold');
  });
});

describe('starting weights', () => {
  it('calibration when nothing is known', () => {
    const p = run(squat, []);
    expect(p.kind).toBe('calibration');
    expect(p.weightKg).toBeNull();
    expect(p.targetRir).toBe(3);
    const planned = plannedSetsFor(p, ex('back_squat'), false);
    expect(planned.every((s) => s.weightKg === 40)).toBe(true); // sensible stepper start
  });
  it('calibration teaches the engine: the next session progresses from it', () => {
    const p = run(squat, [session('2026-12-02T18:00:00Z', 'back_squat', [[70, 6, 3], [70, 7, 3], [70, 6, 3]])]);
    expect(p.kind).toBe('hold');
    expect(p.weightKg).toBe(70);
  });
  it('known lift → start from estimated 1RM', () => {
    const p = run(squat, [], { knownLifts: [{ exerciseId: 'back_squat', weightKg: 100, reps: 5, date: '2026-11-01' }] });
    expect(p.kind).toBe('start');
    // e1RM 116.7 → 6 reps @ RIR 2 → 116.7 / (1 + 8/30) ≈ 92.1 → floor to 5 kg = 90
    expect(p.weightKg).toBe(90);
  });
  it('a manual next weight overrides the engine', () => {
    const p = run({ ...squat, nextWeightKg: 82.5 }, [session('2026-12-02T18:00:00Z', 'back_squat', [[80, 8], [80, 8], [80, 8]])]);
    expect(p.kind).toBe('override');
    expect(p.weightKg).toBe(82.5);
  });
});

describe('bodyweight', () => {
  const pu: ProgramExercise = { exerciseId: 'pull_up', sets: 3, repRange: [6, 10], targetRir: 2, restSec: 150, nextWeightKg: null };
  it('progresses reps, then suggests load or a harder variant', () => {
    const mid = run(pu, [session('2026-12-02T18:00:00Z', 'pull_up', [[0, 8], [0, 7], [0, 6]])]);
    expect(mid.weightKg).toBe(0);
    expect(mid.targetReps.reduce((a, b) => a + b)).toBeGreaterThan(21);
    const top = run(pu, [session('2026-12-02T18:00:00Z', 'pull_up', [[0, 10], [0, 10], [0, 10]])]);
    expect(top.why).toMatch(/add load|harder variant/);
    const loaded = run(pu, [session('2026-12-02T18:00:00Z', 'pull_up', [[5, 10], [5, 10], [5, 10]])]);
    expect(loaded.kind).toBe('increase');
    expect(loaded.weightKg).toBe(7.5);
  });
});
