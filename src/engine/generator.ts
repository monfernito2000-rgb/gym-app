// Profile → program (§4.2, §5.1–5.4). Pure: no UI, no I/O.

import type {
  Equipment, Exercise, Experience, Goal, Muscle, Pattern, Profile, Program, ProgramDay, ProgramExercise,
} from '../data/schema';
import {
  BALANCED_MUSCLES, GOAL_RULES, METRES_RANGE, MIN_EXERCISES_PER_DAY, REST, SECONDS_RANGE, SPLITS,
  WEEKLY_SET_BANDS, WORK_SECONDS_PER_SET, daySlots, type Slot, type SlotRole,
} from './rules';
import { estimateMinutes, plannedWeeklySets } from './volume';

export interface GeneratorInput {
  profile: Profile;
  equipment: Equipment[];
  library: Exercise[];
  now: string;
  /** Keep manual weights and deload state when regenerating. */
  previous?: Program | null;
}

/** Exercises usable with this equipment, avoid list and limitations. */
export function availableExercises(lib: Exercise[], equipment: Equipment[], profile: Profile): Exercise[] {
  const eq = new Set(equipment);
  const avoid = new Set(profile.preferences.avoidExercises);
  const lim = new Set(profile.limitations);
  return lib.filter(
    (e) =>
      e.equipment.every((x) => eq.has(x)) &&
      !avoid.has(e.id) &&
      !(e.stress ?? []).some((s) => lim.has(s)),
  );
}

export function repRangeFor(ex: Exercise, goal: Goal): [number, number] {
  if (ex.repUnit === 'sec') return [...SECONDS_RANGE];
  if (ex.repUnit === 'm') return [...METRES_RANGE];
  const g = GOAL_RULES[goal];
  return ex.type === 'isolation' ? [...g.isolationReps] : [...g.compoundReps];
}

export function restFor(ex: Exercise, repRange: [number, number]): number {
  if (ex.type === 'isolation') return REST.isolation;
  return repRange[1] <= REST.heavyRepCeiling ? REST.heavyCompound : REST.compound;
}

export function rirFor(ex: Exercise, goal: Goal): number {
  const g = GOAL_RULES[goal];
  return ex.type === 'isolation' ? g.rirIsolation : g.rirCompound;
}

export function prescriptionFor(ex: Exercise, goal: Goal, role: SlotRole): ProgramExercise {
  const repRange = repRangeFor(ex, goal);
  return {
    exerciseId: ex.id,
    sets: GOAL_RULES[goal].defaultSets[role],
    repRange,
    targetRir: rirFor(ex, goal),
    restSec: restFor(ex, repRange),
    nextWeightKg: null,
  };
}

function matches(ex: Exercise, pattern: Pattern, muscle?: Muscle): boolean {
  return ex.pattern === pattern && (!muscle || ex.primaryMuscles.includes(muscle));
}

function pick(
  slot: Slot,
  pool: Exercise[],
  usedInDay: Set<string>,
  usage: Map<string, number>,
  favorites: Set<string>,
): Exercise | null {
  const tries: ((e: Exercise) => boolean)[] = [(e) => matches(e, slot.pattern, slot.muscle)];
  // An isolation slot with nothing available may be covered by any exercise hitting that muscle.
  if (slot.muscle) tries.push((e) => e.primaryMuscles[0] === slot.muscle && e.pattern !== 'carry');
  for (const p of slot.fallback ?? []) tries.push((e) => matches(e, p));
  for (const t of tries) {
    const c = pool.filter((e) => t(e) && !usedInDay.has(e.id) && e.pattern !== 'carry');
    if (!c.length) continue;
    c.sort(
      (a, b) =>
        Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
        (slot.role !== 'accessory' ? Number(b.type === 'compound') - Number(a.type === 'compound') : 0) ||
        (usage.get(a.id) ?? 0) - (usage.get(b.id) ?? 0) ||
        (a.priority ?? 5) - (b.priority ?? 5) ||
        a.id.localeCompare(b.id),
    );
    return c[0];
  }
  return null;
}

export interface WorkEx extends ProgramExercise {
  role: SlotRole;
}

/** Fill one day's slots from the pool, compounds first. Adds what it picks to `usage` so later days vary. */
export function buildDay(
  slots: Slot[],
  pool: Exercise[],
  usage: Map<string, number>,
  favorites: Set<string>,
  goal: Goal,
): WorkEx[] {
  const used = new Set<string>();
  const picked: { ex: Exercise; w: WorkEx }[] = [];
  for (const slot of slots) {
    const ex = pick(slot, pool, used, usage, favorites);
    if (!ex) continue;
    used.add(ex.id);
    usage.set(ex.id, (usage.get(ex.id) ?? 0) + 1);
    picked.push({ ex, w: { ...prescriptionFor(ex, goal, slot.role), role: slot.role } });
  }
  // Heaviest compounds first, isolations last (stable for equal kinds).
  const rank = (e: Exercise) => (e.type === 'compound' ? 0 : 1);
  return picked.sort((a, b) => rank(a.ex) - rank(b.ex)).map((p) => p.w);
}

