import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../src/data/library';
import { MigrationError, migrate, migrations } from '../src/data/migrations';
import { CURRENT_SCHEMA_VERSION, emptyData, validate, type GymData } from '../src/data/schema';
import { ImportError, loadData, parseImport, saveData, toJson, wipe } from '../src/data/store';
import { availableExercises, generateProgram } from '../src/engine/generator';
import { createProgram } from '../src/engine/programs';
import { EQUIPMENT_PRESETS } from '../src/engine/rules';
import { profile, session } from './helpers';

function richData(): GymData {
  const d = emptyData();
  d.profile = profile({ name: 'Me', daysPerWeek: 4, goal: 'strength', experience: 'intermediate', limitations: ['shoulder', 'old ankle sprain'] });
  d.equipment = EQUIPMENT_PRESETS.full_gym.equipment;
  d.knownLifts = [{ exerciseId: 'back_squat', weightKg: 100, reps: 5, date: '2026-11-28' }];
  d.program = generateProgram({ profile: d.profile, equipment: d.equipment, library: LIBRARY, now: '2026-12-01T10:00:00Z' });
  d.program.days[0].exercises[0].nextWeightKg = 82.5;
  d.sessions = [
    session('2026-12-01T18:04:00Z', 'back_squat', [[80, 8, 2], [80, 8, 1]]),
    session('2026-12-03T18:04:00Z', 'bench_press', [[60, 5, null as unknown as number]], { bodyweightKg: 81.2 }),
  ];
  d.sessions[0].entries[0].sets.unshift({ weightKg: 20, reps: 10, rir: null, warmup: true, restTakenSec: 60, completedAt: '2026-12-01T18:05:00Z' });
  d.savedPrograms = [createProgram({ name: 'Mine', days: [{ template: 'legs', name: 'Leg day' }], now: '2026-12-02T10:00:00Z' })];
  d.painFlags = [{ exerciseId: 'ohp', at: '2026-12-03T18:30:00Z', resolved: false }];
  d.bodyweightLog = [{ date: '2026-12-03', kg: 81.2 }];
  d.activeSession = null;
  return d;
}

describe('export → wipe → import restores everything identically', () => {
  it('round-trips through IndexedDB and the JSON file', async () => {
    const original = richData();
    await saveData(original);
    const loaded = await loadData();
    expect(loaded).toEqual(original);

    const exported = toJson(loaded!);
    await wipe();
    expect(await loadData()).toBeNull();

    const imported = parseImport(exported);
    await saveData(imported);
    const restored = await loadData();
    expect(restored).toEqual(original);
    expect(toJson(restored!)).toBe(exported); // byte-identical file
  });

  it('keeps an in-progress session across save/load (crash safety)', async () => {
    const d = richData();
    d.activeSession = {
      id: 's1', dayId: 'U1', dayIndex: 0, startedAt: '2026-12-04T10:00:00Z', pausedAt: null, pausedTotalSec: 0,
      deload: false, bodyweightKg: null, currentEntry: 0, restTimer: { startedAt: '2026-12-04T10:05:00Z', endsAt: '2026-12-04T10:08:00Z', durationSec: 180, entryIndex: 0, setIndex: 0 },
      entries: [{
        exerciseId: 'bench_press', note: '', sets: [{ weightKg: 60, reps: 5, rir: 2, warmup: false, restTakenSec: null, completedAt: '2026-12-04T10:05:00Z' }],
        prescription: { exerciseId: 'bench_press', sets: 3, repRange: [3, 6], targetReps: [3, 3, 3], weightKg: 60, targetRir: 2, restSec: 180, kind: 'hold', why: 'x' },
        planned: [{ weightKg: 60, reps: 3, warmup: false }],
      }],
    };
    await saveData(d);
    expect((await loadData())!.activeSession).toEqual(d.activeSession);
  });
});

