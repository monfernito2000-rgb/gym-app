<script lang="ts">
  import { onMount } from 'svelte';
  import { app, init } from './state.svelte';
  import Setup from './Setup.svelte';
  import Today from './Today.svelte';
  import SessionView from './Session.svelte';
  import ProgramView from './Program.svelte';
  import History from './History.svelte';
  import SettingsView from './Settings.svelte';
  import Gym from './Gym.svelte';
  import Summary from './Summary.svelte';

  onMount(init);

  const tabs = [
    { id: 'today', label: 'Today', d: 'M3 12h3m12 0h3M6 8v8m12-8v8M9 6v12m6-12v12M9 12h6' },
    { id: 'program', label: 'Program', d: 'M5 5h14M5 10h14M5 15h9M5 20h6' },
    { id: 'history', label: 'History', d: 'M3 17l5-5 4 3 7-8M14 7h5v5' },
    { id: 'settings', label: 'Settings', d: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 13a7.6 7.6 0 000-2l2-1.5-2-3.4-2.3.9a7.6 7.6 0 00-1.7-1L15 3.6h-4l-.4 2.4a7.6 7.6 0 00-1.7 1l-2.3-.9-2 3.4 2 1.5a7.6 7.6 0 000 2l-2 1.5 2 3.4 2.3-.9a7.6 7.6 0 001.7 1l.4 2.4h4l.4-2.4a7.6 7.6 0 001.7-1l2.3.9 2-3.4z' },
  ] as const;
</script>

{#if !app.ready}
  <div class="page"><p class="muted">Loading…</p></div>
{:else if app.loadError}
  <div class="page">
    <h1>Could not open your data</h1>
    <p class="muted">{app.loadError}</p>
    <p>Your data is still stored on this device. Update the app or import a backup from Settings.</p>
    <button class="btn" onclick={() => { app.loadError = ''; app.screen = 'settings'; }}>Open settings</button>
  </div>
{:else if !app.data.program}
  <Setup />
{:else if app.summary}
  <Summary />
{:else if app.screen === 'session' && app.data.activeSession}
  <SessionView />
{:else}
  {#if app.screen === 'program'}<ProgramView />
  {:else if app.screen === 'history'}<History />
  {:else if app.screen === 'settings'}<SettingsView />
  {:else if app.screen === 'gym'}<Gym />
  {:else}<Today />{/if}
  <nav class="tabs">
    {#each tabs as t}
      <button class:on={app.screen === t.id || (t.id === 'today' && app.screen === 'session') || (app.screen === 'gym' && t.id === app.gymBack)} onclick={() => (app.screen = t.id)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={t.d} /></svg>
        {t.label}
      </button>
    {/each}
  </nav>
{/if}

{#if app.memoryOnly && app.ready}
  <div class="memwarn small">Storage is blocked in this browser, so data lives only until you close this tab. Export it from Settings.</div>
{/if}

{#if app.toast}
  <div class="toast" role="status">
    <span>{app.toast.text}</span>
    {#if app.toast.undo}
      <button onclick={() => { app.toast?.undo?.(); app.toast = null; }}>Undo</button>
    {/if}
  </div>
{/if}

<style>
  .memwarn { position: fixed; top: 0; left: 0; right: 0; z-index: 70; background: var(--warn); color: #1a1100; padding: 6px 12px; text-align: center; }
</style>
