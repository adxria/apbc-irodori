<script lang="ts">
  import { onMount } from 'svelte';
  import {
    library,
    ALL_TAGS,
    COLOR_TAGS,
    THEME_TAGS,
    TAG_SWATCH,
    parseHexQuery,
    type Feed,
    type Timeframe,
  } from '../../lib/library/library.svelte';
  import { isDesktop, openLink } from '../../lib/platform';
  import PaletteCard from './PaletteCard.svelte';
  import Segmented from '../Segmented.svelte';

  const PAGE = 120;
  let limit = $state(PAGE);
  let sentinel = $state<HTMLDivElement>();
  let scroller = $state<HTMLDivElement>();

  const feeds: { value: Feed; label: string }[] = [
    { value: 'new', label: 'New' },
    { value: 'popular', label: 'Popular' },
    { value: 'random', label: 'Random' },
    { value: 'saved', label: 'Saved' },
  ];
  const timeframes: { value: Timeframe; label: string }[] = [
    { value: 'month', label: 'Month' },
    { value: 'year', label: 'Year' },
    { value: 'all', label: 'All time' },
  ];

  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const hex = $derived(parseHexQuery(library.query));

  const title = $derived.by(() => {
    if (hex) return `Palettes with ${hex}`;
    const parts = [];
    if (library.tagName) parts.push(cap(library.tagName));
    parts.push(
      library.feed === 'saved' ? 'saved palettes' : library.feed === 'popular' ? 'popular palettes' : library.feed === 'random' ? 'palettes in random order' : 'palettes, newest first',
    );
    const t = parts.join(' ');
    return cap(t);
  });

  const shown = $derived(library.results.slice(0, limit));

  $effect(() => {
    // Back to the top whenever the filter changes.
    void library.feed;
    void library.tag;
    void library.query;
    void library.timeframe;
    void library.randomSeed;
    limit = PAGE;
    scroller?.scrollTo({ top: 0 });
  });

  onMount(() => {
    library.load();
    if (isDesktop && library.refresh.state === 'idle') library.update();
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) limit += PAGE;
      },
      { root: scroller, rootMargin: '600px' },
    );
    if (sentinel) io.observe(sentinel);
    return () => io.disconnect();
  });

  function pickTag(name: string) {
    const i = ALL_TAGS.indexOf(name);
    library.tag = library.tag === i ? null : i;
  }

  const snapshot = $derived(
    library.snapshotDate ? new Date(library.snapshotDate).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '',
  );
</script>

