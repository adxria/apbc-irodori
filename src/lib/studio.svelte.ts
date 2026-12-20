import { analyze, assignRoles, roleColors, type Region } from './analysis/analyze';
import { deltaE, hexToLch, lchToHex, type Lch } from './color/oklab';
import type { WheelId } from './color/wheel';
import * as ae from './ae/bridge';
import { paletteAse, paletteCss, paletteJson, paletteText, stackCube, stackText } from './export/formats';
import { buildGrade, DEFAULT_GRADE, rgb8, type GradeSettings } from './grade/build';
import { applyStack } from './grade/pipeline';
import { generatePalette } from './palette/generate';
import { ROLE_LABEL, ROLES, type Locks, type Palette, type Role, type SchemeId } from './palette/types';
import { copyText, isDesktop, saveFile } from './platform';
import { renderScene, SCENES } from './scenes/scenes';

type Bitmap = HTMLCanvasElement | ImageBitmap;

export interface Source {
  name: string;
  /** Downscaled copy for the on-screen preview. */
  preview: Bitmap;
  /** Full-resolution original, for export. */
  full: Bitmap;
  width: number;
  height: number;
  /** The original file, when the image came from one. */
  file: Blob | null;
}

export type Tab = 'studio' | 'library';
export type View = 'split' | 'graded' | 'original' | 'roles';
export type Pane = 'palette' | 'grade' | 'image';
export type ExportKind = 'png' | 'jsx' | 'cube' | 'ase' | 'css' | 'json';

const PREVIEW_MAX = 2400;
const ANALYSIS_MAX = 200;
const HISTORY_MAX = 60;

const FALLBACK: Palette = {
  primary: hexToLch('#2F5C88')!,
  secondary: hexToLch('#7C9AAE')!,
  accent: hexToLch('#F2A541')!,
};

/** Pixels exactly as stored in the file, flattened over black like an AE comp. */
export function pixelsOf(bitmap: Bitmap, w = bitmap.width, h = bitmap.height): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

function analyzeBitmap(bitmap: Bitmap) {
  const scale = Math.min(1, ANALYSIS_MAX / Math.max(bitmap.width, bitmap.height));
  return analyze(
    pixelsOf(bitmap, Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale))),
  );
}

async function encodePng(data: ImageData): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = data.width;
  canvas.height = data.height;
  canvas.getContext('2d', { colorSpace: 'srgb' })!.putImageData(data, 0, 0);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('the image could not be encoded');
  return new Uint8Array(await blob.arrayBuffer());
}

const stem = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[^\p{L}\p{N} _-]+/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase() || 'frame';

/**
 * Picks roles for a four-color library palette: the most saturated and
 * contrasting color becomes the accent; of the rest, the one closest in
 * lightness to the image's own primary becomes the primary, and the one
 * furthest from it the secondary.
 */
function assignLibrary(colors: Lch[], imagePrimary: Lch | undefined): Palette {
  const idx = [0, 1, 2, 3];
  const score = (i: number) =>
    colors[i].C * 2 + idx.filter((j) => j !== i).reduce((s, j) => s + deltaE(colors[i], colors[j]), 0) / 3;
  const accent = idx.reduce((a, b) => (score(b) > score(a) ? b : a));
  const rest = idx.filter((i) => i !== accent);
  const anchorL = imagePrimary?.L ?? 0.45;
  rest.sort((a, b) => Math.abs(colors[a].L - anchorL) - Math.abs(colors[b].L - anchorL));
  const primary = rest[0];
  const secondary = rest.slice(1).reduce((a, b) => (deltaE(colors[b], colors[primary]) > deltaE(colors[a], colors[primary]) ? b : a));
  return { primary: colors[primary], secondary: colors[secondary], accent: colors[accent] };
}

function errorText(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}

class Studio {
  tab = $state<Tab>('studio');
  pane = $state<Pane>('palette');

  source = $state.raw<Source | null>(null);
  regions = $state.raw<Region[]>([]);
  loading = $state(false);

  scheme = $state<SchemeId>('complementary');
  wheel = $state<WheelId>('artist');
  base = $state<Lch>({ ...FALLBACK.primary });
  vividness = $state(0.55);
  emphasis = $state(0.65);
  jitter = $state<[number, number]>([0, 0]);

  palette = $state<Palette>(structuredClone(FALLBACK));
  locks = $state<Locks>({ primary: false, secondary: false, accent: false });
  selected = $state<Role>('primary');
  /** The library palette the current colors came from, if any. */
  origin = $state.raw<{ code: string; colors: Lch[] } | null>(null);

  grade = $state<GradeSettings>({ ...DEFAULT_GRADE });
  view = $state<View>('split');
  split = $state(0.5);
  peek = $state(false);

  history = $state.raw<Palette[]>([]);
  historyIndex = $state(-1);

  toast = $state<{ id: number; text: string } | null>(null);

  ae = $state<{ install: ae.Installation | null; checked: boolean; busy: 'send' | 'grab' | null }>({
    install: null,
    checked: false,
    busy: null,
  });

