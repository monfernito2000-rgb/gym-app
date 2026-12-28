<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { allExercises, equipmentText } from '../data/library';
  import type { LoggedSet } from '../data/schema';
  import { alternatives } from '../engine/generator';
  import { finishSession, restForSet, restTakenSec, sessionDayIndex, sessionDayName, swapInSession } from '../engine/session';
  import { REST } from '../engine/rules';
  import { incrementFor } from '../engine/util';
  import { app, commit, commitUndoable, lib, nowIso, persist } from './state.svelte';
  import { fmtKg, fmtPrescription, mmss, unitLabel } from './format';
  import { beep, keepAwake, primeAudio, vibrate } from './sound';
  import Stepper from './components/Stepper.svelte';
  import Sheet from './components/Sheet.svelte';
  import Confirm from './components/Confirm.svelte';

  const L = $derived(lib());
  const s = $derived(app.data.activeSession!);
  const entry = $derived(s.entries[s.currentEntry]);
  const ex = $derived(L.get(entry.exerciseId)!);
  const p = $derived(entry.prescription);
  const nextIdx = $derived(entry.sets.length);
  const cur = $derived(entry.planned[nextIdx]);
  const allDone = $derived(nextIdx >= entry.planned.length);
  const step = $derived(incrementFor(ex, app.data.settings));
  const dayName = $derived(sessionDayName(app.data, s) ?? 'Workout');

  // ---- clock (timestamp based: always correct after the screen locks) ----
  let now = $state(Date.now());
  let alertedFor = '';
  let tick: ReturnType<typeof setInterval>;
  onMount(() => {
    tick = setInterval(() => {
      now = Date.now();
      const t = s?.restTimer;
      if (t && now >= Date.parse(t.endsAt) && alertedFor !== t.endsAt) {
        alertedFor = t.endsAt;
        // Only alert if we're close to the end time (not when reopening long after).
        if (now - Date.parse(t.endsAt) < 5000) {
          if (app.data.settings.timerSound) beep();
          if (app.data.settings.timerVibrate) vibrate();
        }
      }
    }, 250);
    if (app.data.settings.keepScreenOn) void keepAwake(true);
  });
  onDestroy(() => {
    clearInterval(tick);
    void keepAwake(false);
  });

  const timer = $derived(s.restTimer);
  const remaining = $derived(timer ? (Date.parse(timer.endsAt) - now) / 1000 : 0);
  const elapsedMin = $derived(
    Math.floor(((s.pausedAt ? Date.parse(s.pausedAt) : now) - Date.parse(s.startedAt)) / 60000 - s.pausedTotalSec / 60),
  );

  // Next set target shown in the timer bar.
  const nextTarget = $derived.by(() => {
    if (!allDone && cur) return `${ex.name}: ${ex.loadType === 'bodyweight' && !cur.weightKg ? 'BW' : fmtKg(cur.weightKg)} × ${cur.reps}${cur.warmup ? ' (warm-up)' : ''}`;
    const n = s.entries[s.currentEntry + 1];
    if (n) {
      const nx = L.get(n.exerciseId)!;
      const ps = n.planned[n.sets.length];
      return ps ? `${nx.name}: ${nx.loadType === 'bodyweight' && !ps.weightKg ? 'BW' : fmtKg(ps.weightKg)} × ${ps.reps}` : nx.name;
    }
    return 'Last set done. Finish when ready.';
  });

  // ---- logging ----
  let rir = $state<number | null>(null);
  $effect(() => {
    // reset the RIR chip when moving to another set/exercise
    void s.currentEntry; void nextIdx;
    rir = null;
  });

  function closeRestInto(a: typeof s, endedByNextSet: boolean, at: string) {
    const t = a.restTimer;
    if (!t) return;
    const prev = a.entries[t.entryIndex]?.sets[t.setIndex];
    if (prev && prev.restTakenSec === null) prev.restTakenSec = restTakenSec(t.startedAt, at, endedByNextSet);
    a.restTimer = null;
  }

  function done() {
    primeAudio();
    const at = nowIso();
    void commit((d) => {
      const a = d.activeSession!;
      const e = a.entries[a.currentEntry];
      const plan = e.planned[e.sets.length];
      if (!plan) return;
      closeRestInto(a, true, at);
      const set: LoggedSet = {
        weightKg: plan.weightKg ?? 0,
        reps: plan.reps,
        rir,
        warmup: plan.warmup,
        restTakenSec: null,
        completedAt: at,
      };
      e.sets.push(set);
      // Carry a changed working weight forward to the remaining working sets.
      if (!plan.warmup)
        for (let i = e.sets.length; i < e.planned.length; i++)
          if (!e.planned[i].warmup) e.planned[i].weightKg = set.weightKg;
      const isLastOverall = a.currentEntry === a.entries.length - 1 && e.sets.length >= e.planned.length;
      if (d.settings.autoStartRestTimer && !isLastOverall) {
        const dur = restForSet(e.prescription, plan.warmup);
        a.restTimer = {
          startedAt: at,
          endsAt: new Date(Date.parse(at) + dur * 1000).toISOString(),
          durationSec: dur,
          entryIndex: a.currentEntry,
          setIndex: e.sets.length - 1,
        };
      }
    });
  }

  function adjustTimer(delta: number) {
    void commit((d) => {
      const t = d.activeSession!.restTimer;
      if (!t) return;
      t.endsAt = new Date(Math.max(Date.now(), Date.parse(t.endsAt) + delta * 1000)).toISOString();
      t.durationSec = Math.max(0, t.durationSec + delta);
    });
  }
  function skipTimer() {
    const at = nowIso();
    void commit((d) => closeRestInto(d.activeSession!, false, at));
  }
  function startTimerManually() {
    primeAudio();
    const at = nowIso();
    void commit((d) => {
      const a = d.activeSession!;
      const e = a.entries[a.currentEntry];
      const last = e.sets.length - 1;
      const dur = p.restSec;
      a.restTimer = { startedAt: at, endsAt: new Date(Date.parse(at) + dur * 1000).toISOString(), durationSec: dur, entryIndex: a.currentEntry, setIndex: Math.max(0, last) };
    });
  }

  function undoLastSet() {
    void commit((d) => {
      const a = d.activeSession!;
      const e = a.entries[a.currentEntry];
      e.sets.pop();
      if (a.restTimer && a.restTimer.entryIndex === a.currentEntry && a.restTimer.setIndex >= e.sets.length) a.restTimer = null;
    });
  }
  function addSet() {
    void commit((d) => {
      const e = d.activeSession!.entries[d.activeSession!.currentEntry];
      const last = e.planned.filter((x) => !x.warmup).at(-1) ?? e.planned.at(-1);
      e.planned.push({ weightKg: last?.weightKg ?? 0, reps: last?.reps ?? e.prescription.repRange[0], warmup: false });
    });
  }
  function removePlannedSet(i: number) {
    void commit((d) => { d.activeSession!.entries[d.activeSession!.currentEntry].planned.splice(i, 1); });
  }
  function skipWarmups() {
    void commit((d) => {
      const e = d.activeSession!.entries[d.activeSession!.currentEntry];
      e.planned = [...e.planned.slice(0, e.sets.length), ...e.planned.slice(e.sets.length).filter((x) => !x.warmup)];
    });
  }
  function go(i: number) {
    if (i < 0 || i >= s.entries.length) return;
    void commit((d) => { d.activeSession!.currentEntry = i; });
    window.scrollTo({ top: 0 });
  }
  function togglePause() {
    const at = nowIso();
    void commit((d) => {
      const a = d.activeSession!;
      if (a.pausedAt) {
        a.pausedTotalSec += (Date.parse(at) - Date.parse(a.pausedAt)) / 1000;
        a.pausedAt = null;
      } else {
        closeRestInto(a, false, at);
        a.pausedAt = at;
      }
    });
  }

  // ---- swap / it hurts / note ----
  let sheet = $state<null | 'swap' | 'hurt' | 'note' | 'finish' | 'discard'>(null);
  let alsoInProgram = $state(true);
  const alts = $derived(alternatives(ex.id, allExercises(app.data), app.data.equipment, app.data.profile));

  function doSwap(newId: string, pain: boolean) {
    const at = nowIso();
    const oldId = ex.id;
    const replaceProgram = alsoInProgram;
    void commit((d) => {
      if (pain) {
        d.activeSession!.entries[d.activeSession!.currentEntry].pain = true;
        d.painFlags.push({ exerciseId: oldId, at, resolved: false });
      }
      d.activeSession = swapInSession(d, L, d.activeSession!.currentEntry, newId, at);
      if (replaceProgram && d.program) {
        const day = d.program.days[sessionDayIndex(d.program, d.activeSession)];
        const pe = day?.exercises.find((x) => x.exerciseId === oldId);
        if (pe) { pe.exerciseId = newId; pe.nextWeightKg = null; }
      }
    });
    sheet = null;
  }
  function flagOnly() {
    const at = nowIso();
    const oldId = ex.id;
    void commit((d) => {
      d.activeSession!.entries[d.activeSession!.currentEntry].pain = true;
      d.painFlags.push({ exerciseId: oldId, at, resolved: false });
    });
    sheet = null;
  }

  let bodyweight = $state<number>(app.data.profile.bodyweightKg ?? app.data.bodyweightLog.at(-1)?.kg ?? 75);
  let logBodyweight = $state(false);

  function finish() {
    const at = nowIso();
    if (s.pausedAt) togglePause();
    const r = finishSession(
      { ...$state.snapshot(app.data), activeSession: { ...$state.snapshot(app.data.activeSession!), bodyweightKg: logBodyweight ? bodyweight : null } },
      at,
    );
    app.data = r.data;
    void persist();
    app.summary = { ...r.summary, session: r.session };
    sheet = null;
  }
  function discard() {
    sheet = null;
    commitUndoable('Workout discarded', (d) => { d.activeSession = null; });
    app.screen = 'today';
  }
  const loggedWorking = $derived(s.entries.reduce((n, e) => n + e.sets.filter((x) => !x.warmup).length, 0));
