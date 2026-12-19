/**
 * Hue wheels.
 *
 * Harmony rules are angles on a color wheel, so the result depends on which
 * wheel is used:
 *
 * - Perceptual: the OKLCH hue circle. Opposite hues are perceptual opposites
 *   (blue sits across from yellow-orange), and equal steps look like equal
 *   changes in hue.
 * - Artist: the traditional red-yellow-blue wheel used by painters (Itten).
 *   Red is opposite green, yellow opposite violet, blue opposite orange. It
 *   gives the warm/cool pairings most people know from art and film.
 *
 * Every wheel maps an angle in its own space to an OKLCH hue and back.
 */

import { hsvToRgb, normalizeHue, srgbToLch } from './oklab';

export type WheelId = 'perceptual' | 'artist';

// Piecewise-linear correspondence between RYB angles and RGB (HSV) hue angles.
const RYB = [0, 60, 120, 180, 240, 300, 360];
const RGB = [0, 35, 60, 120, 225, 280, 360];

function piecewise(x: number, from: number[], to: number[]): number {
  const v = normalizeHue(x);
  for (let i = 1; i < from.length; i++) {
    if (v <= from[i]) {
      const t = (v - from[i - 1]) / (from[i] - from[i - 1]);
      return to[i - 1] + t * (to[i] - to[i - 1]);
    }
  }
  return to[to.length - 1];
}

const rybToHsv = (a: number) => piecewise(a, RYB, RGB);
const hsvToRyb = (a: number) => piecewise(a, RGB, RYB);

// Table of OKLCH hues of fully saturated HSV hues, used to translate between
// the two circles. It is monotonic, so it can be inverted by interpolation.
const TABLE_SIZE = 720;
const hsvToOk: number[] = [];
{
  let prev = -Infinity;
  let turns = 0;
  for (let i = 0; i <= TABLE_SIZE; i++) {
    let h = srgbToLch(hsvToRgb((i / TABLE_SIZE) * 360, 1, 1)).h;
    while (h + turns * 360 < prev - 180) turns++;
    h += turns * 360;
    hsvToOk.push(h);
    prev = h;
  }
}
const okStart = hsvToOk[0];

function hsvHueToOk(h: number): number {
  const x = (normalizeHue(h) / 360) * TABLE_SIZE;
  const i = Math.min(TABLE_SIZE - 1, Math.floor(x));
  const t = x - i;
  return normalizeHue(hsvToOk[i] + t * (hsvToOk[i + 1] - hsvToOk[i]));
}

function okHueToHsv(h: number): number {
  let v = normalizeHue(h);
  if (v < okStart) v += 360;
  let lo = 0;
  let hi = TABLE_SIZE;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (hsvToOk[mid] <= v) lo = mid;
    else hi = mid;
  }
  const span = hsvToOk[hi] - hsvToOk[lo];
  const t = span > 0 ? (v - hsvToOk[lo]) / span : 0;
  return normalizeHue(((lo + t) / TABLE_SIZE) * 360);
}

/** Converts a wheel angle to an OKLCH hue. */
export function wheelToHue(angle: number, wheel: WheelId): number {
  if (wheel === 'perceptual') return normalizeHue(angle);
  return hsvHueToOk(rybToHsv(angle));
}

/** Converts an OKLCH hue to a wheel angle. */
export function hueToWheel(hue: number, wheel: WheelId): number {
  if (wheel === 'perceptual') return normalizeHue(hue);
  return normalizeHue(hsvToRyb(okHueToHsv(hue)));
}

/** Rotates an OKLCH hue by a number of degrees measured on the given wheel. */
export function rotateHue(hue: number, degrees: number, wheel: WheelId): number {
  return wheelToHue(hueToWheel(hue, wheel) + degrees, wheel);
}
