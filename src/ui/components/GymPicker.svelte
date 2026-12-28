<script lang="ts">
  // Tick list of everything in your gym, plus machines you add yourself.
  import { EQUIPMENT_GROUPS } from '../../data/library';
  import type { Equipment, Exercise, Muscle } from '../../data/schema';
  import { customMachine, isExerciseUsed } from '../../engine/programs';
  import { COMPOUND_PATTERN } from '../../engine/rules';
  import { app, commit } from '../state.svelte';
  import { MUSCLE_LABELS } from '../format';
  import Sheet from './Sheet.svelte';

  let { equipment, onchange }: { equipment: Equipment[]; onchange: (e: Equipment[]) => void } = $props();

  let form = $state<null | { id: `custom_${string}` | null; name: string; muscle: Muscle; compound: boolean }>(null);
  const mine = $derived(app.data.customExercises);
  const muscles = Object.entries(MUSCLE_LABELS) as [Muscle, string][];

  const has = (e: string) => equipment.includes(e as Equipment);
  function toggle(e: string) {
    onchange(has(e) ? equipment.filter((x) => x !== e) : [...equipment, e as Equipment]);
  }
  function setGroup(items: string[], on: boolean) {
    const rest = equipment.filter((e) => !items.includes(e));
    onchange(on ? [...rest, ...(items as Equipment[])] : rest);
  }
  function edit(e: Exercise) {
    form = { id: e.id as `custom_${string}`, name: e.name, muscle: e.primaryMuscles[0], compound: e.type === 'compound' };
  }
  function save() {
    if (!form || !form.name.trim()) return;
    const isNew = !form.id;
    const ex = customMachine({ ...form, id: form.id ?? `custom_${Date.now().toString(36)}` });
    void commit((d) => {
      const i = d.customExercises.findIndex((x) => x.id === ex.id);
      if (i >= 0) d.customExercises[i] = ex; else d.customExercises.push(ex);
    });
    if (isNew) onchange([...equipment, ex.id as Equipment]);
    form = null;
  }
  function remove() {
    const id = form!.id!;
    form = null;
    onchange(equipment.filter((e) => e !== id));
    void commit((d) => {
      d.customExercises = d.customExercises.filter((x) => x.id !== id);
      d.equipment = d.equipment.filter((e) => e !== id);
    });
  }
</script>

{#each EQUIPMENT_GROUPS as g}
  {@const items = Object.keys(g.items)}
  {@const all = items.every(has)}
  <div class="card">
    <div class="spread">
      <h3>{g.title}</h3>
      <button class="btn sm ghost" aria-label="{all ? 'Untick' : 'Tick'} all: {g.title}" onclick={() => setGroup(items, !all)}>{all ? 'None' : 'All'}</button>
    </div>
    <div class="cols">
      {#each Object.entries(g.items) as [k, label]}
        <label class="check"><input type="checkbox" checked={has(k)} onchange={() => toggle(k)} />{label}</label>
      {/each}
    </div>
  </div>
{/each}

<div class="card">
  <h3>Other machines</h3>
  <p class="small muted">Anything your gym has that isn’t listed above.</p>
  {#each mine as e (e.id)}
    <div class="row">
      <label class="check grow"><input type="checkbox" checked={has(e.id)} onchange={() => toggle(e.id)} /><span>{e.name} <span class="small muted">{MUSCLE_LABELS[e.primaryMuscles[0]]}</span></span></label>
      <button class="btn sm ghost" aria-label="Edit {e.name}" onclick={() => edit(e)}>Edit</button>
    </div>
  {/each}
  <button class="btn block" style="margin-top:8px" onclick={() => (form = { id: null, name: '', muscle: 'quads', compound: false })}>+ Add a machine</button>
</div>

{#if form}
  <Sheet title={form.id ? 'Edit machine' : 'Add a machine'} onclose={() => (form = null)}>
    <label class="field"><span>Name</span><input type="text" bind:value={form.name} placeholder="e.g. Pendulum squat" /></label>
    <label class="field"><span>Main muscle</span>
      <select bind:value={form.muscle}>{#each muscles as [k, label]}<option value={k}>{label}</option>{/each}</select>
    </label>
    {#if COMPOUND_PATTERN[form.muscle]}
      <label class="check"><input type="checkbox" bind:checked={form.compound} />Big movement, like a press, row or squat</label>
    {/if}
    <button class="btn primary block" style="margin-top:10px" disabled={!form.name.trim()} onclick={save}>{form.id ? 'Save' : 'Add machine'}</button>
    {#if form.id}
      {#if isExerciseUsed(app.data, form.id)}
        <p class="small muted">It’s in a program or in your history, so it can’t be deleted. Untick it if your gym no longer has it.</p>
      {:else}
        <button class="btn danger block" style="margin-top:8px" onclick={remove}>Delete machine</button>
      {/if}
    {/if}
  </Sheet>
{/if}

<style>
  .cols { display: grid; grid-template-columns: 1fr 1fr; column-gap: 12px; }
  .check { line-height: 1.2; }
  .check input { flex: none; }
</style>
