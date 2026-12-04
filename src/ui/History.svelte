<script lang="ts">
  import { computePRs, e1rm, workingSets } from '../engine/e1rm';
  import { app, commit, commitUndoable, lib } from './state.svelte';
  import { fmtDate, fmtDateLong, fmtKg, mmss } from './format';
  import LineChart from './components/LineChart.svelte';
  import Sheet from './components/Sheet.svelte';
  import Confirm from './components/Confirm.svelte';
  import Stepper from './components/Stepper.svelte';

  const L = $derived(lib());
  let tab = $state<'sessions' | 'exercises' | 'body'>('sessions');
  let openSession = $state<string | null>(null);
  let openExercise = $state<string | null>(null);
  let confirmDelete = $state<string | null>(null);

  const sessions = $derived([...app.data.sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)));
  const exerciseIds = $derived.by(() => {
    const last = new Map<string, string>();
    for (const s of app.data.sessions) for (const e of s.entries) if (workingSets(e.sets).length) {
      const prev = last.get(e.exerciseId);
      if (!prev || s.startedAt > prev) last.set(e.exerciseId, s.startedAt);
    }
    return [...last.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => id);
  });

  const sel = $derived(sessions.find((s) => s.id === openSession));

  // Per-exercise detail
  const detail = $derived.by(() => {
    if (!openExercise) return null;
    const id = openExercise;
    const rows = [...app.data.sessions]
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
      .map((s) => ({ s, sets: s.entries.filter((e) => e.exerciseId === id).flatMap((e) => workingSets(e.sets)).filter((x) => x.reps > 0) }))
      .filter((r) => r.sets.length);
    const e1 = rows.map((r) => ({ x: Date.parse(r.s.startedAt), y: Math.max(...r.sets.map((x) => e1rm(x.weightKg, x.reps))), t: fmtDate(r.s.startedAt) }));
    const best = rows.map((r) => ({ x: Date.parse(r.s.startedAt), y: Math.max(...r.sets.map((x) => x.weightKg)), t: fmtDate(r.s.startedAt) }));
    const notes = app.data.sessions.flatMap((s) => s.entries.filter((e) => e.exerciseId === id && e.note).map((e) => ({ at: s.startedAt, note: e.note })));
    return { rows: rows.reverse(), e1, best, prs: computePRs(app.data.sessions, id), notes };
  });
  const detailEx = $derived(openExercise ? L.get(openExercise) : null);

  function del(id: string) {
    confirmDelete = null;
    openSession = null;
    commitUndoable('Session deleted', (d) => { d.sessions = d.sessions.filter((s) => s.id !== id); });
  }

  // Bodyweight log
  let bw = $state<number>(app.data.bodyweightLog.at(-1)?.kg ?? app.data.profile.bodyweightKg ?? 75);
  const bwPoints = $derived(app.data.bodyweightLog.map((b) => ({ x: Date.parse(b.date), y: b.kg, t: fmtDate(b.date) })).sort((a, b) => a.x - b.x));
  function logBw() {
    const date = new Date().toISOString().slice(0, 10);
    void commit((d) => {
      d.bodyweightLog = [...d.bodyweightLog.filter((b) => b.date !== date), { date, kg: bw }];
      d.profile.bodyweightKg = bw;
    });
  }
</script>

