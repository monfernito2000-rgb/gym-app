import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../src/data/library';
import type { Experience, Goal } from '../src/data/schema';
import { alternatives, availableExercises, generateProgram } from '../src/engine/generator';
import { EQUIPMENT_PRESETS, GOAL_RULES, MIN_EXERCISES_PER_DAY, SPLITS, WEEKLY_SET_BANDS } from '../src/engine/rules';
import { estimateMinutes, plannedWeeklySets } from '../src/engine/volume';
import { lib, profile } from './helpers';

const NOW = '2026-12-04T10:00:00Z';
const goals: Goal[] = ['strength', 'hypertrophy', 'general'];
const exps: Experience[] = ['beginner', 'intermediate', 'advanced'];

describe('generator: every days × equipment × experience × goal combination', () => {
  for (const days of [2, 3, 4, 5, 6])
    for (const [presetId, preset] of Object.entries(EQUIPMENT_PRESETS))
      for (const experience of exps)
        for (const goal of goals)
          for (const sessionMinutes of [45, 60, 90])
            it(`${days}d ${presetId} ${experience} ${goal} ${sessionMinutes}min`, () => {
              const p = profile({ daysPerWeek: days, experience, goal, sessionMinutes });
              const prog = generateProgram({ profile: p, equipment: preset.equipment, library: LIBRARY, now: NOW });
              const avail = new Set(availableExercises(LIBRARY, preset.equipment, p).map((e) => e.id));
              expect(prog.split).toBe(SPLITS[days].id);
              expect(prog.days).toHaveLength(days);
              const g = GOAL_RULES[goal];
              for (const d of prog.days) {
                expect(d.exercises.length).toBeGreaterThanOrEqual(MIN_EXERCISES_PER_DAY);
                const ids = d.exercises.map((x) => x.exerciseId);
                expect(new Set(ids).size).toBe(ids.length); // no duplicates in a day
                for (const x of d.exercises) {
                  expect(avail.has(x.exerciseId)).toBe(true); // equipment respected
                  expect(x.sets).toBeGreaterThanOrEqual(2);
                  expect(x.sets).toBeLessThanOrEqual(g.setsRange[1]);
                  expect(x.repRange[0]).toBeLessThan(x.repRange[1]);
                  expect(x.restSec).toBeGreaterThan(0);
                }
                // compounds before isolations
                const types = d.exercises.map((x) => lib.get(x.exerciseId)!.type);
                expect(types.indexOf('compound')).toBe(0);
                expect(types.lastIndexOf('compound')).toBeLessThan(types.indexOf('isolation') === -1 ? 99 : types.indexOf('isolation'));
                // fits the session (or sits at the floor of 3 exercises × 2 sets)
                const atFloor = d.exercises.length === MIN_EXERCISES_PER_DAY && d.exercises.every((x) => x.sets <= 2);
                if (!atFloor) expect(estimateMinutes(d.exercises)).toBeLessThanOrEqual(sessionMinutes);
              }
            });
});

describe('generator: volume and preferences', () => {
  it('lands major muscles in the weekly band for a full gym, 4 days, 90 min', () => {
    const p = profile({ daysPerWeek: 4, experience: 'intermediate', goal: 'hypertrophy', sessionMinutes: 90 });
    const prog = generateProgram({ profile: p, equipment: EQUIPMENT_PRESETS.full_gym.equipment, library: LIBRARY, now: NOW });
    const v = plannedWeeklySets(prog.days, lib);
    const [lo, hi] = WEEKLY_SET_BANDS.intermediate;
    for (const m of ['lats', 'upper_back', 'quads', 'hamstrings', 'biceps', 'triceps', 'side_delts'] as const) {
      expect(v[m], m).toBeGreaterThanOrEqual(lo);
      expect(v[m], m).toBeLessThanOrEqual(hi + 1);
    }
  });

  it('rotates variants between day A and day B', () => {
    const p = profile({ daysPerWeek: 2 });
    const prog = generateProgram({ profile: p, equipment: EQUIPMENT_PRESETS.full_gym.equipment, library: LIBRARY, now: NOW });
    expect(prog.days[0].exercises[0].exerciseId).not.toBe(prog.days[1].exercises[0].exerciseId);
  });

  it('respects limitations, avoid list and favorites', () => {
    const p = profile({
      daysPerWeek: 3,
      limitations: ['knee'],
      preferences: { favoriteExercises: ['db_bench'], avoidExercises: ['bench_press'] },
    });
    const prog = generateProgram({ profile: p, equipment: EQUIPMENT_PRESETS.full_gym.equipment, library: LIBRARY, now: NOW });
    const ids = prog.days.flatMap((d) => d.exercises.map((x) => x.exerciseId));
    expect(ids).not.toContain('bench_press');
    expect(ids.some((id) => (lib.get(id)!.stress ?? []).includes('knee'))).toBe(false);
    expect(ids).toContain('db_bench');
  });

  it('keeps manual weights and deload state on regenerate', () => {
    const p = profile({ daysPerWeek: 3 });
    const eq = EQUIPMENT_PRESETS.full_gym.equipment;
    const first = generateProgram({ profile: p, equipment: eq, library: LIBRARY, now: NOW });
    first.days[0].exercises[0].nextWeightKg = 82.5;
    first.lastDeloadAt = '2026-11-01T00:00:00Z';
    const again = generateProgram({ profile: p, equipment: eq, library: LIBRARY, now: NOW, previous: first });
    expect(again.days[0].exercises[0].nextWeightKg).toBe(82.5);
    expect(again.lastDeloadAt).toBe('2026-11-01T00:00:00Z');
  });

  it('offers swaps from the same pattern with available equipment', () => {
    const alts = alternatives('back_squat', LIBRARY, EQUIPMENT_PRESETS.dumbbells.equipment, profile());
    expect(alts.length).toBeGreaterThan(0);
    for (const a of alts) {
      expect(a.pattern).toBe('squat');
      expect(a.equipment.every((e) => EQUIPMENT_PRESETS.dumbbells.equipment.includes(e))).toBe(true);
    }
  });
});

describe('library', () => {
  it('has ~100 exercises with valid ids and muscles', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(80);
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
  });
});
