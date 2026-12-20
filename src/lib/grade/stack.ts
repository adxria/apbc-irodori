/**
 * The effect stack Irodori builds in After Effects, and the exact rules for
 * writing its values.
 *
 * Only native effects whose arithmetic has been measured against After
 * Effects and reproduced exactly are used:
 *
 *   1. Adjustment layer "Irodori Match": Channel Mixer, layer opacity.
 *   2. Adjustment layer "Irodori Tone": Tritone with Blend With Original,
 *      layer opacity.
 *
 * In an 8 bpc project the preview and After Effects agree on every pixel.
 * See docs/after-effects.md for the measurements.
 */

export type Rgb8 = [number, number, number];

/**
 * Channel Mixer values in percent, in the effect's own order:
 * Red-Red, Red-Green, Red-Blue, Red-Const, Green-Red, ... Blue-Const.
 */
export type MixerValues = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

export interface Stack {
  match: {
    enabled: boolean;
    mixer: MixerValues;
    /** Layer opacity in percent. */
    opacity: number;
  };
  tone: {
    enabled: boolean;
    highlights: Rgb8;
    midtones: Rgb8;
    shadows: Rgb8;
    /** Tritone "Blend With Original" in percent. */
    blend: number;
    /** Layer opacity in percent. */
    opacity: number;
  };
}

/** Channel Mixer accepts values from -200 to 200 percent. */
export const MIXER_LIMIT = 200;

/**
 * Coefficients are written on a 0.1% grid, which puts every Channel Mixer
 * result on a 1/1000 grid of 8-bit levels. The constants are then offset by
 * half a grid step (0.0005 levels), so no result ever lands exactly on .5,
 * where After Effects' own floating-point error decides the rounding.
 */
export const MIXER_STEP = 0.1;
export const MIXER_NUDGE = 0.0005 / 2.55;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function snapMixer(values: number[]): MixerValues {
  return values.map((v, i) => {
    const snapped = Math.round(clamp(v, -MIXER_LIMIT, MIXER_LIMIT) / MIXER_STEP) * MIXER_STEP;
    const tidy = Number(snapped.toFixed(1));
    return i % 4 === 3 ? tidy + MIXER_NUDGE : tidy;
  }) as MixerValues;
}

/** Opacity and blend amounts are written with 0.1% precision. */
export function snapPercent(v: number): number {
  return Number(clamp(v, 0, 100).toFixed(1));
}

export const IDENTITY_MIXER: MixerValues = snapMixer([100, 0, 0, 0, 0, 100, 0, 0, 0, 0, 100, 0]);
