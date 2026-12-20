/**
 * Turns the palette and the grade controls into the After Effects stack.
 */

import type { Region } from '../analysis/analyze';
import { lchToSrgb } from '../color/oklab';
import { ROLES, type Palette, type Role } from '../palette/types';
import { fitMatch, type Anchor } from './fit';
import { IDENTITY_MIXER, snapPercent, type Rgb8, type Stack } from './stack';

export type ToneSlots = [Role, Role, Role]; // shadows, midtones, highlights

export interface GradeSettings {
  /** Match layer strength, 0 to 1 (layer opacity). */
  match: number;
  keepValues: number;
  protectNeutrals: number;
  /** Tone strength, 0 to 1 (1 − Blend With Original). */
  tone: number;
  /** Tone layer opacity, 0 to 1. */
  toneOpacity: number;
  /** Which palette role goes to shadows, midtones and highlights; null sorts by lightness. */
  toneSlots: ToneSlots | null;
}

export const DEFAULT_GRADE: GradeSettings = {
  match: 1,
  keepValues: 0.6,
  protectNeutrals: 0.5,
  tone: 0,
  toneOpacity: 1,
  toneSlots: null,
};

export function rgb8(c: { L: number; C: number; h: number }): Rgb8 {
  const [r, g, b] = lchToSrgb(c);
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

const luma = ([r, g, b]: Rgb8) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Palette roles ordered from darkest to lightest. */
export function autoToneSlots(palette: Palette): ToneSlots {
  return [...ROLES].sort((a, b) => luma(rgb8(palette[a])) - luma(rgb8(palette[b]))) as ToneSlots;
}

export interface BuiltGrade {
  stack: Stack;
  anchors: Anchor[];
  slots: ToneSlots;
}

export function buildGrade(regions: Region[], palette: Palette, s: GradeSettings): BuiltGrade {
  const fit = regions.length
    ? fitMatch(regions, palette, { keepValues: s.keepValues, protectNeutrals: s.protectNeutrals })
    : { mixer: IDENTITY_MIXER, anchors: [] };
  const slots = s.toneSlots ?? autoToneSlots(palette);
  const stack: Stack = {
    match: {
      enabled: regions.length > 0 && s.match > 0,
      mixer: fit.mixer,
      opacity: snapPercent(s.match * 100),
    },
    tone: {
      enabled: s.tone > 0 && s.toneOpacity > 0,
      shadows: rgb8(palette[slots[0]]),
      midtones: rgb8(palette[slots[1]]),
      highlights: rgb8(palette[slots[2]]),
      blend: snapPercent((1 - s.tone) * 100),
      opacity: snapPercent(s.toneOpacity * 100),
    },
  };
  return { stack, anchors: fit.anchors, slots };
}
