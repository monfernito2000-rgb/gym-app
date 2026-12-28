// Types and validation for gym-data.json (the single source of truth).
// Any change to this shape: bump CURRENT_SCHEMA_VERSION, add a migration in migrations.ts, add a test.

export const CURRENT_SCHEMA_VERSION = 2;

export type Goal = 'strength' | 'hypertrophy' | 'general';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type Pattern =
  | 'squat' | 'hinge' | 'lunge' | 'h_push' | 'v_push' | 'h_pull' | 'v_pull' | 'isolation' | 'core' | 'carry';
export type Muscle =
  | 'chest' | 'lats' | 'upper_back' | 'front_delts' | 'side_delts' | 'rear_delts' | 'biceps' | 'triceps'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs' | 'lower_back' | 'adductors';
export type LoadType = 'barbell_lower' | 'barbell_upper' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';
export const BUILT_IN_EQUIPMENT = [
  'barbell', 'squat_rack', 'bench', 'dumbbells', 'pullup_bar', 'dip_bars', 'smith_machine',
  'cable', 'lat_pulldown', 'cable_row',
  'leg_press', 'hack_squat', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'standing_calf', 'seated_calf',
  'hip_thrust', 'glute_kickback', 'hip_abduction', 'hip_adduction', 'back_extension',
  'chest_press', 'incline_press', 'pec_deck', 'shoulder_press', 'lateral_raise', 'row_machine', 't_bar_row',
  'preacher_curl', 'triceps_press', 'triceps_extension', 'ab_crunch',
] as const;
export type BuiltInEquipment = (typeof BUILT_IN_EQUIPMENT)[number];
/** A machine you added yourself: the id of its entry in customExercises, which requires itself. */
export type CustomEquipment = `custom_${string}`;
export type Equipment = BuiltInEquipment | CustomEquipment;
export type Limitation = 'knee' | 'lower_back' | 'shoulder' | 'wrist' | 'elbow';

export interface Exercise {
  id: string;
  name: string;
  pattern: Pattern;
  type: 'compound' | 'isolation';
  loadType: LoadType;
  equipment: Equipment[];
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  unilateral: boolean;
  /** Joints this exercise loads heavily; excluded when the user lists that limitation. */
  stress?: Limitation[];
  /** 1 = first choice. */
  priority?: number;
  /** What "reps" means for this exercise. Default 'reps'. */
  repUnit?: 'reps' | 'sec' | 'm';
}

export interface Profile {
  name: string;
  birthYear: number | null;
  heightCm: number | null;
  bodyweightKg: number | null;
  experience: Experience;
  goal: Goal;
  daysPerWeek: number;
  sessionMinutes: number;
  /** Known tags ('knee', 'shoulder', ...) are used by the generator; anything else is a free-text note. */
  limitations: string[];
  preferences: { favoriteExercises: string[]; avoidExercises: string[] };
}

export interface KnownLift {
  exerciseId: string;
  weightKg: number;
  reps: number;
  date: string;
}

export interface Settings {
  units: 'kg' | 'lb';
  incrementsKg: { barbell_lower: number; barbell_upper: number; dumbbell: number; machine: number };
  autoStartRestTimer: boolean;
  keepScreenOn: boolean;
  deloadEveryWeeks: number;
  backupReminderEverySessions: number;
  /** Beginner linear progression: add load every session while all sets are completed. */
  linearProgression: boolean;
  timerSound: boolean;
  timerVibrate: boolean;
}

export interface ProgramExercise {
  exerciseId: string;
  sets: number;
  repRange: [number, number];
  targetRir: number;
  restSec: number;
  /** Manual override for the next session's working weight. null = let the engine decide. */
  nextWeightKg: number | null;
}

export interface ProgramDay {
  id: string;
  name: string;
  /** Day type (a key of DAY_TEMPLATES) it was made from: decides which exercises are offered first. */
  template?: string;
  exercises: ProgramExercise[];
}

export interface Program {
  generatedAt: string;
  /** Your own name for it. Empty = show the split's name. */
  name: string;
  /** A split id from SPLITS, or 'custom' for a program you made yourself. */
  split: string;
  nextDayIndex: number;
  /** ISO time the last deload started (or the program start). Weeks since deload are computed from it. */
  lastDeloadAt: string;
  /** While set and in the future, sessions are deload sessions. */
  deloadUntil: string | null;
  days: ProgramDay[];
}

export interface LoggedSet {
  weightKg: number;
  reps: number;
  rir: number | null;
  warmup: boolean;
  restTakenSec: number | null;
  completedAt?: string;
}

export interface SessionEntry {
  exerciseId: string;
  sets: LoggedSet[];
  note: string;
  /** "It hurts" was pressed during this exercise. */
  pain?: boolean;
}

export interface Session {
  id: string;
  dayId: string;
  /** Name of the day when it was trained, so history survives program changes. */
  dayName?: string;
  startedAt: string;
  endedAt: string | null;
  bodyweightKg: number | null;
  deload?: boolean;
  entries: SessionEntry[];
}

/** A planned set inside an active session (prefilled values). */
export interface PlannedSet {
  weightKg: number | null;
  reps: number;
  warmup: boolean;
}

export interface Prescription {
  exerciseId: string;
  sets: number;
  repRange: [number, number];
  targetReps: number[];
  weightKg: number | null;
  targetRir: number;
  restSec: number;
  kind: 'calibration' | 'start' | 'increase' | 'hold' | 'stall' | 'deload' | 'return' | 'bodyweight' | 'override';
  why: string;
}

export interface ActiveEntry extends SessionEntry {
  prescription: Prescription;
  planned: PlannedSet[];
}

