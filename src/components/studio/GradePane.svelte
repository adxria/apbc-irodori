<script lang="ts">
  import { studio } from '../../lib/studio.svelte';
  import { regionRgb8 } from '../../lib/grade/fit';
  import { applyStackRgb } from '../../lib/grade/pipeline';
  import { lchToCss } from '../../lib/color/oklab';
  import { ROLES, ROLE_LABEL, type Role } from '../../lib/palette/types';
  import Slider from '../Slider.svelte';

  const g = studio.grade;
  const slots = $derived(studio.built.slots);
  const slotNames = ['Shadows', 'Midtones', 'Highlights'];

  function setSlot(i: number, role: Role) {
    const next = [...slots] as [Role, Role, Role];
    const j = next.indexOf(role);
    [next[i], next[j]] = [next[j], next[i]];
    g.toneSlots = next;
  }

  const css = ([r, gg, b]: [number, number, number]) => `rgb(${r} ${gg} ${b})`;

  /** The largest region of each role, before and after the grade, next to its target. */
  const report = $derived(
    ROLES.flatMap((role) => {
      const region = studio.regions.filter((r) => r.role === role).sort((x, y) => y.area - x.area)[0];
      if (!region) return [];
      const before = regionRgb8(region);
      return [{ role, before, after: applyStackRgb(studio.stack, before) }];
    }),
  );

  const mixer = $derived(studio.stack.match.mixer.map((v) => v.toFixed(1)));
  const tone = $derived(studio.stack.tone);
</script>

