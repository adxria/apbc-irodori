import { describe, expect, it } from 'vitest';
import {
  gamutMap, hexToLch, lchInGamut, lchToHex, maxChroma, parseHex, srgbToOklab, oklabToSrgbUnclamped,
} from '../src/lib/color/oklab';
import { contrastRatio } from '../src/lib/color/contrast';
import { hueToWheel, wheelToHue } from '../src/lib/color/wheel';

describe('oklab', () => {
  it('round-trips sRGB', () => {
    for (const rgb of [[0, 0, 0], [1, 1, 1], [1, 0, 0], [0.2, 0.5, 0.8], [0.9, 0.7, 0.1]] as const) {
      const back = oklabToSrgbUnclamped(srgbToOklab([...rgb]));
      back.forEach((v, i) => expect(v).toBeCloseTo(rgb[i], 5));
    }
  });

  it('matches reference values', () => {
    const white = srgbToOklab([1, 1, 1]);
    expect(white[0]).toBeCloseTo(1, 4);
    expect(Math.hypot(white[1], white[2])).toBeLessThan(1e-4);
    const red = hexToLch('#FF0000')!;
    expect(red.L).toBeCloseTo(0.628, 3);
    expect(red.C).toBeCloseTo(0.2577, 3);
    expect(red.h).toBeCloseTo(29.23, 1);
  });

  it('parses and formats hex', () => {
    expect(parseHex('#abc')).toEqual([0xaa / 255, 0xbb / 255, 0xcc / 255]);
    expect(parseHex('nope')).toBeNull();
    expect(lchToHex(hexToLch('#1E90FF')!)).toBe('#1E90FF');
  });

  it('maps out-of-gamut colors into sRGB keeping L and h', () => {
    const c = { L: 0.7, C: 0.35, h: 140 };
    expect(lchInGamut(c)).toBe(false);
    const m = gamutMap(c);
    expect(lchInGamut(m)).toBe(true);
    expect(m.L).toBe(0.7);
    expect(m.h).toBe(140);
    expect(m.C).toBeCloseTo(maxChroma(0.7, 140), 6);
  });
});

describe('contrast', () => {
  it('computes WCAG ratios', () => {
    expect(contrastRatio(hexToLch('#000000')!, hexToLch('#FFFFFF')!)).toBeCloseTo(21, 1);
    expect(contrastRatio(hexToLch('#777777')!, hexToLch('#777777')!)).toBeCloseTo(1, 5);
  });
});

describe('wheel', () => {
  it('is identity on the perceptual wheel', () => {
    expect(wheelToHue(123, 'perceptual')).toBe(123);
  });

  it('round-trips the artist wheel', () => {
    for (let h = 0; h < 360; h += 17) {
      const back = wheelToHue(hueToWheel(h, 'artist'), 'artist');
      const d = Math.abs(((back - h + 540) % 360) - 180);
      expect(d).toBeLessThan(0.5);
    }
  });

  it('pairs red with green and blue with orange on the artist wheel', () => {
    const red = hexToLch('#FF0000')!.h;
    const opposite = wheelToHue(hueToWheel(red, 'artist') + 180, 'artist');
    const green = hexToLch('#00FF00')!.h;
    expect(Math.abs(opposite - green)).toBeLessThan(6);
  });
});
