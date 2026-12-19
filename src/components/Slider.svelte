<script lang="ts">
  interface Props {
    label: string;
    value: number;
    min?: number;
    max?: number;
    step?: number;
    format?: (v: number) => string;
    /** CSS background for the track, e.g. a gradient preview. */
    track?: string;
    hint?: string;
    oninput?: (v: number) => void;
    onchange?: (v: number) => void;
  }

  let {
    label,
    value = $bindable(),
    min = 0,
    max = 1,
    step = 0.01,
    format = (v) => `${Math.round(v * 100)}%`,
    track,
    hint,
    oninput,
    onchange,
  }: Props = $props();

  const id = `s-${Math.random().toString(36).slice(2, 9)}`;
  const fill = $derived(((value - min) / (max - min)) * 100);
</script>

<div class={["slider", { custom: !!track }]} title={hint}>
  <div class="row">
    <label for={id}>{label}</label>
    <output for={id} class="num">{format(value)}</output>
  </div>
  <input
    {id}
    type="range"
    {min}
    {max}
    {step}
    bind:value
    style:--fill="{fill}%"
    style:--track={track}
    oninput={() => oninput?.(value)}
    onchange={() => onchange?.(value)}
  />
</div>

<style>
  .slider {
    display: grid;
    gap: 0.3rem;
  }

  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }

  label {
    color: var(--text-2);
  }

  output {
    color: var(--text);
  }

  input {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 18px;
    margin: 0;
    background: transparent;
    cursor: pointer;
  }

  input::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(to right, var(--text-2) var(--fill), var(--line-strong) var(--fill));
  }

  .custom input::-webkit-slider-runnable-track {
    height: 10px;
    border-radius: 5px;
    background: var(--track);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08);
  }

  input::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 14px;
    height: 14px;
    margin-top: -5px;
    border-radius: 50%;
    background: var(--invert);
    border: 2px solid var(--ground);
    box-shadow: 0 0 0 1px var(--line-strong);
  }

  .custom input::-webkit-slider-thumb {
    width: 16px;
    height: 16px;
    margin-top: -3px;
    background: transparent;
    border: 2px solid #fff;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.6), inset 0 0 0 1px rgb(0 0 0 / 0.6);
  }

  input::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: var(--line-strong);
  }

  input::-moz-range-progress {
    height: 4px;
    border-radius: 2px;
    background: var(--text-2);
  }

  .custom input::-moz-range-track {
    height: 10px;
    border-radius: 5px;
    background: var(--track);
  }

  .custom input::-moz-range-progress {
    background: transparent;
  }

  input::-moz-range-thumb {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--invert);
    border: 2px solid var(--ground);
  }

  input:focus-visible {
    outline: none;
  }

  input:focus-visible::-webkit-slider-thumb {
    box-shadow: 0 0 0 2px var(--invert);
  }
</style>
