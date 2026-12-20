/**
 * Talks to After Effects through the desktop shell.
 */

import { isDesktop } from '../platform';
import { grabScript, sendScript, type SendPayload } from './scripts';

export interface Installation {
  path: string;
  name: string;
}

const CUSTOM_KEY = 'irodori.ae.path';

export function customPath(): string | null {
  try {
    return localStorage.getItem(CUSTOM_KEY);
  } catch {
    return null;
  }
}

export function setCustomPath(path: string | null) {
  try {
    if (path) localStorage.setItem(CUSTOM_KEY, path);
    else localStorage.removeItem(CUSTOM_KEY);
  } catch {
    // Not persisted; used for this session only.
  }
}

async function core() {
  return import('@tauri-apps/api/core');
}

export async function locate(): Promise<Installation | null> {
  if (!isDesktop) return null;
  const { invoke } = await core();
  return invoke<Installation | null>('ae_locate', { custom: customPath() });
}

/** Asks for AfterFX.exe by hand when it is installed somewhere unusual. */
export async function chooseExecutable(): Promise<Installation | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const picked = await open({
    title: 'Find AfterFX.exe',
    multiple: false,
    directory: false,
    filters: [{ name: 'After Effects', extensions: ['exe'] }],
  });
  if (typeof picked !== 'string') return null;
  setCustomPath(picked);
  return locate();
}

export async function tempPath(name: string): Promise<string> {
  const { invoke } = await core();
  return invoke<string>('temp_path', { name });
}

export async function writeBytes(path: string, bytes: Uint8Array): Promise<void> {
  const { invoke } = await core();
  await invoke('write_file', bytes, { headers: { 'x-path': encodeURIComponent(path) } });
}

/** ExtendScript accepts forward slashes on Windows, and they need no escaping. */
const scriptPath = (p: string) => p.replace(/\\/g, '/');

export async function send(payload: Omit<SendPayload, 'framePath'>, frame: Uint8Array | null): Promise<void> {
  const { invoke } = await core();
  let framePath: string | null = null;
  if (frame) {
    framePath = await tempPath(`frame-${Date.now()}.png`);
    await writeBytes(framePath, frame);
  }
  const script = sendScript({ ...payload, framePath: framePath && scriptPath(framePath) });
  await invoke('ae_run_script', { script, custom: customPath() });
}

/**
 * Saves the active composition's current frame, without Irodori's own
 * layers, and returns it as PNG bytes. Resolves to null when After Effects
 * does not answer in time (no composition open, or still starting).
 */
export async function grab(timeoutMs = 90000): Promise<Uint8Array | null> {
  const { invoke } = await core();
  const out = await tempPath(`grab-${Date.now()}.png`);
  await invoke('ae_run_script', { script: grabScript(scriptPath(out)), custom: customPath() });
  try {
    const bytes = await invoke<ArrayBuffer>('wait_for_file', { path: out, timeoutMs });
    return new Uint8Array(bytes);
  } catch {
    return null;
  }
}
