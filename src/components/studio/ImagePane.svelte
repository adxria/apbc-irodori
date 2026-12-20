<script lang="ts">
  import { studio } from '../../lib/studio.svelte';
  import { openImage, pasteImage } from '../../lib/open';
  import { SCENES } from '../../lib/scenes/scenes';
  import { lchToCss, lchToHex } from '../../lib/color/oklab';
  import { ROLES, ROLE_LABEL, type Role } from '../../lib/palette/types';
  import { isDesktop } from '../../lib/platform';

  const regions = $derived([...studio.regions].sort((a, b) => b.area - a.area));
  const short: Record<Role, string> = { primary: 'P', secondary: 'S', accent: 'A' };
</script>

<section aria-labelledby="src-h">
  <h2 id="src-h">Frame</h2>
  {#if studio.source}
    <p class="current">
      <span class="name">{studio.source.name}</span>
      <span class="num dims">{studio.source.width} × {studio.source.height}</span>
    </p>
  {/if}
  <div class="actions">
    <button class="btn" type="button" onclick={() => studio.grabFromAfterEffects()} disabled={studio.ae.busy !== null}>
      Get frame from After Effects
    </button>
    <button class="btn" type="button" onclick={openImage}>Open image <kbd>Ctrl O</kbd></button>
    <button class="btn" type="button" onclick={pasteImage}>Paste <kbd>Ctrl V</kbd></button>
  </div>
  <p class="note">
    Get frame brings in the active composition's current frame as After Effects renders it, so the preview starts from the same pixels.
    You can also drop an image anywhere in the window.
  </p>
  <div class="scenes">
    <span>Sample scenes</span>
    {#each SCENES as s (s.id)}
      <button class="btn ghost" type="button" onclick={() => studio.loadScene(s.id)}>{s.name}</button>
    {/each}
  </div>
</section>

<section aria-labelledby="ae-conn-h">
  <h2 id="ae-conn-h">After Effects</h2>
  {#if !isDesktop}
    <p class="note">The connection to After Effects works in the desktop app.</p>
  {:else if studio.ae.install}
    <p class="current"><span class="name">{studio.ae.install.name}</span></p>
    <p class="path">{studio.ae.install.path}</p>
  {:else if studio.ae.checked}
    <p class="note">After Effects was not found in Program Files. If it is installed elsewhere, choose its AfterFX.exe.</p>
  {/if}
  {#if isDesktop}
    <button class="btn ghost" type="button" onclick={() => studio.chooseAfterEffects()}>Choose AfterFX.exe…</button>
  {/if}
</section>

<section aria-labelledby="reg-h">
  <div class="head">
    <h2 id="reg-h">Regions</h2>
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
              <button type="button" role="radio" aria-checked={r.role === role} title={ROLE_LABEL[role]} onclick={() => studio.setRegionRole(r.id, role)}>
                {short[role]}
              </button>
            {/each}
          </span>
        </li>
      {/each}
    </ul>
    <p class="note">
      The accent goes to the region that stands out most: small, compact and far in color from the rest of the frame. Change a role to steer the match.
    </p>
  {:else}
    <p class="note">Bring in a frame to see its regions.</p>
  {/if}
</section>

<style>
  section {
    padding: 1rem 1rem 1.15rem;
    border-bottom: 1px solid var(--line);
  }

  h2 {
    margin: 0 0 0.75rem;
    font-size: var(--step-0);
    font-weight: 600;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 30px;
    margin-bottom: 0.75rem;
  }

  .head h2 {
    margin: 0;
  }

  .current {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    margin: 0 0 0.75rem;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dims,
  .path {
    color: var(--text-3);
  }

  .path {
    margin: -0.5rem 0 0.75rem;
    font-size: var(--step--1);
    word-break: break-all;
  }

  .actions {
    display: grid;
    gap: 0.4rem;
  }

  .actions .btn {
    justify-content: space-between;
  }

  .note {
    margin: 0.8rem 0 0;
    color: var(--text-3);
    font-size: var(--step--1);
    line-height: 1.5;
  }

  .scenes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
    margin-top: 0.9rem;
    color: var(--text-2);
  }

  .scenes span {
    width: 100%;
    margin-bottom: 0.15rem;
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

  .btn:disabled {
    opacity: 0.5;
  }
</style>
