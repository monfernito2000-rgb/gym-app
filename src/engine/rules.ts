// Every training constant lives here (brief §5). No magic numbers anywhere else in the engine.
// These are evidence-informed defaults, not medical advice.

import { BUILT_IN_EQUIPMENT } from '../data/schema';
import type { Equipment, Experience, Goal, Limitation, Muscle, Pattern } from '../data/schema';

// ---------- §5.1 split by days per week ----------
export type DayKind = 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs';

export interface SplitDef {
  id: string;
  label: string;
  days: { id: string; name: string; kind: DayKind; variant: number }[];
}

export const SPLITS: Record<number, SplitDef> = {
  2: {
    id: 'full_body_ab',
    label: 'Full body A / B',
    days: [
      { id: 'A', name: 'Full body A', kind: 'full', variant: 0 },
      { id: 'B', name: 'Full body B', kind: 'full', variant: 1 },
    ],
  },
  3: {
    id: 'full_body_abc',
    label: 'Full body A / B / C',
    days: [
      { id: 'A', name: 'Full body A', kind: 'full', variant: 0 },
      { id: 'B', name: 'Full body B', kind: 'full', variant: 1 },
      { id: 'C', name: 'Full body C', kind: 'full', variant: 2 },
    ],
  },
  4: {
    id: 'upper_lower',
    label: 'Upper / Lower × 2',
    days: [
      { id: 'U1', name: 'Upper A', kind: 'upper', variant: 0 },
      { id: 'L1', name: 'Lower A', kind: 'lower', variant: 0 },
      { id: 'U2', name: 'Upper B', kind: 'upper', variant: 1 },
      { id: 'L2', name: 'Lower B', kind: 'lower', variant: 1 },
    ],
  },
  5: {
    id: 'ul_ppl',
    label: 'Upper / Lower / Push / Pull / Legs',
    days: [
      { id: 'U', name: 'Upper', kind: 'upper', variant: 0 },
      { id: 'L', name: 'Lower', kind: 'lower', variant: 0 },
      { id: 'PU', name: 'Push', kind: 'push', variant: 1 },
      { id: 'PL', name: 'Pull', kind: 'pull', variant: 1 },
      { id: 'LG', name: 'Legs', kind: 'legs', variant: 1 },
    ],
  },
  6: {
    id: 'ppl_x2',
    label: 'Push / Pull / Legs × 2',
    days: [
      { id: 'PU1', name: 'Push A', kind: 'push', variant: 0 },
      { id: 'PL1', name: 'Pull A', kind: 'pull', variant: 0 },
      { id: 'LG1', name: 'Legs A', kind: 'legs', variant: 0 },
      { id: 'PU2', name: 'Push B', kind: 'push', variant: 1 },
      { id: 'PL2', name: 'Pull B', kind: 'pull', variant: 1 },
      { id: 'LG2', name: 'Legs B', kind: 'legs', variant: 1 },
    ],
  },
};

export const MIN_DAYS = 2;
export const MAX_DAYS = 6;

// ---------- §5.2 day templates (movement-pattern slots) ----------
export type SlotRole = 'main' | 'secondary' | 'accessory';

export interface Slot {
  pattern: Pattern;
  /** For isolation/core slots: the primary muscle wanted. */
  muscle?: Muscle;
  role: SlotRole;
  /** Patterns to try, in order, when nothing in `pattern` is available. */
  fallback?: Pattern[];
}

const S = (pattern: Pattern, role: SlotRole, fallback?: Pattern[]): Slot => ({ pattern, role, fallback });
const ISO = (muscle: Muscle): Slot => ({ pattern: muscle === 'abs' ? 'core' : 'isolation', muscle, role: 'accessory' });

/** Slots per day kind and variant (variant = which A/B/C day). Order = heaviest compounds first. */
export function daySlots(kind: DayKind, variant: number): Slot[] {
  switch (kind) {
    case 'full': {
      const lower = variant === 2 ? S('lunge', 'main', ['squat']) : S('squat', 'main', ['lunge', 'hinge']);
      const vertical = variant === 1 ? S('v_pull', 'secondary', ['h_pull']) : S('v_push', 'secondary', ['h_push']);
      const acc: Slot[][] = [
        [ISO('biceps'), ISO('abs')],
        [ISO('triceps'), ISO('calves')],
        [ISO('side_delts'), ISO('abs')],
      ];
      return [
        lower,
        S('h_push', 'main'),
        S('h_pull', 'main', ['v_pull']),
        S('hinge', 'secondary'),
        vertical,
        ...acc[variant % 3],
      ];
    }
    case 'upper':
      return [
        S('h_push', 'main'),
        S('h_pull', 'main', ['v_pull']),
        S('v_push', 'secondary', ['h_push']),
        S('v_pull', 'secondary', ['h_pull']),
        ISO('side_delts'),
        ISO('biceps'),
        ISO('triceps'),
      ];
    case 'lower':
      return [
        S('squat', 'main', ['lunge', 'hinge']),
        S('hinge', 'main'),
        { pattern: 'lunge', role: 'secondary', fallback: ['squat'] },
        ISO('hamstrings'),
        ISO('calves'),
        ISO('abs'),
      ];
    case 'push':
      return [
        S('h_push', 'main'),
        S('v_push', 'main', ['h_push']),
        S('h_push', 'secondary'),
        ISO('side_delts'),
        ISO('triceps'),
        ISO('chest'),
      ];
    case 'pull':
      return [
        S('v_pull', 'main', ['h_pull']),
        S('h_pull', 'main'),
        S('h_pull', 'secondary', ['v_pull']),
        ISO('rear_delts'),
        ISO('biceps'),
        ISO('biceps'),
      ];
    case 'legs':
      return [
        S('squat', 'main', ['lunge', 'hinge']),
        S('hinge', 'main'),
        { pattern: 'lunge', role: 'secondary', fallback: ['squat'] },
        ISO('hamstrings'),
        ISO('calves'),
        ISO('abs'),
      ];
  }
}

