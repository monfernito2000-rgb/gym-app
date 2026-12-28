# Gym — offline training app (PWA)

A personal, fully offline gym app: builds your program, guides each workout, logs every set,
runs rest timers and recommends load, reps and deloads. All data lives in one file you own:
`gym-data.json`. Source of truth for requirements: `gym-app-project.md` (the project brief).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (no service worker in dev)
npm test           # engine + data tests (Vitest)
npm run check      # type-check Svelte + TS
npm run build      # production build in dist/ (precached service worker)
npm run preview    # serve dist/ at http://localhost:4173 to test offline mode
```

## Install on your phone

A PWA has to be served over HTTPS once to install. Any static host works because the app has
no backend and your data never leaves the device. For example, GitHub Pages:

1. Put this folder in a GitHub repository and run `npm run build`.
2. Publish the `dist/` folder (Settings → Pages, or a Pages workflow).
3. Open the URL on your phone → **Add to Home Screen** (iPhone: Share menu; Android: browser menu / install prompt).
4. Open it once while online. From then on it works in airplane mode.

## What to test (MVP definition of done)

- Airplane mode: open the app, log a full session, the rest timer runs.
- Settings → Export, then Erase all data, then Import: everything comes back (also covered by `tests/data.test.ts`).
- Kill the app mid-session and reopen it: it resumes on the same set, timer included.
- Lock the phone during a rest for 2 minutes: the timer shows the right time when you unlock (it stores an end time, not a counter).

## Layout

```
src/engine/     pure training logic, every constant in rules.ts (fully unit-tested)
  rules.ts generator.ts programs.ts progression.ts volume.ts warmup.ts e1rm.ts session.ts util.ts
src/data/       exercises.json (109 exercises), schema.ts, migrations.ts, store.ts, library.ts
src/ui/         Svelte screens: Setup, Today, Session (+ rest timer), Summary, Program, NewProgram, Gym, History, Settings
tests/          Vitest: generator matrix (540 combinations), own programs, progression cases, warm-up, e1RM, data round-trip, migrations
scripts/        build-library.py (regenerates exercises.json), make-icons.cjs
```

UI code never computes weights, reps or rest; it calls `src/engine/`.

## Data file

`schemaVersion` is 2 (v1 files are upgraded on load). Any shape change = bump the version, add a step in `src/data/migrations.ts`,
add a test in `tests/data.test.ts`. Files without a `schemaVersion` load as version 0 and are migrated.
See `BRIEF-CHANGES.md` for where the file differs from the example in the brief.
