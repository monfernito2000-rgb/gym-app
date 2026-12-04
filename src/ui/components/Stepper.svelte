<script lang="ts">
  let {
    value = $bindable(0),
    step = 1,
    min = 0,
    max = 9999,
    label = '',
    suffix = '',
  }: { value: number | null; step?: number; min?: number; max?: number; label?: string; suffix?: string } = $props();

  let editing = $state(false);
  let text = $state('');

  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 1000) / 1000));
  function bump(d: number) {
    value = clamp((value ?? 0) + d);
  }
  function startEdit() {
    text = String(value ?? '');
    editing = true;
  }
  function endEdit() {
    const v = parseFloat(text.replace(',', '.'));
    if (Number.isFinite(v)) value = clamp(v);
    editing = false;
  }
</script>

<div class="stepper">
  {#if label}<div class="lbl">{label}</div>{/if}
  <div class="ctl">
    <button type="button" class="pm" aria-label="Decrease {label}" onclick={() => bump(-step)}>−</button>
    {#if editing}
      <!-- svelte-ignore a11y_autofocus -->
      <input
        class="val tnum"
        type="text"
        inputmode="decimal"
        bind:value={text}
        autofocus
        onblur={endEdit}
        onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
      />
    {:else}
      <button type="button" class="val tnum" onclick={startEdit} aria-label="Edit {label}">
        {+(value ?? 0).toFixed(2)}<small>{suffix}</small>
      </button>
    {/if}
    <button type="button" class="pm" aria-label="Increase {label}" onclick={() => bump(step)}>+</button>
  </div>
</div>

<style>
  .stepper { flex: 1; min-width: 0; }
  .lbl { font-size: .75rem; color: var(--muted); margin-bottom: 4px; text-transform: uppercase; letter-spacing: .04em; }
  .ctl { display: grid; grid-template-columns: 52px 1fr 52px; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--surface-2); }
  .pm { min-height: 56px; border: 0; background: transparent; font-size: 1.6rem; font-weight: 500; color: var(--text); }
  .pm:active { background: var(--line); }
  .val { min-height: 56px; border: 0; background: transparent; font-size: 1.35rem; font-weight: 700; text-align: center; width: 100%; padding: 0; }
  .val small { font-size: .75rem; color: var(--muted); font-weight: 500; margin-left: 2px; }
  input.val { border-radius: 0; outline: 2px solid var(--accent); }
</style>