// ---------- day types for programs you make yourself ----------
export interface DayTemplate {
  /** Default name of the day. */
  name: string;
  /** Muscles whose exercises are offered first. Empty = everything. */
  muscles: Muscle[];
  /** What "Suggest exercises" fills the day with. */
  slots: Slot[];
}

const LEGS: Muscle[] = ['quads', 'hamstrings', 'glutes', 'calves', 'adductors'];
const DELTS: Muscle[] = ['front_delts', 'side_delts', 'rear_delts'];

export const DAY_TEMPLATES: Record<string, DayTemplate> = {
  legs: { name: 'Leg day', muscles: LEGS, slots: daySlots('legs', 0) },
  arms: {
    name: 'Arm day',
    muscles: ['biceps', 'triceps'],
    slots: [ISO('biceps'), ISO('triceps'), ISO('biceps'), ISO('triceps'), ISO('biceps'), ISO('triceps')],
  },
  body: {
    name: 'Body day',
    muscles: ['chest', 'lats', 'upper_back', ...DELTS, 'abs', 'lower_back'],
    slots: [
      S('h_push', 'main'),
      S('h_pull', 'main', ['v_pull']),
      S('v_push', 'secondary', ['h_push']),
      S('v_pull', 'secondary', ['h_pull']),
      ISO('side_delts'),
      ISO('abs'),
    ],
  },
  chest: { name: 'Chest day', muscles: ['chest'], slots: [S('h_push', 'main'), S('h_push', 'secondary'), ISO('chest'), ISO('chest')] },
  back: {
    name: 'Back day',
    muscles: ['lats', 'upper_back', 'lower_back', 'rear_delts'],
    slots: [S('v_pull', 'main', ['h_pull']), S('h_pull', 'main'), S('h_pull', 'secondary', ['v_pull']), ISO('rear_delts')],
  },
  shoulders: {
    name: 'Shoulder day',
    muscles: DELTS,
    slots: [S('v_push', 'main'), S('v_push', 'secondary'), ISO('side_delts'), ISO('rear_delts')],
  },
  push: { name: 'Push day', muscles: ['chest', 'front_delts', 'side_delts', 'triceps'], slots: daySlots('push', 0) },
  pull: { name: 'Pull day', muscles: ['lats', 'upper_back', 'rear_delts', 'biceps'], slots: daySlots('pull', 0) },
  core: { name: 'Core day', muscles: ['abs', 'lower_back'], slots: [ISO('abs'), ISO('abs'), ISO('abs')] },
  blank: { name: 'My day', muscles: [], slots: [] },
};

/** Days a new program of your own starts with. */
export const DEFAULT_CUSTOM_DAYS = ['legs', 'arms', 'body'];

/** Muscle filters in the exercise picker. */
export const MUSCLE_GROUPS: Record<string, Muscle[]> = {
  Legs: LEGS,
  Chest: ['chest'],
  Back: ['lats', 'upper_back', 'lower_back'],
  Shoulders: DELTS,
  Biceps: ['biceps'],
  Triceps: ['triceps'],
  Core: ['abs'],
};

/** Movement a multi-joint machine you add yourself counts as, by its main muscle. Others count as isolation. */
export const COMPOUND_PATTERN: Partial<Record<Muscle, Pattern>> = {
  quads: 'squat', hamstrings: 'hinge', glutes: 'hinge', chest: 'h_push',
  front_delts: 'v_push', side_delts: 'v_push', upper_back: 'h_pull', lats: 'v_pull',
};
/** Ranks machines you added after the built-in first choices. */
export const CUSTOM_EXERCISE_PRIORITY = 5;

/** Never trim a day below this many exercises when fitting the session length. */
export const MIN_EXERCISES_PER_DAY = 3;

// ---------- §5.3 sets and reps by goal ----------
export interface GoalRules {
  compoundReps: [number, number];
  isolationReps: [number, number];
  setsRange: [number, number];
  defaultSets: Record<SlotRole, number>;
  rirCompound: number;
  rirIsolation: number;
}

