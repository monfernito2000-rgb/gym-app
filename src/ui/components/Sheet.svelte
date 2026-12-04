<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title = '', onclose, children }: { title?: string; onclose: () => void; children: Snippet } = $props();
</script>

<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
  <div class="spread head">
    <h2>{title}</h2>
    <button class="btn sm ghost" onclick={onclose} aria-label="Close">Close</button>
  </div>
  <div class="body">{@render children()}</div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: rgba(0,0,0,.6); z-index: 40; }
  .sheet {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 41; max-height: 86vh; display: flex; flex-direction: column;
    background: var(--surface); border-top-left-radius: 20px; border-top-right-radius: 20px; border: 1px solid var(--line);
    padding: 6px 16px calc(16px + var(--safe-b)); max-width: 640px; margin: 0 auto;
  }
  .head h2 { margin: 12px 0; }
  .body { overflow-y: auto; }
</style>
