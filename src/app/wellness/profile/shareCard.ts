/**
 * The share-or-save image for a Status (#73, DEC-011 Q10): her Status name and the chart's shape, with no
 * numbers. Drawn in the browser; nothing is uploaded or stored, and nothing becomes public unless she sends it.
 */
import type { PillarNumbers } from '../functionClient';
import { PALETTE } from '../design/palette';
import { CHART_AXES, PILLAR_LABEL, chartPoints, shareMethod, withArticle } from './progressView';

// Canvas cannot read CSS variables cheaply; these are the PALETTE values.
const PAPER = PALETTE.canvas;
const INK = PALETTE.ink;
const TAUPE = PALETTE.muted;
const SAGE = PALETTE.sage;
const SAND = PALETTE.line;
const SAGE_FILL = 'rgba(139,156,122,0.45)';

export async function statusImage(statusName: string, levels: PillarNumbers): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.fillStyle = TAUPE;
  g.font = '500 34px Figtree, system-ui, sans-serif';
  g.fillText('ORIRI', W / 2, 140);
  g.font = '400 40px Figtree, system-ui, sans-serif';
  g.fillText(withArticle(statusName).startsWith('an ') ? 'I’m now an' : 'I’m now a', W / 2, 260);
  g.fillStyle = INK;
  g.font = '400 84px Georgia, "Times New Roman", serif';
  g.fillText(statusName, W / 2, 360, W - 120);

  const r = 300;
  const ox = W / 2 - r;
  const oy = 520;
  const poly = (pts: string, fill: string | null, stroke: string, width: number) => {
    g.beginPath();
    pts.split(' ').forEach((pt, i) => {
      const [x, y] = pt.split(',').map(Number);
      if (i === 0) g.moveTo(ox + x, oy + y);
      else g.lineTo(ox + x, oy + y);
    });
    g.closePath();
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke();
  };
  for (const v of [2, 4, 6, 8, 10]) poly(chartPoints({ move: v, meal: v, mindset: v, meet_up: v }, r), null, SAND, 2);
  poly(chartPoints(levels, r), SAGE_FILL, SAGE, 5);
  g.fillStyle = TAUPE;
  g.font = '400 34px Figtree, system-ui, sans-serif';
  CHART_AXES.forEach((p, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI) / 2;
    g.fillText(PILLAR_LABEL[p], W / 2 + (r + 70) * Math.cos(ang), oy + r + (r + 50) * Math.sin(ang) + 12);
  });
  // Some apps drop the text sent with an image, so the image carries the way in too.
  g.fillStyle = INK;
  g.font = '500 36px Figtree, system-ui, sans-serif';
  g.fillText('Try Bestie free · oriri.me/bestie', W / 2, H - 70);
  return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** Opens the phone's share sheet with the image and `text` (which carries the join link), or downloads the image. */
export async function shareOrSave(blob: Blob, text: string, name = 'oriri-status.png', title = 'My Oriri Status'): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], name, { type: 'image/png' });
  if (shareMethod(navigator as never) === 'share') {
    try {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'saved';
}

/** Loads a picture for the canvas; null when it cannot be drawn (no link, an error, or no CORS). */
function loadImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/**
 * The share image of her Profile card (12-19), 1080 × 1350: her picture (or the warm ground) melting into plum,
 * her name or Status, "Blooming in …", Streak days, Badges and Full days, and the way to Bestie. No Level numbers.
 * Drawn on her phone; nothing is uploaded.
 */
export async function profileCardImage(v: {
  photoUrl: string | null;
  title: string;
  status: string | null;
  blooming: string;
  stats: { n: number; label: string }[];
}): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const photo = await loadImage(v.photoUrl);
  if (photo) {
    // Cover: fill the frame, cut evenly from the long side.
    const s = Math.max(W / photo.width, H / photo.height);
    const w = photo.width * s;
    const h = photo.height * s;
    g.drawImage(photo, (W - w) / 2, (H - h) / 2, w, h);
  } else {
    const ground = g.createRadialGradient(W * 0.3, H * 0.1, 0, W * 0.3, H * 0.1, H * 1.1);
    ground.addColorStop(0, '#E9D9C2');
    ground.addColorStop(0.38, '#C9A27E');
    ground.addColorStop(1, PALETTE.brown);
    g.fillStyle = ground;
    g.fillRect(0, 0, W, H);
  }
  const glow = g.createLinearGradient(0, H * 0.28, 0, H);
  glow.addColorStop(0, 'rgba(78,45,27,0)');
  glow.addColorStop(0.45, 'rgba(78,45,27,0.72)');
  glow.addColorStop(1, '#4E2D1B');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  const x = 80;
  g.textAlign = 'left';
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.font = '500 30px Figtree, system-ui, sans-serif';
  g.fillText('WELLNESS BESTIE', x, 760);
  g.fillStyle = '#FFFFFF';
  g.font = '400 112px Georgia, "Times New Roman", serif';
  g.fillText(v.title, x, 880, W - 2 * x);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.font = '400 42px Figtree, system-ui, sans-serif';
  g.fillText(v.status ? `${v.status} · Blooming in ${v.blooming}` : `Blooming in ${v.blooming}`, x, 950, W - 2 * x);

  const gap = 24;
  const cw = (W - 2 * x - 2 * gap) / 3;
  v.stats.forEach((st, i) => {
    const cx = x + i * (cw + gap);
    roundRect(g, cx, 1010, cw, 150, 32);
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#FFFFFF';
    g.font = '400 64px Georgia, "Times New Roman", serif';
    g.fillText(String(st.n), cx + 32, 1090);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.font = '400 30px Figtree, system-ui, sans-serif';
    g.fillText(st.label, cx + 32, 1136);
  });
  // Some apps drop the text sent with an image, so the image carries the way in too.
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.font = '500 34px Figtree, system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('Try Bestie free · oriri.me/bestie', W / 2, H - 70);
  try {
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  } catch {
    return null; // a picture without CORS taints the canvas; the caller says it could not make the image
  }
}
