<script lang="ts">
  import { onMount } from 'svelte';
  import { studio, type ExportKind } from './lib/studio.svelte';
  import { SCENES } from './lib/scenes/scenes';
  import { ROLES } from './lib/palette/types';
  import type { ViewMode } from './lib/render/renderer';
  import Preview from './components/Preview.svelte';
  import Band from './components/Band.svelte';
  import SchemePanel from './components/SchemePanel.svelte';
  import PalettePanel from './components/PalettePanel.svelte';
  import RecolorPanel from './components/RecolorPanel.svelte';
  import Segmented from './components/Segmented.svelte';
  import Menu from './components/Menu.svelte';
  import Logo from './components/Logo.svelte';
  import Toast from './components/Toast.svelte';
  import Shortcuts from './components/Shortcuts.svelte';

  let fileInput: HTMLInputElement;
  let dropActive = $state(false);
  let showShortcuts = $state(false);
  let dragDepth = 0;

  const views: { value: ViewMode; label: string; hint: string }[] = [
    { value: 'split', label: 'Compare', hint: 'Original and recolored side by side' },
    { value: 'recolored', label: 'Recolored', hint: 'Recolored image' },
    { value: 'original', label: 'Original', hint: 'Untouched image' },
    { value: 'roles', label: 'Roles', hint: 'Where each palette role lands in the frame' },
  ];

  const exportItems: { label: string; detail: string; kind: ExportKind }[] = [
    { label: 'Recolored image', detail: 'PNG at full resolution', kind: 'png' },
    { label: 'Recolor as 3D LUT', detail: '.cube for Resolve, Premiere, Final Cut', kind: 'cube' },
    { label: 'Swatches', detail: '.ase for Adobe apps', kind: 'ase' },
    { label: 'CSS variables', detail: '.css with hex and OKLCH', kind: 'css' },
    { label: 'JSON', detail: '.json with roles and values', kind: 'json' },
  ];

  onMount(() => {
    studio.loadScene('valley');
  });

  function imageFrom(list: DataTransferItemList | null | undefined, files: FileList | null | undefined): File | null {
    for (const f of files ?? []) if (f.type.startsWith('image/')) return f;
    for (const item of list ?? []) {
      if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
    }
    return null;
  }

  function onPaste(e: ClipboardEvent) {
    const file = imageFrom(e.clipboardData?.items, e.clipboardData?.files);
    if (!file) {
      const editing = (e.target as HTMLElement)?.closest?.('input, textarea');
      if (!editing) studio.notify('The clipboard has no image. Copy an image or a screenshot first.');
      return;
    }
    e.preventDefault();
    studio.loadBlob(file, file.name && file.name !== 'image.png' ? file.name : 'Pasted image');
  }

  async function pasteFromMenu() {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) {
          studio.loadBlob(await item.getType(type), 'Pasted image');
          return;
        }
      }
      studio.notify('The clipboard has no image. Copy an image or a screenshot first.');
    } catch {
      studio.notify('Press Ctrl+V to paste an image.');
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragDepth = 0;
    dropActive = false;
    const file = imageFrom(e.dataTransfer?.items, e.dataTransfer?.files);
    if (file) studio.loadBlob(file, file.name);
    else studio.notify('Drop an image file: PNG, JPEG, WebP, AVIF, GIF or BMP.');
  }

  function onKeydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    const typing = target.closest('input:not([type="range"]), textarea, [contenteditable]');
    const mod = e.ctrlKey || e.metaKey;

    if (mod && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      fileInput.click();
      return;
    }
    if (typing) return;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) studio.redo();
      else studio.undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      studio.redo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'c' && !window.getSelection()?.toString()) {
      e.preventDefault();
      studio.copyPalette();
      return;
    }
    if (mod || e.altKey) return;

    if (e.code === 'Space' && !target.closest('button, [role="slider"], input')) {
      e.preventDefault();
      studio.shuffle();
    } else if (e.key === '1' || e.key === '2' || e.key === '3') {
      studio.selected = ROLES[Number(e.key) - 1];
    } else if (e.key.toLowerCase() === 'l') {
      studio.toggleLock(studio.selected);
    } else if (e.key.toLowerCase() === 'b' && !e.repeat) {
      studio.peek = true;
    } else if (e.key.toLowerCase() === 'v') {
      const i = views.findIndex((v) => v.value === studio.view);
      studio.view = views[(i + 1) % views.length].value;
    } else if (e.key === '?') {
      showShortcuts = true;
    }
  }

  function onKeyup(e: KeyboardEvent) {
    if (e.key.toLowerCase() === 'b') studio.peek = false;
  }
</script>

<svelte:window
  onpaste={onPaste}
  onkeydown={onKeydown}
  onkeyup={onKeyup}
  onblur={() => (studio.peek = false)}
  ondragenter={(e) => {
    e.preventDefault();
    dragDepth++;
    dropActive = true;
  }}
  ondragleave={() => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropActive = false;
  }}
  ondragover={(e) => e.preventDefault()}
  ondrop={onDrop}
/>

<input
  bind:this={fileInput}
  class="sr-only"
  type="file"
  accept="image/*"
  tabindex="-1"
  onchange={(e) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) studio.loadBlob(file, file.name);
    input.value = '';
  }}
