/**
 * Image analysis: finds the color regions of a frame and decides which role
 * each one plays.
 *
 * 1. Pixels are clustered in OKLab with k-means++ so each cluster is a
 *    perceptually coherent color region.
 * 2. Each region gets a saliency score after global-contrast saliency
 *    (Cheng et al., 2011): how far its color is from everything else in the
 *    frame, weighted by how compact and central it is. Small, compact,
 *    high-contrast regions are what the eye lands on first.
 * 3. The most salient region becomes the accent. The largest remaining
 *    region is the primary, the largest clearly different one the
 *    secondary, and every other region joins whichever of the two it is
 *    closest to.
 */

import { labToLch, srgbToLinear, linearToOklab, type Lch, type Vec3 } from '../color/oklab';
import type { Role } from '../palette/types';

export interface Region {
  id: number;
  lab: Vec3;
  lch: Lch;
  /** Share of the frame, 0 to 1. */
  area: number;
  /** Centroid in normalized image coordinates. */
  cx: number;
  cy: number;
  saliency: number;
  neutral: boolean;
  role: Role;
}

export interface Analysis {
  regions: Region[];
}

export interface PixelSource {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

const MAX_K = 8;
const NEUTRAL_CHROMA = 0.035;

const LINEAR_LUT = new Float32Array(256);
for (let i = 0; i < 256; i++) LINEAR_LUT[i] = srgbToLinear(i / 255);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist2(px: Float32Array, i: number, c: Float32Array, j: number): number {
  const dl = px[i] - c[j];
  const da = px[i + 1] - c[j + 1];
  const db = px[i + 2] - c[j + 2];
  return dl * dl + da * da + db * db;
}

export function analyze(src: PixelSource, k = MAX_K): Analysis {
  const { data, width, height } = src;
  const n = width * height;

  // Convert to OKLab, skipping fully transparent pixels.
  const lab = new Float32Array(n * 3);
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  let count = 0;
  for (let p = 0; p < n; p++) {
    if (data[p * 4 + 3] < 8) continue;
    const v = linearToOklab([
      LINEAR_LUT[data[p * 4]],
      LINEAR_LUT[data[p * 4 + 1]],
      LINEAR_LUT[data[p * 4 + 2]],
    ]);
    lab[count * 3] = v[0];
    lab[count * 3 + 1] = v[1];
    lab[count * 3 + 2] = v[2];
    xs[count] = ((p % width) + 0.5) / width;
    ys[count] = (Math.floor(p / width) + 0.5) / height;
    count++;
  }
  if (count === 0) return { regions: [] };

  // k-means++ seeding with a fixed seed so the same image always gives the
  // same result.
  const rand = mulberry32(0x1d0d0);
  const kk = Math.min(k, count);
  const centers = new Float32Array(kk * 3);
  const minD = new Float32Array(count).fill(Infinity);
  let pick = Math.floor(rand() * count);
  for (let c = 0; c < kk; c++) {
    centers.set(lab.subarray(pick * 3, pick * 3 + 3), c * 3);
    let total = 0;
    for (let i = 0; i < count; i++) {
      const d = dist2(lab, i * 3, centers, c * 3);
      if (d < minD[i]) minD[i] = d;
      total += minD[i];
    }
    let r = rand() * total;
    pick = count - 1;
    for (let i = 0; i < count; i++) {
      r -= minD[i];
      if (r <= 0) {
        pick = i;
        break;
      }
    }
  }

  // Lloyd iterations.
  const assign = new Int32Array(count);
  const sums = new Float64Array(kk * 3);
  const sizes = new Float64Array(kk);
  for (let iter = 0; iter < 16; iter++) {
    let moved = 0;
    sums.fill(0);
    sizes.fill(0);
    for (let i = 0; i < count; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < kk; c++) {
        const d = dist2(lab, i * 3, centers, c * 3);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assign[i] !== best) moved++;
      assign[i] = best;
      sums[best * 3] += lab[i * 3];
      sums[best * 3 + 1] += lab[i * 3 + 1];
      sums[best * 3 + 2] += lab[i * 3 + 2];
      sizes[best]++;
    }
    for (let c = 0; c < kk; c++) {
      if (sizes[c] === 0) continue;
      centers[c * 3] = sums[c * 3] / sizes[c];
      centers[c * 3 + 1] = sums[c * 3 + 1] / sizes[c];
      centers[c * 3 + 2] = sums[c * 3 + 2] / sizes[c];
    }
    if (iter > 0 && moved < count * 0.002) break;
  }

  // Region statistics.
  interface Acc { L: number; a: number; b: number; n: number; x: number; y: number; xx: number; yy: number }
  const acc: Acc[] = Array.from({ length: kk }, () => ({ L: 0, a: 0, b: 0, n: 0, x: 0, y: 0, xx: 0, yy: 0 }));
  for (let i = 0; i < count; i++) {
    const r = acc[assign[i]];
    r.L += lab[i * 3];
    r.a += lab[i * 3 + 1];
    r.b += lab[i * 3 + 2];
    r.x += xs[i];
    r.y += ys[i];
    r.xx += xs[i] * xs[i];
    r.yy += ys[i] * ys[i];
    r.n++;
  }

