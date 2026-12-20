<script lang="ts">
  import { studio, type ExportKind } from '../lib/studio.svelte';
  import { isDesktop } from '../lib/platform';
  import Logo from './Logo.svelte';
  import Menu from './Menu.svelte';

  let { onshortcuts }: { onshortcuts: () => void } = $props();

  const exportItems: { label: string; detail: string; kind: ExportKind }[] = [
    { label: 'Graded image', detail: 'PNG, identical to the After Effects render', kind: 'png' },
    { label: 'After Effects script', detail: '.jsx that builds the same layers', kind: 'jsx' },
    { label: '3D LUT', detail: '.cube for Resolve, Premiere, Final Cut', kind: 'cube' },
    { label: 'Swatches', detail: '.ase for Adobe apps', kind: 'ase' },
    { label: 'CSS variables', detail: '.css with hex and OKLCH', kind: 'css' },
    { label: 'JSON', detail: '.json with roles and values', kind: 'json' },
  ];

  const aeLabel = $derived(
    !isDesktop ? 'Desktop app only' : !studio.ae.checked ? 'Looking for After Effects' : studio.ae.install ? studio.ae.install.name : 'After Effects not found',
  );
</script>

<header>
  <div class="brand">
    <Logo />
    <span class="title">APBC Irodori</span>
  </div>

  <nav aria-label="Workspace">
    <button type="button" aria-current={studio.tab === 'studio' ? 'page' : undefined} onclick={() => (studio.tab = 'studio')}>
      Studio
    </button>
    <button type="button" aria-current={studio.tab === 'library' ? 'page' : undefined} onclick={() => (studio.tab = 'library')}>
      Library
    </button>
  </nav>

  <div class="spacer"></div>

  <div class={['ae', { found: !!studio.ae.install }]} title={studio.ae.install?.path ?? ''}>
    <span class="dot" aria-hidden="true"></span>
    {aeLabel}
  </div>

  <button
    class="btn"
    type="button"
    onclick={() => studio.grabFromAfterEffects()}
    disabled={studio.ae.busy !== null}
    title="Bring in the current frame of the active composition (Ctrl+Shift+G)"
  >
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8m0 0-3-3m3 3 3-3M3 12.5h10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
    {studio.ae.busy === 'grab' ? 'Waiting for After Effects…' : 'Get frame'}
  </button>

  <button
    class="btn primary"
    type="button"
    onclick={() => studio.sendToAfterEffects()}
    disabled={studio.ae.busy !== null}
    title="Build the grade on the active composition (Ctrl+Enter)"
  >
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14V6m0 0L5 9m3-3 3 3M3 3.5h10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
    {studio.ae.busy === 'send' ? 'Sending…' : 'Send to After Effects'}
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

  <button class="btn icon ghost" type="button" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts" onclick={onshortcuts}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M4 7h1M7 7h1M10 7h2M4.5 10h7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg>
  </button>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    height: 52px;
    padding: 0 0.75rem 0 1rem;
    border-bottom: 1px solid var(--line);
    background: var(--panel);
    min-width: 0;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-right: 1.25rem;
  }

  .title {
    font-size: var(--step-1);
    font-weight: 600;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }

  nav {
    display: flex;
    gap: 0.25rem;
    align-self: stretch;
  }

  nav button {
    position: relative;
    padding: 0 0.85rem;
    border: 0;
    background: transparent;
    color: var(--text-2);
    font-weight: 500;
    font-size: var(--step-0);
  }

  nav button:hover {
    color: var(--text);
  }

  nav button[aria-current='page'] {
    color: var(--text);
  }

  nav button[aria-current='page']::after {
    content: '';
    position: absolute;
    left: 0.85rem;
    right: 0.85rem;
    bottom: -1px;
    height: 2px;
    border-radius: 2px 2px 0 0;
    background: var(--invert);
  }

  .spacer {
    flex: 1;
  }

  .ae {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin-right: 0.4rem;
    color: var(--text-3);
    font-size: var(--step--1);
    white-space: nowrap;
  }

  .ae.found {
    color: var(--text-2);
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--text-3);
  }

  .found .dot {
    background: #7ed99a;
    box-shadow: 0 0 0 3px rgb(126 217 154 / 0.15);
  }

  .btn:disabled {
    opacity: 0.55;
    cursor: progress;
  }

  @media (max-width: 1320px) {
    .ae {
      display: none;
    }
  }
</style>