  built = $derived(buildGrade(this.regions, this.palette, this.grade));
  stack = $derived(this.built.stack);
  sourcePalette = $derived(roleColors(this.regions));
  shares = $derived.by(() => {
    const out: Record<Role, number> = { primary: 0, secondary: 0, accent: 0 };
    for (const r of this.regions) out[r.role] += r.area;
    return out;
  });

  // ── Sources ────────────────────────────────────────────────────────────

  loadScene(id: string) {
    const canvas = renderScene(id);
    const name = SCENES.find((s) => s.id === id)?.name ?? 'Scene';
    this.setSource({ name, preview: canvas, full: canvas, width: canvas.width, height: canvas.height, file: null });
  }

  async loadBlob(blob: Blob, name = 'Pasted image') {
    if (blob.type && !blob.type.startsWith('image/')) {
      this.notify('That file is not an image. Use PNG, JPEG, WebP, AVIF, GIF or BMP.');
      return;
    }
    this.loading = true;
    try {
      // No color conversion: After Effects reads pixel values as stored.
      const full = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const scale = Math.min(1, PREVIEW_MAX / Math.max(full.width, full.height));
      const preview =
        scale < 1
          ? await createImageBitmap(full, {
              resizeWidth: Math.round(full.width * scale),
              resizeHeight: Math.round(full.height * scale),
              resizeQuality: 'high',
            })
          : full;
      this.setSource({ name, preview, full, width: full.width, height: full.height, file: blob });
      if (/jpe?g/i.test(blob.type)) {
        this.notify('JPEG decoders differ slightly between apps. For an exact match, use a PNG or Get frame.');
      }
    } catch {
      this.notify('This image could not be decoded. Try saving it as PNG.');
    } finally {
      this.loading = false;
    }
  }

  private setSource(src: Source) {
    this.source = src;
    this.regions = analyzeBitmap(src.preview).regions;
    if (!this.origin) {
      const primary = this.sourcePalette.primary;
      if (primary) this.base = primary.C < 0.03 ? { ...primary, h: this.base.h } : { ...primary };
      this.jitter = [0, 0];
      this.regenerate();
    }
  }

  setRegionRole(id: number, role: Role) {
    this.regions = this.regions.map((r) => (r.id === id ? { ...r, role } : r));
    if (this.scheme === 'source' && !this.origin) this.regenerate();
  }

  resetRegionRoles() {
    const next = this.regions.map((r) => ({ ...r }));
    assignRoles(next);
    this.regions = next;
    if (this.scheme === 'source' && !this.origin) this.regenerate();
  }

  // ── Palette ────────────────────────────────────────────────────────────

  regenerate(record = true) {
    this.origin = null;
    let next = generatePalette({
      scheme: this.scheme,
      wheel: this.wheel,
      base: this.locks.primary ? this.palette.primary : this.base,
      vividness: this.vividness,
      emphasis: this.emphasis,
      jitter: this.jitter,
    });
    if (this.scheme === 'source') {
      const src = this.sourcePalette;
      next = {
        primary: src.primary ?? next.primary,
        secondary: src.secondary ?? next.secondary,
        accent: src.accent ?? next.accent,
      };
    }
    for (const role of ROLES) if (this.locks[role]) next[role] = this.palette[role];
    this.palette = next;
    if (record) this.commit();
  }

  shuffle() {
    const r = () => Math.random() * 2 - 1;
    if (this.scheme === 'source') this.scheme = 'complementary';
    if (!this.locks.primary) this.base = { ...this.base, h: Math.random() * 360 };
    this.jitter = [Math.round(r() * 14), Math.round(r() * 14)];
    this.regenerate();
  }

  setSwatch(role: Role, c: Lch) {
    this.palette = { ...this.palette, [role]: c };
  }

  toggleLock(role: Role) {
    this.locks = { ...this.locks, [role]: !this.locks[role] };
  }

  useLibraryPalette(code: string, hexes: string[]) {
    const colors = hexes.map((h) => hexToLch(h)!);
    const palette = assignLibrary(colors, this.sourcePalette.primary);
    for (const role of ROLES) if (this.locks[role]) palette[role] = this.palette[role];
    this.palette = palette;
    this.origin = { code, colors };
    this.commit();
    this.tab = 'studio';
    this.pane = 'palette';
    this.notify('Palette applied');
  }

  /** Puts one of the library palette's colors into the selected role. */
  assignOrigin(index: number) {
    if (!this.origin) return;
    this.setSwatch(this.selected, this.origin.colors[index]);
    this.commit();
  }

  commit() {
    const cur = this.history[this.historyIndex];
    const same = cur && ROLES.every((r) => cur[r].L === this.palette[r].L && cur[r].C === this.palette[r].C && cur[r].h === this.palette[r].h);
    if (same) return;
    const next = [...this.history.slice(0, this.historyIndex + 1), $state.snapshot(this.palette)];
    this.history = next.slice(-HISTORY_MAX);
    this.historyIndex = this.history.length - 1;
  }

  restore(index: number) {
    const p = this.history[index];
    if (!p) return;
    this.historyIndex = index;
    this.palette = structuredClone(p);
  }

