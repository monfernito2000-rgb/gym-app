import { LIBRARY } from '../src/data/library';
import { DEFAULT_SETTINGS, defaultProfile, type Exercise, type LoggedSet, type Profile, type Session } from '../src/data/schema';

export const lib = new Map<string, Exercise>(LIBRARY.map((e) => [e.id, e]));
export const settings = structuredClone(DEFAULT_SETTINGS);
export const ex = (id: string) => {
  const e = lib.get(id);
  if (!e) throw new Error('no exercise ' + id);
  return e;
};
export const profile = (p: Partial<Profile> = {}): Profile => ({ ...defaultProfile(), ...p });

let n = 0;
export function session(date: string, exerciseId: string, sets: [number, number, number?][], extra: Partial<Session> = {}): Session {
  n++;
  return {
    id: `${date}#${n}`,
    dayId: 'A',
    startedAt: date,
    endedAt: date,
    bodyweightKg: null,
    entries: [
      {
        exerciseId,
        note: '',
        sets: sets.map(([weightKg, reps, rir]): LoggedSet => ({ weightKg, reps, rir: rir ?? null, warmup: false, restTakenSec: null })),
      },
    ],
    ...extra,
  };
}
