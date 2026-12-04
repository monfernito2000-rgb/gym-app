<script lang="ts">
  // Hand-rolled SVG line chart (no chart library).
  let { points, label = '', unit = 'kg' }: { points: { x: number; y: number; t: string }[]; label?: string; unit?: string } = $props();
  const W = 600, H = 200, P = { l: 40, r: 12, t: 12, b: 24 };
  let hover = $state<number | null>(null);

  const geo = $derived.by(() => {
    if (!points.length) return null;
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    let x0 = Math.min(...xs), x1 = Math.max(...xs);
    if (x0 === x1) { x0 -= 86400000; x1 += 86400000; }
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = Math.max(2.5, (y1 - y0) * 0.15);
    y0 = Math.max(0, y0 - pad); y1 = y1 + pad;
    const sx = (x: number) => P.l + ((x - x0) / (x1 - x0)) * (W - P.l - P.r);
    const sy = (y: number) => H - P.b - ((y - y0) / (y1 - y0)) * (H - P.t - P.b);
    const ticks = [y0, (y0 + y1) / 2, y1];
    return { sx, sy, ticks, path: points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ') };
  });

  function move(e: PointerEvent) {
    if (!geo) return;
    const svg = e.currentTarget as SVGSVGElement;
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    points.forEach((p, i) => { const d = Math.abs(geo.sx(p.x) - x); if (d < bd) { bd = d; best = i; } });
    hover = best;
  }
</script>

{#if geo}
  <figure>
    {#if label}<figcaption class="small muted">{label}</figcaption>{/if}
    <svg viewBox="0 0 {W} {H}" role="img" aria-label={label} onpointermove={move} onpointerleave={() => (hover = null)}>
      {#each geo.ticks as t}
        <line x1={P.l} x2={W - P.r} y1={geo.sy(t)} y2={geo.sy(t)} class="grid" />
        <text x={P.l - 6} y={geo.sy(t) + 4} text-anchor="end" class="axis">{Math.round(t)}</text>
      {/each}
      <path d={geo.path} class="line" />
      {#each points as p, i}
        <circle cx={geo.sx(p.x)} cy={geo.sy(p.y)} r={hover === i ? 6 : 3.5} class="dot" />
      {/each}
      {#if hover !== null}
        {@const p = points[hover]}
        <text x={Math.min(W - P.r - 4, Math.max(P.l + 70, geo.sx(p.x)))} y={P.t + 10} text-anchor="middle" class="tip">
          {+p.y.toFixed(1)} {unit} · {p.t}
        </text>
      {/if}
    </svg>
  </figure>
{/if}

<style>
  figure { margin: 8px 0; }
  svg { width: 100%; height: auto; touch-action: pan-y; }
  .grid { stroke: var(--line); stroke-width: 1; }
  .axis { fill: var(--muted); font-size: 12px; }
  .line { fill: none; stroke: var(--accent); stroke-width: 2.5; stroke-linejoin: round; }
  .dot { fill: var(--accent); }
  .tip { fill: var(--text); font-size: 13px; font-weight: 600; }
</style>
