/**
 * Bit-exact model of the After Effects effect stack in an 8 bpc project.
 *
 * Every formula here was fitted to frames rendered by After Effects 2026 and
 * is checked against those frames in tests/grade.test.ts.
 *
 * - Channel Mixer: out = Σ (k/100)·c + (const/100)·255, rounded half up.
 * - Layer opacity: alpha = round(opacity · 2.55); out = below + round((above − below) · alpha / 255).
 * - Tritone: luma = 0.299 R + 0.587 G + 0.114 B (not rounded); shadows to
 *   midtones below 127.5, midtones to highlights above; Blend With Original
 *   mixes with the input before rounding.
 */

import type { MixerValues, Stack } from './stack';

// After Effects computes in float32; a value within ~1e-5 of .5 can land
// either way. A tiny upward bias matches its choice on the measured frames.
const BIAS = 1e-5;
const round = (v: number) => Math.floor(v + 0.5 + BIAS);
const clamp8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

export function mixerPixel(m: MixerValues, r: number, g: number, b: number): [number, number, number] {
  return [
    clamp8(round((m[0] * r + m[1] * g + m[2] * b) / 100 + m[3] * 2.55)),
    clamp8(round((m[4] * r + m[5] * g + m[6] * b) / 100 + m[7] * 2.55)),
    clamp8(round((m[8] * r + m[9] * g + m[10] * b) / 100 + m[11] * 2.55)),
  ];
}

export function opacityAlpha(percent: number): number {
  return Math.floor(percent * 2.55 + 0.5);
}

export function compositeChannel(below: number, above: number, alpha: number): number {
  return below + round(((above - below) * alpha) / 255);
}

export function tritoneChannel(
  luma: number,
  input: number,
  shadow: number,
  mid: number,
  high: number,
  blend: number,
): number {
  const t = luma < 127.5 ? shadow + ((mid - shadow) * luma) / 127.5 : mid + ((high - mid) * (luma - 127.5)) / 127.5;
  return clamp8(round(t * (1 - blend) + input * blend));
}

/**
 * Applies the stack to RGBA pixels in place-compatible fashion and returns a
 * new buffer. Alpha is passed through.
 */
export function applyStack(src: Uint8ClampedArray, stack: Stack, out = new Uint8ClampedArray(src.length)): Uint8ClampedArray {
  const { match, tone } = stack;
  const mAlpha = opacityAlpha(match.opacity);
  const tAlpha = opacityAlpha(tone.opacity);
  const blend = tone.blend / 100;
  const [sh, sm, ss] = [tone.highlights, tone.midtones, tone.shadows];
  const useMatch = match.enabled && mAlpha > 0;
  const useTone = tone.enabled && tAlpha > 0;

  for (let i = 0; i < src.length; i += 4) {
    let r = src[i], g = src[i + 1], b = src[i + 2];
    if (useMatch) {
      const [mr, mg, mb] = mixerPixel(match.mixer, r, g, b);
      r = compositeChannel(r, mr, mAlpha);
      g = compositeChannel(g, mg, mAlpha);
      b = compositeChannel(b, mb, mAlpha);
    }
    if (useTone) {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const tr = tritoneChannel(luma, r, ss[0], sm[0], sh[0], blend);
      const tg = tritoneChannel(luma, g, ss[1], sm[1], sh[1], blend);
      const tb = tritoneChannel(luma, b, ss[2], sm[2], sh[2], blend);
      r = compositeChannel(r, tr, tAlpha);
      g = compositeChannel(g, tg, tAlpha);
      b = compositeChannel(b, tb, tAlpha);
    }
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = src[i + 3];
  }
  return out;
}

/** Applies the stack to one 8-bit color. */
export function applyStackRgb(stack: Stack, rgb: [number, number, number]): [number, number, number] {
  const px = applyStack(new Uint8ClampedArray([rgb[0], rgb[1], rgb[2], 255]), stack);
  return [px[0], px[1], px[2]];
}