describe('import validation', () => {
  it('rejects non-JSON and malformed files with readable errors', () => {
    expect(() => parseImport('not json')).toThrow(ImportError);
    expect(() => parseImport('[]')).toThrow(/not a JSON object/);
    expect(() => parseImport(JSON.stringify({ schemaVersion: 1, sessions: 'x' }))).toThrow(/sessions/);
  });
  it('refuses files from a newer app version', () => {
    expect(() => migrate({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toThrow(MigrationError);
  });
});

describe('migrations', () => {
  it('has a step for every version up to the current one', () => {
    for (let v = 1; v <= CURRENT_SCHEMA_VERSION; v++) expect(typeof migrations[v]).toBe('function');
  });
  it('v1 → v2: keeps every exercise, the program and history, and names past sessions', () => {
    const program = {
      generatedAt: '2026-12-01T10:00:00Z', split: 'full_body_abc', nextDayIndex: 1, lastDeloadAt: '2026-12-01T10:00:00Z', deloadUntil: null,
      days: [{ id: 'A', name: 'Full body A', exercises: [{ exerciseId: 'leg_press', sets: 3, repRange: [6, 10], targetRir: 2, restSec: 150, nextWeightKg: 120 }] }],
    };
    const logged = session('2026-12-01T18:04:00Z', 'leg_press', [[110, 8, 2]]);
    const m = parseImport(JSON.stringify({
      schemaVersion: 1, profile: profile(), settings: {}, knownLifts: [], customExercises: [],
      equipment: ['barbell', 'squat_rack', 'bench', 'dumbbells', 'cable', 'pullup_bar', 'dip_bars', 'machines'],
      program, sessions: [logged],
    }));
    expect(m.schemaVersion).toBe(2);
    expect(m.program).toEqual({ ...program, name: '' });
    expect(m.savedPrograms).toEqual([]);
    expect(m.sessions).toEqual([{ ...logged, dayName: 'Full body A' }]);
    // All 100 exercises of the v1 library are still available to someone who had everything.
    const added = [
      'machine_incline_press', 't_bar_row', 'machine_hip_thrust', 'machine_glute_kickback', 'machine_triceps_press',
      'machine_triceps_ext', 'machine_crunch',
    ];
    const ids = new Set(availableExercises(LIBRARY, m.equipment, m.profile).map((e) => e.id));
    expect(LIBRARY.filter((e) => !ids.has(e.id)).map((e) => e.id).sort()).toEqual([...added].sort());
  });
  it('v1 → v2: a gym without machines or cables gains none', () => {
    expect(migrate({ schemaVersion: 1, equipment: ['dumbbells', 'bench'] }).equipment).toEqual(['dumbbells', 'bench']);
  });
  it('loads a v0 file (no schemaVersion) and the brief example file', () => {
    const v0 = { profile: { goal: 'strength', experience: 'beginner', daysPerWeek: 3, sessionMinutes: 60, limitations: [] }, sessions: [] };
    const m = migrate(v0);
    expect(m.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(validate(m)).toEqual([]);

    // The example from the project brief (§6), including the old weeksSinceDeload field.
    const brief = {
      schemaVersion: 1,
      profile: { name: '', birthYear: null, heightCm: null, bodyweightKg: null, experience: 'beginner', goal: 'hypertrophy', daysPerWeek: 3, sessionMinutes: 60, limitations: ['example: avoid behind-the-neck pressing'], preferences: { favoriteExercises: [], avoidExercises: [] } },
      equipment: ['barbell', 'squat_rack', 'bench', 'dumbbells', 'cable', 'pullup_bar', 'machines'],
      knownLifts: [{ exerciseId: 'back_squat', weightKg: 80, reps: 5, date: '2026-11-28' }],
      settings: { units: 'kg', incrementsKg: { barbell_lower: 5, barbell_upper: 2.5, dumbbell: 2, machine: 2.5 }, autoStartRestTimer: true, keepScreenOn: true, deloadEveryWeeks: 6, backupReminderEverySessions: 5 },
      program: { generatedAt: '2026-12-01T10:00:00Z', split: 'full_body_abc', nextDayIndex: 1, weeksSinceDeload: 2, days: [{ id: 'A', name: 'Full body A', exercises: [{ exerciseId: 'back_squat', sets: 3, repRange: [6, 8], targetRir: 2, restSec: 150, nextWeightKg: 82.5 }] }] },
      customExercises: [],
      sessions: [{ id: '2026-12-01T18:04:00Z', dayId: 'A', startedAt: '2026-12-01T18:04:00Z', endedAt: '2026-12-01T19:02:00Z', bodyweightKg: null, entries: [{ exerciseId: 'back_squat', sets: [{ weightKg: 80, reps: 8, rir: 2, warmup: false, restTakenSec: 155 }], note: '' }] }],
    };
    const b = parseImport(JSON.stringify(brief));
    expect(b.program!.lastDeloadAt).toBe('2026-12-01T10:00:00Z');
    expect(b.settings.linearProgression).toBe(false);
    expect(b.sessions[0].entries[0].sets[0].weightKg).toBe(80);
    expect(b.program!.days[0].exercises[0].nextWeightKg).toBe(82.5);
  });
});
