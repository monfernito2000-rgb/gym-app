<script lang="ts">
  import { downloadJson } from '../data/store';
  import { app, lib } from './state.svelte';
  import { fmtKg } from './format';
  import { markExported } from './backup';

  const sm = $derived(app.summary!);
  const L = $derived(lib());
  const kindLabel = { weight: 'heaviest weight', e1rm: 'best estimated 1RM', reps: 'most reps at a weight' } as const;
  let exported = $state(false);

  function close() {
    app.summary = null;
    app.screen = 'today';
  }
</script>

<div class="page">
  <p class="muted small">Workout saved</p>
  <h1>Nice work</h1>
  <div class="grid">
    <div class="card stat"><div class="v tnum">{sm.durationMin}</div><div class="small muted">minutes</div></div>
    <div class="card stat"><div class="v tnum">{sm.workingSets}</div><div class="small muted">working sets</div></div>
    <div class="card stat"><div class="v tnum">{(sm.volumeKg / 1000).toFixed(1)}<small>t</small></div><div class="small muted">volume</div></div>
  </div>

  <h2>PRs</h2>
  {#if sm.prs.length}
    {#each sm.prs as pr}
      <div class="card"><h3>{L.get(pr.exerciseId)?.name}</h3><p class="small muted">New {pr.kinds.map((k) => kindLabel[k]).join(', ')}</p></div>
    {/each}
  {:else}
    <p class="muted">No new records this time. Consistency is what builds them.</p>
  {/if}

  <h2>Logged</h2>
  {#each sm.session.entries as e}
    <div class="card">
      <h3>{L.get(e.exerciseId)?.name}</h3>
      <p class="small tnum muted">{e.sets.filter((s) => !s.warmup).map((s) => `${s.weightKg ? fmtKg(s.weightKg) : 'BW'}×${s.reps}`).join(' · ')}</p>
    </div>
  {/each}

  {#if sm.backupDue && !exported}
    <div class="card notice">
      <h3>Time to back up</h3>
      <p class="muted">Export your data file and keep a copy somewhere safe.</p>
      <button class="btn" style="margin-top:8px" onclick={() => { downloadJson($state.snapshot(app.data)); markExported(app.data.sessions.length); exported = true; }}>Export gym-data.json</button>
    </div>
  {/if}

  <button class="btn primary big block" style="margin-top:16px" onclick={close}>Done</button>
</div>

<style>
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .stat { text-align: center; margin: 0; }
  .stat .v { font-size: 1.8rem; font-weight: 800; }
  .stat small { font-size: .9rem; color: var(--muted); }
</style>
