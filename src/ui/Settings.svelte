<script lang="ts">
  import { onMount } from 'svelte';
  import { emptyData, type GymData } from '../data/schema';
  import { canLinkFile, downloadJson, ImportError, linkedFileName, linkFile, parseImport, regrantLinkedFile, unlinkFile } from '../data/store';
  import { app, commit, openGym, persist, toast } from './state.svelte';
  import { EXP_LABELS, GOAL_LABELS } from './format';
  import { markExported } from './backup';
  import Setup from './Setup.svelte';
  import Stepper from './components/Stepper.svelte';
  import Confirm from './components/Confirm.svelte';

  let editProfile = $state(false);
  let confirmReset = $state(false);
  let pendingImport = $state<GymData | null>(null);
  let importError = $state('');
  let linked = $state<string | null>(null);
  const st = $derived(app.data.settings);
  const pr = $derived(app.data.profile);

  onMount(async () => { linked = await linkedFileName(); });

  function set<K extends keyof GymData['settings']>(k: K, v: GymData['settings'][K]) {
    void commit((d) => { d.settings[k] = v; });
  }
  function exportNow() {
    downloadJson($state.snapshot(app.data));
    markExported(app.data.sessions.length);
  }
  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    importError = '';
    try {
      pendingImport = parseImport(await f.text());
    } catch (err) {
      importError = err instanceof ImportError ? err.message : 'Could not read that file.';
    }
  }
  function doImport() {
    const before = $state.snapshot(app.data) as GymData;
    app.data = pendingImport!;
    pendingImport = null;
    void persist();
    toast('Data imported', () => { app.data = before; void persist(); });
  }
  function reset() {
    confirmReset = false;
    const before = $state.snapshot(app.data) as GymData;
    app.data = emptyData();
    void persist();
    app.screen = 'today';
    toast('All data erased', () => { app.data = before; void persist(); });
  }
  async function doLink() {
    try {
      linked = await linkFile($state.snapshot(app.data));
      if (linked) toast(`Saving to ${linked}`);
    } catch { /* cancelled */ }
  }
</script>

