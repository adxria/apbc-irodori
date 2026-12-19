/**
 * Procedural sample scenes. Each one is built like a film frame: a large
 * field, a supporting plane, and a small subject that should carry the
 * accent. They are drawn at render time, so the app ships no sample images.
 */

export interface SceneInfo {
  id: string;
  name: string;
}

export const SCENES: SceneInfo[] = [
  { id: 'valley', name: 'Valley at dusk' },
  { id: 'room', name: 'Reading room' },
  { id: 'street', name: 'Night street' },
];

const W = 1920;
const H = 1080;

type Ctx = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function vertical(ctx: Ctx, y0: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function ridge(ctx: Ctx, base: number, amp: number, seed: number, fill: string | CanvasGradient) {
  const r = rng(seed);
  const phases = [r() * 6, r() * 6, r() * 6];
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) {
    const t = x / W;
    const y =
      base -
      amp * (0.55 * Math.sin(t * 5.2 + phases[0]) + 0.3 * Math.sin(t * 11.7 + phases[1]) + 0.15 * Math.sin(t * 27 + phases[2]));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function finish(ctx: Ctx, seed: number) {
  // Vignette.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 1.05);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  // Fine grain.
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const r = rng(seed);
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 7;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function valley(ctx: Ctx) {
  ctx.fillStyle = vertical(ctx, 0, H * 0.62, [
    [0, '#2C3E63'],
    [0.55, '#6F7D9C'],
    [1, '#D9B48E'],
  ]);
  ctx.fillRect(0, 0, W, H);
  glow(ctx, W * 0.68, H * 0.56, 420, '#F2C9A0', 0.55);
  ridge(ctx, H * 0.6, 70, 3, '#7A86A0');
  ridge(ctx, H * 0.68, 90, 7, '#58667F');
  ridge(ctx, H * 0.77, 80, 11, vertical(ctx, H * 0.6, H, [[0, '#3B4D45'], [1, '#26332D']]));
  ridge(ctx, H * 0.9, 50, 19, vertical(ctx, H * 0.75, H, [[0, '#2B3A2F'], [1, '#18211B']]));

  // Pines.
  const r = rng(42);
  for (let i = 0; i < 26; i++) {
    const x = r() * W;
    const s = 40 + r() * 90;
    const y = H * 0.86 + r() * 60;
    ctx.fillStyle = '#16201A';
    ctx.beginPath();
    ctx.moveTo(x, y - s * 2.2);
    ctx.lineTo(x - s * 0.45, y);
    ctx.lineTo(x + s * 0.45, y);
    ctx.closePath();
    ctx.fill();
  }

  // Cabin with a lit window: the subject.
  const cx = W * 0.34;
  const cy = H * 0.8;
  ctx.fillStyle = '#2A2522';
  ctx.fillRect(cx - 120, cy - 90, 240, 115);
  ctx.beginPath();
  ctx.moveTo(cx - 145, cy - 88);
  ctx.lineTo(cx, cy - 180);
  ctx.lineTo(cx + 145, cy - 88);
  ctx.closePath();
  ctx.fillStyle = '#1F1B19';
  ctx.fill();
  ctx.fillStyle = '#F6B444';
  ctx.fillRect(cx - 80, cy - 62, 64, 52);
  ctx.fillRect(cx + 22, cy - 62, 52, 52);
  ctx.fillStyle = '#FFE2A0';
  ctx.fillRect(cx - 66, cy - 52, 36, 30);
  glow(ctx, cx - 10, cy - 36, 260, '#F39A2E', 0.5);
}

function room(ctx: Ctx) {
  // Wall and floor.
  ctx.fillStyle = vertical(ctx, 0, H * 0.7, [[0, '#4E5A4B'], [1, '#6E7A66']]);
  ctx.fillRect(0, 0, W, H * 0.7);
  ctx.fillStyle = vertical(ctx, H * 0.7, H, [[0, '#6B4A33'], [1, '#3F2A1D']]);
  ctx.fillRect(0, H * 0.7, W, H * 0.3);
  ctx.strokeStyle = 'rgba(30,18,10,0.35)';
  ctx.lineWidth = 3;
  for (let i = -12; i < 24; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * 40, H * 0.7);
    ctx.lineTo(W / 2 + i * 150, H);
    ctx.stroke();
  }

  // Window with daylight.
  ctx.fillStyle = vertical(ctx, H * 0.12, H * 0.52, [[0, '#C9D6DE'], [1, '#E9EEF0']]);
  ctx.fillRect(W * 0.62, H * 0.12, W * 0.24, H * 0.4);
  ctx.fillStyle = '#3B4439';
  ctx.fillRect(W * 0.735, H * 0.12, 14, H * 0.4);
  ctx.fillRect(W * 0.62, H * 0.31, W * 0.24, 14);
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#F3F1E6';
  ctx.beginPath();
  ctx.moveTo(W * 0.62, H * 0.52);
  ctx.lineTo(W * 0.86, H * 0.52);
  ctx.lineTo(W * 0.98, H);
  ctx.lineTo(W * 0.5, H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Rug.
  ctx.fillStyle = '#7C2F2B';
  ctx.beginPath();
  ctx.ellipse(W * 0.42, H * 0.9, W * 0.26, H * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sofa.
  ctx.fillStyle = '#2F4A6B';
  ctx.fillRect(W * 0.16, H * 0.5, W * 0.4, H * 0.18);
  ctx.fillStyle = '#28405D';
  ctx.fillRect(W * 0.14, H * 0.6, W * 0.44, H * 0.16);
  ctx.fillStyle = '#223650';
  ctx.fillRect(W * 0.12, H * 0.56, W * 0.05, H * 0.2);
  ctx.fillRect(W * 0.55, H * 0.56, W * 0.05, H * 0.2);

  // Floor lamp: the subject.
  const lx = W * 0.08;
  ctx.fillStyle = '#1D1A17';
  ctx.fillRect(lx - 4, H * 0.34, 8, H * 0.42);
  ctx.beginPath();
  ctx.moveTo(lx - 60, H * 0.36);
  ctx.lineTo(lx - 36, H * 0.24);
  ctx.lineTo(lx + 36, H * 0.24);
  ctx.lineTo(lx + 60, H * 0.36);
  ctx.closePath();
  ctx.fillStyle = '#F2A23C';
  ctx.fill();
  glow(ctx, lx, H * 0.34, 320, '#E8862C', 0.45);
}

function street(ctx: Ctx) {
  ctx.fillStyle = vertical(ctx, 0, H * 0.6, [[0, '#0E1424'], [1, '#1D2840']]);
  ctx.fillRect(0, 0, W, H);
  const r = rng(9);

  // Buildings.
  let x = -20;
  while (x < W) {
    const w = 160 + r() * 220;
    const top = H * (0.12 + r() * 0.28);
    ctx.fillStyle = r() > 0.5 ? '#1A2236' : '#20293F';
    ctx.fillRect(x, top, w, H * 0.62 - top);
    for (let wy = top + 30; wy < H * 0.58; wy += 46) {
      for (let wx = x + 20; wx < x + w - 30; wx += 42) {
        if (r() > 0.78) {
          ctx.fillStyle = r() > 0.5 ? '#C9B37A' : '#8FA3B8';
          ctx.fillRect(wx, wy, 20, 26);
        }
      }
    }
    x += w + 8;
  }

  // Wet road.
  ctx.fillStyle = vertical(ctx, H * 0.62, H, [[0, '#262C3A'], [1, '#121620']]);
  ctx.fillRect(0, H * 0.62, W, H * 0.38);
  ctx.fillStyle = 'rgba(200,210,220,0.25)';
  for (let i = 0; i < 6; i++) ctx.fillRect(W * 0.1 + i * 300, H * 0.8, 140, 8);

  // Street lights.
  for (const lx of [W * 0.2, W * 0.78]) {
    ctx.fillStyle = '#0B0E16';
    ctx.fillRect(lx - 5, H * 0.3, 10, H * 0.32);
    glow(ctx, lx, H * 0.3, 260, '#D8C79A', 0.55);
    glow(ctx, lx, H * 0.86, 220, '#D8C79A', 0.18);
  }

  // Neon sign: the subject.
  const sx = W * 0.5;
  const sy = H * 0.36;
  ctx.fillStyle = '#FF3D8B';
  ctx.fillRect(sx - 120, sy - 30, 240, 16);
  ctx.fillRect(sx - 120, sy + 14, 240, 16);
  ctx.fillRect(sx - 120, sy - 30, 16, 60);
  ctx.fillRect(sx + 104, sy - 30, 16, 60);
  glow(ctx, sx, sy, 300, '#FF2D7A', 0.55);
  glow(ctx, sx, H * 0.84, 260, '#FF2D7A', 0.25);
}

const DRAW: Record<string, (ctx: Ctx) => void> = { valley, room, street };

export function renderScene(id: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  (DRAW[id] ?? valley)(ctx);
  finish(ctx, id.length * 7919);
  return canvas;
}
