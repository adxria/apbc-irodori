<script lang="ts">
  import { onMount } from 'svelte';
  import { studio } from '../../lib/studio.svelte';
  import { Viewer } from '../../lib/render/viewer';
  import { rgb8 } from '../../lib/grade/build';

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let viewer: Viewer | null = null;
  let error = $state<string | null>(null);
  let box = $state({ w: 0, h: 0 });
  let dragging = false;

  const fit = $derived.by(() => {
    const src = studio.source;
    if (!src || box.w === 0 || box.h === 0) return { w: 0, h: 0 };
    const aspect = src.width / src.height;
    let w = box.w;
    let h = w / aspect;
    if (h > box.h) {
      h = box.h;
      w = h * aspect;
    }
    return { w: Math.floor(w), h: Math.floor(h) };
  });

  const roleColors = $derived({
    primary: rgb8(studio.palette.primary),
    secondary: rgb8(studio.palette.secondary),
    accent: rgb8(studio.palette.accent),
  });

  onMount(() => {
    try {
      viewer = new Viewer(canvas);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    const ro = new ResizeObserver(([entry]) => {
      box = { w: entry.contentRect.width, h: entry.contentRect.height };
    });
    ro.observe(host);
    return () => {
      ro.disconnect();
      viewer?.dispose();
    };
  });

  let uploaded: unknown = null;
  let frame = 0;

  $effect(() => {
    const src = studio.source;
    const stack = studio.stack;
    const regions = studio.regions;
    const colors = roleColors;
    const mode = studio.peek ? 'original' : studio.view;
    const split = studio.split;
    const { w, h } = fit;
    if (!viewer || !src || w === 0) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!viewer) return;
      if (uploaded !== src.preview) {
        viewer.setImage(src.preview);
        uploaded = src.preview;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.round(w * dpr);
      const ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      viewer.render({ stack, regions, roleColors: colors, mode, split });
    });
  });

  function moveSplit(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    studio.split = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  }

  function onKeySplit(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.1 : 0.02;
    if (e.key === 'ArrowLeft') studio.split = Math.max(0, studio.split - step);
    else if (e.key === 'ArrowRight') studio.split = Math.min(1, studio.split + step);
    else return;
    e.preventDefault();
  }
</script>

<div class="stage" bind:this={host}>
  {#if error}
    <p class="error">{error}</p>
  {/if}
  <div class={['frame', { hidden: !studio.source }]} style:width="{fit.w}px" style:height="{fit.h}px">
    <canvas bind:this={canvas}></canvas>

    {#if studio.view === 'split' && !studio.peek}
      <div
        class="split"
        style:left="{studio.split * 100}%"
        role="slider"
        tabindex="0"
        aria-label="Before and after divider"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(studio.split * 100)}
        onpointerdown={(e) => {
          dragging = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onpointermove={(e) => dragging && moveSplit(e)}
        onpointerup={() => (dragging = false)}
        onkeydown={onKeySplit}
      >
        <span class="tag left">Original</span>
        <span class="grip" aria-hidden="true">
          <svg viewBox="0 0 16 16"><path d="M6 4 2 8l4 4M10 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" /></svg>
        </span>
        <span class="tag right">Graded</span>
      </div>
    {/if}

    {#if studio.peek}
      <span class="badge">Original</span>
    {/if}
  </div>

  {#if studio.loading}
    <p class="status">Reading image…</p>
  {/if}
</div>

<style>
  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    display: grid;
    place-items: center;
  }

  .frame {
    position: relative;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.55), 0 24px 60px -24px rgb(0 0 0 / 0.8);
  }

  .frame.hidden {
    visibility: hidden;
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

  .split {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 24px;
    margin-left: -12px;
    cursor: ew-resize;
    touch-action: none;
  }

  .split::before {
    content: '';
    position: absolute;
    left: 50%;
    top: 0;
    bottom: 0;
    width: 1px;
    margin-left: -0.5px;
    background: rgb(255 255 255 / 0.85);
    box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.4);
  }

  .grip {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 28px;
    height: 28px;
    margin: -14px 0 0 -14px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: rgb(20 20 20 / 0.72);
    color: #fff;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.5);
    backdrop-filter: blur(6px);
  }

  .grip svg {
    width: 14px;
    height: 14px;
  }

  .split:focus-visible {
    outline: none;
  }

  .split:focus-visible .grip {
    box-shadow: 0 0 0 2px #fff;
  }

  .tag,
  .badge {
    position: absolute;
    top: 10px;
    padding: 2px 8px;
    border-radius: 4px;
    background: rgb(20 20 20 / 0.62);
    color: #f0f0f0;
    font-size: var(--step--1);
    white-space: nowrap;
    pointer-events: none;
    backdrop-filter: blur(6px);
  }

  .tag.left {
    right: 18px;
  }

  .tag.right {
    left: 18px;
  }

  .badge {
    left: 10px;
  }

  .status,
  .error {
    position: absolute;
    bottom: 12px;
    margin: 0;
    color: var(--text-2);
  }

  .error {
    color: var(--danger);
  }
</style>
