import { lchToSrgb, srgbToLinear, type Lch } from './oklab';

/** WCAG 2.x relative luminance of a color. */
export function relativeLuminance(c: Lch): number {
  const [r, g, b] = lchToSrgb(c).map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, from 1 (none) to 21 (black on white). */
export function contrastRatio(a: Lch, b: Lch): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text color (near-black or near-white) that reads best on a background. */
export function readableOn(bg: Lch): 'dark' | 'light' {
  return relativeLuminance(bg) > 0.22 ? 'dark' : 'light';
}
