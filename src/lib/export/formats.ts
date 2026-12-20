import { lchToHex, lchToSrgb, type Lch } from '../color/oklab';
import { ROLES, ROLE_LABEL, ROLE_SHARE, type Palette } from '../palette/types';
import { applyStack } from '../grade/pipeline';
import type { Rgb8, Stack } from '../grade/stack';

const fmt = (n: number, d = 4) => Number(n.toFixed(d));

export function paletteJson(p: Palette, name: string): string {
  return JSON.stringify(
    {
      name,
      colors: ROLES.map((role) => ({
        role,
        hex: lchToHex(p[role]),
        oklch: { l: fmt(p[role].L), c: fmt(p[role].C), h: fmt(p[role].h, 2) },
        share: ROLE_SHARE[role],
      })),
    },
    null,
    2,
  ) + '\n';
}

const oklchCss = (c: Lch) => `oklch(${fmt(c.L * 100, 2)}% ${fmt(c.C)} ${fmt(c.h, 2)})`;

export function paletteCss(p: Palette): string {
  const lines = ROLES.flatMap((role) => [
    `  --color-${role}: ${lchToHex(p[role])};`,
    `  --color-${role}-oklch: ${oklchCss(p[role])};`,
  ]);
  return `:root {\n${lines.join('\n')}\n}\n`;
}

export function paletteText(p: Palette): string {
  return ROLES.map((role) => `${ROLE_LABEL[role]}\t${lchToHex(p[role])}`).join('\n');
}

/** Adobe Swatch Exchange (.ase), readable by Premiere, After Effects, Photoshop and Illustrator. */
export function paletteAse(p: Palette, name: string): Uint8Array {
  const blocks: Uint8Array[] = [];
  const utf16 = (s: string) => {
    const out = new DataView(new ArrayBuffer((s.length + 1) * 2));
    for (let i = 0; i < s.length; i++) out.setUint16(i * 2, s.charCodeAt(i));
    return new Uint8Array(out.buffer);
  };
  const block = (type: number, body: Uint8Array) => {
    const head = new DataView(new ArrayBuffer(6));
    head.setUint16(0, type);
    head.setUint32(2, body.length);
    blocks.push(new Uint8Array(head.buffer), body);
  };
  const named = (label: string, extra: Uint8Array) => {
    const n = utf16(label);
    const body = new Uint8Array(2 + n.length + extra.length);
    new DataView(body.buffer).setUint16(0, label.length + 1);
    body.set(n, 2);
    body.set(extra, 2 + n.length);
    return body;
  };

  block(0xc001, named(name, new Uint8Array(0)));
  for (const role of ROLES) {
    const [r, g, b] = lchToSrgb(p[role]);
    const color = new DataView(new ArrayBuffer(4 + 12 + 2));
    [0x52, 0x47, 0x42, 0x20].forEach((ch, i) => color.setUint8(i, ch)); // "RGB "
    color.setFloat32(4, r);
    color.setFloat32(8, g);
    color.setFloat32(12, b);
    color.setUint16(16, 2); // normal (process) color
    block(0x0001, named(`${ROLE_LABEL[role]} ${lchToHex(p[role])}`, new Uint8Array(color.buffer)));
  }
  block(0xc002, new Uint8Array(0));

  const header = new DataView(new ArrayBuffer(12));
  [0x41, 0x53, 0x45, 0x46].forEach((ch, i) => header.setUint8(i, ch)); // "ASEF"
  header.setUint16(4, 1);
  header.setUint16(6, 0);
  header.setUint32(8, ROLES.length + 2);

  const size = 12 + blocks.reduce((s, b) => s + b.length, 0);
  const out = new Uint8Array(size);
  out.set(new Uint8Array(header.buffer), 0);
  let o = 12;
  for (const b of blocks) {
    out.set(b, o);
    o += b.length;
  }
  return out;
}

/**
 * 3D LUT (.cube) of the grade, for DaVinci Resolve, Premiere Pro and Final
 * Cut Pro. A 52-point lattice puts every grid point on an 8-bit code value
 * (multiples of 5), so the LUT is exact at its grid points; editors
 * interpolate between them.
 */
export function stackCube(stack: Stack, title: string, size = 52): string {
  const n = size - 1;
  const step = 255 / n;
  const px = new Uint8ClampedArray(size * size * size * 4);
  let o = 0;
  for (let b = 0; b <= n; b++) {
    for (let g = 0; g <= n; g++) {
      for (let r = 0; r <= n; r++) {
        px[o] = Math.round(r * step);
        px[o + 1] = Math.round(g * step);
        px[o + 2] = Math.round(b * step);
        px[o + 3] = 255;
        o += 4;
      }
    }
  }
  const out = applyStack(px, stack);
  const lines = [`TITLE "${title.replace(/"/g, "'")}"`, `LUT_3D_SIZE ${size}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0'];
  for (let i = 0; i < out.length; i += 4) {
    lines.push(`${(out[i] / 255).toFixed(6)} ${(out[i + 1] / 255).toFixed(6)} ${(out[i + 2] / 255).toFixed(6)}`);
  }
  return lines.join('\n') + '\n';
}

const rgbText = ([r, g, b]: Rgb8) => `${r} ${g} ${b}`;

/** The effect values in the order After Effects shows them. */
export function stackText(stack: Stack): string {
  const m = stack.match.mixer.map((v) => v.toFixed(1));
  const rows = [
    `Irodori Match (adjustment layer, opacity ${stack.match.opacity}%${stack.match.enabled ? '' : ', off'})`,
    '  Channel Mixer',
    `    Red:   ${m[0]}  ${m[1]}  ${m[2]}  const ${m[3]}`,
    `    Green: ${m[4]}  ${m[5]}  ${m[6]}  const ${m[7]}`,
    `    Blue:  ${m[8]}  ${m[9]}  ${m[10]}  const ${m[11]}`,
    `Irodori Tone (adjustment layer, opacity ${stack.tone.opacity}%${stack.tone.enabled ? '' : ', off'})`,
    '  Tritone',
    `    Highlights ${rgbText(stack.tone.highlights)}`,
    `    Midtones   ${rgbText(stack.tone.midtones)}`,
    `    Shadows    ${rgbText(stack.tone.shadows)}`,
    `    Blend With Original ${stack.tone.blend}%`,
  ];
  return rows.join('\n') + '\n';
}
