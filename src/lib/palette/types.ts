import type { Lch } from '../color/oklab';
import type { WheelId } from '../color/wheel';

export const ROLES = ['primary', 'secondary', 'accent'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  primary: 'Primary',
  secondary: 'Secondary',
  accent: 'Accent',
};

/** Screen share each role should take, after the 60-30-10 rule. */
export const ROLE_SHARE: Record<Role, number> = {
  primary: 0.6,
  secondary: 0.3,
  accent: 0.1,
};

export type Palette = Record<Role, Lch>;
export type Locks = Record<Role, boolean>;

export type SchemeId =
  | 'source'
  | 'monochromatic'
  | 'analogous'
  | 'complementary'
  | 'split-complementary'
  | 'triadic'
  | 'accented-analogous';

export interface GenerateOptions {
  scheme: SchemeId;
  wheel: WheelId;
  /** Base color the scheme is built around. Its hue anchors the primary. */
  base: Lch;
  /** 0 is muted, 1 is as saturated as sRGB allows. */
  vividness: number;
  /** How hard the accent separates from the rest of the frame, 0 to 1. */
  emphasis: number;
  /** Per-generation offsets in degrees for secondary and accent hues. */
  jitter: [number, number];
}
