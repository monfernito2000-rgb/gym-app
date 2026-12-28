import { describe, expect, it } from 'vitest';
import { EQUIPMENT_GROUPS, LIBRARY } from '../src/data/library';
import { BUILT_IN_EQUIPMENT, emptyData, type GymData } from '../src/data/schema';
import { availableExercises, generateProgram } from '../src/engine/generator';
import {
  addDay, createProgram, customMachine, isExerciseUsed, moveDay, removeDay, suggestExercises, switchProgram, uniqueName,
  useGeneratedProgram, useSavedProgram,
} from '../src/engine/programs';
import { DAY_TEMPLATES, DEFAULT_CUSTOM_DAYS, EQUIPMENT_PRESETS } from '../src/engine/rules';
import { buildActiveSession, finishSession } from '../src/engine/session';
import { plannedWeeklySets } from '../src/engine/volume';
import { lib, profile } from './helpers';

const NOW = '2026-12-28T10:00:00Z';
const full = EQUIPMENT_PRESETS.full_gym.equipment;
const suggest = { profile: profile(), equipment: full, library: LIBRARY };
const days = DEFAULT_CUSTOM_DAYS.map((t) => ({ template: t, name: DAY_TEMPLATES[t].name }));
const own = (withExercises = true) => createProgram({ name: 'Split', days, now: NOW, suggest: withExercises ? suggest : undefined });

function dataWith(program: GymData['program']): GymData {
  return { ...emptyData(), profile: profile(), equipment: full, program };
}

describe('making your own program', () => {
  it('starts as empty leg, arm and body days', () => {
    const p = own(false);
    expect(p.days.map((d) => d.name)).toEqual(['Leg day', 'Arm day', 'Body day']);
    expect(p.days.every((d) => d.exercises.length === 0)).toBe(true);
    expect(new Set(p.days.map((d) => d.id)).size).toBe(3);
  });

  it('falls back to default names when left blank', () => {
    const p = createProgram({ name: ' ', days: [{ template: 'legs', name: '' }], now: NOW });
    expect([p.name, p.days[0].name]).toEqual(['My program', 'Leg day']);
  });

  for (const [id, t] of Object.entries(DAY_TEMPLATES))
    for (const [presetId, preset] of Object.entries(EQUIPMENT_PRESETS))
      it(`suggests only fitting exercises: ${id}, ${presetId}`, () => {
        const xs = suggestExercises(id, { ...suggest, equipment: preset.equipment });
        const ok = new Set(availableExercises(LIBRARY, preset.equipment, suggest.profile).map((e) => e.id));
        expect(new Set(xs.map((x) => x.exerciseId)).size).toBe(xs.length);
        for (const x of xs) {
          expect(ok.has(x.exerciseId)).toBe(true);
          expect('role' in x).toBe(false);
          expect(lib.get(x.exerciseId)!.primaryMuscles.some((m) => t.muscles.includes(m) || id === 'legs')).toBe(true);
        }
        if (presetId === 'full_gym' && id !== 'blank') expect(xs.length).toBeGreaterThanOrEqual(3);
      });

  it('suggests different exercises for a second day of the same type', () => {
    const p = createProgram({ name: '', days: [{ template: 'legs', name: 'A' }, { template: 'legs', name: 'B' }], now: NOW, suggest });
    expect(p.days[0].exercises[0].exerciseId).not.toBe(p.days[1].exercises[0].exerciseId);
  });

  it('scales weekly sets to how often you train', () => {
    const p = own();
    const once = plannedWeeklySets(p.days, lib);
    expect(plannedWeeklySets(p.days, lib, 6).biceps).toBeCloseTo(once.biceps! * 2);
  });
});