<div class="page">
  <h1>History</h1>
  <div class="chips" style="margin:8px 0 12px">
    <button class="chip" class:on={tab === 'sessions'} onclick={() => (tab = 'sessions')}>Sessions</button>
    <button class="chip" class:on={tab === 'exercises'} onclick={() => (tab = 'exercises')}>Exercises</button>
    <button class="chip" class:on={tab === 'body'} onclick={() => (tab = 'body')}>Bodyweight</button>
  </div>

  {#if tab === 'sessions'}
    {#each sessions as s}
      {@const ws = s.entries.flatMap((e) => workingSets(e.sets))}
      <button class="card item" onclick={() => (openSession = s.id)}>
        <div class="spread">
          <h3>{app.data.program?.days.find((d) => d.id === s.dayId)?.name ?? s.dayId}</h3>
          <span class="small muted">{fmtDate(s.startedAt)}</span>
        </div>
        <p class="small muted">{s.entries.length} exercises · {ws.length} sets{s.endedAt ? ` · ${Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60000)} min` : ''}{s.deload ? ' · deload' : ''}</p>
      </button>
    {:else}
      <p class="muted">No workouts yet. Your first one shows up here.</p>
    {/each}
  {:else if tab === 'exercises'}
    {#each exerciseIds as id}
      {@const pr = computePRs(app.data.sessions, id)}
      <button class="card item" onclick={() => (openExercise = id)}>
        <div class="spread"><h3>{L.get(id)?.name ?? id}</h3><span class="muted">›</span></div>
        <p class="small muted tnum">Best {pr.heaviest ? `${fmtKg(pr.heaviest.weightKg)} × ${pr.heaviest.reps}` : '—'}{pr.bestE1rm && pr.bestE1rm.value > 0 ? ` · e1RM ${fmtKg(Math.round(pr.bestE1rm.value * 2) / 2)}` : ''}</p>
      </button>
    {:else}
      <p class="muted">Nothing logged yet.</p>
    {/each}
  {:else}
    <div class="card">
      <Stepper label="Bodyweight kg" bind:value={bw} step={0.1} />
      <button class="btn primary block" style="margin-top:10px" onclick={logBw}>Log today</button>
    </div>
    {#if bwPoints.length > 1}<div class="card"><LineChart points={bwPoints} label="Bodyweight" /></div>{/if}
    {#each [...app.data.bodyweightLog].reverse() as b}
      <div class="spread row-line"><span>{fmtDate(b.date)}</span><span class="tnum">{fmtKg(b.kg)}</span></div>
    {/each}
  {/if}
</div>

{#if sel}
  <Sheet title={fmtDateLong(sel.startedAt)} onclose={() => (openSession = null)}>
    {#each sel.entries as e}
      <div class="card">
        <h3>{L.get(e.exerciseId)?.name ?? e.exerciseId}{e.pain ? ' · hurt' : ''}</h3>
        {#each e.sets as st}
          <div class="spread small tnum" class:muted={st.warmup}>
            <span>{st.warmup ? 'W ' : ''}{st.weightKg ? fmtKg(st.weightKg) : 'BW'} × {st.reps}{st.rir !== null ? ` · RIR ${st.rir}` : ''}</span>
            {#if st.restTakenSec !== null}<span class="muted">rest {mmss(st.restTakenSec)}</span>{/if}
          </div>
        {/each}
        {#if e.note}<p class="small muted">“{e.note}”</p>{/if}
      </div>
    {/each}
    {#if sel.bodyweightKg}<p class="small muted">Bodyweight {fmtKg(sel.bodyweightKg)}</p>{/if}
    <button class="btn danger block" style="margin-top:10px" onclick={() => (confirmDelete = sel.id)}>Delete session</button>
  </Sheet>
{/if}

{#if detail && detailEx}
  <Sheet title={detailEx.name} onclose={() => (openExercise = null)}>
    <div class="grid">
      <div class="card stat"><div class="small muted">Heaviest</div><div class="v tnum">{detail.prs.heaviest ? fmtKg(detail.prs.heaviest.weightKg) : '—'}</div><div class="small muted">{detail.prs.heaviest ? `× ${detail.prs.heaviest.reps}` : ''}</div></div>
      <div class="card stat"><div class="small muted">Best e1RM</div><div class="v tnum">{detail.prs.bestE1rm ? fmtKg(Math.round(detail.prs.bestE1rm.value * 2) / 2) : '—'}</div><div class="small muted">{detail.prs.bestE1rm ? `${fmtKg(detail.prs.bestE1rm.weightKg)} × ${detail.prs.bestE1rm.reps}` : ''}</div></div>
    </div>
    {#if detail.e1.length > 1 && detailEx.loadType !== 'bodyweight'}
      <LineChart points={detail.e1} label="Estimated 1RM" />
      <LineChart points={detail.best} label="Heaviest set" />
    {/if}
    {#if detail.prs.repsAtWeight.size}
      <h3 style="margin-top:10px">Most reps at a weight</h3>
      <div class="chips" style="margin-top:6px">
        {#each [...detail.prs.repsAtWeight.entries()].sort((a, b) => b[0] - a[0]).slice(0, 8) as [w, r]}
          <span class="badge tnum">{w ? fmtKg(w) : 'BW'} × {r.reps}</span>
        {/each}
      </div>
    {/if}
    <h3 style="margin-top:14px">Sessions</h3>
    {#each detail.rows as r}
      <div class="spread small tnum row-line"><span class="muted">{fmtDate(r.s.startedAt)}</span><span>{r.sets.map((x) => `${x.weightKg ? +x.weightKg.toFixed(2) : 'BW'}×${x.reps}`).join('  ')}</span></div>
    {/each}
    {#each detail.notes as n}<p class="small muted">{fmtDate(n.at)}: “{n.note}”</p>{/each}
  </Sheet>
{/if}

{#if confirmDelete}
  <Confirm title="Delete this session?" text="Its sets are removed from your history. You can undo right after." confirmLabel="Delete" onconfirm={() => del(confirmDelete!)} oncancel={() => (confirmDelete = null)} />
{/if}

<style>
  .item { display: block; width: 100%; text-align: left; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .stat { margin: 0; }
  .stat .v { font-size: 1.3rem; font-weight: 800; }
  .row-line { padding: 8px 0; border-bottom: 1px solid var(--line); }
</style>