export const GOAL_RULES: Record<Goal, GoalRules> = {
  strength: {
    compoundReps: [3, 6],
    isolationReps: [8, 12],
    setsRange: [3, 5],
    defaultSets: { main: 4, secondary: 3, accessory: 3 },
    rirCompound: 2,
    rirIsolation: 2,
  },
  hypertrophy: {
    compoundReps: [6, 10],
    isolationReps: [10, 15],
    setsRange: [2, 4],
    defaultSets: { main: 3, secondary: 3, accessory: 3 },
    rirCompound: 2,
    rirIsolation: 1,
  },
  general: {
    compoundReps: [8, 12],
    isolationReps: [12, 15],
    setsRange: [2, 3],
    defaultSets: { main: 3, secondary: 3, accessory: 2 },
    rirCompound: 3,
    rirIsolation: 2,
  },
};

/** Rep ranges for exercises measured in seconds or metres. */
export const SECONDS_RANGE: [number, number] = [30, 60];
export const METRES_RANGE: [number, number] = [20, 40];
/** Double-progression step for seconds-based holds (instead of +1 rep). */
export const SECONDS_STEP = 5;

/** Weekly hard sets per muscle (primary = 1, secondary = 0.5). */
export const WEEKLY_SET_BANDS: Record<Experience, [number, number]> = {
  beginner: [8, 12],
  intermediate: [10, 16],
  advanced: [12, 20],
};
export const PRIMARY_SET_CREDIT = 1;
export const SECONDARY_SET_CREDIT = 0.5;

/** Muscles the generator balances into the weekly band. Others are tracked but not forced. */
export const BALANCED_MUSCLES: Muscle[] = [
  'chest', 'lats', 'upper_back', 'side_delts', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes',
];

/** Session time estimate: warm-up + Σ sets × (work + rest). */
export const WARMUP_MINUTES = 10;
export const WORK_SECONDS_PER_SET = 40;

// ---------- §5.4 rest ----------
export const REST = {
  heavyCompound: 180, // compound, top of rep range ≤ 6
  compound: 150,
  isolation: 90,
  warmup: 60,
  heavyRepCeiling: 6,
  timerStepSec: 15,
};

// ---------- §5.5 progression ----------
export const STALL_SETS_BELOW_LOW = 2; // sets below the range floor that count as a miss
export const STALL_SESSIONS_IN_A_ROW = 2;
export const STALL_DROP = 0.1;

/** Added-load step for bodyweight exercises (cables use the machine step from settings). */
export const BODYWEIGHT_LOAD_STEP_KG = 2.5;

export const DELOAD = {
  everyWeeksDefault: 6,
  stalledExercisesInWeek: 3,
  setsFactor: 0.5,
  loadDrop: 0.1,
  lengthDays: 7,
};

export const BREAK = {
  shortGapDays: 14, // a gap longer than this triggers a reduction
  longGapDays: 28,
  shortDrop: 0.1,
  longDrop: 0.2,
};

/** Calibration (no known lifts, no history): pick a weight you could lift with this many reps left. */
export const CALIBRATION_RIR = 3;

/** Sensible starting values for the weight stepper during calibration. */
export const CALIBRATION_START_KG: Record<string, number> = {
  barbell_lower: 40,
  barbell_upper: 30,
  dumbbell: 10,
  machine: 20,
  cable: 15,
  bodyweight: 0,
};

// ---------- §5.6 warm-up ----------
export const BAR_KG = 20;
export const WARMUP_SCHEME: { pct: number; reps: number }[] = [
  { pct: 0.4, reps: 8 }, // or the empty bar, whichever is heavier
  { pct: 0.6, reps: 5 },
  { pct: 0.75, reps: 3 },
  { pct: 0.875, reps: 1 },
];
/** Smallest plate jump for warm-up rounding (2 × 1.25 kg). */
export const PLATE_STEP_KG = 2.5;
/** Skip auto warm-ups when the working weight is this light (kg). */
export const WARMUP_MIN_WORKING_KG = 30;

// ---------- equipment presets & limitations ----------
export const EQUIPMENT_PRESETS: Record<string, { label: string; equipment: Equipment[] }> = {
  full_gym: {
    label: 'Full gym',
    equipment: [...BUILT_IN_EQUIPMENT],
  },
  home_barbell: {
    label: 'Home gym (barbell, rack, bench, dumbbells, pull-up bar)',
    equipment: ['barbell', 'squat_rack', 'bench', 'dumbbells', 'pullup_bar'],
  },
  dumbbells: { label: 'Dumbbells and a bench', equipment: ['dumbbells', 'bench'] },
  bodyweight: { label: 'Bodyweight + pull-up bar', equipment: ['pullup_bar'] },
};

export const LIMITATIONS: Record<Limitation, string> = {
  knee: 'Knees',
  lower_back: 'Lower back',
  shoulder: 'Shoulders',
  wrist: 'Wrists',
  elbow: 'Elbows',
};

export const ONE_DAY_MS = 86_400_000;
