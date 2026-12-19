<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Item {
    label: string;
    detail?: string;
    disabled?: boolean;
    action: () => void;
  }

  interface Props {
    label: string;
    items: Item[];
    align?: 'left' | 'right';
    primary?: boolean;
    icon?: Snippet;
  }

  let { label, items, align = 'left', primary = false, icon }: Props = $props();
  let open = $state(false);
  let root: HTMLDivElement;

  function onWindowPointer(e: PointerEvent) {
    if (open && !root.contains(e.target as Node)) open = false;
  }

  function onKey(e: KeyboardEvent) {
    if (!open) return;
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      open = false;
      root.querySelector<HTMLButtonElement>('.trigger')?.focus();
    } else if (e.key === 'ArrowDown') {
      buttons[(i + 1) % buttons.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      buttons[(i - 1 + buttons.length) % buttons.length]?.focus();
    } else return;
    e.preventDefault();
  }
</script>

<svelte:window onpointerdown={onWindowPointer} />

<div class="menu" bind:this={root} onkeydown={onKey} role="presentation">
  <button
    type="button"
    class={["btn trigger", { primary }]}
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    {@render icon?.()}
    {label}
    <svg class="caret" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
  </button>
  {#if open}
    <div class={["list", { right: align === "right" }]} role="menu">
      {#each items as item (item.label)}
        <button
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onclick={() => {
            open = false;
            item.action();
          }}
        >
          <span>{item.label}</span>
          {#if item.detail}<span class="detail">{item.detail}</span>{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .menu {
    position: relative;
  }

  .caret {
    width: 14px !important;
    height: 14px !important;
    margin-right: -0.2rem;
    opacity: 0.7;
  }

  .list {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    z-index: 20;
    min-width: 240px;
    padding: 4px;
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    background: var(--raised);
    box-shadow: 0 16px 40px -12px rgb(0 0 0 / 0.65);
  }

  .list.right {
    left: auto;
    right: 0;
  }

  [role='menuitem'] {
    display: grid;
    width: 100%;
    gap: 1px;
    padding: 0.45rem 0.6rem;
    border: 0;
    border-radius: 5px;
    background: transparent;
    text-align: left;
  }

  [role='menuitem']:hover:not(:disabled),
  [role='menuitem']:focus-visible {
    background: var(--hover);
    outline: none;
  }

  [role='menuitem']:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .detail {
    color: var(--text-3);
    font-size: var(--step--1);
  }
</style>
