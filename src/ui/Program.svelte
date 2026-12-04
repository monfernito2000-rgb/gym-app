<script lang="ts">
  import { LIBRARY } from '../data/library';
  import type { Exercise, ProgramExercise } from '../data/schema';
  import { alternatives, availableExercises, prescriptionFor, generateProgram } from '../engine/generator';
  import { BALANCED_MUSCLES, SPLITS, WEEKLY_SET_BANDS } from '../engine/rules';
  import { estimateMinutes, plannedWeeklySets } from '../engine/volume';
  import { app, commit, commitUndoable, lib, nowIso } from './state.svelte';
  import { fmtDate, mmss, MUSCLE_LABELS } from './format';
  import Sheet from './components/Sheet.svelte';
  import Stepper from './components/Stepper.svelte';
  import Confirm from './components/Confirm.svelte';

  const L = $derived(lib());
  const prog = $derived(app.data.program!);
  const splitLabel = $derived(Object.values(SPLITS).find((s) => s.id === prog.split)?.label ?? prog.split);
  const vol = $derived(plannedWeeklySets(prog.days, L));
  const band = $derived(WEEKLY_SET_BANDS[app.data.profile.experience]);
  const allLib = $derived([...LIBRARY, ...app.data.customExercises]);
  const flags = $derived(app.data.painFlags.map((f, i) => ({ ...f, i })).filter((f) => !f.resolved));

  let editing = $state<{ d: number; x: number } | null>(null);
  let swapMode = $state(false);
  let adding = $state<number | null>(null);
  let search = $state('');
  let confirmRegen = $state(false);

  const pe = $derived(editing ? prog.days[editing.d]?.exercises[editing.x] : null);
  const peEx = $derived(pe ? L.get(pe.exerciseId) : null);
  const favs = $derived(new Set(app.data.profile.preferences.favoriteExercises));
  const avoid = $derived(new Set(app.data.profile.preferences.avoidExercises));

  function mutatePe(fn: (x: ProgramExercise) => void) {
    if (!editing) return;
    const { d, x } = editing;
    void commit((data) => fn(data.program!.days[d].exercises[x]));
  }
  function move(delta: number) {
    if (!editing) return;
    const { d, x } = editing;
    const to = x + delta;
    if (to < 0 || to >= prog.days[d].exercises.length) return;
    void commit((data) => {
      const arr = data.program!.days[d].exercises;
      [arr[x], arr[to]] = [arr[to], arr[x]];
    });
    editing = { d, x: to };
  }
  function remove() {
    if (!editing) return;
    const { d, x } = editing;
    editing = null;
    commitUndoable('Exercise removed', (data) => { data.program!.days[d].exercises.splice(x, 1); });
  }
  function swapTo(id: string) {
    mutatePe((x) => { x.exerciseId = id; x.nextWeightKg = null; });
    swapMode = false;
  }
  function toggleList(key: 'favoriteExercises' | 'avoidExercises', id: string) {
    void commit((data) => {
      const arr = data.profile.preferences[key];
      const i = arr.indexOf(id);
      if (i >= 0) arr.splice(i, 1); else arr.push(id);
    });
  }
  function addExercise(ex: Exercise) {
    const d = adding!;
    void commit((data) => {
      data.program!.days[d].exercises.push(prescriptionFor(ex, data.profile.goal, ex.type === 'compound' ? 'secondary' : 'accessory'));
    });
    adding = null;
    search = '';
  }
  function regenerate() {
    confirmRegen = false;
    commitUndoable('Program regenerated', (data) => {
      data.program = generateProgram({
        profile: $state.snapshot(data.profile), equipment: [...data.equipment], library: allLib, now: nowIso(),
        previous: $state.snapshot(data.program),
      });
    });
  }
  const addable = $derived.by(() => {
    if (adding === null) return [];
    const q = search.trim().toLowerCase();
    const inDay = new Set(prog.days[adding].exercises.map((x) => x.exerciseId));
    return availableExercises(allLib, app.data.equipment, app.data.profile)
      .filter((e) => !inDay.has(e.id) && (!q || e.name.toLowerCase().includes(q) || e.primaryMuscles.some((m) => m.includes(q))))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
</script>

<div class="page">
  <h1>Program</h1>
  <p class="muted small">{splitLabel} · made {fmtDate(prog.generatedAt)} · rotation, not tied to weekdays</p>

  {#if flags.length}
    <h2>To review</h2>
    {#each flags as f}
      <div class="card notice">
        <div class="spread">
          <div><h3>{L.get(f.exerciseId)?.name}</h3><p class="small muted">Hurt on {fmtDate(f.at)}</p></div>
          <button class="btn sm" onclick={() => commit((d) => { d.painFlags[f.i].resolved = true; })}>Reviewed</button>
        </div>
      </div>
    {/each}
  {/if}

  {#each prog.days as day, d}
    <div class="card">
      <div class="spread">
        <h3>{day.name}{d === prog.nextDayIndex ? ' · next' : ''}</h3>
        <span class="badge">~{Math.round(estimateMinutes(day.exercises))} min</span>
      </div>
      <div class="list">
        {#each day.exercises as x, i}
          {@const e = L.get(x.exerciseId)}
          <button class="item" onclick={() => { editing = { d, x: i }; swapMode = false; }}>
            <span class="grow">
              <span class="nm">{e?.name ?? x.exerciseId}{favs.has(x.exerciseId) ? ' ★' : ''}</span>
              <span class="small muted tnum">{x.sets} × {x.repRange[0]}–{x.repRange[1]} · RIR {x.targetRir} · rest {mmss(x.restSec)}{x.nextWeightKg !== null ? ` · next ${x.nextWeightKg} kg` : ''}</span>
            </span>
            <span class="muted">›</span>
          </button>
        {/each}
      </div>
      <button class="btn sm ghost" onclick={() => (adding = d)}>+ Add exercise</button>
    </div>
  {/each}

  <h2>Weekly sets per muscle</h2>
  <div class="card">
    <p class="small muted">Planned hard sets per week (primary = 1, secondary = ½). Target {band[0]}–{band[1]}.</p>
    <table class="vol">
      <tbody>
        {#each BALANCED_MUSCLES as m}
          {@const v = vol[m] ?? 0}
          <tr>
            <td>{MUSCLE_LABELS[m]}</td>
            <td class="tnum" style="width:3.5em;text-align:right">{+v.toFixed(1)}</td>
            <td style="width:45%"><div class="bar"><i class:low={v < band[0]} class:high={v > band[1]} style="width:{Math.min(100, (v / band[1]) * 100)}%"></i><b style="left:{(band[0] / band[1]) * 100}%"></b></div></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <button class="btn block" style="margin-top:16px" onclick={() => (confirmRegen = true)}>Regenerate program</button>
  <p class="small muted" style="margin-top:6px">Keeps your history and weights. Change goal, days or equipment in Settings → Edit profile.</p>
</div>

{#if editing && pe && peEx}
  <Sheet title={peEx.name} onclose={() => (editing = null)}>
    {#if swapMode}
      <p class="muted small">Same movement, your equipment.</p>
      <div class="stack">
        {#each alternatives(peEx.id, allLib, app.data.equipment, app.data.profile) as a}
          <button class="btn block" style="justify-content:space-between" onclick={() => swapTo(a.id)}><span>{a.name}</span><span class="small muted">{a.equipment.join(', ') || 'bodyweight'}</span></button>
        {:else}<p class="muted">No alternatives with your equipment.</p>{/each}
      </div>
      <button class="btn block ghost" style="margin-top:8px" onclick={() => (swapMode = false)}>Back</button>
    {:else}
      <p class="small muted">{peEx.primaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ')}{peEx.secondaryMuscles.length ? ` · also ${peEx.secondaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ')}` : ''}</p>
      <div class="grid2">
        <Stepper label="Sets" bind:value={() => pe.sets, (v) => mutatePe((x) => (x.sets = v ?? 1))} min={1} max={10} />
        <Stepper label="RIR" bind:value={() => pe.targetRir, (v) => mutatePe((x) => (x.targetRir = v ?? 0))} min={0} max={5} />
        <Stepper label="Reps low" bind:value={() => pe.repRange[0], (v) => mutatePe((x) => (x.repRange = [Math.min(v ?? 1, x.repRange[1]), x.repRange[1]]))} min={1} max={100} />
        <Stepper label="Reps high" bind:value={() => pe.repRange[1], (v) => mutatePe((x) => (x.repRange = [x.repRange[0], Math.max(v ?? 1, x.repRange[0])]))} min={1} max={100} />
        <Stepper label="Rest sec" bind:value={() => pe.restSec, (v) => mutatePe((x) => (x.restSec = v ?? 0))} step={15} min={0} max={600} />
        {#if peEx.loadType !== 'bodyweight'}
          <Stepper label="Next weight kg" bind:value={() => pe.nextWeightKg ?? 0, (v) => mutatePe((x) => (x.nextWeightKg = v ? v : null))} step={2.5} />
        {/if}
      </div>
      {#if pe.nextWeightKg !== null}
        <button class="btn sm ghost" onclick={() => mutatePe((x) => (x.nextWeightKg = null))}>Clear weight override (let the app decide)</button>
      {/if}
      <div class="row wrap" style="margin-top:12px">
        <button class="btn sm" onclick={() => (swapMode = true)}>Swap</button>
        <button class="btn sm" onclick={() => move(-1)} disabled={editing.x === 0}>Move up</button>
        <button class="btn sm" onclick={() => move(1)} disabled={editing.x === prog.days[editing.d].exercises.length - 1}>Move down</button>
        <button class="btn sm" class:primary={favs.has(peEx.id)} onclick={() => toggleList('favoriteExercises', peEx.id)}>★ Favorite</button>
        <button class="btn sm" class:primary={avoid.has(peEx.id)} onclick={() => toggleList('avoidExercises', peEx.id)}>Never suggest</button>
        <button class="btn sm danger" onclick={remove}>Remove</button>
      </div>
    {/if}
  </Sheet>
{/if}

{#if adding !== null}
  <Sheet title="Add to {prog.days[adding].name}" onclose={() => { adding = null; search = ''; }}>
    <input type="text" placeholder="Search name or muscle" bind:value={search} />
    <div class="stack" style="margin-top:8px">
      {#each addable as e}
        <button class="btn block" style="justify-content:space-between" onclick={() => addExercise(e)}><span>{e.name}</span><span class="small muted">{e.primaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ')}</span></button>
      {/each}
    </div>
  </Sheet>
{/if}

{#if confirmRegen}
  <Confirm title="Regenerate program?" text="Your exercises and set counts are rebuilt from your profile. History and weight overrides are kept, and you can undo right after." confirmLabel="Regenerate" danger={false} onconfirm={regenerate} oncancel={() => (confirmRegen = false)} />
{/if}

<style>
  .list { margin: 8px 0; }
  .item { width: 100%; display: flex; align-items: center; gap: 10px; background: none; border: 0; border-bottom: 1px solid var(--line); padding: 10px 0; text-align: left; min-height: 56px; }
  .item .nm { display: block; font-weight: 600; }
  .item .small { display: block; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
</style>
