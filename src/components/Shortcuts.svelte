<script lang="ts">
  let { open = $bindable(false) }: { open?: boolean } = $props();
  let dialog: HTMLDialogElement;

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  const rows: [string, string][] = [
    ['Ctrl Enter', 'Send to After Effects'],
    ['Ctrl Shift G', 'Get the current frame from After Effects'],
    ['Ctrl 1  Ctrl 2', 'Studio or Library'],
    ['Space', 'New palette variation'],
    ['1  2  3', 'Select primary, secondary or accent'],
    ['L', 'Lock or unlock the selected color'],
    ['Hold B', 'Show the original frame'],
    ['V', 'Cycle preview mode'],
    ['Ctrl O', 'Open an image'],
    ['Ctrl V', 'Paste an image'],
    ['Ctrl Z', 'Undo palette change'],
    ['Ctrl Shift Z', 'Redo palette change'],
    ['Ctrl C', 'Copy palette as hex'],
    ['?', 'Show this list'],
  ];

</script>

<dialog bind:this={dialog} onclose={() => (open = false)} onclick={(e) => e.target === dialog && (open = false)}>
  <h2>Keyboard shortcuts</h2>
  <dl>
    {#each rows as [keys, what] (keys)}
      <div>
        <dt>{#each keys.split(/\s{2}|\s(?=\S)/) as k}<kbd>{k}</kbd>{/each}</dt>
        <dd>{what}</dd>
      </div>
    {/each}
  </dl>
  <form method="dialog"><button class="btn">Close</button></form>
</dialog>

<style>
  dialog {
    width: min(440px, calc(100vw - 2rem));
    padding: 1.25rem 1.4rem;
    border: 1px solid var(--line-strong);
    border-radius: 10px;
    background: var(--panel);
    color: var(--text);
    box-shadow: 0 30px 80px -20px rgb(0 0 0 / 0.8);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }

  h2 {
    margin: 0 0 1rem;
    font-size: var(--step-1);
  }

  dl {
    margin: 0 0 1.2rem;
    display: grid;
    gap: 0.5rem;
  }

  dl div {
    display: grid;
    grid-template-columns: 150px 1fr;
    align-items: center;
  }

  dt {
    display: flex;
    gap: 4px;
  }

  kbd {
    color: var(--text);
  }

  dd {
    margin: 0;
    color: var(--text-2);
  }

  form {
    display: flex;
    justify-content: flex-end;
  }
</style>
