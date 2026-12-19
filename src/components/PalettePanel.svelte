<script lang="ts">
  import { studio } from '../lib/studio.svelte';
  import { ROLES, ROLE_LABEL, ROLE_SHARE, type Role } from '../lib/palette/types';
  import { gamutMap, hexToLch, lchToCss, lchToHex, maxChroma, deltaE } from '../lib/color/oklab';
  import { contrastRatio, readableOn } from '../lib/color/contrast';
  import { copyText } from '../lib/platform';
  import Slider from './Slider.svelte';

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
    if (await copyText(lchToHex(studio.palette[role]))) studio.notify(`Copied ${lchToHex(studio.palette[role])}`);
  }

  const separation = $derived({
    ratio: contrastRatio(studio.palette.accent, studio.palette.primary),
    dE: deltaE(studio.palette.accent, studio.palette.primary),
  });
</script>

<section aria-labelledby="pal-h">
  <div class="head">
    <h2 id="pal-h">Palette</h2>
    <button class="btn ghost" type="button" onclick={() => studio.copyPalette()}>Copy all</button>
  </div>

  <div class="roles">
    {#each ROLES as role, i (role)}
      {const c = $derived(studio.palette[role])}
      <div class={["role", { selected: studio.selected === role }]}>
        <button
          type="button"
          class={["swatch", { dark: readableOn(c) === "dark" }]}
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
          <span class="tools">
            <button
              type="button"
              class="btn icon ghost"
              aria-pressed={studio.locks[role]}
              title={studio.locks[role] ? 'Unlock' : 'Lock so generating keeps this color'}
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
          </span>
        </div>
      </div>
    {/each}
  </div>
</section>

<section aria-labelledby="edit-h" class="editor">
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
  <dl class="checks">
    <div>
      <dt>Accent against primary</dt>
      <dd class="num">{separation.ratio.toFixed(2)}:1</dd>
    </div>
    <div>
      <dt>Perceptual distance</dt>
      <dd class={["num", { weak: separation.dE < 0.12 }]}>ΔE {separation.dE.toFixed(3)}</dd>
    </div>
  </dl>
</section>

<style>
  section {
    padding: 1rem 1rem 1.1rem;
    border-bottom: 1px solid var(--line);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.8rem;
    min-height: 30px;
  }

  h2 {
    margin: 0;
    font-size: var(--step-0);
    font-weight: 600;
  }

  .roles {
    display: grid;
    gap: 0.6rem;
  }

  .role {
    display: grid;
    grid-template-columns: 76px 1fr;
    gap: 0.75rem;
    align-items: center;
    padding: 4px;
    border-radius: calc(var(--r-swatch) + 4px);
  }

  .role.selected {
    background: var(--raised);
  }

  .swatch {
    height: 56px;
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
    grid-template-columns: 1fr auto;
    grid-template-rows: auto auto;
    column-gap: 0.4rem;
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
    grid-row: 2;
  }

  .tools {
    grid-row: 1 / span 2;
    grid-column: 2;
    display: flex;
    align-items: center;
  }

  .tools .btn {
    color: var(--text-2);
  }

  .tools .btn[aria-pressed='true'] {
    color: var(--text);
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

  .hex input:focus-visible {
    outline-offset: 0;
  }

  .sliders {
    display: grid;
    gap: 0.85rem;
  }

  .checks {
    margin: 1rem 0 0;
    display: grid;
    gap: 0.35rem;
  }

  .checks div {
    display: flex;
    justify-content: space-between;
  }

  dt {
    color: var(--text-3);
  }

  dd {
    margin: 0;
  }

  .weak {
    color: var(--danger);
  }
</style>
