<script lang="ts">
  import { LIBRARY, EQUIPMENT_LABELS } from '../data/library';
  import type { Equipment, Experience, Goal, KnownLift, Limitation } from '../data/schema';
  import { generateProgram } from '../engine/generator';
  import { EQUIPMENT_PRESETS, LIMITATIONS } from '../engine/rules';
  import { app, commit, nowIso } from './state.svelte';
  import { EXP_LABELS, GOAL_LABELS } from './format';

  let { editing = false, ondone }: { editing?: boolean; ondone?: () => void } = $props();

  const d = app.data;
  let step = $state(0);
  let goal = $state<Goal>(d.profile.goal);
  let experience = $state<Experience>(d.profile.experience);
  let days = $state(d.profile.daysPerWeek);
  let minutes = $state(d.profile.sessionMinutes);
  let equipment = $state<Equipment[]>(d.equipment.length ? [...d.equipment] : [...EQUIPMENT_PRESETS.full_gym.equipment]);
  const known = Object.keys(LIMITATIONS) as Limitation[];
  let limits = $state<string[]>(d.profile.limitations.filter((l) => known.includes(l as Limitation)));
  let limitNote = $state(d.profile.limitations.filter((l) => !known.includes(l as Limitation)).join('; '));
  let bodyweight = $state<number | null>(d.profile.bodyweightKg);

  const liftIds = ['back_squat', 'bench_press', 'deadlift', 'ohp', 'barbell_row', 'db_bench', 'goblet_squat', 'db_row'];
  const liftOptions = $derived(
    LIBRARY.filter((e) => liftIds.includes(e.id) && e.equipment.every((q) => equipment.includes(q))).slice(0, 5),
  );
  let lifts = $state<Record<string, { w: string; r: string }>>(
    Object.fromEntries(liftIds.map((id) => {
      const k = d.knownLifts.find((x) => x.exerciseId === id);
      return [id, { w: k ? String(k.weightKg) : '', r: k ? String(k.reps) : '' }];
    })),
  );

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const presetMatch = (eq: Equipment[]) =>
    Object.entries(EQUIPMENT_PRESETS).find(([, p]) => p.equipment.length === eq.length && p.equipment.every((x) => eq.includes(x)))?.[0];

  function finish(regenerate: boolean) {
    const knownLifts: KnownLift[] = [];
    for (const [id, v] of Object.entries(lifts)) {
      const w = parseFloat(String(v.w ?? '').replace(',', '.')), r = parseInt(String(v.r ?? ''));
      if (w > 0 && r > 0 && r <= 20) knownLifts.push({ exerciseId: id, weightKg: w, reps: r, date: nowIso().slice(0, 10) });
    }
    void commit((data) => {
      data.profile = {
        ...data.profile,
        goal, experience, daysPerWeek: days, sessionMinutes: minutes, bodyweightKg: bodyweight,
        limitations: [...limits, ...limitNote.split(';').map((s) => s.trim()).filter(Boolean)],
      };
      data.equipment = [...equipment];
      // Keep older known lifts for exercises not on this form.
      data.knownLifts = [...data.knownLifts.filter((k) => !liftIds.includes(k.exerciseId)), ...knownLifts];
      if (regenerate || !data.program) {
        data.program = generateProgram({
          profile: $state.snapshot(data.profile), equipment: data.equipment, library: LIBRARY, now: nowIso(),
          previous: data.program ? $state.snapshot(data.program) : null,
        });
      }
    });
    app.screen = 'program';
    ondone?.();
  }

  const steps = ['About you', 'Equipment', 'Limitations', 'Known lifts'];
</script>

<div class="page">
  {#if !editing}
    <p class="muted small">Step {step + 1} of {steps.length}</p>
    <h1>{step === 0 ? 'Let’s build your program' : steps[step]}</h1>
  {:else}
    <h1>{steps[step]}</h1>
  {/if}

  {#if step === 0}
    <h2>Goal</h2>
    <div class="chips">
      {#each Object.entries(GOAL_LABELS) as [k, label]}
        <button class="chip" class:on={goal === k} onclick={() => (goal = k as Goal)}>{label}</button>
      {/each}
    </div>
    <h2>Experience</h2>
    <div class="chips">
      {#each Object.entries(EXP_LABELS) as [k, label]}
        <button class="chip" class:on={experience === k} onclick={() => (experience = k as Experience)}>{label}</button>
      {/each}
    </div>
    <h2>Days per week</h2>
    <div class="chips">
      {#each [2, 3, 4, 5, 6] as n}
        <button class="chip" class:on={days === n} onclick={() => (days = n)}>{n}</button>
      {/each}
    </div>
    <h2>Session length</h2>
    <div class="chips">
      {#each [30, 45, 60, 75, 90] as n}
        <button class="chip" class:on={minutes === n} onclick={() => (minutes = n)}>{n} min</button>
      {/each}
    </div>
    <label class="field"><span>Bodyweight (kg, optional)</span>
      <input type="number" inputmode="decimal" bind:value={bodyweight} placeholder="e.g. 78" />
    </label>
  {:else if step === 1}
    <p class="muted">Pick a preset, then adjust.</p>
    <div class="chips">
      {#each Object.entries(EQUIPMENT_PRESETS) as [k, p]}
        <button class="chip" class:on={presetMatch(equipment) === k} onclick={() => (equipment = [...p.equipment])}>{p.label.split(' (')[0]}</button>
      {/each}
    </div>
    <div class="card">
      {#each Object.entries(EQUIPMENT_LABELS) as [k, label]}
        <label class="check"><input type="checkbox" checked={equipment.includes(k as Equipment)} onchange={() => (equipment = toggle(equipment, k as Equipment))} />{label}</label>
      {/each}
      <p class="small muted">Bodyweight exercises are always available.</p>
    </div>
  {:else if step === 2}
    <p class="muted">Joints to go easy on. Exercises that load them heavily are left out.</p>
    <div class="chips">
      {#each Object.entries(LIMITATIONS) as [k, label]}
        <button class="chip" class:on={limits.includes(k)} onclick={() => (limits = toggle(limits, k))}>{label}</button>
      {/each}
    </div>
    <label class="field"><span>Other notes (optional, separate with ;)</span>
      <input type="text" bind:value={limitNote} placeholder="e.g. avoid behind-the-neck pressing" />
    </label>
  {:else}
    <p class="muted">Optional. A recent set you did with good form. Leave blank and the first session is a calibration: you pick a weight that feels like about 3 reps in reserve.</p>
    {#each liftOptions as e}
      <div class="card">
        <h3>{e.name}</h3>
        <div class="row" style="margin-top:8px">
          <label class="field grow"><span>Weight (kg)</span><input type="number" inputmode="decimal" bind:value={lifts[e.id].w} /></label>
          <label class="field grow"><span>Reps</span><input type="number" inputmode="numeric" bind:value={lifts[e.id].r} /></label>
        </div>
      </div>
    {/each}
  {/if}

  <div class="row" style="margin-top:20px">
    {#if step > 0}<button class="btn" onclick={() => step--}>Back</button>{/if}
    {#if editing && step === 0}<button class="btn" onclick={() => ondone?.()}>Cancel</button>{/if}
    <div class="grow"></div>
    {#if step < steps.length - 1}
      <button class="btn primary" onclick={() => step++}>Next</button>
    {:else if editing}
      <button class="btn" onclick={() => finish(false)}>Save only</button>
      <button class="btn primary" onclick={() => finish(true)}>Save + regenerate</button>
    {:else}
      <button class="btn primary" onclick={() => finish(true)}>Build my program</button>
    {/if}
  </div>
</div>
