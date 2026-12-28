// Migrations for gym-data.json. Old files must always load.
// To change the format: bump CURRENT_SCHEMA_VERSION in schema.ts, add `migrations[N]` that turns a
// version N-1 object into version N, and add a test in tests/migrations.test.ts.

import { CURRENT_SCHEMA_VERSION, DEFAULT_SETTINGS, defaultProfile, type GymData, type Program } from './schema';

type Raw = Record<string, any>;

// v2 split the single 'machines' and 'cable' items into one item per machine. These are the machines
// the v1 exercises used, so nobody loses an exercise by upgrading.
const V1_EQUIPMENT: Record<string, string[]> = {
  machines: [
    'smith_machine', 'leg_press', 'hack_squat', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'standing_calf',
    'seated_calf', 'hip_abduction', 'hip_adduction', 'back_extension', 'chest_press', 'pec_deck', 'shoulder_press',
    'lateral_raise', 'row_machine', 'preacher_curl',
  ],
  cable: ['cable', 'lat_pulldown', 'cable_row'],
};

/** migrations[n] upgrades an object from version n-1 to version n. */
export const migrations: Record<number, (d: Raw) => Raw> = {
  // v0 = files written before schemaVersion existed (or hand-written files without it).
  1: (d) => ({ ...d, schemaVersion: 1 }),
  // v2 = one equipment item per machine, saved programs, and the day's name on each session.
  2: (d) => {
    const dayNames = new Map((d.program?.days ?? []).map((x: Raw) => [x.id, x.name]));
    return {
      ...d,
      schemaVersion: 2,
      equipment: [...new Set((d.equipment ?? []).flatMap((e: string) => V1_EQUIPMENT[e] ?? [e]))],
      savedPrograms: [],
      sessions: (d.sessions ?? []).map((s: Raw) => (dayNames.has(s.dayId) ? { ...s, dayName: dayNames.get(s.dayId) } : s)),
    };
  },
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
  const fillProgram = (raw: Raw): Raw => {
    const program: Raw = {
      name: '',
      split: '',
      nextDayIndex: 0,
      deloadUntil: null,
      ...raw,
      lastDeloadAt: raw.lastDeloadAt ?? raw.generatedAt ?? new Date().toISOString(),
      days: (raw.days ?? []).map((day: Raw) => ({
        ...day,
        exercises: (day.exercises ?? []).map((x: Raw) => ({ nextWeightKg: null, targetRir: 2, restSec: 120, ...x })),
      })),
    };
    delete program.weeksSinceDeload; // derived from lastDeloadAt
    return program;
  };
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
    program: d.program ? (fillProgram(d.program) as Program) : null,
    savedPrograms: (d.savedPrograms ?? []).map(fillProgram),
    customExercises: d.customExercises ?? [],
    sessions,
    activeSession: d.activeSession ?? null,
    painFlags: d.painFlags ?? [],
    bodyweightLog: d.bodyweightLog ?? [],
  };
}
