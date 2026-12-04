import raw from './exercises.json';
import type { Equipment, Exercise, GymData } from './schema';

export const LIBRARY: Exercise[] = raw as Exercise[];

export function allExercises(data?: Pick<GymData, 'customExercises'>): Exercise[] {
  return data?.customExercises?.length ? [...LIBRARY, ...data.customExercises] : LIBRARY;
}

export function exerciseMap(data?: Pick<GymData, 'customExercises'>): Map<string, Exercise> {
  return new Map(allExercises(data).map((e) => [e.id, e]));
}

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barbell + plates',
  squat_rack: 'Squat rack',
  bench: 'Bench',
  dumbbells: 'Dumbbells',
  cable: 'Cable station',
  pullup_bar: 'Pull-up bar',
  dip_bars: 'Dip bars',
  machines: 'Machines (leg press, curls…)',
};
