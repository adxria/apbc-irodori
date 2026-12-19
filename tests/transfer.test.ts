import { describe, expect, it } from 'vitest';
import { analyze } from '../src/lib/analysis/analyze';
import { buildUniforms, transferLab, DEFAULT_TRANSFER } from '../src/lib/render/transfer';
import { hexToLch, lchToLab, labToLch, parseHex, hueDelta } from '../src/lib/color/oklab';
import { recolorCube, paletteAse } from '../src/lib/export/formats';
import type { Palette } from '../src/lib/palette/types';

// A synthetic frame: blue background, green band, small red subject.
function frame() {
  const w = 120, h = 80;
  const data = new Uint8ClampedArray(w * h * 4);
  const put = (i: number, hex: string) => {
    const [r, g, b] = parseHex(hex)!;
    data.set([r * 255, g * 255, b * 255, 255], i * 4);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (Math.hypot(x - 60, y - 45) < 8) put(i, '#E03020');
      else if (y > 55) put(i, '#3C6E3A');
      else put(i, '#3A5F8F');
    }
  }
  return { data, width: w, height: h };
}

const target: Palette = {
  primary: hexToLch('#2F6F73')!,
  secondary: hexToLch('#21484B')!,
  accent: hexToLch('#F0A040')!,
};

describe('analysis', () => {
  it('finds the small high-contrast subject as the accent', () => {
    const { regions } = analyze(frame());
    const accent = regions.find((r) => r.role === 'accent')!;
    const primary = regions.find((r) => r.role === 'primary')!;
    expect(Math.abs(hueDelta(accent.lch.h, hexToLch('#E03020')!.h))).toBeLessThan(5);
    expect(Math.abs(hueDelta(primary.lch.h, hexToLch('#3A5F8F')!.h))).toBeLessThan(5);
    expect(accent.area).toBeLessThan(0.1);
  });
});

describe('transfer', () => {
  it('moves each region to its role color and keeps lightness', () => {
    const { regions } = analyze(frame());
    const u = buildUniforms(regions, target, { ...DEFAULT_TRANSFER, lightness: 0 });
    const red = lchToLab(hexToLch('#E03020')!);
    const out = labToLch(transferLab(red, u));
    expect(out.L).toBeCloseTo(red[0], 5);
    expect(Math.abs(hueDelta(out.h, target.accent.h))).toBeLessThan(3);
  });

  it('is the identity at zero strength', () => {
    const { regions } = analyze(frame());
    const u = buildUniforms(regions, target, { ...DEFAULT_TRANSFER, strength: 0 });
    const c = lchToLab(hexToLch('#3A5F8F')!);
    transferLab(c, u).forEach((v, i) => expect(v).toBeCloseTo(c[i], 6));
  });
});

describe('export', () => {
  it('writes a well-formed cube file', () => {
    const { regions } = analyze(frame());
    const cube = recolorCube(buildUniforms(regions, target, DEFAULT_TRANSFER), 'Test', 9);
    const rows = cube.trim().split('\n').filter((l) => /^[\d.]+ [\d.]+ [\d.]+$/.test(l));
    expect(rows).toHaveLength(9 ** 3);
    expect(cube).toContain('LUT_3D_SIZE 9');
  });

  it('writes an ASE header', () => {
    const ase = paletteAse(target, 'Test');
    expect(String.fromCharCode(...ase.slice(0, 4))).toBe('ASEF');
  });
});
