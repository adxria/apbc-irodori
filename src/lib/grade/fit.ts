/**
 * Fits the Channel Mixer that moves an image's colors to a palette.
 *
 * The Channel Mixer is an affine map of RGB: each output channel is a
 * weighted sum of the input channels plus a constant. Irodori chooses it by
 * weighted least squares over a set of anchors:
 *
 * - One anchor per image region: the region's color should move by the same
 *   OKLab offset that takes its role's source color to the role's palette
 *   color. Weighted by the square root of the region's area, so small accent
 *   regions still count.
 * - Neutral anchors at black, mid grey and white that should stay put,
 *   weighted by "Protect neutrals". They keep whites white and stop the map
 *   from inventing contrast.
 *
 * A ridge term pulls the matrix toward identity so nearly identical source
 * colors cannot produce extreme coefficients. If a coefficient still falls
 * outside After Effects' ±200% range, the ridge is raised until every value
 * fits, so the written matrix is the one that was previewed.
 */

import { labToLch, lchToLab, lchToSrgb, gamutMap, type Lch, type Vec3 } from '../color/oklab';
import type { Region } from '../analysis/analyze';
import { roleColors } from '../analysis/analyze';
import type { Palette, Role } from '../palette/types';
import { MIXER_LIMIT, snapMixer, type MixerValues } from './stack';

export interface MatchOptions {
  /** 0 takes the palette's lightness, 1 keeps the image's lightness. */
  keepValues: number;
  /** Weight of the black, grey and white anchors, 0 to 1. */
  protectNeutrals: number;
}

export interface Anchor {
  from: Vec3; // sRGB 0..1
  to: Vec3; // sRGB 0..1
  weight: number;
}

const ROLE_WEIGHT: Record<Role, number> = { primary: 1, secondary: 1, accent: 1.6 };

function toSrgb01(lab: Vec3): Vec3 {
  return lchToSrgb(gamutMap(labToLch(lab)));
}

/** Builds the anchor set for a frame and a palette. */
export function buildAnchors(regions: Region[], palette: Palette, opts: MatchOptions): Anchor[] {
  const src = roleColors(regions);
  const anchors: Anchor[] = [];
  for (const r of regions) {
    const from = src[r.role];
    if (!from) continue;
    const target: Lch = palette[r.role];
    const tLab = lchToLab(target);
    const fLab = lchToLab(from);
    // Move the region by its role's offset in OKLab.
    const moved: Vec3 = [
      r.lab[0] + (tLab[0] - fLab[0]),
      r.lab[1] + (tLab[1] - fLab[1]),
      r.lab[2] + (tLab[2] - fLab[2]),
    ];
    // Keep values: pull lightness back toward the region's own.
    moved[0] = moved[0] + (r.lab[0] - moved[0]) * opts.keepValues;
    anchors.push({
      from: toSrgb01(r.lab),
      to: toSrgb01(moved),
      weight: Math.sqrt(Math.max(r.area, 1e-4)) * ROLE_WEIGHT[r.role],
    });
  }
  const nw = 0.05 + opts.protectNeutrals * 0.9;
  for (const v of [0, 0.5, 1]) anchors.push({ from: [v, v, v], to: [v, v, v], weight: nw });
  return anchors;
}

/** Solves a 4×4 linear system with partial pivoting. */
function solve4(A: number[][], b: number[]): number[] {
  const n = 4;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12));
}

/** Weighted ridge regression of each output channel. Returns percent values. */
export function fitMatrix(anchors: Anchor[], ridge: number): number[] {
  const out: number[] = [];
  for (let c = 0; c < 3; c++) {
    const A = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    const y = [0, 0, 0, 0];
    for (const a of anchors) {
      const x = [a.from[0], a.from[1], a.from[2], 1];
      for (let i = 0; i < 4; i++) {
        y[i] += a.weight * x[i] * a.to[c];
        for (let j = 0; j < 4; j++) A[i][j] += a.weight * x[i] * x[j];
      }
    }
    // Ridge toward identity: coefficient c → 1, others → 0, constant → 0.
    for (let i = 0; i < 4; i++) {
      A[i][i] += ridge;
      if (i === c) y[i] += ridge;
    }
    const k = solve4(A, y);
    out.push(k[0] * 100, k[1] * 100, k[2] * 100, k[3] * 100);
  }
  return out;
}

export interface MatchResult {
  mixer: MixerValues;
  anchors: Anchor[];
}

export function fitMatch(regions: Region[], palette: Palette, opts: MatchOptions): MatchResult {
  const anchors = buildAnchors(regions, palette, opts);
  let ridge = 0.004;
  let values = fitMatrix(anchors, ridge);
  for (let i = 0; i < 40 && values.some((v) => Math.abs(v) > MIXER_LIMIT); i++) {
    ridge *= 1.6;
    values = fitMatrix(anchors, ridge);
  }
  return { mixer: snapMixer(values), anchors };
}

/** sRGB 0..1 to 8-bit integer channels. */
export function to8(v: Vec3): [number, number, number] {
  return [Math.round(v[0] * 255), Math.round(v[1] * 255), Math.round(v[2] * 255)];
}

/** Region colors in 8-bit sRGB, for quality reports. */
export function regionRgb8(r: Region): [number, number, number] {
  return to8(toSrgb01(r.lab));
}

