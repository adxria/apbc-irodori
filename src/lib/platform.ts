/**
 * Thin layer over the differences between the desktop app and the browser
 * build: saving files goes through a native dialog on desktop and a
 * download in the browser.
 */

export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export interface FileFilter {
  name: string;
  extensions: string[];
}

/** Saves bytes or text. Resolves to false when the user cancels. */
export async function saveFile(
  data: Uint8Array | string,
  suggestedName: string,
  filter: FileFilter,
): Promise<boolean> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;

  if (isDesktop) {
    const [{ save }, { invoke }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/api/core'),
    ]);
    const path = await save({ defaultPath: suggestedName, filters: [filter] });
    if (!path) return false;
    await invoke('write_file', bytes, { headers: { 'x-path': encodeURIComponent(path) } });
    return true;
  }

  const blob = new Blob([bytes as BlobPart]);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Opens a web page in the default browser. */
export async function openLink(url: string): Promise<void> {
  if (isDesktop) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else {
    window.open(url, '_blank', 'noopener');
  }
}