<section aria-labelledby="match-h">
  <div class="head">
    <h2 id="match-h">Match</h2>
    <span class="effect">Channel Mixer</span>
  </div>
  <p class="note">Moves each region of the frame toward its palette color with one color matrix.</p>
  <div class="sliders">
    <Slider label="Strength" bind:value={g.match} hint="Opacity of the Irodori Match layer" />
    <Slider label="Keep values" bind:value={g.keepValues} hint="0 takes the palette's lightness; 1 keeps the frame's lightness and changes only color" />
    <Slider label="Protect neutrals" bind:value={g.protectNeutrals} hint="Keeps black, grey and white in place" />
  </div>

  {#if report.length}
    <div class="fit" aria-label="How each role comes out">
      {#each report as row (row.role)}
        <div class="fit-row">
          <span class="fit-name">{ROLE_LABEL[row.role]}</span>
          <span class="chip" style:background={css(row.before)} title="In the frame"></span>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8m-3-3 3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.3" /></svg>
          <span class="chip" style:background={css(row.after)} title="After the grade"></span>
          <span class="fit-target">Palette</span>
          <span class="chip" style:background={lchToCss(studio.palette[row.role])} title="Palette color"></span>
        </div>
      {/each}
    </div>
  {/if}
</section>

<section aria-labelledby="tone-h">
  <div class="head">
    <h2 id="tone-h">Tone</h2>
    <span class="effect">Tritone</span>
  </div>
  <p class="note">Maps shadows, midtones and highlights to palette colors by brightness.</p>
  <div class="sliders">
    <Slider label="Strength" bind:value={g.tone} hint="1 − Blend With Original" />
    <Slider label="Layer opacity" bind:value={g.toneOpacity} hint="Opacity of the Irodori Tone layer" />
  </div>
  <div class="slots">
    {#each slotNames as name, i (name)}
      <label>
        <span>{name}</span>
        <select value={slots[i]} onchange={(e) => setSlot(i, (e.currentTarget as HTMLSelectElement).value as Role)}>
          {#each ROLES as role (role)}
            <option value={role}>{ROLE_LABEL[role]}</option>
          {/each}
        </select>
        <span class="chip" style:background={lchToCss(studio.palette[slots[i]])}></span>
      </label>
    {/each}
    {#if g.toneSlots}
      <button class="btn ghost reset" type="button" onclick={() => (g.toneSlots = null)}>Order by lightness</button>
    {/if}
  </div>
</section>

<section aria-labelledby="ae-h">
  <div class="head">
    <h2 id="ae-h">In After Effects</h2>
    <button class="btn ghost" type="button" onclick={() => studio.copyStack()}>Copy values</button>
  </div>
  <p class="note">Two adjustment layers on top of the composition. Rendered in an 8 bpc project they match this preview pixel for pixel.</p>

  <div class={['layer', { off: !studio.stack.match.enabled }]}>
    <div class="layer-head"><span>Irodori Match</span><span class="num">{studio.stack.match.opacity}%</span></div>
    <table class="num">
      <thead><tr><th></th><th>Red</th><th>Green</th><th>Blue</th><th>Const</th></tr></thead>
      <tbody>
        {#each ['Red', 'Green', 'Blue'] as ch, r (ch)}
          <tr>
            <th>{ch}</th>
            {#each [0, 1, 2, 3] as c (c)}<td>{mixer[r * 4 + c]}</td>{/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <div class={['layer', { off: !tone.enabled }]}>
    <div class="layer-head"><span>Irodori Tone</span><span class="num">{tone.opacity}%</span></div>
    <dl class="num">
      <div><dt>Highlights</dt><dd><span class="chip" style:background={css(tone.highlights)}></span>{tone.highlights.join(' ')}</dd></div>
      <div><dt>Midtones</dt><dd><span class="chip" style:background={css(tone.midtones)}></span>{tone.midtones.join(' ')}</dd></div>
      <div><dt>Shadows</dt><dd><span class="chip" style:background={css(tone.shadows)}></span>{tone.shadows.join(' ')}</dd></div>
      <div><dt>Blend With Original</dt><dd>{tone.blend}%</dd></div>
    </dl>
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
    margin-bottom: 0.35rem;
  }

  h2 {
    margin: 0;
    font-size: var(--step-0);
    font-weight: 600;
  }

  .effect {
    color: var(--text-3);
    font-size: var(--step--1);
  }

  .note {
    margin: 0 0 0.9rem;
    color: var(--text-3);
    font-size: var(--step--1);
    line-height: 1.5;
  }

  .sliders {
    display: grid;
    gap: 0.85rem;
  }

  .chip {
    display: inline-block;
    width: 22px;
    height: 16px;
    border-radius: 3px;
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1);
    vertical-align: middle;
  }

  .fit {
    display: grid;
    gap: 0.35rem;
    margin-top: 1rem;
  }

  .fit-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    color: var(--text-3);
  }

  .fit-name {
    width: 76px;
    color: var(--text-2);
  }

  .fit-row svg {
    width: 12px;
    height: 12px;
  }

  .fit-target {
    margin-left: auto;
    font-size: var(--step--1);
  }

  .slots {
    display: grid;
    gap: 0.4rem;
    margin-top: 1rem;
  }

  .slots label {
    display: grid;
    grid-template-columns: 1fr 120px 22px;
    align-items: center;
    gap: 0.5rem;
    color: var(--text-2);
  }

  select {
    height: 28px;
    padding: 0 0.4rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-control);
    background: var(--ground);
  }

  .reset {
    justify-self: start;
    margin-top: 0.2rem;
  }

  .layer {
    padding: 0.7rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--ground);
  }

  .layer + .layer {
    margin-top: 0.5rem;
  }

  .layer.off {
    opacity: 0.5;
  }

  .layer-head {
    display: flex;
    justify-content: space-between;
    margin-bottom: 0.5rem;
    font-weight: 600;
  }

  .layer-head .num {
    color: var(--text-3);
    font-weight: 400;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--step--1);
  }

  th {
    color: var(--text-3);
    font-weight: 400;
    text-align: left;
  }

  thead th {
    text-align: right;
  }

  td {
    text-align: right;
    padding: 2px 0;
  }

  dl {
    margin: 0;
    display: grid;
    gap: 0.3rem;
    font-size: var(--step--1);
  }

  dl div {
    display: flex;
    justify-content: space-between;
  }

  dt {
    color: var(--text-3);
  }

  dd {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }
</style>
