<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    options: { value: T; label: string; hint?: string }[];
    value: T;
    onchange?: (v: T) => void;
  }

  let { label, options, value = $bindable(), onchange }: Props = $props();
</script>

<div class="seg" role="radiogroup" aria-label={label}>
  {#each options as opt (opt.value)}
    <button
      type="button"
      role="radio"
      aria-checked={value === opt.value}
      title={opt.hint}
      onclick={() => {
        value = opt.value;
        onchange?.(opt.value);
      }}
    >
      {opt.label}
    </button>
  {/each}
</div>

<style>
  .seg {
    display: inline-flex;
    padding: 2px;
    gap: 2px;
    border-radius: calc(var(--r-control) + 2px);
    background: var(--ground);
    border: 1px solid var(--line);
  }

  button {
    flex: 1;
    height: 26px;
    padding: 0 0.7rem;
    border: 0;
    border-radius: var(--r-control);
    background: transparent;
    color: var(--text-2);
    font-weight: 500;
    white-space: nowrap;
    transition: background 120ms var(--ease), color 120ms var(--ease);
  }

  button:hover {
    color: var(--text);
  }

  button[aria-checked='true'] {
    background: var(--raised);
    color: var(--text);
    box-shadow: 0 0 0 1px var(--line-strong);
  }
</style>
