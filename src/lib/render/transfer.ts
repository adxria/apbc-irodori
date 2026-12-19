/**
 * Color transfer from an analyzed image to a target palette.
 *
 * Regions mode: every pixel is softly assigned to the image's color regions
 * (Gaussian weights on OKLab distance). Each region carries the transform of
 * its role: chromatic pixels are rotated in hue and scaled in chroma from the
 * role's source color to its target color, so texture and gradients inside a
 * region survive. Near-neutral pixels (whites, greys, blacks) are only tinted,
 * which keeps highlights and shadows clean. Lightness is kept by default, so
 * the frame's value structure, and with it its readability, is unchanged.
 *
 * Gradient mode: pixel lightness indexes a ramp built from the palette,
 * which works for any image, including black and white.
 *
 * The transform depends on color alone, so it can be baked into a 3D LUT.
 * `transferPixel` mirrors the fragment shader exactly and is used for LUT
 * export and tests.
 */

import { hueDelta, lchToLab, linearInGamut, oklabToLinear, type Lch, type Vec3 } from '../color/oklab';
import { roleColors, type Region } from '../analysis/analyze';
import type { Palette, Role } from '../palette/types';

export const MAX_REGIONS = 8;

export type MapMode = 'regions' | 'gradient';

export interface TransferSettings {
  mode: MapMode;
  /** Mix between the original (0) and fully recolored (1) image. */
  strength: number;
  /** Width of the soft assignment between regions, in OKLab units. */
  softness: number;
  /** How far region lightness moves toward the palette, 0 keeps values. */
  lightness: number;
  /** How strongly greys, whites and blacks pick up the palette tint. */
  neutrals: number;
  /** 0 keeps the hue variation inside a region, 1 collapses it to one hue. */
  unity: number;
}

export const DEFAULT_TRANSFER: TransferSettings = {
  mode: 'regions',
  strength: 1,
  softness: 0.07,
  lightness: 0.2,
  neutrals: 0.35,
  unity: 0.3,
};

export interface TransferUniforms {
  count: number;
  mode: number;
  sigma: number;
  strength: number;
  /** Region centers in OKLab, 3 per region. */
  center: Float32Array;
  /** cos θ, sin θ, chroma scale, hue lock. 4 per region. */
  p0: Float32Array;
  /** Target hue direction (a, b), neutral tint amount, lightness shift. */
  p1: Float32Array;
  /** Target role color in OKLab, 3 per region (role map view). */
  role: Float32Array;
  /** Gradient ramp stops in OKLab, darkest first. */
  stops: Float32Array;
}