<div class="library">
  <aside aria-label="Filters">
    <div class="search">
      <label class="sr-only" for="lib-search">Search palettes</label>
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.4" /><path d="m10.5 10.5 3 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /></svg>
      <input id="lib-search" type="search" placeholder="Tag or hex color" bind:value={library.query} spellcheck="false" autocomplete="off" />
      {#if hex}<span class="probe" style:background={hex}></span>{/if}
    </div>

    <div class="group">
      <Segmented label="Feed" options={feeds} bind:value={library.feed} />
      {#if library.feed === 'popular'}
        <div class="sub"><Segmented label="Time frame" options={timeframes} bind:value={library.timeframe} /></div>
      {/if}
      {#if library.feed === 'random'}
        <button class="btn ghost shuffle" type="button" onclick={() => library.shuffle()}>Shuffle</button>
      {/if}
    </div>

    <div class="group">
      <h3>Colors</h3>
      <div class="colors">
        {#each COLOR_TAGS as t (t)}
          <button type="button" class={{ on: library.tagName === t }} aria-pressed={library.tagName === t} onclick={() => pickTag(t)}>
            <span class="dot" style:background={TAG_SWATCH[t]}></span>{cap(t)}
          </button>
        {/each}
      </div>
    </div>

    <div class="group">
      <h3>Themes</h3>
      <div class="themes">
        {#each THEME_TAGS as t (t)}
          <button type="button" class={{ on: library.tagName === t }} aria-pressed={library.tagName === t} onclick={() => pickTag(t)}>{cap(t)}</button>
        {/each}
      </div>
    </div>

    <p class="credit">
      Palettes from <a href="https://colorhunt.co" onclick={(e) => { e.preventDefault(); openLink('https://colorhunt.co'); }}>Color Hunt</a>, an open collection curated by Gal Shir.
    </p>
  </aside>

  <div class="results" bind:this={scroller}>
    <header>
      <div>
        <h2>{title}</h2>
        <p class="count num">
          {library.results.length.toLocaleString('en-US')} palettes{library.tagName && library.feed !== 'saved' ? ` tagged ${library.tagName}` : ''}
        </p>
      </div>
      <div class="refresh">
        {#if library.refresh.message}
          <span class={['status', library.refresh.state]}>{library.refresh.message}</span>
        {:else if snapshot}
          <span class="status">Built-in library from {snapshot}</span>
        {/if}
        {#if isDesktop}
          <button class="btn" type="button" onclick={() => library.update()} disabled={library.refresh.state === 'running'}>
            {library.refresh.state === 'running' ? 'Checking…' : 'Check for new palettes'}
          </button>
        {/if}
      </div>
    </header>

    {#if !library.ready}
      <p class="empty">Loading the library…</p>
    {:else if library.results.length === 0}
      <p class="empty">
        {#if library.feed === 'saved'}
          Saved palettes appear here. Use the heart on any palette to save it.
        {:else if hex}
          No palette has a color close to {hex}. Try a nearby color.
        {:else}
          Nothing matches “{library.query}”. Search for a tag such as warm, pastel or night, or a hex color.
        {/if}
      </p>
    {:else}
      <div class="grid">
        {#each shown as p (p.code)}
          <PaletteCard palette={p} />
        {/each}
      </div>
    {/if}
    <div class="sentinel" bind:this={sentinel}></div>
  </div>
</div>

<style>
  .library {
    display: grid;
    grid-template-columns: 252px minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }

  aside {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    padding: 1rem;
    overflow-y: auto;
    border-right: 1px solid var(--line);
    background: var(--panel);
  }

  .search {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search svg {
    position: absolute;
    left: 9px;
    width: 15px;
    height: 15px;
    color: var(--text-3);
    pointer-events: none;
  }

  .search input {
    width: 100%;
    height: 34px;
    padding: 0 2.2rem 0 2rem;
    border: 1px solid var(--line-strong);
    border-radius: 7px;
    background: var(--ground);
    user-select: text;
  }

  .search input::-webkit-search-cancel-button {
    display: none;
  }

  .search input:focus-visible {
    outline-offset: 0;
  }

  .probe {
    position: absolute;
    right: 8px;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.2);
  }

  .group :global(.seg) {
    display: flex;
  }

  .group :global(.seg button) {
    padding: 0 0.3rem;
  }

  .sub {
    margin-top: 0.4rem;
  }

  .shuffle {
    margin-top: 0.4rem;
  }

  h3 {
    margin: 0 0 0.5rem;
    font-size: var(--step--1);
    font-weight: 600;
    color: var(--text-2);
  }

  .colors {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1px;
  }

  .colors button,
  .themes button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    height: 28px;
    padding: 0 0.5rem;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--text-2);
    font-size: var(--step--1);
    text-align: left;
  }

  .colors button:hover,
  .themes button:hover {
    background: var(--raised);
    color: var(--text);
  }

  .colors button.on,
  .themes button.on {
    background: var(--invert);
    color: var(--on-invert);
  }

  .dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    flex: none;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.25);
  }

  .themes {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
  }

  .themes button {
    height: 26px;
    border: 1px solid var(--line);
  }

  .themes button.on {
    border-color: var(--invert);
  }

  .credit {
    margin: auto 0 0;
    color: var(--text-3);
    font-size: var(--step--1);
    line-height: 1.5;
  }

  .credit a {
    color: var(--text-2);
  }

  .results {
    overflow-y: auto;
    padding: 1.25rem 1.75rem 2rem;
    background: var(--ground);
  }

  header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  h2 {
    margin: 0;
    font-size: var(--step-2);
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .count {
    margin: 0.2rem 0 0;
    color: var(--text-3);
  }

  .refresh {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .status {
    color: var(--text-3);
    font-size: var(--step--1);
    text-align: right;
  }

  .status.offline {
    color: #f2c46d;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(232px, 1fr));
    gap: 1.5rem 1.25rem;
  }

  .empty {
    margin: 3rem 0;
    color: var(--text-2);
    text-align: center;
  }

  .sentinel {
    height: 1px;
  }
</style>
