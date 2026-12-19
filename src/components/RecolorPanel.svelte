<script lang="ts">
  import { studio } from '../lib/studio.svelte';
  import { lchToCss, lchToHex } from '../lib/color/oklab';
  import { ROLES, ROLE_LABEL, type Role } from '../lib/palette/types';
  import type { MapMode } from '../lib/render/transfer';
  import Slider from './Slider.svelte';
  import Segmented from './Segmented.svelte';

  const modes: { value: MapMode; label: string; hint: string }[] = [
    { value: 'regions', label: 'By region', hint: 'Each color region of the image takes the color of its role' },
    { value: 'gradient', label: 'By lightness', hint: 'Shadows to highlights follow a ramp built from the palette' },
  ];

  const regions = $derived([...studio.regions].sort((a, b) => b.area - a.area));
  const short: Record<Role, string> = { primary: 'P', secondary: 'S', accent: 'A' };
  const t = studio.transfer;
</script>

<section aria-labelledby="map-h">
  <div class="head">
    <h2 id="map-h">Recolor</h2>
    <Segmented label="Mapping" options={modes} bind:value={t.mode} />
  </div>
  <div class="sliders">
    <Slider label="Strength" bind:value={t.strength} />
    {#if t.mode === 'regions'}
      <Slider label="Lightness match" bind:value={t.lightness} hint="0 keeps the image’s values; higher moves them toward the palette" />
      <Slider label="Neutral tint" bind:value={t.neutrals} hint="How much whites, greys and blacks pick up the palette" />
      <Slider label="Hue unity" bind:value={t.unity} hint="0 keeps hue variation inside each region; 1 makes it a single hue" />
      <Slider label="Blend" bind:value={t.softness} min={0.02} max={0.16} step={0.005}
        format={(v) => `${Math.round(((v - 0.02) / 0.14) * 100)}%`} hint="How softly neighbouring regions blend into each other" />
    {/if}
  </div>
</section>

<section aria-labelledby="reg-h">
  <div class="head">
    <h2 id="reg-h">Image regions</h2>
    <button class="btn ghost" type="button" onclick={() => studio.resetRegionRoles()} disabled={!regions.length}>Auto-assign</button>
  </div>
  {#if regions.length}
    <ul>
      {#each regions as r (r.id)}
        <li>
          <span class="chip" style:background={lchToCss(r.lch)} title={lchToHex(r.lch)}></span>
          <span class="area num">{(r.area * 100).toFixed(1)}%</span>
          <span class="roles" role="radiogroup" aria-label="Role of region {lchToHex(r.lch)}">
            {#each ROLES as role (role)}
              <button
                type="button"
                role="radio"
                aria-checked={r.role === role}
                title={ROLE_LABEL[role]}
                onclick={() => studio.setRegionRole(r.id, role)}
              >{short[role]}</button>
            {/each}
          </span>
        </li>
      {/each}
    </ul>
    <p class="note">The accent goes to the region that stands out most: small, compact and far in color from the rest of the frame. Change a role to steer the recolor.</p>
  {:else}
    <p class="note">Open an image or pick a scene to see its regions.</p>
  {/if}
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
    margin-bottom: 0.9rem;
    min-height: 30px;
  }

  h2 {
    margin: 0;
    font-size: var(--step-0);
    font-weight: 600;
  }

  .sliders {
    display: grid;
    gap: 0.85rem;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }

  li {
    display: grid;
    grid-template-columns: 28px 1fr auto;
    align-items: center;
    gap: 0.6rem;
  }

  .chip {
    width: 28px;
    height: 20px;
    border-radius: 4px;
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1);
  }

  .area {
    color: var(--text-2);
  }

  .roles {
    display: inline-flex;
    gap: 2px;
  }

  .roles button {
    width: 26px;
    height: 22px;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: transparent;
    color: var(--text-3);
    font-size: var(--step--1);
    font-weight: 600;
  }

  .roles button:hover {
    color: var(--text);
  }

  .roles button[aria-checked='true'] {
    background: var(--invert);
    border-color: var(--invert);
    color: var(--on-invert);
  }

  .note {
    margin: 0.8rem 0 0;
    color: var(--text-3);
    font-size: var(--step--1);
    line-height: 1.5;
  }

  .btn:disabled {
    opacity: 0.4;
  }
</style>
