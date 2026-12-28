<script lang="ts">
  import { downloadJson } from '../data/store';
  import { startDeload, skipDeload } from '../engine/progression';
  import { buildActiveSession, previewDay, sessionDayName } from '../engine/session';
  import { WEEKLY_SET_BANDS, BALANCED_MUSCLES } from '../engine/rules';
  import { actualWeeklySets } from '../engine/volume';
  import { app, commit, lib, nowIso } from './state.svelte';
  import { fmtDate, fmtPrescription, MUSCLE_LABELS } from './format';
  import { markExported, sessionsSinceExport } from './backup';
  import Sheet from './components/Sheet.svelte';

  let now = $state(nowIso());
  let pickDay = $state(false);
  let chosenDay = $state<number | undefined>(undefined);
  let exportTick = $state(0);

  const L = $derived(lib());
  const pv = $derived(previewDay(app.data, L, now, chosenDay));
  const active = $derived(app.data.activeSession);
  const lastSession = $derived(app.data.sessions.at(-1));
  const backupDue = $derived.by(() => {
    exportTick;
    const n = app.data.settings.backupReminderEverySessions;
    return n > 0 && sessionsSinceExport(app.data.sessions.length) >= n;
  });
  const openFlags = $derived(app.data.painFlags.filter((f) => !f.resolved));
  const week = $derived(actualWeeklySets(app.data.sessions, L, now));
  const band = $derived(WEEKLY_SET_BANDS[app.data.profile.experience]);

  function start() {
    now = nowIso();
    const s = buildActiveSession(app.data, L, now, chosenDay);
    void commit((d) => { d.activeSession = s; });
    app.screen = 'session';
  }
  function exportNow() {
    downloadJson($state.snapshot(app.data));
    markExported(app.data.sessions.length);
    exportTick++;
  }
</script>

<div class="page">
  <p class="muted small">{fmtDate(now)}{lastSession ? ` · last workout ${fmtDate(lastSession.startedAt)}` : ''}</p>

  {#if active}
    <div class="card notice accent">
      <h3>Workout in progress</h3>
      <p class="muted">{sessionDayName(app.data, active) ?? 'Workout'} · started {new Date(active.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
      <button class="btn primary big block" style="margin-top:10px" onclick={() => (app.screen = 'session')}>Resume</button>
    </div>
  {/if}

  {#if pv}
    <h1>{pv.name}</h1>
    <div class="row wrap">
      <span class="badge">~{Math.round(pv.minutes)} min</span>
      <span class="badge">{pv.items.length} exercises</span>
      {#if pv.deload.active}<span class="badge accent">Deload week</span>{/if}
      {#if chosenDay !== undefined}<span class="badge warn">Chosen manually</span>{/if}
    </div>

    {#if pv.deload.due}
      <div class="card notice">
        <h3>Deload due</h3>
        <p class="muted">{pv.deload.reason} One easy week: about half the sets, load −10%.</p>
        <div class="row" style="margin-top:8px">
          <button class="btn primary" onclick={() => commit((d) => { d.program = startDeload(d.program!, nowIso()); })}>Start deload week</button>
          <button class="btn" onclick={() => commit((d) => { d.program = skipDeload(d.program!, d.settings, nowIso()); })}>Next week</button>
        </div>
      </div>
    {/if}
    {#if pv.returning}
      <div class="card notice"><h3>Welcome back</h3><p class="muted">{Math.floor(pv.daysOff)} days since your last session, so loads are reduced for today.</p></div>
    {/if}
    {#if backupDue}
      <div class="card notice">
        <h3>Back up your data</h3>
        <p class="muted">Export your data file and keep a copy somewhere safe.</p>
        <button class="btn" style="margin-top:8px" onclick={exportNow}>Export gym-data.json</button>
      </div>
    {/if}
    {#if openFlags.length}
      <div class="card notice">
        <h3>Review: something hurt</h3>
        <p class="muted">{openFlags.map((f) => L.get(f.exerciseId)?.name).join(', ')}. Check it in Program.</p>
        <button class="btn sm" style="margin-top:8px" onclick={() => (app.screen = 'program')}>Open program</button>
      </div>
    {/if}

    {#if !pv.items.length}
      <div class="card notice accent">
        <h3>No exercises yet</h3>
        <p class="muted">Pick the exercises for {pv.name} before you start.</p>
        <button class="btn primary" style="margin-top:8px" onclick={() => (app.screen = 'program')}>Pick exercises</button>
      </div>
      {#if !active}<button class="btn ghost sm block" onclick={() => (pickDay = true)}>Do a different day</button>{/if}
    {:else if !active}
      <button class="btn primary big block" style="margin:16px 0 4px" onclick={start}>Start workout</button>
      <button class="btn ghost sm block" onclick={() => (pickDay = true)}>Do a different day</button>
    {/if}

    <div class="stack" style="margin-top:12px">
      {#each pv.items as { ex, p }}
        <div class="card">
          <div class="spread"><h3>{ex.name}</h3>{#if p.kind === 'calibration'}<span class="badge warn">calibrate</span>{:else if p.kind === 'increase'}<span class="badge accent">+ load</span>{:else if p.kind === 'stall'}<span class="badge warn">reset</span>{/if}</div>
          <p class="tnum">{fmtPrescription(p, ex)}</p>
          <p class="small muted">{p.why}</p>
        </div>
      {/each}
    </div>

    <h2>This week</h2>
    <div class="card">
      <p class="small muted">Hard sets in the last 7 days. Target {band[0]}–{band[1]} per muscle.</p>
      <table class="vol">
        <tbody>
          {#each BALANCED_MUSCLES as m}
            {@const v = week[m] ?? 0}
            <tr>
              <td>{MUSCLE_LABELS[m]}</td>
              <td class="tnum" style="width:3.5em;text-align:right">{+v.toFixed(1)}</td>
              <td style="width:45%"><div class="bar"><i class:low={v < band[0]} class:high={v > band[1]} style="width:{Math.min(100, (v / band[1]) * 100)}%"></i><b style="left:{(band[0] / band[1]) * 100}%"></b></div></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

{#if pickDay && app.data.program}
  <Sheet title="Pick a day" onclose={() => (pickDay = false)}>
    <div class="stack">
      {#each app.data.program.days as d, i}
        <button class="btn block" class:primary={i === pv?.dayIndex} onclick={() => { chosenDay = i === app.data.program!.nextDayIndex ? undefined : i; pickDay = false; }}>{d.name}{i === app.data.program.nextDayIndex ? ' (next in rotation)' : ''}</button>
      {/each}
    </div>
  </Sheet>
{/if}
