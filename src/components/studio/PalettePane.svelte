<script lang="ts">
  import { studio } from '../../lib/studio.svelte';
  import { ROLES, ROLE_LABEL, ROLE_SHARE, type Role, type SchemeId } from '../../lib/palette/types';
  import { SCHEMES } from '../../lib/palette/schemes';
  import { gamutMap, hexToLch, lchToCss, lchToHex, maxChroma } from '../../lib/color/oklab';
  import { readableOn } from '../../lib/color/contrast';
  import type { WheelId } from '../../lib/color/wheel';
  import { copyText } from '../../lib/platform';
  import Slider from '../Slider.svelte';
  import Segmented from '../Segmented.svelte';
  import Wheel from '../Wheel.svelte';

  const sel = $derived(studio.palette[studio.selected]);
  let hexDraft = $state('');
  let hexFocused = $state(false);

  $effect(() => {
    if (!hexFocused) hexDraft = lchToHex(sel);
  });

  function ramp(fn: (t: number) => { L: number; C: number; h: number }, n = 12) {
    const stops = Array.from({ length: n }, (_, i) => lchToCss(gamutMap(fn(i / (n - 1)))));
    return `linear-gradient(to right, ${stops.join(', ')})`;
  }

  const tracks = $derived({
    L: ramp((t) => ({ ...sel, L: t })),
    C: ramp((t) => ({ ...sel, C: t * maxChroma(sel.L, sel.h) })),
    h: ramp((t) => ({ ...sel, h: t * 360 })),
  });

  function edit(patch: Partial<{ L: number; C: number; h: number }>) {
    studio.setSwatch(studio.selected, gamutMap({ ...sel, ...patch }));
  }

  function applyHex() {
    const c = hexToLch(hexDraft);
    if (c) {
      studio.setSwatch(studio.selected, c);
      studio.commit();
    } else {
      hexDraft = lchToHex(sel);
    }
  }

  async function copy(role: Role) {
    const hex = lchToHex(studio.palette[role]);
    if (await copyText(hex)) studio.notify(`Copied ${hex}`);
  }

  function pick(id: SchemeId) {
    studio.scheme = id;
    studio.jitter = [0, 0];
    studio.regenerate();
  }

  function dot(angle: number, r = 7) {
    const a = (angle * Math.PI) / 180;
    return { x: 10 + r * Math.sin(a), y: 10 - r * Math.cos(a) };
  }

  const wheels: { value: WheelId; label: string; hint: string }[] = [
    { value: 'artist', label: 'Artist', hint: 'Red-yellow-blue painter’s wheel: blue pairs with orange, red with green' },
    { value: 'perceptual', label: 'Perceptual', hint: 'OKLCH hue circle: opposites are perceptual opposites' },
  ];

  const current = $derived(SCHEMES.find((s) => s.id === studio.scheme)!);
</script>

