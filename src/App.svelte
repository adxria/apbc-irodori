<script lang="ts">
  import { onMount } from 'svelte';
  import { studio, type View } from './lib/studio.svelte';
  import { ROLES } from './lib/palette/types';
  import { openImage } from './lib/open';
  import TopBar from './components/TopBar.svelte';
  import Studio from './components/studio/Studio.svelte';
  import Library from './components/library/Library.svelte';
  import Toast from './components/Toast.svelte';
  import Shortcuts from './components/Shortcuts.svelte';

  let dropActive = $state(false);
  let showShortcuts = $state(false);
  let libraryOpened = $state(false);
  let dragDepth = 0;

  const views: View[] = ['split', 'graded', 'original', 'roles'];

  $effect(() => {
    if (studio.tab === 'library') libraryOpened = true;
  });

  onMount(() => {
    studio.loadScene('valley');
    studio.checkAfterEffects();
  });

  function imageFrom(list: DataTransferItemList | null | undefined, files: FileList | null | undefined): File | null {
    for (const f of files ?? []) if (f.type.startsWith('image/')) return f;
    for (const item of list ?? []) if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
    return null;
  }

  function onPaste(e: ClipboardEvent) {
    const file = imageFrom(e.clipboardData?.items, e.clipboardData?.files);
    const editing = (e.target as HTMLElement)?.closest?.('input, textarea');
    if (!file) {
      if (!editing) studio.notify('The clipboard has no image. Copy an image or a screenshot first.');
      return;
    }
    e.preventDefault();
    studio.tab = 'studio';
    studio.loadBlob(file, file.name && file.name !== 'image.png' ? file.name : 'Pasted image');
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragDepth = 0;
    dropActive = false;
    const file = imageFrom(e.dataTransfer?.items, e.dataTransfer?.files);
    if (file) {
      studio.tab = 'studio';
      studio.loadBlob(file, file.name);
    } else studio.notify('Drop an image file: PNG, JPEG, WebP, AVIF, GIF or BMP.');
  }

  function onKeydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    const typing = target.closest('input:not([type="range"]), textarea, select, [contenteditable]');
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && key === 'o') {
      e.preventDefault();
      openImage();
      return;
    }
    if (mod && e.key === 'Enter') {
      e.preventDefault();
      studio.sendToAfterEffects();
      return;
    }
    if (mod && e.shiftKey && key === 'g') {
      e.preventDefault();
      studio.grabFromAfterEffects();
      return;
    }
    if (mod && (e.key === '1' || e.key === '2')) {
      e.preventDefault();
      studio.tab = e.key === '1' ? 'studio' : 'library';
      return;
    }
    if (typing) return;
    if (mod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) studio.redo();
      else studio.undo();
      return;
    }
    if (mod && key === 'y') {
      e.preventDefault();
      studio.redo();
      return;
    }
    if (mod && key === 'c' && !window.getSelection()?.toString()) {
      e.preventDefault();
      studio.copyPalette();
      return;
    }
    if (mod || e.altKey) return;
    if (e.key === '?') {
      showShortcuts = true;
      return;
    }
    if (studio.tab !== 'studio') return;

    if (e.code === 'Space' && !target.closest('button, [role="slider"], input')) {
      e.preventDefault();
      studio.shuffle();
    } else if (e.key === '1' || e.key === '2' || e.key === '3') {
      studio.selected = ROLES[Number(e.key) - 1];
    } else if (key === 'l') {
      studio.toggleLock(studio.selected);
    } else if (key === 'b' && !e.repeat) {
      studio.peek = true;
    } else if (key === 'v') {
      studio.view = views[(views.indexOf(studio.view) + 1) % views.length];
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

<div class="app">
  <TopBar onshortcuts={() => (showShortcuts = true)} />
  <div class="body">
    <div class="tab" hidden={studio.tab !== 'studio'}><Studio /></div>
    {#if libraryOpened}
      <div class="tab" hidden={studio.tab !== 'library'}><Library /></div>
    {/if}
  </div>
</div>

{#if dropActive}
  <div class="drop" aria-hidden="true"><p>Drop an image to open it</p></div>
{/if}

<Toast />
<Shortcuts bind:open={showShortcuts} />

<style>
  .app {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    height: 100vh;
  }

  .body {
    min-height: 0;
  }

  .tab {
    height: 100%;
  }

  .tab[hidden] {
    display: none;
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
</style>