  undo() {
    if (this.historyIndex > 0) this.restore(this.historyIndex - 1);
  }

  redo() {
    if (this.historyIndex < this.history.length - 1) this.restore(this.historyIndex + 1);
  }

  // ── After Effects ──────────────────────────────────────────────────────

  async checkAfterEffects() {
    try {
      this.ae = { ...this.ae, install: await ae.locate(), checked: true };
    } catch {
      this.ae = { ...this.ae, install: null, checked: true };
    }
  }

  async chooseAfterEffects() {
    const install = await ae.chooseExecutable();
    if (install) {
      this.ae = { ...this.ae, install, checked: true };
      this.notify(`Using ${install.path}`);
    }
  }

  private aeReady(): boolean {
    if (!isDesktop) {
      this.notify('After Effects is reached through the desktop app.');
      return false;
    }
    if (!this.ae.install) {
      this.notify('After Effects was not found. Choose AfterFX.exe in the Image tab.');
      this.tab = 'studio';
      this.pane = 'image';
      return false;
    }
    return this.ae.busy === null;
  }

  private async framePng(): Promise<Uint8Array | null> {
    const src = this.source;
    if (!src) return null;
    if (src.file && src.file.type === 'image/png') return new Uint8Array(await src.file.arrayBuffer());
    return encodePng(pixelsOf(src.full));
  }

  private swatches() {
    return ROLES.map((r) => ({ name: `Irodori ${ROLE_LABEL[r]}`, rgb: rgb8(this.palette[r]) }));
  }

  async sendToAfterEffects() {
    if (!this.aeReady()) return;
    this.ae = { ...this.ae, busy: 'send' };
    try {
      await ae.send(
        {
          stack: $state.snapshot(this.stack),
          swatches: this.swatches(),
          title: ROLES.map((r) => lchToHex(this.palette[r])).join(' '),
          compName: this.source?.name.replace(/\.[^.]+$/, '') || 'Irodori',
        },
        await this.framePng(),
      );
      this.notify('Sent to After Effects');
    } catch (err) {
      this.notify(`Could not send: ${errorText(err)}`);
    } finally {
      this.ae = { ...this.ae, busy: null };
    }
  }

  async grabFromAfterEffects() {
    if (!this.aeReady()) return;
    this.ae = { ...this.ae, busy: 'grab' };
    try {
      const bytes = await ae.grab();
      if (!bytes) {
        this.notify('No frame came back. Open a composition in After Effects and try again.');
        return;
      }
      await this.loadBlob(new Blob([bytes as BlobPart], { type: 'image/png' }), 'After Effects frame');
      this.tab = 'studio';
    } catch (err) {
      this.notify(`Could not get the frame: ${errorText(err)}`);
    } finally {
      this.ae = { ...this.ae, busy: null };
    }
  }

  // ── Output ─────────────────────────────────────────────────────────────

  notify(text: string) {
    this.toast = { id: Date.now(), text };
  }

  async copyPalette() {
    if (await copyText(paletteText(this.palette))) this.notify('Copied palette as hex');
  }

  async copyStack() {
    if (await copyText(stackText(this.stack))) this.notify('Copied After Effects values');
  }

  async export(kind: ExportKind) {
    const name = this.source ? stem(this.source.name) : 'palette';
    const title = `${name} palette`;
    try {
      let saved = false;
      switch (kind) {
        case 'png': {
          if (!this.source) return;
          const px = pixelsOf(this.source.full);
          const graded = new ImageData(applyStack(px.data, this.stack) as Uint8ClampedArray<ArrayBuffer>, px.width, px.height);
          saved = await saveFile(await encodePng(graded), `${name}-graded.png`, { name: 'PNG image', extensions: ['png'] });
          break;
        }
        case 'jsx': {
          const { sendScript } = await import('./ae/scripts');
          const script = sendScript({
            stack: $state.snapshot(this.stack),
            swatches: this.swatches(),
            title,
            framePath: null,
            compName: name,
          });
          saved = await saveFile('\ufeff' + script, `${name}-irodori.jsx`, { name: 'ExtendScript', extensions: ['jsx'] });
          break;
        }
        case 'cube':
          saved = await saveFile(stackCube(this.stack, title), `${name}.cube`, { name: '3D LUT', extensions: ['cube'] });
          break;
        case 'ase':
          saved = await saveFile(paletteAse(this.palette, title), `${name}.ase`, { name: 'Adobe Swatch Exchange', extensions: ['ase'] });
          break;
        case 'css':
          saved = await saveFile(paletteCss(this.palette), `${name}.css`, { name: 'CSS', extensions: ['css'] });
          break;
        case 'json':
          saved = await saveFile(paletteJson(this.palette, title), `${name}.json`, { name: 'JSON', extensions: ['json'] });
          break;
      }
      if (saved) this.notify(`Exported ${kind.toUpperCase()}`);
    } catch (err) {
      this.notify(`Export failed: ${errorText(err)}`);
    }
  }
}

export const studio = new Studio();
