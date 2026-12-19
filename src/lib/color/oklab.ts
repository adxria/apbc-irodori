/**
 * Color space conversions between sRGB, linear sRGB, OKLab and OKLCH.
 *
 * OKLab (Björn Ottosson, 2020) is a perceptual color space: equal distances
 * correspond to roughly equal perceived differences, and hue stays stable
 * when lightness or chroma changes. All palette math in Irodori happens here.
 */

export type Vec3 = [number, number, number];

/** OKLCH color. L in [0, 1], C >= 0 (sRGB tops out near 0.37), h in degrees. */
export interface Lch {
  L: number;
  C: number;
  h: number;
}

const DEG = Math.PI / 180;

export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function linearToOklab([r, g, b]: Vec3): Vec3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToLinear([L, a, b]: Vec3): Vec3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function srgbToOklab([r, g, b]: Vec3): Vec3 {
  return linearToOklab([srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)]);
}

export function oklabToSrgbUnclamped(lab: Vec3): Vec3 {
  const [r, g, b] = oklabToLinear(lab);
  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)];
}

export function labToLch([L, a, b]: Vec3): Lch {
  const C = Math.hypot(a, b);
  let h = Math.atan2(b, a) / DEG;
  if (h < 0) h += 360;
  return { L, C, h };
}

export function lchToLab({ L, C, h }: Lch): Vec3 {
  return [L, C * Math.cos(h * DEG), C * Math.sin(h * DEG)];
}

export function normalizeHue(h: number): number {
  const r = h % 360;
  return r < 0 ? r + 360 : r;
}

/** Signed shortest angular difference b - a, in degrees within (-180, 180]. */
export function hueDelta(a: number, b: number): number {
  let d = normalizeHue(b - a);
  if (d > 180) d -= 360;
  return d;
}

const GAMUT_EPS = 1e-5;

export function linearInGamut([r, g, b]: Vec3): boolean {
  return (
    r >= -GAMUT_EPS && r <= 1 + GAMUT_EPS &&
    g >= -GAMUT_EPS && g <= 1 + GAMUT_EPS &&
    b >= -GAMUT_EPS && b <= 1 + GAMUT_EPS
  );
}

export function lchInGamut(c: Lch): boolean {
  return linearInGamut(oklabToLinear(lchToLab(c)));
}

/** Largest chroma that keeps (L, h) inside sRGB. */
export function maxChroma(L: number, h: number): number {
  if (L <= 0 || L >= 1) return 0;
  let lo = 0;
  let hi = 0.4;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (lchInGamut({ L, C: mid, h })) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Bring a color into sRGB by reducing chroma while holding lightness and hue. */
export function gamutMap(c: Lch): Lch {
  const L = Math.min(1, Math.max(0, c.L));
  if (lchInGamut({ ...c, L })) return { ...c, L };
  return { L, C: Math.min(c.C, maxChroma(L, c.h)), h: c.h };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function lchToSrgb(c: Lch): Vec3 {
  const [r, g, b] = oklabToSrgbUnclamped(lchToLab(gamutMap(c)));
  return [clamp01(r), clamp01(g), clamp01(b)];
}

export function srgbToLch(rgb: Vec3): Lch {
  return labToLch(srgbToOklab(rgb));
}

export function toHex(rgb: Vec3): string {
  return (
    '#' +
    rgb
      .map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function parseHex(input: string): Vec3 | null {
  let s = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, (ch) => ch + ch);
  if (!/^[0-9a-f]{6}$/i.test(s)) return null;
  const n = parseInt(s, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function lchToHex(c: Lch): string {
  return toHex(lchToSrgb(c));
}

export function hexToLch(hex: string): Lch | null {
  const rgb = parseHex(hex);
  return rgb ? srgbToLch(rgb) : null;
}

export function lchToCss(c: Lch): string {
  const [r, g, b] = lchToSrgb(c);
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;
}

/** Perceptual distance (ΔE in OKLab). Around 0.02 is a just-noticeable difference. */
export function deltaE(a: Lch, b: Lch): number {
  const [L1, a1, b1] = lchToLab(a);
  const [L2, a2, b2] = lchToLab(b);
  return Math.hypot(L1 - L2, a1 - a2, b1 - b2);
}

export function rgbToHsvHue([r, g, b]: Vec3): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return normalizeHue(h * 60);
}

export function hsvToRgb(h: number, s: number, v: number): Vec3 {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}
