// Migrations for gym-data.json. Old files must always load.
// To change the format: bump CURRENT_SCHEMA_VERSION in schema.ts, add `migrations[N]` that turns a
// version N-1 object into version N, and add a test in tests/migrations.test.ts.

import { CURRENT_SCHEMA_VERSION, DEFAULT_SETTINGS, defaultProfile, type GymData } from './schema';

type Raw = Record<string, any>;

/** migrations[n] upgrades an object from version n-1 to version n. */
export const migrations: Record<number, (d: Raw) => Raw> = {
  // v0 = files written before schemaVersion existed (or hand-written files without it).
  1: (d) => ({ ...d, schemaVersion: 1 }),
};

export class MigrationError extends Error {}

export function migrate(input: unknown): GymData {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw new MigrationError('Data file is not a JSON object.');
  let d: Raw = structuredClone(input as Raw);
  let v = typeof d.schemaVersion === 'number' ? d.schemaVersion : 0;
  if (v > CURRENT_SCHEMA_VERSION)
    throw new MigrationError(
      `This file was written by a newer version of the app (schema ${v}). Update the app to open it.`,
    );
  while (v < CURRENT_SCHEMA_VERSION) {
    const step = migrations[v + 1];
    if (!step) throw new MigrationError(`No migration from schema ${v} to ${v + 1}.`);
    d = step(d);
    v = d.schemaVersion;
  }
  return fillDefaults(d);
}

/** Fills optional fields that a hand-edited file may have left out. Never removes data. */
export function fillDefaults(d: Raw): GymData {
  const profile = { ...defaultProfile(), ...(d.profile ?? {}) };
  profile.preferences = {
    favoriteExercises: profile.preferences?.favoriteExercises ?? [],
    avoidExercises: profile.preferences?.avoidExercises ?? [],
  };
  const settings = {
    ...structuredClone(DEFAULT_SETTINGS),
    ...(d.settings ?? {}),
    incrementsKg: { ...DEFAULT_SETTINGS.incrementsKg, ...(d.settings?.incrementsKg ?? {}) },
  };
  let program = d.program ?? null;
  if (program) {
    program = {
      split: '',
      nextDayIndex: 0,
      deloadUntil: null,
      ...program,
      lastDeloadAt: program.lastDeloadAt ?? program.generatedAt ?? new Date().toISOString(),
      days: (program.days ?? []).map((day: Raw) => ({
        ...day,
        exercises: (day.exercises ?? []).map((x: Raw) => ({ nextWeightKg: null, targetRir: 2, restSec: 120, ...x })),
      })),
    };
    delete program.weeksSinceDeload; // derived from lastDeloadAt
  }
  const sessions = (d.sessions ?? []).map((s: Raw) => ({
    endedAt: null,
    bodyweightKg: null,
    ...s,
    entries: (s.entries ?? []).map((en: Raw) => ({
      note: '',
      ...en,
      sets: (en.sets ?? []).map((st: Raw) => ({ rir: null, warmup: false, restTakenSec: null, ...st })),
    })),
  }));
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile,
    equipment: d.equipment ?? [],
    knownLifts: d.knownLifts ?? [],
    settings,
    program,
    customExercises: d.customExercises ?? [],
    sessions,
    activeSession: d.activeSession ?? null,
    painFlags: d.painFlags ?? [],
    bodyweightLog: d.bodyweightLog ?? [],
  };
}
