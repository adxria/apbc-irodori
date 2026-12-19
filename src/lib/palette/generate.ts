/**
 * Builds a primary / secondary / accent palette from a base color.
 *
 * Hue comes from the harmony scheme. Lightness and chroma come from the
 * role each color plays in the frame, following Itten's contrasts:
 *
 * - Light-dark: the secondary sits a clear step of value away from the
 *   primary, so the two still separate in a grayscale read of the frame.
 * - Saturation: the accent is the most saturated color in the palette, and
 *   raising emphasis mutes the primary and secondary so it stands out more.
 * - Extension: the accent covers the smallest area (about 10%), which is
 *   what lets it carry the strongest contrast without overwhelming the frame.
 *
 * The accent's lightness is picked from two candidates, one lighter and one
 * darker than the primary, by whichever lands further from it perceptually.
 */

import { deltaE, gamutMap, maxChroma, normalizeHue, type Lch } from '../color/oklab';
import { rotateHue } from '../color/wheel';
import { getScheme } from './schemes';
import type { GenerateOptions, Palette } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function withRelativeChroma(L: number, h: number, share: number): Lch {
  return gamutMap({ L, C: maxChroma(L, h) * clamp(share, 0, 0.98), h: normalizeHue(h) });
}

export function generatePalette(opts: GenerateOptions): Palette {
  const scheme = getScheme(opts.scheme);
  const v = clamp(opts.vividness, 0, 1);
  const e = clamp(opts.emphasis, 0, 1);
  const mono = scheme.id === 'monochromatic';

  const hp = normalizeHue(opts.base.h);
  const hs = rotateHue(hp, scheme.secondary + opts.jitter[0], opts.wheel);
  const ha = rotateHue(hp, scheme.accent + opts.jitter[1], opts.wheel);

  // Mute the field as emphasis rises (saturation contrast).
  const fieldMute = 1 - 0.4 * e;

  const Lp = clamp(opts.base.L, 0.24, 0.86);
  const primary = withRelativeChroma(Lp, hp, lerp(0.1, 0.72, v) * fieldMute);

  const step = mono ? 0.24 : lerp(0.18, 0.12, e);
  const Ls = clamp(Lp > 0.56 ? Lp - step : Lp + step, 0.16, 0.92);
  const secondary = withRelativeChroma(Ls, hs, lerp(0.07, 0.55, v) * fieldMute * (mono ? 0.7 : 1));

  const lift = lerp(0.16, 0.42, e);
  const accentShare = clamp(lerp(0.55, 0.92, e) + 0.1 * v, 0, 0.98);
  const candidates = [Lp + lift, Lp - lift]
    .map((L) => clamp(L, 0.34, 0.9))
    .map((L) => withRelativeChroma(L, ha, accentShare));
  const accent = candidates.reduce((best, c) => {
    const score = deltaE(c, primary) + 0.5 * deltaE(c, secondary);
    const bestScore = deltaE(best, primary) + 0.5 * deltaE(best, secondary);
    return score > bestScore ? c : best;
  });

  return { primary, secondary, accent };
}
