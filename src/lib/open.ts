import { studio } from './studio.svelte';

/** Opens the system file picker for an image. */
export function openImage() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) studio.loadBlob(file, file.name);
  };
  input.click();
}

/** Reads an image from the clipboard (the paste event covers Ctrl+V). */
export async function pasteImage() {
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) {
        await studio.loadBlob(await item.getType(type), 'Pasted image');
        return;
      }
    }
    studio.notify('The clipboard has no image. Copy an image or a screenshot first.');
  } catch {
    studio.notify('Press Ctrl+V to paste an image.');
  }
}