</script>

<div class="page session">
  <header class="spread">
    <button class="btn sm ghost" onclick={() => (app.screen = 'today')} aria-label="Back to Today">‹ Today</button>
    <div class="center">
      <div class="small muted">{dayName}{s.deload ? ' · deload' : ''}</div>
      <div class="tnum small">{elapsedMin} min</div>
    </div>
    <button class="btn sm" onclick={togglePause}>{s.pausedAt ? 'Resume' : 'Pause'}</button>
  </header>

  <div class="pager" role="tablist">
    {#each s.entries as e, i}
      {@const x = L.get(e.exerciseId)}
      {@const w = e.planned.filter((q) => !q.warmup).length}
      {@const dn = e.sets.filter((q) => !q.warmup).length}
      <button role="tab" aria-selected={i === s.currentEntry} class="pg" class:on={i === s.currentEntry} class:complete={dn >= w && w > 0} onclick={() => go(i)}>
        <span class="nm">{x?.name ?? e.exerciseId}</span>
        <span class="tnum small">{dn}/{w}</span>
      </button>
    {/each}
  </div>

  <section class="ex">
    <div class="spread">
      <h1>{ex.name}</h1>
    </div>
    <p class="tnum presc">{fmtPrescription(p, ex)}</p>
    <p class="small muted">{p.why}</p>
    <div class="row wrap" style="margin-top:8px">
      <button class="btn sm" onclick={() => { alsoInProgram = true; sheet = 'swap'; }}>Swap</button>
      <button class="btn sm" onclick={() => { alsoInProgram = true; sheet = 'hurt'; }}>It hurts</button>
      <button class="btn sm" onclick={() => (sheet = 'note')}>{entry.note ? 'Note ✓' : 'Note'}</button>
      {#if entry.planned.slice(nextIdx).some((x) => x.warmup)}
        <button class="btn sm ghost" onclick={skipWarmups}>Skip warm-ups</button>
      {/if}
    </div>
  </section>

  <section class="sets">
    {#each entry.planned as ps, i}
      {#if i < entry.sets.length}
        {@const ls = entry.sets[i]}
        <div class="set done">
          <span class="idx">{ls.warmup ? 'W' : i + 1 - entry.planned.slice(0, i).filter((x) => x.warmup).length}</span>
          <span class="tnum grow">{ex.loadType === 'bodyweight' && !ls.weightKg ? 'BW' : fmtKg(ls.weightKg)} × {ls.reps} {unitLabel(ex)}{ls.rir !== null ? ` · RIR ${ls.rir}` : ''}</span>
          {#if ls.restTakenSec !== null}<span class="small muted tnum">rest {mmss(ls.restTakenSec)}</span>{/if}
          <span class="ok">✓</span>
        </div>
      {:else if i === entry.sets.length}
        <div class="set current card">
          <div class="spread">
            <span class="badge" class:accent={!ps.warmup}>{ps.warmup ? 'Warm-up set' : `Set ${i + 1 - entry.planned.slice(0, i).filter((x) => x.warmup).length} of ${entry.planned.filter((x) => !x.warmup).length}`}</span>
            <button class="btn sm ghost" onclick={() => removePlannedSet(i)} aria-label="Remove this set">Remove</button>
          </div>
          <div class="row" style="margin-top:10px">
            <Stepper label={ex.loadType === 'bodyweight' ? 'Added kg' : 'Weight kg'} bind:value={entry.planned[i].weightKg} step={step} />
            <Stepper label={unitLabel(ex)} bind:value={entry.planned[i].reps} step={ex.repUnit === 'sec' ? 5 : 1} />
          </div>
          {#if !ps.warmup}
            <div class="rir">
              <span class="small muted">RIR</span>
              {#each [0, 1, 2, 3, 4] as v}
                <button class="chip" class:on={rir === v} onclick={() => (rir = rir === v ? null : v)} aria-label="Reps in reserve {v}">{v}</button>
              {/each}
            </div>
          {/if}
          <button class="btn primary big block" style="margin-top:12px" onclick={done} disabled={!!s.pausedAt}>Done</button>
        </div>
      {:else}
        <div class="set todo">
          <span class="idx">{ps.warmup ? 'W' : i + 1 - entry.planned.slice(0, i).filter((x) => x.warmup).length}</span>
          <span class="tnum grow muted">{ex.loadType === 'bodyweight' && !ps.weightKg ? 'BW' : fmtKg(ps.weightKg)} × {ps.reps} {unitLabel(ex)}</span>
          <button class="btn sm ghost" onclick={() => removePlannedSet(i)} aria-label="Remove set">×</button>
        </div>
      {/if}
    {/each}

    <div class="row wrap" style="margin-top:10px">
      <button class="btn sm" onclick={addSet}>+ Add set</button>
      {#if entry.sets.length}<button class="btn sm ghost" onclick={undoLastSet}>Undo last set</button>{/if}
      {#if !timer && entry.sets.length && !allDone}<button class="btn sm ghost" onclick={startTimerManually}>Start rest timer</button>{/if}
    </div>

    {#if allDone}
      {#if s.currentEntry < s.entries.length - 1}
        <button class="btn primary big block" style="margin-top:16px" onclick={() => go(s.currentEntry + 1)}>Next: {L.get(s.entries[s.currentEntry + 1].exerciseId)?.name} →</button>
      {:else}
        <button class="btn primary big block" style="margin-top:16px" onclick={() => (sheet = 'finish')}>Finish workout</button>
      {/if}
    {/if}
  </section>

  <div class="row" style="margin-top:24px">
    <button class="btn ghost sm" disabled={s.currentEntry === 0} onclick={() => go(s.currentEntry - 1)}>‹ Previous</button>
    <div class="grow"></div>
    <button class="btn sm" onclick={() => (sheet = 'finish')}>Finish…</button>
  </div>
</div>

{#if s.pausedAt}
  <div class="paused">
    <h1>Paused</h1>
    <p class="muted">Your sets are saved. Close the app if you need to.</p>
    <button class="btn primary big" onclick={togglePause}>Resume workout</button>
    <button class="btn ghost" onclick={() => (app.screen = 'today')}>Back to Today</button>
  </div>
{/if}

{#if timer}
  {@const over = remaining <= 0}
  <div class="timer" class:over role="timer" aria-live="off">
    <div class="spread">
      <div>
        <div class="small">{over ? 'Rest over. Go!' : 'Rest'}</div>
        <div class="clock tnum">{over ? '+' + mmss(-remaining) : mmss(remaining)}</div>
      </div>
      <div class="next small">Next: {nextTarget}</div>
    </div>
    <div class="tbtns">
      <button class="btn" onclick={() => adjustTimer(-REST.timerStepSec)}>−15 s</button>
      <button class="btn" onclick={() => adjustTimer(REST.timerStepSec)}>+15 s</button>
      <button class="btn" class:primary={over} onclick={skipTimer}>{over ? 'Dismiss' : 'Skip'}</button>
    </div>
  </div>
{/if}

{#if sheet === 'swap' || sheet === 'hurt'}
  <Sheet title={sheet === 'hurt' ? 'Sorry about that' : 'Swap exercise'} onclose={() => (sheet = null)}>
    {#if sheet === 'hurt'}
      <p class="muted">Stop this one. Pick an alternative below; it’s flagged so you can review it later.</p>
      <button class="btn block" style="margin:8px 0" onclick={flagOnly}>Just flag it, keep going</button>
    {/if}
    <label class="check"><input type="checkbox" bind:checked={alsoInProgram} />Also replace it in my program</label>
    <div class="stack">
      {#each alts as a}
        <button class="btn block alt" onclick={() => doSwap(a.id, sheet === 'hurt')}>
          <span>{a.name}</span><span class="small muted">{equipmentText(a)}</span>
        </button>
      {:else}
        <p class="muted">No alternatives with your equipment.</p>
      {/each}
    </div>
  </Sheet>
{/if}

{#if sheet === 'note'}
  <Sheet title="Note for {ex.name}" onclose={() => { sheet = null; void persist(); }}>
    <textarea bind:value={entry.note} placeholder="Seat height 4, felt easy…"></textarea>
    <button class="btn primary block" style="margin-top:10px" onclick={() => { sheet = null; void persist(); }}>Save note</button>
  </Sheet>
{/if}

{#if sheet === 'finish'}
  <Sheet title="Finish workout?" onclose={() => (sheet = null)}>
    <p class="muted">{loggedWorking} working sets logged.</p>
    <label class="check"><input type="checkbox" bind:checked={logBodyweight} />Log bodyweight</label>
    {#if logBodyweight}<Stepper label="Bodyweight kg" bind:value={bodyweight} step={0.1} />{/if}
    <div class="stack" style="margin-top:14px">
      <button class="btn primary big block" onclick={finish}>Finish and save</button>
      <button class="btn block" onclick={() => (sheet = null)}>Keep training</button>
      <button class="btn danger block" onclick={() => (sheet = 'discard')}>Discard workout</button>
    </div>
  </Sheet>
{/if}

{#if sheet === 'discard'}
  <Confirm title="Discard this workout?" text="Logged sets from this session will be deleted. You can undo right after." confirmLabel="Discard" onconfirm={discard} oncancel={() => (sheet = null)} />
{/if}

<style>
  .session { padding-bottom: calc(190px + var(--safe-b)); }
  header .center { text-align: center; }
  .pager { display: flex; gap: 8px; overflow-x: auto; margin: 12px -16px; padding: 0 16px 4px; scrollbar-width: none; }
  .pg { flex: 0 0 auto; max-width: 160px; min-height: 52px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); padding: 6px 10px; text-align: left; display: flex; flex-direction: column; }
  .pg .nm { font-size: .8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pg.on { border-color: var(--accent); }
  .pg.complete .tnum { color: var(--ok); }
  .presc { font-weight: 600; font-size: 1.05rem; margin-top: 6px; }
  .sets { margin-top: 12px; }
  .set { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 4px; border-bottom: 1px solid var(--line); }
  .set.current { display: block; border: 1px solid var(--accent); padding: 12px; margin: 8px 0; }
  .idx { width: 26px; height: 26px; border-radius: 50%; background: var(--surface-2); display: inline-flex; align-items: center; justify-content: center; font-size: .8rem; font-weight: 700; flex: none; }
  .set.done .ok { color: var(--ok); font-weight: 800; }
  .rir { display: flex; align-items: center; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
  .rir .chip { min-width: 44px; padding: 0; }
  .timer { position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; background: var(--surface); border-top: 2px solid var(--line); padding: 10px 16px calc(12px + var(--safe-b)); }
  .timer.over { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .timer.over .btn:not(.primary) { background: rgba(0,0,0,.12); border-color: rgba(0,0,0,.2); color: var(--accent-ink); }
  .timer.over .btn.primary { background: var(--accent-ink); color: var(--accent); }
  .clock { font-size: 2.6rem; font-weight: 800; line-height: 1; }
  .next { text-align: right; max-width: 55%; }
  .tbtns { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-top: 10px; }
  .tbtns .btn { min-height: 60px; font-size: 1.1rem; }
  .paused { position: fixed; inset: 0; z-index: 35; background: color-mix(in srgb, var(--bg) 94%, transparent); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 24px; text-align: center; }
  .alt { justify-content: space-between; text-align: left; }
</style>
