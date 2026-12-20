<script lang="ts">
  import { studio } from '../../lib/studio.svelte';
  import { lchToCss, lchToHex } from '../../lib/color/oklab';
  import { readableOn } from '../../lib/color/contrast';
  import { ROLES, ROLE_LABEL, ROLE_SHARE } from '../../lib/palette/types';

  const hasImage = $derived(studio.regions.length > 0);
</script>

<div class="band-wrap">
  <div class="band" role="group" aria-label="Palette at 60-30-10 proportions">
    {#each ROLES as role (role)}
      {const c = $derived(studio.palette[role])}
      <button
        type="button"
        class={["part", { dark: readableOn(c) === "dark", active: studio.selected === role }]}
        style:flex-grow={ROLE_SHARE[role]}
        style:background={lchToCss(c)}
        onclick={() => (studio.selected = role)}
        aria-label="{ROLE_LABEL[role]} {lchToHex(c)}"
      >
        <span class="label">{ROLE_LABEL[role]}</span>
        <span class="hex num">{lchToHex(c)}</span>
      </button>
    {/each}
  </div>

  {#if hasImage}
    <div class="measure" aria-label="Share of the frame each role covers in the source">
      {#each ROLES as role (role)}
        <span style:flex-grow={Math.max(studio.shares[role], 0.001)} title="{ROLE_LABEL[role]}: {Math.round(studio.shares[role] * 100)}% of the frame">
          <span class="num">{Math.round(studio.shares[role] * 100)}%</span>
        </span>
      {/each}
    </div>
  {/if}
</div>

{#if studio.history.length > 1}
  <div class="history" aria-label="Palette history">
    {#each studio.history as p, i (i)}
      <button
        type="button"
        class={{ current: i === studio.historyIndex }}
        onclick={() => studio.restore(i)}
        title="Restore palette {i + 1}"
      >
        {#each ROLES as role (role)}
          <span style:background={lchToCss(p[role])} style:flex-grow={ROLE_SHARE[role]}></span>
        {/each}
      </button>
    {/each}
  </div>
{/if}

<style>
  .band-wrap {
    display: grid;
    gap: 4px;
  }

  .band {
    display: flex;
    height: 64px;
    border-radius: var(--r-swatch);
    overflow: hidden;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.4);
  }

  .part {
    position: relative;
    flex-basis: 0;
    min-width: 0;
    border: 0;
    padding: 0.55rem 0.7rem;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: flex-start;
    color: rgb(255 255 255 / 0.92);
    text-align: left;
    transition: filter 120ms var(--ease);
  }

  .part.dark {
    color: rgb(0 0 0 / 0.78);
  }

  .part.active::after {
    content: '';
    position: absolute;
    inset: 3px;
    border-radius: 5px;
    box-shadow: inset 0 0 0 2px currentColor;
    opacity: 0.6;
  }

  .label {
    font-weight: 600;
    font-size: var(--step-0);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .hex {
    font-size: var(--step--1);
    opacity: 0.85;
  }

  .measure {
    display: flex;
    height: 16px;
    gap: 2px;
  }

  .measure > span {
    flex-basis: 0;
    min-width: 0;
    border-top: 2px solid var(--line-strong);
    font-size: 0.6875rem;
    color: var(--text-3);
    padding-top: 1px;
    overflow: hidden;
    white-space: nowrap;
  }

  .history {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    padding: 2px 2px 4px;
    margin-top: 0.6rem;
  }

  .history button {
    flex: none;
    display: flex;
    width: 44px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 3px;
    overflow: hidden;
    opacity: 0.6;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35);
  }

  .history button:hover {
    opacity: 1;
  }

  .history button.current {
    opacity: 1;
    box-shadow: 0 0 0 2px var(--invert);
  }

  .history span {
    flex-basis: 0;
  }
</style>