export function generateProgram(input: GeneratorInput): Program {
  const { profile, equipment, library, now, previous } = input;
  const split = SPLITS[Math.min(6, Math.max(2, Math.round(profile.daysPerWeek)))];
  const pool = availableExercises(library, equipment, profile);
  const favorites = new Set(profile.preferences.favoriteExercises);
  const usage = new Map<string, number>();
  const lib = new Map(library.map((e) => [e.id, e]));
  const goal = profile.goal;

  const days: { id: string; name: string; exercises: WorkEx[] }[] = split.days.map((d) => ({
    id: d.id,
    name: d.name,
    exercises: buildDay(daySlots(d.kind, d.variant), pool, usage, favorites, goal),
  }));

  balanceVolume(days, lib, goal, profile.experience, profile.sessionMinutes);
  for (const d of days) fitSessionLength(d.exercises, goal, profile.sessionMinutes);

  // Keep manual weight overrides for exercises that survive a regenerate.
  const prevWeights = new Map<string, number>();
  for (const d of previous?.days ?? [])
    for (const x of d.exercises) if (x.nextWeightKg !== null) prevWeights.set(x.exerciseId, x.nextWeightKg);

  const outDays: ProgramDay[] = days.map((d) => ({
    id: d.id,
    name: d.name,
    exercises: d.exercises.map(({ role: _role, ...x }) => ({ ...x, nextWeightKg: prevWeights.get(x.exerciseId) ?? null })),
  }));

  return {
    generatedAt: now,
    name: '',
    split: split.id,
    nextDayIndex: 0,
    lastDeloadAt: previous?.lastDeloadAt ?? now,
    deloadUntil: previous?.deloadUntil ?? null,
    days: outDays,
  };
}

/** Nudge sets per exercise so each balanced muscle lands inside the weekly band (§5.3). */
function balanceVolume(
  days: { exercises: WorkEx[] }[],
  lib: Map<string, Exercise>,
  goal: Goal,
  exp: Experience,
  minutes: number,
) {
  const [lo, hi] = WEEKLY_SET_BANDS[exp];
  const [minSets, maxSets] = GOAL_RULES[goal].setsRange;
  // Main lifts keep their default sets when trimming overshoot; volume comes off secondaries first.
  const mainFloor = GOAL_RULES[goal].defaultSets.main;
  const all = () => days.flatMap((d) => d.exercises);
  const dayOf = (x: WorkEx) => days.find((d) => d.exercises.includes(x))!;
  const roomFor = (x: WorkEx) =>
    estimateMinutes(dayOf(x).exercises) + (WORK_SECONDS_PER_SET + x.restSec) / 60 <= minutes;
  const roleOrder: Record<SlotRole, number> = { accessory: 0, secondary: 1, main: 2 };

  for (let iter = 0; iter < 200; iter++) {
    const vol = plannedWeeklySets(days as unknown as ProgramDay[], lib);
    let changed = false;
    for (const m of BALANCED_MUSCLES) {
      const v = vol[m] ?? 0;
      if (v < lo) {
        // Add a set where this muscle is primary; accessories first, then the least-loaded exercise.
        const c = all()
          .filter((x) => lib.get(x.exerciseId)!.primaryMuscles.includes(m) && x.sets < maxSets && roomFor(x))
          .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || a.sets - b.sets);
        if (c.length) {
          c[0].sets++;
          changed = true;
          break;
        }
      } else if (v > hi) {
        const c = all()
          .filter((x) => lib.get(x.exerciseId)!.primaryMuscles.includes(m) && x.sets > (x.role === 'main' ? mainFloor : minSets))
          // Don't starve another muscle that is already at or below its floor.
          .filter((x) =>
            lib.get(x.exerciseId)!.primaryMuscles.every((pm) => pm === m || !BALANCED_MUSCLES.includes(pm) || (vol[pm] ?? 0) - 1 >= lo),
          )
          .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || b.sets - a.sets);
        // (accessory → secondary → main)
        if (c.length) {
          c[0].sets--;
          changed = true;
          break;
        }
      }
    }
    if (!changed) break;
  }
}

/** §5.3: drop or trim accessories, starting from the last, until the estimate fits. */
export function fitSessionLength(exs: (ProgramExercise & { role?: SlotRole })[], goal: Goal, minutes: number) {
  const minSets = Math.min(2, GOAL_RULES[goal].setsRange[0]);
  const isAcc = (x: { role?: SlotRole }) => x.role === 'accessory';
  let guard = 0;
  while (estimateMinutes(exs) > minutes && guard++ < 100) {
    // 1. Trim accessories from the last one.
    let acted = false;
    for (let i = exs.length - 1; i >= 0 && !acted; i--) {
      if (!isAcc(exs[i])) continue;
      if (exs[i].sets > minSets) exs[i].sets--;
      else if (exs.length > MIN_EXERCISES_PER_DAY) exs.splice(i, 1);
      else continue;
      acted = true;
    }
    if (acted) continue;
    // 2. Trim compounds from the last one down to the minimum.
    for (let i = exs.length - 1; i >= 0 && !acted; i--) {
      if (exs[i].sets > minSets) {
        exs[i].sets--;
        acted = true;
      }
    }
    if (acted) continue;
    // 3. Drop trailing exercises down to the floor.
    if (exs.length > MIN_EXERCISES_PER_DAY) {
      exs.pop();
      continue;
    }
    break; // at the floor: accept a small overrun rather than an empty day
  }
}

/** Swap candidates: same movement pattern (and same main muscle for isolations), available equipment. */
export function alternatives(
  exerciseId: string,
  lib: Exercise[],
  equipment: Equipment[],
  profile: Profile,
): Exercise[] {
  const cur = lib.find((e) => e.id === exerciseId);
  if (!cur) return [];
  const pool = availableExercises(lib, equipment, profile).filter((e) => e.id !== exerciseId);
  const same = pool.filter((e) =>
    cur.pattern === 'isolation' || cur.pattern === 'core'
      ? e.primaryMuscles[0] === cur.primaryMuscles[0]
      : e.pattern === cur.pattern,
  );
  return same.sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5) || a.name.localeCompare(b.name));
}