export function buildUniforms(regions: Region[], palette: Palette, s: TransferSettings): TransferUniforms {
  const list = regions.slice(0, MAX_REGIONS);
  const src = roleColors(list);
  const u: TransferUniforms = {
    count: list.length,
    mode: s.mode === 'gradient' ? 1 : 0,
    sigma: s.softness,
    strength: s.strength,
    center: new Float32Array(MAX_REGIONS * 3),
    p0: new Float32Array(MAX_REGIONS * 4),
    p1: new Float32Array(MAX_REGIONS * 4),
    role: new Float32Array(MAX_REGIONS * 3),
    stops: new Float32Array(9),
  };

  list.forEach((r, k) => {
    const target = palette[r.role];
    const from: Lch = src[r.role] ?? r.lch;
    const sourceNeutral = from.C < 0.03;
    const theta = (hueDelta(from.h, target.h) * Math.PI) / 180;
    const scale = Math.min(3, target.C / Math.max(from.C, sourceNeutral ? 0.04 : 0.015));
    const hr = (target.h * Math.PI) / 180;
    const tint = Math.min(target.C, 0.06) * s.neutrals;
    const dL = (target.L - from.L) * s.lightness * (r.neutral ? 0.3 : 1);

    u.center.set(r.lab, k * 3);
    u.p0.set([Math.cos(theta), Math.sin(theta), scale, sourceNeutral ? 1 : s.unity], k * 4);
    u.p1.set([Math.cos(hr), Math.sin(hr), tint, dL], k * 4);
    u.role.set(lchToLab(target), k * 3);
  });

  const sorted = (['primary', 'secondary', 'accent'] as Role[])
    .map((role) => lchToLab(palette[role]))
    .sort((a, b) => a[0] - b[0]);
  sorted.forEach((lab, i) => u.stops.set(lab, i * 3));
  return u;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Pixel transform in OKLab. Mirrors `transfer()` in the fragment shader. */
export function transferLab(lab: Vec3, u: TransferUniforms, roleView = false): Vec3 {
  const [L, a, b] = lab;
  const C = Math.hypot(a, b);

  if (u.mode === 1 && !roleView) {
    const st = u.stops;
    const pos = [0, st[0], st[3], st[6], 1];
    const ca = [st[1] * 0.35, st[1], st[4], st[7], st[7] * 0.35];
    const cb = [st[2] * 0.35, st[2], st[5], st[8], st[8] * 0.35];
    let ra = ca[4], rb = cb[4];
    for (let i = 0; i < 4; i++) {
      if (L <= pos[i + 1]) {
        const t = Math.min(1, Math.max(0, (L - pos[i]) / Math.max(1e-4, pos[i + 1] - pos[i])));
        ra = ca[i] + (ca[i + 1] - ca[i]) * t;
        rb = cb[i] + (cb[i + 1] - cb[i]) * t;
        break;
      }
    }
    const k = u.strength;
    return [L, a + (ra - a) * k, b + (rb - b) * k];
  }

  if (u.count === 0) return lab;

  const d2s = new Array<number>(u.count);
  let dmin = Infinity;
  for (let k = 0; k < u.count; k++) {
    const dl = (L - u.center[k * 3]) * 0.6;
    const da = a - u.center[k * 3 + 1];
    const db = b - u.center[k * 3 + 2];
    d2s[k] = dl * dl + da * da + db * db;
    dmin = Math.min(dmin, d2s[k]);
  }

  const inv = 1 / (2 * u.sigma * u.sigma);
  const chromatic = smoothstep(0.012, 0.05, C);
  let wsum = 0, na = 0, nb = 0, dL = 0, rl = 0, ra = 0, rb = 0;
  for (let k = 0; k < u.count; k++) {
    const w = Math.exp(-(d2s[k] - dmin) * inv);
    const [c, s, scale, lock] = [u.p0[k * 4], u.p0[k * 4 + 1], u.p0[k * 4 + 2], u.p0[k * 4 + 3]];
    const [ta, tb, tint, shift] = [u.p1[k * 4], u.p1[k * 4 + 1], u.p1[k * 4 + 2], u.p1[k * 4 + 3]];
    const rotA = (c * a - s * b) * scale;
    const rotB = (s * a + c * b) * scale;
    const chA = rotA + (ta * C * scale - rotA) * lock;
    const chB = rotB + (tb * C * scale - rotB) * lock;
    const neA = a + ta * tint;
    const neB = b + tb * tint;
    na += w * (neA + (chA - neA) * chromatic);
    nb += w * (neB + (chB - neB) * chromatic);
    dL += w * shift;
    rl += w * u.role[k * 3];
    ra += w * u.role[k * 3 + 1];
    rb += w * u.role[k * 3 + 2];
    wsum += w;
  }
  na /= wsum; nb /= wsum; dL /= wsum;

  if (roleView) {
    return [L + (rl / wsum - L) * 0.45, ra / wsum, rb / wsum];
  }
  const k = u.strength;
  return [L + dL * k, a + (na - a) * k, b + (nb - b) * k];
}

/**
 * Maps an OKLab color into linear sRGB by reducing chroma, as the shader
 * does. Returns linear values clamped to [0, 1].
 */
export function labToDisplay(input: Vec3): Vec3 {
  const lab: Vec3 = [Math.min(1, Math.max(0, input[0])), input[1], input[2]];
  let lin = oklabToLinear(lab);
  if (!linearInGamut(lin)) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) / 2;
      if (linearInGamut(oklabToLinear([lab[0], lab[1] * mid, lab[2] * mid]))) lo = mid;
      else hi = mid;
    }
    lin = oklabToLinear([lab[0], lab[1] * lo, lab[2] * lo]);
  }
  return lin.map((v) => Math.min(1, Math.max(0, v))) as Vec3;
}