<section aria-labelledby="pal-h">
  <div class="head">
    <h2 id="pal-h">Palette</h2>
    <button class="btn ghost" type="button" onclick={() => studio.copyPalette()}>Copy all</button>
  </div>

  <div class="roles">
    {#each ROLES as role, i (role)}
      {const c = $derived(studio.palette[role])}
      <div class={['role', { selected: studio.selected === role }]}>
        <button
          type="button"
          class={['swatch', { dark: readableOn(c) === 'dark' }]}
          style:background={lchToCss(c)}
          aria-pressed={studio.selected === role}
          aria-label="Edit {ROLE_LABEL[role]}"
          onclick={() => (studio.selected = role)}
        >
          <span class="num">{lchToHex(c)}</span>
        </button>
        <div class="meta">
          <span class="name">{ROLE_LABEL[role]} <kbd>{i + 1}</kbd></span>
          <span class="share num">{Math.round(ROLE_SHARE[role] * 100)}% of frame</span>
        </div>
        <div class="tools">
          <button
            type="button"
            class="btn icon ghost"
            aria-pressed={studio.locks[role]}
            title={studio.locks[role] ? 'Unlock' : 'Lock so new palettes keep this color'}
            onclick={() => studio.toggleLock(role)}
          >
            {#if studio.locks[role]}
              <svg viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
            {:else}
              <svg viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M5.5 7V5a2.5 2.5 0 0 1 4.9-.6" fill="none" stroke="currentColor" stroke-width="1.3" /></svg>
            {/if}
          </button>
          <button type="button" class="btn icon ghost" title="Copy hex" onclick={() => copy(role)}>
            <svg viewBox="0 0 16 16"><rect x="5" y="5" width="8.5" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M10.5 3H4a1.5 1.5 0 0 0-1.5 1.5V11" fill="none" stroke="currentColor" stroke-width="1.3" /></svg>
          </button>
        </div>
      </div>
    {/each}
  </div>

  {#if studio.origin}
    <div class="origin">
      <p>From Color Hunt. Click a color to put it in {ROLE_LABEL[studio.selected].toLowerCase()}.</p>
      <div class="strip">
        {#each studio.origin.colors as c, i (i)}
          <button type="button" style:background={lchToCss(c)} title={lchToHex(c)} aria-label="Use {lchToHex(c)}" onclick={() => studio.assignOrigin(i)}></button>
        {/each}
      </div>
    </div>
  {/if}
</section>

<section aria-labelledby="edit-h">
  <div class="head">
    <h2 id="edit-h">{ROLE_LABEL[studio.selected]}</h2>
    <label class="hex">
      <span class="sr-only">Hex value</span>
      <input
        class="num"
        bind:value={hexDraft}
        spellcheck="false"
        maxlength="7"
        onfocus={() => (hexFocused = true)}
        onblur={() => {
          hexFocused = false;
          applyHex();
        }}
        onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
      />
    </label>
  </div>
  <div class="sliders">
    <Slider label="Lightness" value={sel.L} min={0.02} max={0.98} step={0.005} track={tracks.L}
      format={(v) => `${(v * 100).toFixed(1)}`} oninput={(v) => edit({ L: v })} onchange={() => studio.commit()} />
    <Slider label="Chroma" value={sel.C} min={0} max={0.33} step={0.001} track={tracks.C}
      format={(v) => v.toFixed(3)} oninput={(v) => edit({ C: v })} onchange={() => studio.commit()} />
    <Slider label="Hue" value={sel.h} min={0} max={360} step={0.5} track={tracks.h}
      format={(v) => `${Math.round(v)}°`} oninput={(v) => edit({ h: v })} onchange={() => studio.commit()} />
  </div>
</section>

<section aria-labelledby="harm-h">
  <div class="head">
    <h2 id="harm-h">Harmony</h2>
    <button class="btn" type="button" onclick={() => studio.shuffle()}>New variation <kbd>Space</kbd></button>
  </div>
  <div class="schemes" role="radiogroup" aria-labelledby="harm-h">
    {#each SCHEMES as s (s.id)}
      <button
        type="button"
        role="radio"
        aria-checked={studio.scheme === s.id && !studio.origin}
        onclick={() => pick(s.id)}
        disabled={s.id === 'source' && !studio.regions.length}
        title={s.summary}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-opacity="0.35" />
          {#if s.id === 'source'}
            <rect x="5.5" y="6.5" width="9" height="7" rx="1.5" fill="none" stroke="currentColor" />
          {:else if s.id === 'monochromatic'}
            <circle cx={dot(0).x} cy={dot(0).y} r="2.4" fill="currentColor" />
            <circle cx={dot(0, 3.5).x} cy={dot(0, 3.5).y} r="1.6" fill="currentColor" />
          {:else}
            <circle cx={dot(0).x} cy={dot(0).y} r="2.4" fill="currentColor" />
            <circle cx={dot(s.secondary).x} cy={dot(s.secondary).y} r="1.7" fill="currentColor" />
            <circle cx={dot(s.accent).x} cy={dot(s.accent).y} r="1.7" fill="currentColor" fill-opacity="0.55" stroke="currentColor" />
          {/if}
        </svg>
        <span>{s.name}</span>
      </button>
    {/each}
  </div>
  <p class="note">{studio.origin ? 'Pick a harmony to replace the library palette with a generated one.' : current.summary}</p>

  <div class="wheel-head">
    <span>Wheel</span>
    <Segmented label="Wheel model" options={wheels} bind:value={studio.wheel} onchange={() => studio.regenerate()} />
  </div>
  <Wheel />

  <div class="sliders">
    <Slider label="Vividness" bind:value={studio.vividness} hint="Overall saturation of generated palettes"
      oninput={() => studio.regenerate(false)} onchange={() => studio.commit()} />
    <Slider label="Accent emphasis" bind:value={studio.emphasis} hint="How far the accent separates from the field in value and saturation"
      oninput={() => studio.regenerate(false)} onchange={() => studio.commit()} />
  </div>
</section>

<style>
  section {
    padding: 1rem 1rem 1.15rem;
    border-bottom: 1px solid var(--line);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 30px;
    margin-bottom: 0.8rem;
  }

  h2 {
    margin: 0;
    font-size: var(--step-0);
    font-weight: 600;
  }

  .roles {
    display: grid;
    gap: 0.4rem;
  }

  .role {
    display: grid;
    grid-template-columns: 72px 1fr auto;
    gap: 0.75rem;
    align-items: center;
    padding: 4px;
    border-radius: calc(var(--r-swatch) + 4px);
  }

  .role.selected {
    background: var(--raised);
  }

  .swatch {
    height: 52px;
    border: 0;
    border-radius: var(--r-swatch);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08);
    display: flex;
    align-items: flex-end;
    padding: 0 0 6px 7px;
    color: rgb(255 255 255 / 0.9);
    font-size: var(--step--1);
    font-weight: 500;
  }

  .swatch.dark {
    color: rgb(0 0 0 / 0.75);
  }

  .meta {
    display: grid;
  }

  .name {
    font-weight: 600;
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }

  .share {
    color: var(--text-3);
    font-size: var(--step--1);
  }

  .tools {
    display: flex;
  }

  .tools .btn {
    color: var(--text-2);
  }

  .tools .btn[aria-pressed='true'] {
    color: var(--text);
  }

  .origin {
    margin-top: 0.9rem;
  }

  .origin p,
  .note {
    margin: 0 0 0.5rem;
    color: var(--text-3);
    font-size: var(--step--1);
    line-height: 1.5;
  }

  .note {
    margin: 0.6rem 0 0;
  }

  .strip {
    display: flex;
    height: 30px;
    border-radius: 6px;
    overflow: hidden;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35);
  }

  .strip button {
    flex: 1;
    border: 0;
    cursor: pointer;
  }

  .strip button:hover {
    filter: brightness(1.08);
  }

  .hex input {
    width: 92px;
    height: 28px;
    padding: 0 0.5rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-control);
    background: var(--ground);
    text-transform: uppercase;
    user-select: text;
  }

  .sliders {
    display: grid;
    gap: 0.85rem;
  }

  .schemes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px;
  }

  .schemes button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    height: 32px;
    padding: 0 0.45rem;
    border: 0;
    border-radius: var(--r-control);
    background: transparent;
    color: var(--text-2);
    text-align: left;
    font-size: var(--step--1);
    white-space: nowrap;
    overflow: hidden;
  }

  .schemes button:hover:not(:disabled) {
    background: var(--raised);
    color: var(--text);
  }

  .schemes button[aria-checked='true'] {
    background: var(--raised);
    color: var(--text);
    box-shadow: inset 0 0 0 1px var(--line-strong);
  }

  .schemes button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .schemes svg {
    width: 20px;
    height: 20px;
    flex: none;
  }

  .wheel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 1.1rem 0 0.9rem;
    color: var(--text-2);
  }
</style>
