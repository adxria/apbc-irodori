import { describe, expect, it } from 'vitest';
import { generatePalette } from '../src/lib/palette/generate';
import { SCHEMES } from '../src/lib/palette/schemes';
import { lchInGamut, deltaE, hueDelta } from '../src/lib/color/oklab';
import type { GenerateOptions } from '../src/lib/palette/types';

const base: GenerateOptions = {
  scheme: 'complementary',
  wheel: 'perceptual',
  base: { L: 0.45, C: 0.1, h: 230 },
  vividness: 0.5,
  emphasis: 0.6,
  jitter: [0, 0],
};

describe('generatePalette', () => {
  it('produces in-gamut colors for every scheme and wheel', () => {
    for (const s of SCHEMES) {
      for (const wheel of ['perceptual', 'artist'] as const) {
        for (let h = 0; h < 360; h += 30) {
          const p = generatePalette({ ...base, scheme: s.id, wheel, base: { ...base.base, h } });
          for (const c of Object.values(p)) expect(lchInGamut(c)).toBe(true);
        }
      }
    }
  });

  it('places the complementary accent opposite the primary', () => {
    const p = generatePalette(base);
    expect(Math.abs(hueDelta(p.primary.h, p.accent.h))).toBeGreaterThan(175);
  });

  it('makes the accent the most saturated color', () => {
    for (const s of SCHEMES) {
      const p = generatePalette({ ...base, scheme: s.id });
      expect(p.accent.C).toBeGreaterThanOrEqual(p.primary.C);
    }
  });

  it('separates the accent further as emphasis rises', () => {
    const low = generatePalette({ ...base, emphasis: 0 });
    const high = generatePalette({ ...base, emphasis: 1 });
    expect(deltaE(high.accent, high.primary)).toBeGreaterThan(deltaE(low.accent, low.primary));
  });
});
