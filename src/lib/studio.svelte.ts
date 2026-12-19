import { analyze, assignRoles, roleColors, type Region } from './analysis/analyze';
import { hexToLch, type Lch } from './color/oklab';
import type { WheelId } from './color/wheel';
import { paletteAse, paletteCss, paletteJson, paletteText, recolorCube } from './export/formats';
import { generatePalette } from './palette/generate';
import { ROLES, type Locks, type Palette, type Role, type SchemeId } from './palette/types';
import { copyText, saveFile } from './platform';
import { Renderer, type ViewMode } from './render/renderer';
import { buildUniforms, DEFAULT_TRANSFER, type TransferSettings } from './render/transfer';
import { renderScene, SCENES } from './scenes/scenes';

type Bitmap = HTMLCanvasElement | ImageBitmap;

export interface Source {
  name: string;
  /** Downscaled copy used for the on-screen preview. */
  preview: Bitmap;
  /** Full-resolution original used for export. */
  full: Bitmap;
  width: number;
  height: number;
}

const PREVIEW_MAX = 3200;
const ANALYSIS_MAX = 200;
const HISTORY_MAX = 60;

export type ExportKind = 'png' | 'cube' | 'ase' | 'css' | 'json';

const FALLBACK: Palette = {
  primary: hexToLch('#355C7D')!,
  secondary: hexToLch('#26415A')!,
  accent: hexToLch('#F2A541')!,
};

function analyzeBitmap(bitmap: Bitmap) {
  const scale = Math.min(1, ANALYSIS_MAX / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  return analyze(ctx.getImageData(0, 0, w, h));
}

const stem = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[^\p{L}\p{N} _-]+/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase() || 'frame';

class Studio {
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

  transfer = $state<TransferSettings>({ ...DEFAULT_TRANSFER });
  view = $state<ViewMode>('split');
  split = $state(0.5);
  peek = $state(false);

  history = $state.raw<Palette[]>([]);
  historyIndex = $state(-1);

  toast = $state<{ id: number; text: string } | null>(null);

  uniforms = $derived(buildUniforms(this.regions, this.palette, this.transfer));
  sourcePalette = $derived(roleColors(this.regions));
  /** Share of the frame covered by each role, measured on the source. */
  shares = $derived.by(() => {
    const out: Record<Role, number> = { primary: 0, secondary: 0, accent: 0 };
    for (const r of this.regions) out[r.role] += r.area;
    return out;
  });

  // ── Sources ────────────────────────────────────────────────────────────

  async loadScene(id: string) {
    const canvas = renderScene(id);
    const name = SCENES.find((s) => s.id === id)?.name ?? 'Scene';
    this.setSource({ name, preview: canvas, full: canvas, width: canvas.width, height: canvas.height });
  }

  async loadBlob(blob: Blob, name = 'Pasted image') {
    if (!blob.type.startsWith('image/') && blob.type !== '') {
      this.notify('That file is not an image. Use PNG, JPEG, WebP, AVIF, GIF or BMP.');
      return;
    }
    this.loading = true;
    try {
      const full = await createImageBitmap(blob, { premultiplyAlpha: 'none' });
      const scale = Math.min(1, PREVIEW_MAX / Math.max(full.width, full.height));
      const preview =
        scale < 1
          ? await createImageBitmap(full, {
              resizeWidth: Math.round(full.width * scale),
              resizeHeight: Math.round(full.height * scale),
              resizeQuality: 'high',
            })
          : full;
      this.setSource({ name, preview, full, width: full.width, height: full.height });
    } catch {
      this.notify('This image could not be decoded. Try saving it as PNG or JPEG.');
    } finally {
      this.loading = false;
    }
  }

  private setSource(src: Source) {
    this.source = src;
    this.regions = analyzeBitmap(src.preview).regions;
    const primary = this.sourcePalette.primary;
    if (primary) this.base = primary.C < 0.03 ? { ...primary, h: this.base.h } : { ...primary };
    this.jitter = [0, 0];
    this.regenerate();
  }

  setRegionRole(id: number, role: Role) {
    this.regions = this.regions.map((r) => (r.id === id ? { ...r, role } : r));
    if (this.scheme === 'source') this.regenerate();
  }

  resetRegionRoles() {
    const next = this.regions.map((r) => ({ ...r }));
    assignRoles(next);
    this.regions = next;
    if (this.scheme === 'source') this.regenerate();
  }

  // ── Palette ────────────────────────────────────────────────────────────

  regenerate(record = true) {
    let next: Palette;
    if (this.scheme === 'source') {
      const src = this.sourcePalette;
      const generated = generatePalette(this.options());
      next = {
        primary: src.primary ?? generated.primary,
        secondary: src.secondary ?? generated.secondary,
        accent: src.accent ?? generated.accent,
      };
    } else {
      const base = this.locks.primary ? this.palette.primary : this.base;
      next = generatePalette({ ...this.options(), base });
    }
    for (const role of ROLES) if (this.locks[role]) next[role] = this.palette[role];
    this.palette = next;
    if (record) this.commit();
  }

  private options() {
    return {
      scheme: this.scheme,
      wheel: this.wheel,
      base: this.base,
      vividness: this.vividness,
      emphasis: this.emphasis,
      jitter: this.jitter,
    };
  }

  /** New variation: a fresh base hue and slight spread, keeping locked roles. */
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

  /** Records the current palette as a history step. */
  commit() {
    const cur = this.history[this.historyIndex];
    if (cur && ROLES.every((r) => cur[r].L === this.palette[r].L && cur[r].C === this.palette[r].C && cur[r].h === this.palette[r].h)) return;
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

  // ── Output ─────────────────────────────────────────────────────────────

  notify(text: string) {
    this.toast = { id: Date.now(), text };
  }

  async copyPalette() {
    if (await copyText(paletteText(this.palette))) this.notify('Copied palette as hex');
  }

  async export(kind: ExportKind) {
    const name = this.source ? stem(this.source.name) : 'palette';
    const title = `${name} palette`;
    try {
      let saved = false;
      switch (kind) {
        case 'png': {
          if (!this.source) return;
          saved = await saveFile(await this.renderFull(), `${name}-recolored.png`, { name: 'PNG image', extensions: ['png'] });
          break;
        }
        case 'cube':
          saved = await saveFile(recolorCube(this.uniforms, title), `${name}.cube`, { name: '3D LUT', extensions: ['cube'] });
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
      this.notify(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async renderFull(): Promise<Uint8Array> {
    const src = this.source!;
    const canvas = document.createElement('canvas');
    const probe = new Renderer(canvas, true);
    const max = probe.maxTextureSize;
    const scale = Math.min(1, max / Math.max(src.width, src.height));
    canvas.width = Math.round(src.width * scale);
    canvas.height = Math.round(src.height * scale);
    const image =
      scale < 1 && src.full instanceof ImageBitmap
        ? await createImageBitmap(src.full, { resizeWidth: canvas.width, resizeHeight: canvas.height, resizeQuality: 'high' })
        : src.full;
    probe.setImage(image);
    probe.render(this.uniforms, 'recolored');
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    probe.dispose();
    if (!blob) throw new Error('the image could not be encoded');
    return new Uint8Array(await blob.arrayBuffer());
  }
}

export const studio = new Studio();
