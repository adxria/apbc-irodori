import { readFileSync } from 'node:fs';
import { decode } from 'fast-png';
import { describe, expect, it } from 'vitest';
import { applyStack, mixerPixel } from '../src/lib/grade/pipeline';
import { MIXER_LIMIT, snapMixer, type Rgb8, type Stack } from '../src/lib/grade/stack';
import { fitMatch } from '../src/lib/grade/fit';
import { analyze } from '../src/lib/analysis/analyze';
import { hexToLch } from '../src/lib/color/oklab';

// Frames rendered by After Effects 2026 (8 bpc, no color management) from
// tests/fixtures/ae-2026/pattern.png, a 16-level RGB lattice, a grey ramp and
// random colors.
const dir = new URL('./fixtures/ae-2026/', import.meta.url);

function rgba(name: string): Uint8ClampedArray {
  const png = decode(readFileSync(new URL(name, dir)));
  const ch = png.channels;
  const out = new Uint8ClampedArray(png.width * png.height * 4);
  for (let i = 0, j = 0; i < out.length; i += 4, j += ch) {
    out[i] = png.data[j];
    out[i + 1] = png.data[j + 1];
    out[i + 2] = png.data[j + 2];
    out[i + 3] = 255;
  }
  return out;
}

function mismatches(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let count = 0;
  let max = 0;
  for (let i = 0; i < a.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(a[i + c] - b[i + c]);
      if (d) count++;
      max = Math.max(max, d);
    }
  }
  return { count, max };
}

const n = 0.000196078431;
const MIXER_A = [80, 30, -10, 5 + n, -20, 110, 15, -3 + n, 10, -25, 95, 8 + n];
const MIXER_B = [83.7, 21.4, -6.2, 3.1 + n, -12.9, 104.6, 9.8, -1.7 + n, 7.3, -18.5, 112.2, 2.4 + n];
const off = { enabled: false, highlights: [0, 0, 0] as Rgb8, midtones: [0, 0, 0] as Rgb8, shadows: [0, 0, 0] as Rgb8, blend: 0, opacity: 100 };

function stack(partial: { mixer?: number[]; matchOpacity?: number; tone?: Partial<Stack['tone']> }): Stack {
  return {
    match: {
      enabled: !!partial.mixer,
      mixer: (partial.mixer ?? [100, 0, 0, 0, 0, 100, 0, 0, 0, 0, 100, 0]) as Stack['match']['mixer'],
      opacity: partial.matchOpacity ?? 100,
    },
    tone: { ...off, ...partial.tone, enabled: !!partial.tone },
  };
}

const pattern = rgba('pattern.png');

describe('matches After Effects 2026 in 8 bpc', () => {
  it('passes the source through unchanged', () => {
    expect(mismatches(applyStack(pattern, stack({})), rgba('identity.png')).count).toBe(0);
  });

  it('Channel Mixer', () => {
    expect(mismatches(applyStack(pattern, stack({ mixer: MIXER_A })), rgba('mixer-a.png')).count).toBe(0);
    expect(mismatches(applyStack(pattern, stack({ mixer: MIXER_B })), rgba('mixer-b.png')).count).toBe(0);
  });

  it('Tritone', () => {
    const tone = { highlights: [240, 220, 180] as Rgb8, midtones: [120, 60, 140] as Rgb8, shadows: [20, 30, 60] as Rgb8 };
    expect(mismatches(applyStack(pattern, stack({ tone: { ...tone, blend: 0 } })), rgba('tritone.png')).count).toBe(0);
    expect(mismatches(applyStack(pattern, stack({ tone: { ...tone, blend: 30 } })), rgba('tritone-blend.png')).count).toBe(0);
  });

  it('the full Match and Tone stack with layer opacity', () => {
    const a = applyStack(pattern, stack({
      mixer: MIXER_B,
      matchOpacity: 63,
      tone: { highlights: [236, 214, 170], midtones: [47, 111, 115], shadows: [24, 34, 48], blend: 25 },
    }));
    const ra = mismatches(a, rgba('stack-a.png'));
    // One channel value of 49,152 sits 0.00003 from a rounding boundary,
    // inside After Effects' float32 error.
    expect(ra.count).toBeLessThanOrEqual(1);
    expect(ra.max).toBeLessThanOrEqual(1);

    const b = applyStack(pattern, stack({
      mixer: MIXER_B,
      matchOpacity: 81.3,
      tone: { highlights: [250, 200, 120], midtones: [140, 60, 90], shadows: [10, 40, 70], blend: 62.5, opacity: 44 },
    }));
    expect(mismatches(b, rgba('stack-b.png')).count).toBe(0);
  });
});

describe('Channel Mixer values', () => {
  it('stay in range and never produce a rounding tie', () => {
    const m = snapMixer([312.47, -0.04, 13.333, 7.77, -250, 99.95, 0, -3.21, 1, 2, 3, 4]);
    for (const v of m) expect(Math.abs(v)).toBeLessThanOrEqual(MIXER_LIMIT + 0.001);
    for (let r = 0; r < 256; r += 5) {
      for (let g = 0; g < 256; g += 7) {
        for (let b = 0; b < 256; b += 11) {
          const exact = (m[0] * r + m[1] * g + m[2] * b) / 100 + m[3] * 2.55;
          expect(Math.abs((exact % 1 + 1) % 1 - 0.5)).toBeGreaterThan(0.0004);
        }
      }
    }
    expect(mixerPixel(m, 0, 0, 0)).toHaveLength(3);
  });
});

describe('fitMatch', () => {
  function frame() {
    const w = 120, h = 80;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const c = Math.hypot(x - 60, y - 45) < 9 ? [224, 48, 32] : y > 55 ? [60, 110, 58] : [58, 95, 143];
        data.set([...c, 255], i);
      }
    }
    return { data, width: w, height: h };
  }

  it('keeps the matrix near identity when the palette is the image', () => {
    const { regions } = analyze(frame());
    const palette = {
      primary: regions.find((r) => r.role === 'primary')!.lch,
      secondary: regions.find((r) => r.role === 'secondary')!.lch,
      accent: regions.find((r) => r.role === 'accent')!.lch,
    };
    const { mixer } = fitMatch(regions, palette, { keepValues: 0, protectNeutrals: 0.5 });
    [0, 5, 10].forEach((i) => expect(Math.abs(mixer[i] - 100)).toBeLessThan(6));
  });

  it('moves the subject toward the accent and stays within limits', () => {
    const { regions } = analyze(frame());
    const palette = { primary: hexToLch('#2F6F73')!, secondary: hexToLch('#21484B')!, accent: hexToLch('#F0A040')! };
    const { mixer } = fitMatch(regions, palette, { keepValues: 0, protectNeutrals: 0.5 });
    for (const v of mixer) expect(Math.abs(v)).toBeLessThanOrEqual(MIXER_LIMIT);
    const [r, g, b] = mixerPixel(mixer, 224, 48, 32);
    // Red subject turns orange: more green than before, red stays high.
    expect(g).toBeGreaterThan(48 + 40);
    expect(r).toBeGreaterThan(150);
    void b;
  });
});
