<script lang="ts">
  import { allExercises, equipmentText } from '../data/library';
  import type { Exercise, GymData, Program, ProgramExercise } from '../data/schema';
  import { alternatives, availableExercises, prescriptionFor, generateProgram } from '../engine/generator';
  import {
    addDay, CUSTOM_SPLIT, hasEquipment, moveDay, removeDay, suggestExercises, switchProgram, useGeneratedProgram, useSavedProgram,
  } from '../engine/programs';
  import { BALANCED_MUSCLES, DAY_TEMPLATES, MUSCLE_GROUPS, WEEKLY_SET_BANDS } from '../engine/rules';
  import { estimateMinutes, plannedWeeklySets } from '../engine/volume';
  import { app, commit, commitUndoable, lib, nowIso, openGym } from './state.svelte';
  import { fmtDate, mmss, MUSCLE_LABELS, programTitle } from './format';
  import Sheet from './components/Sheet.svelte';
  import Stepper from './components/Stepper.svelte';
  import Confirm from './components/Confirm.svelte';
  import NewProgram from './NewProgram.svelte';

  const L = $derived(lib());
  const prog = $derived(app.data.program!);
  const own = $derived(prog.split === CUSTOM_SPLIT);
  // A program you made can have more or fewer days than you train per week.
  const perWeek = $derived(own ? app.data.profile.daysPerWeek : prog.days.length);
  const vol = $derived(plannedWeeklySets(prog.days, L, perWeek));
  const band = $derived(WEEKLY_SET_BANDS[app.data.profile.experience]);
  const allLib = $derived(allExercises(app.data));
  const flags = $derived(app.data.painFlags.map((f, i) => ({ ...f, i })).filter((f) => !f.resolved));

  let editing = $state<{ d: number; x: number } | null>(null);
  let swapMode = $state(false);
  let adding = $state<number | null>(null);
  let search = $state('');
  let confirmRegen = $state(false);
  let making = $state(false);
  let renaming = $state(false);
  let addingDay = $state(false);
  let dayMenu = $state<number | null>(null);
  /** Exercise picker filter: a muscle group, 'day' (this day's muscles) or 'all'. */
  let filter = $state('all');
  /** Exercises added since the picker opened: tapping one again takes it back out. */
  let justAdded = $state<string[]>([]);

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
  function editProgram(fn: (p: Program) => Program) {
    void commit((data) => { data.program = fn($state.snapshot(data.program!) as Program); });
  }
  function openPicker(d: number) {
    adding = d;
    dayMenu = null;
    search = '';
    justAdded = [];
    filter = DAY_TEMPLATES[prog.days[d].template ?? '']?.muscles.length ? 'day' : 'all';
  }
  function pickExercise(ex: Exercise) {
    const d = adding!;
    if (inDay.has(ex.id)) {
      if (!justAdded.includes(ex.id)) return;
      justAdded = justAdded.filter((x) => x !== ex.id);
      void commit((data) => {
        const day = data.program!.days[d];
        day.exercises = day.exercises.filter((x) => x.exerciseId !== ex.id);
      });
      return;
    }
    justAdded.push(ex.id);
    void commit((data) => {
      data.program!.days[d].exercises.push(prescriptionFor(ex, data.profile.goal, ex.type === 'compound' ? 'secondary' : 'accessory'));
    });
  }
  function suggest(d: number) {
    dayMenu = null;
    commitUndoable('Exercises suggested', (data) => {
      const day = data.program!.days[d];
      day.exercises = suggestExercises(
        day.template!,
        { profile: $state.snapshot(data.profile), equipment: [...data.equipment], library: allLib },
        $state.snapshot(data.program!.days).filter((_, i) => i !== d),
      );
    });
  }
  function shiftDay(delta: number) {
    const from = dayMenu!;
    editProgram((p) => moveDay(p, from, from + delta));
    dayMenu = from + delta;
  }
  function deleteDay() {
    const d = dayMenu!;
    dayMenu = null;
    commitUndoable('Day deleted', (data) => { data.program = removeDay($state.snapshot(data.program!) as Program, d); });
  }
  function regenerate() {
    confirmRegen = false;
    commitUndoable(own ? 'New program built' : 'Program regenerated', (data) => {
      const cur = $state.snapshot(data) as GymData;
      return useGeneratedProgram(cur, generateProgram({
        profile: cur.profile, equipment: cur.equipment, library: allLib, now: nowIso(), previous: cur.program,
      }));
    });
    window.scrollTo({ top: 0 });
  }
  function activate(i: number) {
    commitUndoable('Program switched', (data) => useSavedProgram($state.snapshot(data) as GymData, i));
    window.scrollTo({ top: 0 });
  }
  function copyProgram() {
    renaming = false;
    commitUndoable('Copy made. You’re now on the copy.', (data) => {
      const cur = $state.snapshot(data) as GymData;
      const p = cur.program!;
      const stamp = Date.now().toString(36);
      return switchProgram(cur, {
        ...structuredClone(p), split: CUSTOM_SPLIT, name: `${programTitle(p)} (copy)`,
        days: structuredClone(p.days).map((d, i) => ({ ...d, id: `day-${stamp}-${i}` })),
      });
    });
  }
  const inDay = $derived(new Set(adding === null ? [] : prog.days[adding]?.exercises.map((x) => x.exerciseId)));
  const dayTemplate = $derived(adding === null ? undefined : DAY_TEMPLATES[prog.days[adding]?.template ?? '']);
  const addable = $derived.by(() => {
    if (adding === null) return [];
    const q = search.trim().toLowerCase();
    const muscles = filter === 'day' ? dayTemplate?.muscles : MUSCLE_GROUPS[filter];
    return availableExercises(allLib, app.data.equipment, app.data.profile)
      .filter((e) => (q
        ? e.name.toLowerCase().includes(q) || e.primaryMuscles.some((m) => MUSCLE_LABELS[m].toLowerCase().includes(q))
        : !muscles || muscles.includes(e.primaryMuscles[0])))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
</script>

{#if making}
  <NewProgram oncancel={() => (making = false)} ondone={() => (making = false)} />
{:else}
<div class="page">
  <div class="spread">
    <h1>{programTitle(prog)}</h1>
    <button class="btn sm ghost" onclick={() => (renaming = true)}>Edit</button>
  </div>
  <p class="muted small">{prog.days.length} {prog.days.length === 1 ? 'day' : 'days'} in rotation, not tied to weekdays · made {fmtDate(prog.generatedAt)}</p>
  <div class="row wrap" style="margin:12px 0">
    <button class="btn sm" class:primary={!own} onclick={() => { making = true; window.scrollTo({ top: 0 }); }}>+ Make my own program</button>
    <button class="btn sm" onclick={openGym}>My gym</button>
  </div>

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
        <span class="row">
          {#if day.exercises.length}<span class="badge">~{Math.round(estimateMinutes(day.exercises))} min</span>{/if}
          <button class="btn sm ghost" aria-label="Edit {day.name}" onclick={() => (dayMenu = d)}>Edit</button>
        </span>
      </div>
      <div class="list">
        {#each day.exercises as x, i}
          {@const e = L.get(x.exerciseId)}
          <button class="item" onclick={() => { editing = { d, x: i }; swapMode = false; }}>
            <span class="grow">
              <span class="nm">{e?.name ?? x.exerciseId}{favs.has(x.exerciseId) ? ' ★' : ''}</span>
              <span class="small muted tnum">{x.sets} × {x.repRange[0]}–{x.repRange[1]} · RIR {x.targetRir} · rest {mmss(x.restSec)}{x.nextWeightKg !== null ? ` · next ${x.nextWeightKg} kg` : ''}</span>
              {#if e && !hasEquipment(e, app.data.equipment)}<span class="small missing">Not at your gym. Tap to swap.</span>{/if}
            </span>
            <span class="muted">›</span>
          </button>
        {:else}
          <p class="muted small">No exercises yet.</p>
        {/each}
      </div>
      <div class="row wrap">
        <button class="btn sm" class:primary={!day.exercises.length} onclick={() => openPicker(d)}>+ Add exercises</button>
        {#if !day.exercises.length && DAY_TEMPLATES[day.template ?? '']?.slots.length}
          <button class="btn sm" onclick={() => suggest(d)}>Suggest exercises</button>
        {/if}
      </div>
    </div>
  {/each}
  <button class="btn block" onclick={() => (addingDay = true)}>+ Add a day</button>

  <h2>Weekly sets per muscle</h2>
  <div class="card">
    <p class="small muted">Planned hard sets at {perWeek} {perWeek === 1 ? 'workout' : 'workouts'} a week (primary = 1, secondary = ½). Target {band[0]}–{band[1]}.</p>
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

  {#if app.data.savedPrograms.length}
    <h2>Saved programs</h2>
    {#each app.data.savedPrograms as p, i}
      <div class="card spread">
        <div class="grow"><h3>{programTitle(p)}</h3><p class="small muted">{p.days.map((d) => d.name).join(', ')}</p></div>
        <button class="btn sm" aria-label="Use {programTitle(p)}" onclick={() => activate(i)}>Use</button>
        <button class="btn sm ghost" aria-label="Delete {programTitle(p)}" onclick={() => commitUndoable('Program deleted', (d) => { d.savedPrograms.splice(i, 1); })}>×</button>
      </div>
    {/each}
  {/if}

  <button class="btn block ghost" style="margin-top:16px" onclick={() => (confirmRegen = true)}>{own ? 'Build a program for me instead' : 'Regenerate program'}</button>
  <p class="small muted" style="margin-top:6px">Keeps your history and weights. Change goal or days per week in Settings → Edit profile.</p>
</div>
{/if}

{#if renaming}
  <Sheet title="Edit program" onclose={() => (renaming = false)}>
    <label class="field"><span>Name</span><input type="text" value={programTitle(prog)} onchange={(e) => { const v = e.currentTarget.value.trim(); void commit((d) => { d.program!.name = v; }); }} /></label>
    <div class="stack">
      <button class="btn primary block" onclick={() => (renaming = false)}>Done</button>
      <button class="btn block" onclick={copyProgram}>Make a copy to change</button>
    </div>
  </Sheet>
{/if}

{#if addingDay}
  <Sheet title="Add a day" onclose={() => (addingDay = false)}>
    <div class="chips">
      {#each Object.entries(DAY_TEMPLATES) as [k, t]}
        <button class="chip" onclick={() => { addingDay = false; editProgram((p) => addDay(p, k, nowIso())); }}>{k === 'blank' ? 'Blank day' : t.name}</button>
      {/each}
    </div>
  </Sheet>
{/if}

{#if dayMenu !== null && prog.days[dayMenu]}
  {@const day = prog.days[dayMenu]}
  <Sheet title={day.name} onclose={() => (dayMenu = null)}>
    <label class="field"><span>Name</span><input type="text" value={day.name} onchange={(e) => { const v = e.currentTarget.value.trim(); const i = dayMenu!; if (v) void commit((d) => { d.program!.days[i].name = v; }); }} /></label>
    <div class="row wrap">
      <button class="btn sm" disabled={dayMenu === 0} onclick={() => shiftDay(-1)}>Move up</button>
      <button class="btn sm" disabled={dayMenu === prog.days.length - 1} onclick={() => shiftDay(1)}>Move down</button>
      <button class="btn sm danger" disabled={prog.days.length === 1} onclick={deleteDay}>Delete day</button>
    </div>
    <button class="btn primary block" style="margin-top:14px" onclick={() => (dayMenu = null)}>Done</button>
  </Sheet>
{/if}

{#if editing && pe && peEx}
  <Sheet title={peEx.name} onclose={() => (editing = null)}>
    {#if swapMode}
      <p class="muted small">Same movement, your equipment.</p>
      <div class="stack">
        {#each alternatives(peEx.id, allLib, app.data.equipment, app.data.profile) as a}
          <button class="btn block" style="justify-content:space-between" onclick={() => swapTo(a.id)}><span>{a.name}</span><span class="small muted">{equipmentText(a)}</span></button>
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

{#if adding !== null && prog.days[adding]}
  <Sheet title="Add to {prog.days[adding].name}" onclose={() => (adding = null)}>
    <input type="text" placeholder="Search all exercises" bind:value={search} />
    {#if !search.trim()}
      <div class="filters">
        {#if dayTemplate?.muscles.length}<button class="chip" class:on={filter === 'day'} onclick={() => (filter = 'day')}>For this day</button>{/if}
        <button class="chip" class:on={filter === 'all'} onclick={() => (filter = 'all')}>All</button>
        {#each Object.keys(MUSCLE_GROUPS) as g}
          <button class="chip" class:on={filter === g} onclick={() => (filter = g)}>{g}</button>
        {/each}
      </div>
    {/if}
    <div class="picker">
      {#each addable as e (e.id)}
        {@const on = inDay.has(e.id)}
        <button class="item" aria-pressed={on} disabled={on && !justAdded.includes(e.id)} onclick={() => pickExercise(e)}>
          <span class="grow">
            <span class="nm">{e.name}</span>
            <span class="small muted">{e.primaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ')} · {equipmentText(e)}</span>
          </span>
          <span class="mark" class:on>{on ? '✓' : '+'}</span>
        </button>
      {:else}
        <p class="muted">Nothing here with the equipment in your gym.</p>
      {/each}
      <p class="small muted">Missing something? Only exercises your gym has are listed.</p>
      <button class="btn sm" onclick={openGym}>Edit my gym</button>
    </div>
    <button class="btn primary block done" onclick={() => (adding = null)}>{justAdded.length ? `Done, ${justAdded.length} added` : 'Done'}</button>
  </Sheet>
{/if}

{#if confirmRegen}
  <Confirm title={own ? 'Build a program for you?' : 'Regenerate program?'} text={own ? 'The app builds a new program from your profile. Yours is kept under Saved programs, so you can switch back any time.' : 'Your exercises and set counts are rebuilt from your profile. History and weight overrides are kept, and you can undo right after.'} confirmLabel={own ? 'Build it' : 'Regenerate'} danger={false} onconfirm={regenerate} oncancel={() => (confirmRegen = false)} />
{/if}

<style>
  .list { margin: 8px 0; }
  .item { width: 100%; display: flex; align-items: center; gap: 10px; background: none; border: 0; border-bottom: 1px solid var(--line); padding: 10px 0; text-align: left; min-height: 56px; }
  .item .nm { display: block; font-weight: 600; }
  .item .small { display: block; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
  .missing { color: var(--warn); }
  .filters { display: flex; gap: 8px; overflow-x: auto; margin: 10px -16px 0; padding: 0 16px 4px; scrollbar-width: none; }
  .filters .chip { flex: none; }
  .picker { margin: 6px 0 12px; }
  .item:disabled { opacity: .6; }
  .mark { width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--line); display: inline-flex; align-items: center; justify-content: center; flex: none; font-weight: 700; }
  .mark.on { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .done { position: sticky; bottom: 0; }
</style>
