<script lang="ts">
  import Sheet from './Sheet.svelte';
  let {
    title, text = '', confirmLabel = 'Confirm', danger = true, onconfirm, oncancel,
  }: { title: string; text?: string; confirmLabel?: string; danger?: boolean; onconfirm: () => void; oncancel: () => void } = $props();
</script>

<Sheet {title} onclose={oncancel}>
  {#if text}<p class="muted">{text}</p>{/if}
  <div class="stack" style="margin-top:14px">
    <button class="btn block {danger ? 'danger' : 'primary'}" onclick={onconfirm}>{confirmLabel}</button>
    <button class="btn block" onclick={oncancel}>Cancel</button>
  </div>
</Sheet>
