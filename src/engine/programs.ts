// Programs you make yourself: create, fill, switch between and edit their days.
// Pure: no UI, no I/O. Functions return new objects and never change their input.

import type { Equipment, Exercise, GymData, Muscle, Profile, Program, ProgramDay, ProgramExercise } from '../data/schema';
import { availableExercises, buildDay, fitSessionLength } from './generator';
import { COMPOUND_PATTERN, CUSTOM_EXERCISE_PRIORITY, DAY_TEMPLATES } from './rules';

export const CUSTOM_SPLIT = 'custom';

export interface SuggestInput {
  profile: Profile;
  equipment: Equipment[];
  library: Exercise[];
}

/** Exercises for a day type, fitted to the session length. `others` = the program's other days, for variety. */
export function suggestExercises(template: string, inp: SuggestInput, others: ProgramDay[] = []): ProgramExercise[] {
  const { profile, equipment, library } = inp;
  const usage = new Map<string, number>();
  for (const d of others) for (const x of d.exercises) usage.set(x.exerciseId, (usage.get(x.exerciseId) ?? 0) + 1);
  const exs = buildDay(
    DAY_TEMPLATES[template]?.slots ?? [],
    availableExercises(library, equipment, profile),
    usage,
    new Set(profile.preferences.favoriteExercises),
    profile.goal,
  );
  fitSessionLength(exs, profile.goal, profile.sessionMinutes);
  return exs.map(({ role: _role, ...x }) => x);
}

/** `name`, or `name 2`, `name 3`… when it is already taken. */
export function uniqueName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name;
  let n = 2;
  while (taken.includes(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

/** Ids are unique across programs, so a session always points at the day it was trained from. */
const dayId = (now: string, i: number) => `day-${Date.parse(now).toString(36)}-${i}`;

export function createProgram(
  opts: { name: string; days: { template: string; name: string }[]; now: string; suggest?: SuggestInput },
): Program {
  const days: ProgramDay[] = [];
  opts.days.forEach(({ template, name }, i) => {
    const exercises = opts.suggest ? suggestExercises(template, opts.suggest, days) : [];
    const fallback = DAY_TEMPLATES[template]?.name ?? DAY_TEMPLATES.blank.name;
    days.push({ id: dayId(opts.now, i), name: name.trim() || fallback, template, exercises });
  });
  return {
    generatedAt: opts.now,
    name: opts.name.trim() || 'My program',
    split: CUSTOM_SPLIT,
    nextDayIndex: 0,
    lastDeloadAt: opts.now,
    deloadUntil: null,
    days,
  };
}

/** Start using `next`. The current program is kept in savedPrograms, and deload timing carries over. */
export function switchProgram(data: GymData, next: Program): GymData {
  const cur = data.program;
  return {
    ...data,
    program: cur ? { ...next, lastDeloadAt: cur.lastDeloadAt, deloadUntil: cur.deloadUntil } : next,
    savedPrograms: cur ? [cur, ...data.savedPrograms] : data.savedPrograms,
  };
}

export function useSavedProgram(data: GymData, index: number): GymData {
  const next = data.savedPrograms[index];
  return switchProgram({ ...data, savedPrograms: data.savedPrograms.filter((_, i) => i !== index) }, next);
}

/** Put a newly generated program in place. One you made yourself is saved first; a generated one is replaced. */
export function useGeneratedProgram(data: GymData, next: Program): GymData {
  return data.program?.split === CUSTOM_SPLIT ? switchProgram(data, next) : { ...data, program: next };
}

// ---------- editing days (the next day to train stays the same day) ----------

function withDays(p: Program, days: ProgramDay[]): Program {
  const nextId = p.days[p.nextDayIndex]?.id;
  const i = days.findIndex((d) => d.id === nextId);
  return { ...p, days, nextDayIndex: i >= 0 ? i : p.nextDayIndex % days.length };
}

export function addDay(p: Program, template: string, now: string): Program {
  const name = uniqueName(DAY_TEMPLATES[template].name, p.days.map((d) => d.name));
  return withDays(p, [...p.days, { id: dayId(now, p.days.length), name, template, exercises: [] }]);
}

export function moveDay(p: Program, from: number, to: number): Program {
  if (to < 0 || to >= p.days.length) return p;
  const days = [...p.days];
  days.splice(to, 0, ...days.splice(from, 1));
  return withDays(p, days);
}

/** A program always keeps at least one day. */
export function removeDay(p: Program, index: number): Program {
  return p.days.length <= 1 ? p : withDays(p, p.days.filter((_, i) => i !== index));
}

// ---------- your gym ----------

export function hasEquipment(ex: Exercise, equipment: Equipment[]): boolean {
  return ex.equipment.every((e) => equipment.includes(e));
}

/** A machine that isn't in the built-in list, as an exercise that needs itself. */
export function customMachine(opts: { id: `custom_${string}`; name: string; muscle: Muscle; compound: boolean }): Exercise {
  const pattern = opts.muscle === 'abs' ? 'core' : ((opts.compound && COMPOUND_PATTERN[opts.muscle]) || 'isolation');
  return {
    id: opts.id,
    name: opts.name.trim(),
    pattern,
    type: pattern === 'isolation' || pattern === 'core' ? 'isolation' : 'compound',
    loadType: 'machine',
    equipment: [opts.id],
    primaryMuscles: [opts.muscle],
    secondaryMuscles: [],
    unilateral: false,
    priority: CUSTOM_EXERCISE_PRIORITY,
  };
}

/** Is this exercise in a program or a workout? Then it can be unticked but not deleted. */
export function isExerciseUsed(data: GymData, id: string): boolean {
  const programs = [...(data.program ? [data.program] : []), ...data.savedPrograms];
  return (
    programs.some((p) => p.days.some((d) => d.exercises.some((x) => x.exerciseId === id))) ||
    data.sessions.some((s) => s.entries.some((e) => e.exerciseId === id)) ||
    !!data.activeSession?.entries.some((e) => e.exerciseId === id)
  );
}
