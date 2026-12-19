<script lang="ts">
  import { studio } from '../lib/studio.svelte';

  let timer: ReturnType<typeof setTimeout>;

  $effect(() => {
    if (!studio.toast) return;
    clearTimeout(timer);
    timer = setTimeout(() => (studio.toast = null), 2600);
  });
</script>

<div class="toast-host" aria-live="polite">
  {#if studio.toast}
    {#key studio.toast.id}
      <div class="toast">{studio.toast.text}</div>
    {/key}
  {/if}
</div>

<style>
  .toast-host {
    position: fixed;
    left: 50%;
    bottom: 24px;
    transform: translateX(-50%);
    z-index: 50;
    pointer-events: none;
  }

  .toast {
    padding: 0.5rem 0.9rem;
    border-radius: 6px;
    background: var(--invert);
    color: var(--on-invert);
    font-weight: 500;
    box-shadow: 0 10px 30px -10px rgb(0 0 0 / 0.7);
    animation: rise 180ms var(--ease);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
</style>
