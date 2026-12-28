import raw from './exercises.json';
import type { BuiltInEquipment, Equipment, Exercise, GymData } from './schema';

export const LIBRARY: Exercise[] = raw as Exercise[];

export function allExercises(data?: Pick<GymData, 'customExercises'>): Exercise[] {
  return data?.customExercises?.length ? [...LIBRARY, ...data.customExercises] : LIBRARY;
}

export function exerciseMap(data?: Pick<GymData, 'customExercises'>): Map<string, Exercise> {
  return new Map(allExercises(data).map((e) => [e.id, e]));
}

export const EQUIPMENT_GROUPS: { title: string; items: Partial<Record<BuiltInEquipment, string>> }[] = [
  {
    title: 'Free weights and racks',
    items: {
      barbell: 'Barbell + plates', squat_rack: 'Squat rack', bench: 'Bench', dumbbells: 'Dumbbells',
      pullup_bar: 'Pull-up bar', dip_bars: 'Dip bars', smith_machine: 'Smith machine',
    },
  },
  {
    title: 'Cables',
    items: { cable: 'Adjustable cable station', lat_pulldown: 'Lat pulldown', cable_row: 'Seated cable row' },
  },
  {
    title: 'Leg machines',
    items: {
      leg_press: 'Leg press', hack_squat: 'Hack squat', leg_extension: 'Leg extension', lying_leg_curl: 'Lying leg curl',
      seated_leg_curl: 'Seated leg curl', standing_calf: 'Standing calf raise', seated_calf: 'Seated calf raise',
      hip_thrust: 'Hip thrust', glute_kickback: 'Glute kickback', hip_abduction: 'Hip abduction (legs out)',
      hip_adduction: 'Hip adduction (legs in)', back_extension: 'Back extension bench',
    },
  },
  {
    title: 'Upper body machines',
    items: {
      chest_press: 'Chest press', incline_press: 'Incline press', pec_deck: 'Pec deck / fly', shoulder_press: 'Shoulder press',
      lateral_raise: 'Lateral raise', row_machine: 'Row', t_bar_row: 'T-bar row', preacher_curl: 'Preacher curl',
      triceps_press: 'Seated dip', triceps_extension: 'Triceps extension', ab_crunch: 'Ab crunch',
    },
  },
];

const LABELS = Object.assign({}, ...EQUIPMENT_GROUPS.map((g) => g.items)) as Record<BuiltInEquipment, string>;

export function equipmentLabel(e: Equipment): string {
  return LABELS[e as BuiltInEquipment] ?? 'Your machine';
}

/** What an exercise needs, for lists: "Barbell + plates, Bench". */
export function equipmentText(ex: Exercise): string {
  return ex.equipment.map(equipmentLabel).join(', ') || 'Bodyweight';
}
