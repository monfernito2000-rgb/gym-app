<script lang="ts">
  import { app, commit } from './state.svelte';
  import GymPicker from './components/GymPicker.svelte';
</script>

<div class="page">
  <button class="btn sm ghost" onclick={() => (app.screen = app.gymBack)}>‹ Back</button>
  <h1 style="margin-top:12px">My gym</h1>
  <p class="muted">Tick what your gym has. You’re only offered exercises you can do there. Bodyweight exercises are always available.</p>
  <GymPicker equipment={app.data.equipment} onchange={(e) => commit((d) => { d.equipment = e; })} />
  <button class="btn primary block" style="margin-top:12px" onclick={() => (app.screen = app.gymBack)}>Done</button>
</div>