{#if editProfile}
  <Setup editing ondone={() => (editProfile = false)} />
{:else}
<div class="page">
  <h1>Settings</h1>

  <h2>Profile</h2>
  <div class="card">
    <p>{GOAL_LABELS[pr.goal]} · {EXP_LABELS[pr.experience].split(' (')[0]} · {pr.daysPerWeek} days/week · {pr.sessionMinutes} min</p>
    <p class="small muted">{pr.limitations.length ? `Go easy on: ${pr.limitations.join(', ')}` : 'No limitations set'}</p>
    <button class="btn sm" style="margin-top:8px" onclick={() => (editProfile = true)}>Edit profile</button>
  </div>

  <h2>My gym</h2>
  <div class="card">
    <p>{app.data.equipment.length} machines and other equipment</p>
    <p class="small muted">Decides which exercises you’re offered.</p>
    <button class="btn sm" style="margin-top:8px" onclick={openGym}>Edit my gym</button>
  </div>

  <h2>Workout</h2>
  <div class="card">
    <label class="check"><input type="checkbox" checked={st.autoStartRestTimer} onchange={(e) => set('autoStartRestTimer', e.currentTarget.checked)} />Start rest timer automatically</label>
    <label class="check"><input type="checkbox" checked={st.keepScreenOn} onchange={(e) => set('keepScreenOn', e.currentTarget.checked)} />Keep screen on during a workout</label>
    <label class="check"><input type="checkbox" checked={st.timerSound} onchange={(e) => set('timerSound', e.currentTarget.checked)} />Timer sound</label>
    <label class="check"><input type="checkbox" checked={st.timerVibrate} onchange={(e) => set('timerVibrate', e.currentTarget.checked)} />Timer vibration (Android)</label>
    <label class="check"><input type="checkbox" checked={st.linearProgression} onchange={(e) => set('linearProgression', e.currentTarget.checked)} />Beginner linear progression (add load every session while all sets are completed)</label>
    <p class="small muted">On iPhone, web apps can’t vibrate or alert while the screen is locked. Keeping the screen on avoids that; the timer is always correct when you look.</p>
  </div>

  <h2>Progression</h2>
  <div class="card">
    <p class="small muted">Smallest load increments (kg)</p>
    <div class="grid2">
      <Stepper label="Barbell lower" bind:value={() => st.incrementsKg.barbell_lower, (v) => commit((d) => { d.settings.incrementsKg.barbell_lower = v || 0.5; })} step={0.5} min={0.5} />
      <Stepper label="Barbell upper" bind:value={() => st.incrementsKg.barbell_upper, (v) => commit((d) => { d.settings.incrementsKg.barbell_upper = v || 0.5; })} step={0.5} min={0.5} />
      <Stepper label="Dumbbell" bind:value={() => st.incrementsKg.dumbbell, (v) => commit((d) => { d.settings.incrementsKg.dumbbell = v || 0.5; })} step={0.5} min={0.5} />
      <Stepper label="Machine / cable" bind:value={() => st.incrementsKg.machine, (v) => commit((d) => { d.settings.incrementsKg.machine = v || 0.5; })} step={0.5} min={0.5} />
      <Stepper label="Deload every (weeks)" bind:value={() => st.deloadEveryWeeks, (v) => set('deloadEveryWeeks', v || 1)} min={2} max={16} />
      <Stepper label="Backup reminder (sessions)" bind:value={() => st.backupReminderEverySessions, (v) => set('backupReminderEverySessions', v ?? 0)} min={0} max={50} />
    </div>
    <p class="small muted" style="margin-top:8px">Units: kg.</p>
  </div>

  <h2>Your data file</h2>
  <div class="card stack">
    <p class="small muted">Everything lives on this device. gym-data.json is the complete backup: export it, keep it safe, import it to restore.</p>
    <button class="btn block" onclick={exportNow}>Export gym-data.json</button>
    <label class="btn block">Import gym-data.json<input type="file" accept="application/json,.json" hidden onchange={onFile} /></label>
    {#if importError}<p class="small" style="color:var(--danger);white-space:pre-line">{importError}</p>{/if}
    {#if canLinkFile()}
      {#if linked}
        <p class="small">Linked to <b>{linked}</b>: every change is also written there.</p>
        <div class="row">
          <button class="btn sm" onclick={async () => { if (await regrantLinkedFile()) { await persist(); toast('Linked file updated'); } }}>Write now</button>
          <button class="btn sm ghost" onclick={async () => { await unlinkFile(); linked = null; }}>Unlink</button>
        </div>
      {:else}
        <button class="btn block ghost" onclick={doLink}>Link a file on disk (desktop)</button>
      {/if}
    {/if}
    <button class="btn danger block" onclick={() => (confirmReset = true)}>Erase all data</button>
  </div>

  <p class="small muted" style="margin-top:20px">Works fully offline. No accounts, no tracking, no network calls. Training rules are evidence-informed defaults, not medical advice.</p>
</div>
{/if}

{#if pendingImport}
  <Confirm
    title="Replace your data?"
    text={`The file has ${pendingImport.sessions.length} sessions${pendingImport.program ? ' and a program' : ''}. It replaces what’s on this device now (${app.data.sessions.length} sessions). You can undo right after.`}
    confirmLabel="Import"
    onconfirm={doImport}
    oncancel={() => (pendingImport = null)}
  />
{/if}
{#if confirmReset}
  <Confirm title="Erase all data?" text="Profile, program and history are deleted from this device. Export first if you want a copy. You can undo right after." confirmLabel="Erase everything" onconfirm={reset} oncancel={() => (confirmReset = false)} />
{/if}

<style>
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  label.btn { cursor: pointer; }
</style>
