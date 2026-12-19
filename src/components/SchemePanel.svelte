<script lang="ts">
  import { studio } from '../lib/studio.svelte';
  import { SCHEMES } from '../lib/palette/schemes';
  import type { SchemeId } from '../lib/palette/types';
  import type { WheelId } from '../lib/color/wheel';
  import Wheel from './Wheel.svelte';
  import Slider from './Slider.svelte';
  import Segmented from './Segmented.svelte';

  const wheels: { value: WheelId; label: string; hint: string }[] = [
    { value: 'artist', label: 'Artist', hint: 'Red-yellow-blue painter’s wheel: blue pairs with orange, red with green' },
    { value: 'perceptual', label: 'Perceptual', hint: 'OKLCH hue circle: opposites are perceptual opposites' },
  ];

  function pick(id: SchemeId) {
    studio.scheme = id;
    studio.jitter = [0, 0];
    studio.regenerate();
  }

  function dot(angle: number, r = 8) {
    const a = (angle * Math.PI) / 180;
    return { x: 11 + r * Math.sin(a), y: 11 - r * Math.cos(a) };
  }

  const current = $derived(SCHEMES.find((s) => s.id === studio.scheme)!);
</script>

<section aria-labelledby="scheme-h">
  <h2 id="scheme-h">Harmony</h2>
  <div class="schemes" role="radiogroup" aria-labelledby="scheme-h">
    {#each SCHEMES as s (s.id)}
      <button
        type="button"
        role="radio"
        aria-checked={studio.scheme === s.id}
        onclick={() => pick(s.id)}
        disabled={s.id === 'source' && !studio.regions.length}
      >
        <svg viewBox="0 0 22 22" aria-hidden="true">
          <circle cx="11" cy="11" r="8" fill="none" stroke="currentColor" stroke-opacity="0.35" />
          {#if s.id === 'source'}
            <rect x="6" y="7" width="10" height="8" rx="1.5" fill="none" stroke="currentColor" />
            <circle cx="9" cy="10" r="1.2" fill="currentColor" />
          {:else if s.id === 'monochromatic'}
            <circle cx={dot(0).x} cy={dot(0).y} r="2.6" fill="currentColor" />
            <circle cx={dot(0, 4).x} cy={dot(0, 4).y} r="1.8" fill="currentColor" />
          {:else}
            <circle cx={dot(0).x} cy={dot(0).y} r="2.6" fill="currentColor" />
            <circle cx={dot(s.secondary).x} cy={dot(s.secondary).y} r="1.9" fill="currentColor" />
            <circle cx={dot(s.accent).x} cy={dot(s.accent).y} r="1.9" fill="currentColor" fill-opacity="0.6" stroke="currentColor" />
          {/if}
        </svg>
        <span>{s.name}</span>
      </button>
    {/each}
  </div>
  <p class="summary">{current.summary}</p>
</section>

<section aria-labelledby="wheel-h">
  <div class="head">
    <h2 id="wheel-h">Wheel</h2>
    <Segmented label="Wheel model" options={wheels} bind:value={studio.wheel} onchange={() => studio.regenerate()} />
  </div>
  <Wheel />
  <p class="summary">Drag on the wheel to set the base hue. Dots show the colors found in the image.</p>
</section>

<section aria-labelledby="char-h">
  <h2 id="char-h">Character</h2>
  <div class="sliders">
    <Slider
      label="Vividness"
      bind:value={studio.vividness}
      hint="Overall saturation of the palette"
      oninput={() => studio.regenerate(false)}
      onchange={() => studio.commit()}
    />
    <Slider
      label="Accent emphasis"
      bind:value={studio.emphasis}
      hint="How far the accent separates from the field in value and saturation"
      oninput={() => studio.regenerate(false)}
      onchange={() => studio.commit()}
    />
  </div>
</section>

<style>
  section {
    padding: 1rem 1rem 1.1rem;
    border-bottom: 1px solid var(--line);
  }

  h2 {
    margin: 0 0 0.7rem;
    font-size: var(--step-0);
    font-weight: 600;
    color: var(--text);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.9rem;
  }

  .head h2 {
    margin: 0;
  }

  .schemes {
    display: grid;
    gap: 1px;
  }

  .schemes button {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    height: 32px;
    padding: 0 0.5rem;
    border: 0;
    border-radius: var(--r-control);
    background: transparent;
    color: var(--text-2);
    text-align: left;
  }

  .schemes button:hover:not(:disabled) {
    background: var(--raised);
    color: var(--text);
  }

  .schemes button[aria-checked='true'] {
    background: var(--raised);
    color: var(--text);
    box-shadow: inset 2px 0 0 var(--invert);
  }

  .schemes button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .schemes svg {
    width: 22px;
    height: 22px;
    flex: none;
  }

  .summary {
    margin: 0.7rem 0 0;
    color: var(--text-3);
    font-size: var(--step--1);
    line-height: 1.5;
  }

  .sliders {
    display: grid;
    gap: 0.9rem;
  }
</style>