/>

<div class="app">
  <header>
    <div class="brand">
      <Logo />
      <span class="title">APBC Irodori</span>
    </div>

    <div class="source">
      <button class="btn" type="button" onclick={() => fileInput.click()} title="Open image (Ctrl+O)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="m2.5 11 3.2-3.2 2.3 2.3 1.7-1.7 3.8 3.8" fill="none" stroke="currentColor" stroke-width="1.3" /><circle cx="10.5" cy="6" r="1.1" fill="currentColor" /></svg>
        <span class="open-label">Open image</span>
      </button>
      <button class="btn icon" type="button" onclick={pasteFromMenu} title="Paste image (Ctrl+V)" aria-label="Paste image">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="3" width="10" height="11.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><rect x="5.5" y="1.5" width="5" height="3" rx="1" fill="var(--raised)" stroke="currentColor" stroke-width="1.3" /><path d="M5.5 8.5h5M5.5 11h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg>
      </button>
      <Menu label="Scenes" items={SCENES.map((s) => ({ label: s.name, action: () => studio.loadScene(s.id) }))} />
      {#if studio.source}
        <span class="name" title={studio.source.name}>
          {studio.source.name}
          <span class="dims num">{studio.source.width} × {studio.source.height}</span>
        </span>
      {/if}
    </div>

    <Segmented label="Preview mode" options={views} bind:value={studio.view} />

    <div class="actions">
      <button class="btn icon ghost" type="button" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts" onclick={() => (showShortcuts = true)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M4 7h1M7 7h1M10 7h2M4.5 10h7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg>
      </button>
      <button class="btn primary" type="button" onclick={() => studio.shuffle()} title="Generate a new variation">
        Generate <kbd>Space</kbd>
      </button>
      <Menu
        label="Export"
        align="right"
        items={exportItems.map((x) => ({
          label: x.label,
          detail: x.detail,
          disabled: x.kind === 'png' && !studio.source,
          action: () => studio.export(x.kind),
        }))}
      />
    </div>
  </header>

  <aside class="left">
    <SchemePanel />
  </aside>

  <main>
    <Preview />
    <div class="bottom">
      <Band />
    </div>
  </main>

  <aside class="right">
    <PalettePanel />
    <RecolorPanel />
  </aside>
</div>

{#if dropActive}
  <div class="drop" aria-hidden="true">
    <p>Drop an image to analyze it</p>
  </div>
{/if}

<Toast />
<Shortcuts bind:open={showShortcuts} />

<style>
  .app {
    display: grid;
    grid-template-columns: 272px minmax(0, 1fr) 304px;
    grid-template-rows: 52px minmax(0, 1fr);
    height: 100vh;
  }

  header {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
    padding: 0 0.75rem 0 1rem;
    border-bottom: 1px solid var(--line);
    background: var(--panel);
  }

  header > :global(.seg) {
    flex: none;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex: none;
    width: calc(272px - 1.75rem);
  }

  .title {
    font-size: var(--step-1);
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .source {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex: 1;
    min-width: 0;
  }

  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-2);
    margin-left: 0.4rem;
  }

  .dims {
    color: var(--text-3);
    margin-left: 0.4rem;
  }

  .actions {
    display: flex;
    flex: none;
    gap: 0.5rem;
  }

  aside {
    overflow-y: auto;
    background: var(--panel);
  }

  .left {
    border-right: 1px solid var(--line);
  }

  .right {
    border-left: 1px solid var(--line);
  }

  main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    padding: 1.25rem 1.5rem 1rem;
    gap: 1rem;
  }

  .bottom {
    flex: none;
  }

  .drop {
    position: fixed;
    inset: 0;
    z-index: 40;
    display: grid;
    place-items: center;
    background: rgb(20 20 20 / 0.7);
    pointer-events: none;
  }

  .drop p {
    padding: 2.5rem 3.5rem;
    border: 2px dashed rgb(255 255 255 / 0.6);
    border-radius: 14px;
    font-size: var(--step-2);
    font-weight: 500;
  }

  @media (max-width: 1320px) {
    .name {
      display: none;
    }
  }

  @media (max-width: 1180px) {
    .app {
      grid-template-columns: 240px minmax(0, 1fr) 280px;
    }

    .brand {
      width: auto;
    }

    .open-label,
    .actions kbd {
      display: none;
    }
  }

  /* Narrow windows and tablets: preview first, panels below it. */
  @media (max-width: 920px) {
    .app {
      display: flex;
      flex-direction: column;
      height: auto;
      min-height: 100vh;
    }

    header {
      position: sticky;
      top: 0;
      z-index: 10;
      flex-wrap: wrap;
      padding: 0.6rem 0.75rem;
      row-gap: 0.5rem;
    }

    header > :global(.seg) {
      order: 5;
      width: 100%;
    }

    main {
      order: 1;
      height: 70vh;
      min-height: 360px;
      padding: 1rem;
    }

    aside {
      overflow: visible;
    }

    .left {
      order: 2;
    }

    .right {
      order: 3;
    }

    .left,
    .right {
      border: 0;
      border-top: 1px solid var(--line);
    }
  }
</style>