  // Merge near-identical clusters.
  let groups = acc.filter((r) => r.n > 0);
  const labOf = (r: Acc): Vec3 => [r.L / r.n, r.a / r.n, r.b / r.n];
  for (let merged = true; merged; ) {
    merged = false;
    outer: for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const A = labOf(groups[i]);
        const B = labOf(groups[j]);
        if (Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) < 0.03) {
          const g = groups[i];
          const h = groups[j];
          g.L += h.L; g.a += h.a; g.b += h.b; g.n += h.n;
          g.x += h.x; g.y += h.y; g.xx += h.xx; g.yy += h.yy;
          groups.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  groups = groups.filter((g) => g.n / count >= 0.0005);

  const regions: Region[] = groups.map((g, id) => {
    const l = labOf(g);
    const lch = labToLch(l);
    return {
      id,
      lab: l,
      lch,
      area: g.n / count,
      cx: g.x / g.n,
      cy: g.y / g.n,
      saliency: 0,
      neutral: lch.C < NEUTRAL_CHROMA,
      role: 'primary' as Role,
    };
  });

  const totalArea = regions.reduce((s, r) => s + r.area, 0);
  regions.forEach((r) => (r.area /= totalArea));

  // Saliency: global color contrast x compactness x center bias x area fit.
  regions.forEach((r, i) => {
    const g = groups[i];
    const vx = Math.max(0, g.xx / g.n - r.cx * r.cx);
    const vy = Math.max(0, g.yy / g.n - r.cy * r.cy);
    const spread = Math.sqrt(vx + vy);
    const compact = 1 - Math.min(1, spread / 0.38);
    let contrast = 0;
    for (const o of regions) {
      if (o === r) continue;
      contrast += o.area * Math.hypot(r.lab[0] - o.lab[0], r.lab[1] - o.lab[1], r.lab[2] - o.lab[2]);
    }
    const center = 1 - Math.min(1, Math.hypot(r.cx - 0.5, r.cy - 0.5) / 0.7071);
    const areaFit = r.area < 0.001 ? 0.4 : r.area > 0.35 ? 0.15 : r.area > 0.22 ? 0.55 : 1;
    const chroma = 0.55 + Math.min(1, r.lch.C / 0.14) * 0.45;
    r.saliency = contrast * (0.35 + 0.65 * compact) * (0.6 + 0.4 * center) * areaFit * chroma;
  });

  assignRoles(regions);
  return { regions };
}

const labDist = (a: Vec3, b: Vec3) =>
  Math.hypot(0.6 * (a[0] - b[0]), a[1] - b[1], a[2] - b[2]);

/** Assigns primary, secondary and accent roles to regions in place. */
export function assignRoles(regions: Region[]): void {
  if (regions.length === 0) return;
  if (regions.length === 1) {
    regions[0].role = 'primary';
    return;
  }

  const accent = regions.reduce((a, b) => (b.saliency > a.saliency ? b : a));
  const rest = regions.filter((r) => r !== accent).sort((a, b) => b.area - a.area);
  const primary = rest[0];
  const secondary =
    rest.slice(1).find((r) => labDist(r.lab, primary.lab) > 0.08) ?? rest[1] ?? primary;

  accent.role = 'accent';
  primary.role = 'primary';
  secondary.role = secondary === primary ? 'primary' : 'secondary';

  for (const r of rest) {
    if (r === primary || r === secondary) continue;
    const toAccent = labDist(r.lab, accent.lab);
    if (toAccent < 0.05 && r.saliency > accent.saliency * 0.5) {
      r.role = 'accent';
      continue;
    }
    r.role = labDist(r.lab, primary.lab) <= labDist(r.lab, secondary.lab) ? 'primary' : 'secondary';
  }
}

/**
 * Representative color of each role: the area-weighted mean of its regions,
 * with hue and chroma taken only from the chromatic ones when there are any.
 */
export function roleColors(regions: Region[]): Partial<Record<Role, Lch>> {
  const out: Partial<Record<Role, Lch>> = {};
  for (const role of ['primary', 'secondary', 'accent'] as Role[]) {
    const members = regions.filter((r) => r.role === role);
    if (members.length === 0) continue;
    const chromatic = members.filter((r) => !r.neutral);
    const pool = chromatic.length ? chromatic : members;
    let w = 0, L = 0, a = 0, b = 0;
    for (const r of pool) {
      w += r.area;
      L += r.lab[0] * r.area;
      a += r.lab[1] * r.area;
      b += r.lab[2] * r.area;
    }
    out[role] = labToLch([L / w, a / w, b / w]);
  }
  return out;
}
