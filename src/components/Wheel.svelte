<script lang="ts">
  import { linearToSrgb, maxChroma, oklabToLinear, lchToCss } from '../lib/color/oklab';
  import { hueToWheel, wheelToHue, type WheelId } from '../lib/color/wheel';
  import { studio } from '../lib/studio.svelte';
  import { ROLES, ROLE_LABEL, type Role } from '../lib/palette/types';

  const SIZE = 232;
  const R = SIZE / 2;
  const DISK_L = 0.74;

  let canvas: HTMLCanvasElement;
  let dragging = false;

  function paint(wheel: WheelId) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(SIZE * dpr);
    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(px, px);
    const bins = 720;
    const hues = new Float32Array(bins);
    const maxC = new Float32Array(bins);
    for (let i = 0; i < bins; i++) {
      hues[i] = (wheelToHue((i / bins) * 360, wheel) * Math.PI) / 180;
      maxC[i] = maxChroma(DISK_L, (hues[i] * 180) / Math.PI);
    }
    const c = px / 2;
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const dx = x + 0.5 - c;
        const dy = y + 0.5 - c;
        const d = Math.hypot(dx, dy) / c;
        if (d > 1) continue;
        let ang = Math.atan2(dx, -dy);
        if (ang < 0) ang += Math.PI * 2;
        const bin = Math.min(bins - 1, Math.floor((ang / (Math.PI * 2)) * bins));
        const C = maxC[bin] * d;
        const lin = oklabToLinear([DISK_L, C * Math.cos(hues[bin]), C * Math.sin(hues[bin])]);
        const o = (y * px + x) * 4;
        const edge = Math.min(1, (1 - d) * c);
        img.data[o] = linearToSrgb(Math.max(0, lin[0])) * 255;
        img.data[o + 1] = linearToSrgb(Math.max(0, lin[1])) * 255;
        img.data[o + 2] = linearToSrgb(Math.max(0, lin[2])) * 255;
        img.data[o + 3] = edge * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  $effect(() => paint(studio.wheel));

  function point(h: number, C: number, L: number) {
    const ang = (hueToWheel(h, studio.wheel) * Math.PI) / 180;
    const rel = Math.min(1, C / Math.max(1e-4, maxChroma(Math.min(0.98, Math.max(0.02, L)), h)));
    const r = (0.18 + 0.82 * rel) * (R - 10);
    return { x: R + r * Math.sin(ang), y: R - r * Math.cos(ang) };
  }

  const markers = $derived(
    ROLES.map((role) => ({ role, color: studio.palette[role], ...point(studio.palette[role].h, studio.palette[role].C, studio.palette[role].L) })),
  );
  const regionDots = $derived(
    studio.regions
      .filter((r) => !r.neutral)
      .map((r) => ({ id: r.id, area: r.area, color: r.lch, ...point(r.lch.h, r.lch.C, r.lch.L) })),
  );

  function setHueFrom(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width / 2;
    const dy = e.clientY - rect.top - rect.height / 2;
    let ang = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    if (studio.scheme === 'source') studio.scheme = 'complementary';
    studio.locks = { ...studio.locks, primary: false };
    studio.base = { ...studio.base, h: wheelToHue(ang, studio.wheel) };
    studio.regenerate(false);
  }

  function onKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 15 : 3;
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0;
    if (!delta) return;
    e.preventDefault();
    if (studio.scheme === 'source') studio.scheme = 'complementary';
    const ang = hueToWheel(studio.base.h, studio.wheel) + delta;
    studio.base = { ...studio.base, h: wheelToHue(ang, studio.wheel) };
    studio.regenerate();
  }

  const roleName = (r: Role) => ROLE_LABEL[r];
</script>

<div
  class="wheel"
  style:width="{SIZE}px"
  style:height="{SIZE}px"
  role="slider"
  tabindex="0"
  aria-label="Base hue"
  aria-valuemin={0}
  aria-valuemax={360}
  aria-valuenow={Math.round(studio.base.h)}
  onpointerdown={(e) => {
    dragging = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setHueFrom(e);
  }}
  onpointermove={(e) => dragging && setHueFrom(e)}
  onpointerup={() => {
    if (dragging) studio.commit();
    dragging = false;
  }}
  onkeydown={onKey}
>
  <canvas bind:this={canvas} style:width="{SIZE}px" style:height="{SIZE}px"></canvas>
  <svg viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true">
    {#each regionDots as d (d.id)}
      <circle cx={d.x} cy={d.y} r={2 + Math.sqrt(d.area) * 9} fill={lchToCss(d.color)} stroke="rgb(0 0 0 / 0.55)" stroke-width="1" />
    {/each}
    <polygon points={markers.map((m) => `${m.x},${m.y}`).join(' ')} fill="none" stroke="rgb(20 20 20 / 0.7)" stroke-width="1.5" stroke-linejoin="round" />
    {#each markers as m (m.role)}
      <line x1={R} y1={R} x2={m.x} y2={m.y} stroke="rgb(20 20 20 / 0.35)" stroke-width="1" />
    {/each}
    {#each markers as m (m.role)}
      <g>
        <circle cx={m.x} cy={m.y} r={m.role === 'primary' ? 11 : m.role === 'secondary' ? 8 : 6.5} fill={lchToCss(m.color)} stroke="#fff" stroke-width="2" />
        <circle cx={m.x} cy={m.y} r={(m.role === 'primary' ? 11 : m.role === 'secondary' ? 8 : 6.5) + 1.5} fill="none" stroke="rgb(0 0 0 / 0.5)" stroke-width="1" />
        <title>{roleName(m.role)}</title>
      </g>
    {/each}
  </svg>
</div>

<style>
  .wheel {
    position: relative;
    margin: 0 auto;
    border-radius: 50%;
    cursor: crosshair;
    touch-action: none;
  }

  .wheel:focus-visible {
    outline-offset: 4px;
    border-radius: 50%;
  }

  canvas,
  svg {
    position: absolute;
    inset: 0;
  }

  svg {
    overflow: visible;
    pointer-events: none;
  }
</style>
