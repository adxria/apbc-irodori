<script lang="ts">
  import { library, type LibraryPalette } from '../../lib/library/library.svelte';
  import { studio } from '../../lib/studio.svelte';
  import { copyText } from '../../lib/platform';
  import { hexToLch } from '../../lib/color/oklab';
  import { readableOn } from '../../lib/color/contrast';

  let { palette }: { palette: LibraryPalette } = $props();

  const DAY = 86400000;
  function age(ts: number) {
    const d = Math.max(0, Math.round((Date.now() - ts) / DAY));
    if (d < 1) return 'Today';
    if (d < 2) return 'Yesterday';
    if (d < 14) return `${d} days`;
    if (d < 60) return `${Math.round(d / 7)} weeks`;
    if (d < 365) return `${Math.round(d / 30.44)} months`;
    const y = Math.round(d / 365.25);
    return y === 1 ? '1 year' : `${y} years`;
  }

  async function copy(hex: string) {
    if (await copyText(hex)) studio.notify(`Copied ${hex}`);
  }

  const saved = $derived(library.isSaved(palette.code));
</script>

<article class="card">
  <div class="stripes">
    {#each palette.colors as hex (hex)}
      <button
        type="button"
        class={['stripe', { dark: readableOn(hexToLch(hex)!) === 'dark' }]}
        style:background={hex}
        onclick={() => copy(hex)}
        title="Copy {hex}"
      >
        <span class="num">{hex.slice(1)}</span>
      </button>
    {/each}
  </div>
  <footer>
    <button
      type="button"
      class={['save', { on: saved }]}
      aria-pressed={saved}
      title={saved ? 'Remove from saved' : 'Save'}
      onclick={() => library.toggleSaved(palette.code)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13.5S2.5 10.2 2.5 6.3A2.8 2.8 0 0 1 8 5a2.8 2.8 0 0 1 5.5 1.3c0 3.9-5.5 7.2-5.5 7.2Z" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /></svg>
      <span class="num">{(palette.likes + (saved ? 1 : 0)).toLocaleString('en-US')}</span>
    </button>
    <span class="age">{age(palette.date)}</span>
    <button class="btn use" type="button" onclick={() => studio.useLibraryPalette(palette.code, palette.colors)}>Use</button>
  </footer>
</article>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    content-visibility: auto;
    contain-intrinsic-size: auto 160px;
  }

  .stripes {
    display: flex;
    height: 116px;
    border-radius: 10px;
    overflow: hidden;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35);
  }

  .stripe {
    flex: 1;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 0 0 8px;
    border: 0;
    color: rgb(255 255 255 / 0.9);
    font-size: 0.6875rem;
    letter-spacing: 0.02em;
    transition: flex-grow 160ms var(--ease);
  }

  .stripe.dark {
    color: rgb(0 0 0 / 0.72);
  }

  .stripe span {
    opacity: 0;
    transition: opacity 120ms var(--ease);
  }

  .stripes:hover .stripe span,
  .stripe:focus-visible span {
    opacity: 1;
  }

  .stripe:hover {
    flex-grow: 1.6;
  }

  .stripe:focus-visible {
    outline-offset: -3px;
  }

  footer {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  .save {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    height: 26px;
    padding: 0 0.5rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: transparent;
    color: var(--text-2);
    font-size: var(--step--1);
  }

  .save:hover {
    color: var(--text);
    border-color: var(--line-strong);
  }

  .save.on {
    color: #ff8fa3;
  }

  .save svg {
    width: 14px;
    height: 14px;
  }

  .age {
    color: var(--text-3);
    font-size: var(--step--1);
  }

  .use {
    margin-left: auto;
    height: 26px;
    padding: 0 0.7rem;
  }
</style>
