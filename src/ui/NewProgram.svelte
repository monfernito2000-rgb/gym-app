<script lang="ts">
  // Name a program and choose its days. Exercises are picked afterwards on the Program screen.
  import { allExercises } from '../data/library';
  import { createProgram, switchProgram, uniqueName } from '../engine/programs';
  import { DAY_TEMPLATES, DEFAULT_CUSTOM_DAYS } from '../engine/rules';
  import { app, commit, nowIso } from './state.svelte';
  import type { GymData } from '../data/schema';

  let { oncancel, ondone }: { oncancel: () => void; ondone: () => void } = $props();

  let key = 0;
  const day = (template: string, name: string) => ({ key: key++, template, name });
  let name = $state('');
  let days = $state(DEFAULT_CUSTOM_DAYS.map((t) => day(t, DAY_TEMPLATES[t].name)));

  function add(t: string) {
    days.push(day(t, uniqueName(DAY_TEMPLATES[t].name, days.map((d) => d.name))));
  }
  function move(i: number, to: number) {
    [days[i], days[to]] = [days[to], days[i]];
  }
  function create(suggest: boolean) {
    void commit((d) => {
      const data = $state.snapshot(d) as GymData;
      return switchProgram(data, createProgram({
        name, days: $state.snapshot(days), now: nowIso(),
        suggest: suggest ? { profile: data.profile, equipment: data.equipment, library: allExercises(data) } : undefined,
      }));
    });
    app.screen = 'program';
    window.scrollTo({ top: 0 });
    ondone();
  }
</script>

<div class="page">
  <button class="btn sm ghost" onclick={oncancel}>‹ Back</button>
  <h1 style="margin-top:12px">Make your own program</h1>
  <label class="field"><span>Program name</span><input type="text" bind:value={name} placeholder="My program" /></label>

  <h2>Your days</h2>
  <p class="small muted">You train them in this order, then start again from the top. Tap a name to change it.</p>
  {#each days as d, i (d.key)}
    <div class="day">
      <input type="text" bind:value={d.name} aria-label="Name of day {i + 1}" placeholder={DAY_TEMPLATES[d.template].name} />
      <button class="btn sm ghost" aria-label="Move {d.name} up" disabled={i === 0} onclick={() => move(i, i - 1)}>↑</button>
      <button class="btn sm ghost" aria-label="Move {d.name} down" disabled={i === days.length - 1} onclick={() => move(i, i + 1)}>↓</button>
      <button class="btn sm ghost" aria-label="Remove {d.name}" onclick={() => days.splice(i, 1)}>×</button>
    </div>
  {:else}
    <p class="muted">Add at least one day.</p>
  {/each}

  <h2>Add a day</h2>
  <div class="chips">
    {#each Object.entries(DAY_TEMPLATES) as [k, t]}
      <button class="chip" onclick={() => add(k)}>+ {k === 'blank' ? 'Blank day' : t.name}</button>
    {/each}
  </div>

  <div class="stack" style="margin-top:24px">
    <button class="btn primary big block" disabled={!days.length} onclick={() => create(false)}>Pick my exercises</button>
    <button class="btn block" disabled={!days.length} onclick={() => create(true)}>Fill the days for me, then I’ll edit</button>
  </div>
</div>

<style>
  .day { display: flex; gap: 6px; margin: 8px 0; }
  .day input { flex: 1; min-width: 0; }
  .day .btn { min-height: 48px; min-width: 44px; padding: 0; font-size: 1.1rem; }
</style>
