import type { SchemeId } from './types';

export interface Scheme {
  id: SchemeId;
  name: string;
  summary: string;
  /** Hue offsets on the active wheel, in degrees from the primary. */
  secondary: number;
  accent: number;
}

export const SCHEMES: Scheme[] = [
  {
    id: 'source',
    name: 'From image',
    summary: 'The dominant, supporting and most salient colors found in the image.',
    secondary: 0,
    accent: 0,
  },
  {
    id: 'complementary',
    name: 'Complementary',
    summary: 'Accent sits opposite the primary. The strongest hue contrast, as in teal and orange.',
    secondary: 15,
    accent: 180,
  },
  {
    id: 'split-complementary',
    name: 'Split complementary',
    summary: 'The two neighbours of the complement. Strong contrast with less tension.',
    secondary: 150,
    accent: 210,
  },
  {
    id: 'analogous',
    name: 'Analogous',
    summary: 'Neighbouring hues. Calm and cohesive; the accent separates by value and chroma.',
    secondary: -30,
    accent: 30,
  },
  {
    id: 'accented-analogous',
    name: 'Accented analogous',
    summary: 'An analogous pair with a complementary accent for the subject.',
    secondary: 30,
    accent: 180,
  },
  {
    id: 'triadic',
    name: 'Triadic',
    summary: 'Three hues spaced evenly. Lively and balanced, best with a muted field.',
    secondary: 120,
    accent: 240,
  },
  {
    id: 'monochromatic',
    name: 'Monochromatic',
    summary: 'One hue in several values. Contrast comes only from lightness and chroma.',
    secondary: 0,
    accent: 0,
  },
];

export function getScheme(id: SchemeId): Scheme {
  return SCHEMES.find((s) => s.id === id) ?? SCHEMES[0];
}
