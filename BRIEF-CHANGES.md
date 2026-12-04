# Proposed edits to the brief (gym-app-project.md)

These are the places where the build differs from, or adds to, the brief. If you agree, fold them into
the brief; if not, say which to undo.

## §6 Data model (schemaVersion 1)

- `program.weeksSinceDeload` → replaced by `program.lastDeloadAt` (ISO time) and `program.deloadUntil`
  (ISO time or null). Weeks since deload are computed, in line with "derived values are computed, not stored".
  Files using the old field still load (the migration fills `lastDeloadAt` from `generatedAt`).
- `program.days[].exercises[].nextWeightKg` is a **manual override**: null means "let the engine decide";
  a number pins the next session's weight and is cleared once that exercise is logged.
- New top-level fields: `activeSession` (the workout in progress, so a killed app resumes with no lost sets),
  `painFlags` ("it hurts" presses to review), `bodyweightLog`.
- New settings: `linearProgression` (beginner linear progression toggle), `timerSound`, `timerVibrate`.
- Logged sets may carry `completedAt`; sessions may carry `deload: true` (ignored by progression);
  entries may carry `pain: true`.
- Exercise library entries add `stress` (joints loaded, used by the limitations filter), `priority`
  (first-choice ranking) and `repUnit` (`sec` for planks, `m` for carries).
- `profile.limitations`: the tags `knee`, `lower_back`, `shoulder`, `wrist`, `elbow` filter exercises;
  any other text is kept as a note.
- Equipment adds `dip_bars`.

## §5 Rules: choices the brief left open

- Equipment presets: Full gym, Home gym (barbell, rack, bench, dumbbells, pull-up bar), Dumbbells and a bench,
  Bodyweight + pull-up bar.
- When the session is too short for the minimum (3 exercises × 2 sets), the day stays at that floor and may run a
  few minutes over rather than becoming empty.
- Weekly volume is balanced for chest, lats, upper back, side delts, biceps, triceps, quads, hamstrings and glutes.
  Session length wins over volume: on short sessions some muscles land under the band.
- Rest actually taken = time from finishing a set to dismissing the timer, or to finishing the next set minus 40 s.
- A deload is suggested on the Today screen (start it, or postpone a week); it is not started automatically.

## §3 / §4 Not in this first build

- Pounds (lb). Units are kg only for now.

## §11 Dependencies

Runtime: `idb`. Build/dev (named in §7.1): Vite, Svelte, TypeScript, vite-plugin-pwa, Vitest.
Added dev-only, not shipped to the phone: `fake-indexeddb` (IndexedDB in tests) and `svelte-check` (type checking).