export interface RestTimer {
  startedAt: string;
  endsAt: string;
  durationSec: number;
  /** Index into activeSession.entries / that entry's sets of the set the rest follows. */
  entryIndex: number;
  setIndex: number;
}

export interface ActiveSession {
  id: string;
  dayId: string;
  dayName?: string;
  dayIndex: number;
  startedAt: string;
  pausedAt: string | null;
  pausedTotalSec: number;
  deload: boolean;
  bodyweightKg: number | null;
  currentEntry: number;
  entries: ActiveEntry[];
  restTimer: RestTimer | null;
}

export interface PainFlag {
  exerciseId: string;
  at: string;
  resolved: boolean;
}

export interface BodyweightEntry {
  date: string;
  kg: number;
}

export interface GymData {
  schemaVersion: number;
  profile: Profile;
  equipment: Equipment[];
  knownLifts: KnownLift[];
  settings: Settings;
  /** The program in use. */
  program: Program | null;
  /** Programs kept for later. */
  savedPrograms: Program[];
  customExercises: Exercise[];
  sessions: Session[];
  activeSession: ActiveSession | null;
  painFlags: PainFlag[];
  bodyweightLog: BodyweightEntry[];
}

export const DEFAULT_SETTINGS: Settings = {
  units: 'kg',
  incrementsKg: { barbell_lower: 5, barbell_upper: 2.5, dumbbell: 2, machine: 2.5 },
  autoStartRestTimer: true,
  keepScreenOn: true,
  deloadEveryWeeks: 6,
  backupReminderEverySessions: 5,
  linearProgression: false,
  timerSound: true,
  timerVibrate: true,
};

export function defaultProfile(): Profile {
  return {
    name: '',
    birthYear: null,
    heightCm: null,
    bodyweightKg: null,
    experience: 'beginner',
    goal: 'hypertrophy',
    daysPerWeek: 3,
    sessionMinutes: 60,
    limitations: [],
    preferences: { favoriteExercises: [], avoidExercises: [] },
  };
}

export function emptyData(): GymData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: defaultProfile(),
    equipment: [],
    knownLifts: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    program: null,
    savedPrograms: [],
    customExercises: [],
    sessions: [],
    activeSession: null,
    painFlags: [],
    bodyweightLog: [],
  };
}

// ---------- validation ----------

const GOALS: Goal[] = ['strength', 'hypertrophy', 'general'];
const EXPERIENCES: Experience[] = ['beginner', 'intermediate', 'advanced'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNumOrNull = (v: unknown) => v === null || isNum(v);

/** Returns a list of human-readable problems. Empty = valid. Expects a migrated (current-version) object. */
export function validate(d: unknown): string[] {
  const e: string[] = [];
  if (!isObj(d)) return ['Data file is not a JSON object.'];
  if (d.schemaVersion !== CURRENT_SCHEMA_VERSION) e.push(`schemaVersion must be ${CURRENT_SCHEMA_VERSION}.`);
  const p = d.profile;
  if (!isObj(p)) e.push('profile is missing.');
  else {
    if (!GOALS.includes(p.goal as Goal)) e.push('profile.goal is invalid.');
    if (!EXPERIENCES.includes(p.experience as Experience)) e.push('profile.experience is invalid.');
    if (!isNum(p.daysPerWeek) || p.daysPerWeek < 2 || p.daysPerWeek > 6) e.push('profile.daysPerWeek must be 2–6.');
    if (!isNum(p.sessionMinutes) || p.sessionMinutes < 15) e.push('profile.sessionMinutes is invalid.');
    if (!Array.isArray(p.limitations)) e.push('profile.limitations must be a list.');
  }
  if (!Array.isArray(d.equipment)) e.push('equipment must be a list.');
  if (!Array.isArray(d.knownLifts)) e.push('knownLifts must be a list.');
  if (!isObj(d.settings)) e.push('settings is missing.');
  if (!Array.isArray(d.sessions)) e.push('sessions must be a list.');
  else
    d.sessions.forEach((s: unknown, i: number) => {
      if (!isObj(s) || typeof s.id !== 'string' || !Array.isArray(s.entries)) {
        e.push(`sessions[${i}] is malformed.`);
        return;
      }
      s.entries.forEach((en: unknown, j: number) => {
        if (!isObj(en) || typeof en.exerciseId !== 'string' || !Array.isArray(en.sets)) {
          e.push(`sessions[${i}].entries[${j}] is malformed.`);
          return;
        }
        en.sets.forEach((st: unknown, k: number) => {
          if (!isObj(st) || !isNum(st.weightKg) || !isNum(st.reps) || !isNumOrNull(st.rir ?? null))
            e.push(`sessions[${i}].entries[${j}].sets[${k}] is malformed.`);
        });
      });
    });
  const checkProgram = (pr: unknown, at: string) => {
    if (!isObj(pr) || !Array.isArray(pr.days)) e.push(`${at} is malformed.`);
    else
      pr.days.forEach((day: unknown, i: number) => {
        if (!isObj(day) || !Array.isArray(day.exercises)) e.push(`${at}.days[${i}] is malformed.`);
        else
          day.exercises.forEach((x: unknown, j: number) => {
            if (
              !isObj(x) || typeof x.exerciseId !== 'string' || !isNum(x.sets) ||
              !Array.isArray(x.repRange) || x.repRange.length !== 2
            )
              e.push(`${at}.days[${i}].exercises[${j}] is malformed.`);
          });
      });
  };
  if (d.program !== null && d.program !== undefined) checkProgram(d.program, 'program');
  if (Array.isArray(d.savedPrograms)) d.savedPrograms.forEach((p, i) => checkProgram(p, `savedPrograms[${i}]`));
  else if (d.savedPrograms !== undefined) e.push('savedPrograms must be a list.');
  return e;
}