describe('switching programs', () => {
  const generated = { ...generateProgram({ ...suggest, now: '2026-12-01T10:00:00Z' }), lastDeloadAt: '2026-12-20T00:00:00Z' };

  it('keeps the old program and the deload timing, and can switch back', () => {
    const a = switchProgram(dataWith(generated), own());
    expect(a.program!.name).toBe('Split');
    expect(a.program!.lastDeloadAt).toBe(generated.lastDeloadAt);
    expect(a.savedPrograms).toEqual([generated]);
    const b = useSavedProgram(a, 0);
    expect(b.program).toEqual(generated);
    expect(b.savedPrograms.map((p) => p.name)).toEqual(['Split']);
  });

  it('never lets a generated program overwrite your own', () => {
    expect(useGeneratedProgram(dataWith(own()), generated).savedPrograms.map((p) => p.name)).toEqual(['Split']);
    expect(useGeneratedProgram(dataWith(generated), generated).savedPrograms).toEqual([]);
  });

  it('finishing a workout after switching programs leaves the new rotation alone', () => {
    const d = dataWith(generated);
    d.activeSession = buildActiveSession(d, lib, NOW);
    d.activeSession.entries[0].sets.push({ weightKg: 50, reps: 8, rir: 2, warmup: false, restTakenSec: null });
    const { data, session } = finishSession(switchProgram(d, own()), '2026-12-28T11:00:00Z');
    expect(data.program!.nextDayIndex).toBe(0);
    expect(session.dayName).toBe('Full body A');
  });

  it('refuses to start a day without exercises', () => {
    expect(() => buildActiveSession(dataWith(own(false)), lib, NOW)).toThrow(/no exercises/);
  });
});

describe('editing days', () => {
  it('keeps the same next day when days move, and moves on when it is deleted', () => {
    const p = { ...own(), nextDayIndex: 1 };
    expect(moveDay(p, 1, 0).nextDayIndex).toBe(0);
    expect(moveDay(p, 0, 2).days.map((d) => d.name)).toEqual(['Arm day', 'Body day', 'Leg day']);
    expect(removeDay(p, 0).nextDayIndex).toBe(0);
    const gone = removeDay(p, 1);
    expect(gone.days[gone.nextDayIndex].name).toBe('Body day');
    expect(removeDay({ ...p, nextDayIndex: 2 }, 2).nextDayIndex).toBe(0);
  });
  it('never deletes the last day, and numbers repeated names', () => {
    const one = createProgram({ name: '', days: [days[0]], now: NOW });
    expect(removeDay(one, 0).days).toHaveLength(1);
    expect(addDay(one, 'legs', '2026-12-28T10:00:01Z').days.map((d) => d.name)).toEqual(['Leg day', 'Leg day 2']);
    expect(uniqueName('x', ['x', 'x 2'])).toBe('x 3');
  });
});

describe('your gym', () => {
  it('lists every built-in item once, and every exercise needs only listed items', () => {
    const listed = EQUIPMENT_GROUPS.flatMap((g) => Object.keys(g.items));
    expect([...listed].sort()).toEqual([...BUILT_IN_EQUIPMENT].sort());
    for (const e of LIBRARY) for (const q of e.equipment) expect(listed).toContain(q);
    // No dead entries: each machine unlocks at least one exercise.
    for (const q of listed) expect(LIBRARY.some((e) => (e.equipment as string[]).includes(q)), q).toBe(true);
  });
  it('unticking a machine hides only its exercises', () => {
    const ids = availableExercises(LIBRARY, full.filter((e) => e !== 'leg_press'), profile()).map((e) => e.id);
    expect(ids).not.toContain('leg_press');
    expect(ids).toContain('leg_extension');
  });
  it('offers a machine you added while it is ticked, and protects it once used', () => {
    const m = customMachine({ id: 'custom_1', name: ' Pendulum squat ', muscle: 'quads', compound: true });
    expect(m).toMatchObject({ name: 'Pendulum squat', pattern: 'squat', type: 'compound' });
    expect(customMachine({ id: 'custom_2', name: 'x', muscle: 'biceps', compound: true }).type).toBe('isolation');
    const all = [...LIBRARY, m];
    expect(availableExercises(all, ['custom_1'], profile()).some((e) => e.id === 'custom_1')).toBe(true);
    expect(availableExercises(all, full, profile()).some((e) => e.id === 'custom_1')).toBe(false);
    const d = dataWith(own());
    expect(isExerciseUsed(d, 'custom_1')).toBe(false);
    d.program!.days[0].exercises.push({ exerciseId: 'custom_1', sets: 3, repRange: [6, 10], targetRir: 2, restSec: 150, nextWeightKg: null });
    expect(isExerciseUsed(d, 'custom_1')).toBe(true);
  });
});
