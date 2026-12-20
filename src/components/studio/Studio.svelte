<script lang="ts">
  import { studio, type Pane, type View } from '../../lib/studio.svelte';
  import { openImage, pasteImage } from '../../lib/open';
  import Viewer from './Viewer.svelte';
  import Dock from './Dock.svelte';
  import PalettePane from './PalettePane.svelte';
  import GradePane from './GradePane.svelte';
  import ImagePane from './ImagePane.svelte';
  import Segmented from '../Segmented.svelte';

  const views: { value: View; label: string; hint: string }[] = [
    { value: 'split', label: 'Compare', hint: 'Original and graded side by side' },
    { value: 'graded', label: 'Graded', hint: 'As After Effects will render it' },
    { value: 'original', label: 'Original', hint: 'The frame as it came in' },
    { value: 'roles', label: 'Roles', hint: 'Which palette role each part of the frame belongs to' },
  ];

  const panes: { value: Pane; label: string }[] = [
    { value: 'palette', label: 'Palette' },
    { value: 'grade', label: 'Grade' },
    { value: 'image', label: 'Image' },
  ];
</script>

<div class="studio">
  <div class="main">
    <div class="toolbar">
      <div class="source">
        {#if studio.source}
          <span class="name" title={studio.source.name}>{studio.source.name}</span>
          <span class="num dims">{studio.source.width} × {studio.source.height}</span>
        {/if}
      </div>
      <Segmented label="Preview" options={views} bind:value={studio.view} />
      <div class="tools">
        <button class="btn icon ghost" type="button" onclick={openImage} title="Open image (Ctrl+O)" aria-label="Open image">
          <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="m2.5 11 3.2-3.2 2.3 2.3 1.7-1.7 3.8 3.8" fill="none" stroke="currentColor" stroke-width="1.3" /><circle cx="10.5" cy="6" r="1.1" fill="currentColor" /></svg>
        </button>
        <button class="btn icon ghost" type="button" onclick={pasteImage} title="Paste image (Ctrl+V)" aria-label="Paste image">
          <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="3" width="10" height="11.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><rect x="5.5" y="1.5" width="5" height="3" rx="1" fill="var(--ground)" stroke="currentColor" stroke-width="1.3" /><path d="M5.5 8.5h5M5.5 11h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg>
        </button>
      </div>
    </div>
    <Viewer />
    <Dock />
  </div>

  <aside class="inspector" aria-label="Inspector">
    <div class="tabs">
      <Segmented label="Inspector" options={panes} bind:value={studio.pane} />
    </div>
    <div class="scroll">
      {#if studio.pane === 'palette'}
        <PalettePane />
      {:else if studio.pane === 'grade'}
        <GradePane />
      {:else}
        <ImagePane />
      {/if}
    </div>
  </aside>
</div>

<style>
  .studio {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    height: 100%;
    min-height: 0;
  }

  .main {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
    min-height: 0;
    padding: 0.9rem 1.5rem 1rem;
    background: var(--ground);
  }

  .toolbar {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 1rem;
  }

  .source {
    display: flex;
    gap: 0.5rem;
    min-width: 0;
    color: var(--text-2);
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dims {
    color: var(--text-3);
    white-space: nowrap;
  }

  .tools {
    display: flex;
    justify-content: flex-end;
    gap: 0.25rem;
  }

  .inspector {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-left: 1px solid var(--line);
    background: var(--panel);
  }

  .tabs {
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--line);
  }

  .tabs :global(.seg) {
    display: flex;
  }

  .scroll {
    flex: 1;
    overflow-y: auto;
  }
</style>
