import type { BoundingBoxDetection } from '@/types/classroom';

export function captureFrameAsJpeg(
  source: HTMLVideoElement | HTMLImageElement,
  maxWidth = 960,
  quality = 0.78
): { base64: string; width: number; height: number } | null {
  const isVideo = source instanceof HTMLVideoElement;
  const srcWidth = isVideo ? source.videoWidth : source.naturalWidth;
  const srcHeight = isVideo ? source.videoHeight : source.naturalHeight;

  if (!srcWidth || !srcHeight) return null;

  const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;

  return {
    base64: dataUrl.slice(commaIdx + 1),
    width: srcWidth,
    height: srcHeight,
  };
}

/**
 * Computes rendered rectangle for object-contain media inside a container.
 */
function getContainedRect(
  containerW: number,
  containerH: number,
  mediaW: number,
  mediaH: number
): { x: number; y: number; w: number; h: number } {
  if (!mediaW || !mediaH || !containerW || !containerH) {
    return { x: 0, y: 0, w: containerW, h: containerH };
  }
  const containerRatio = containerW / containerH;
  const mediaRatio = mediaW / mediaH;
  if (mediaRatio > containerRatio) {
    const w = containerW;
    const h = w / mediaRatio;
    return { x: 0, y: (containerH - h) / 2, w, h };
  } else {
    const h = containerH;
    const w = h * mediaRatio;
    return { x: (containerW - w) / 2, y: 0, w, h };
  }
}

interface PillRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectsOverlap(a: PillRect, b: PillRect, pad = 2): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function clampToRect(rect: PillRect, bounds: PillRect): PillRect {
  const x = Math.max(bounds.x + 2, Math.min(bounds.x + bounds.w - rect.w - 2, rect.x));
  const y = Math.max(bounds.y + 2, Math.min(bounds.y + bounds.h - rect.h - 2, rect.y));
  return { x, y, w: rect.w, h: rect.h };
}

/**
 * Places a compact status label pill avoiding overlaps with already-placed pills.
 */
function placePillNonOverlapping(
  box: PillRect,
  pillW: number,
  pillH: number,
  bounds: PillRect,
  placed: PillRect[]
): PillRect {
  const candidates: PillRect[] = [
    { x: box.x, y: box.y - pillH - 2, w: pillW, h: pillH }, // Above top-left
    { x: box.x + 2, y: box.y + 2, w: pillW, h: pillH }, // Inside top-left
    { x: box.x + box.w - pillW, y: box.y - pillH - 2, w: pillW, h: pillH }, // Above top-right
    { x: box.x + box.w - pillW - 2, y: box.y + 2, w: pillW, h: pillH }, // Inside top-right
    { x: box.x, y: box.y - pillH * 2 - 4, w: pillW, h: pillH }, // Nudged higher
    { x: box.x + 2, y: box.y + pillH + 5, w: pillW, h: pillH }, // Nudged lower inside
    { x: box.x, y: box.y + box.h + 2, w: pillW, h: pillH }, // Below bottom-left
  ];

  for (const raw of candidates) {
    const c = clampToRect(raw, bounds);
    if (!placed.some((p) => rectsOverlap(c, p, 2))) {
      return c;
    }
  }

  // Last resort: slight vertical step from default position
  const base = clampToRect(candidates[0], bounds);
  for (let step = 1; step <= 4; step++) {
    const up = clampToRect({ ...base, y: base.y - step * (pillH + 2) }, bounds);
    if (!placed.some((p) => rectsOverlap(up, p, 1))) return up;
    const down = clampToRect({ ...base, y: base.y + step * (pillH + 2) }, bounds);
    if (!placed.some((p) => rectsOverlap(down, p, 1))) return down;
  }
  return base;
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string
) {
  const c = Math.max(5, Math.min(len, w * 0.28, h * 0.28));
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.25;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + c);
  ctx.lineTo(x, y);
  ctx.lineTo(x + c, y);
  // Top-right
  ctx.moveTo(x + w - c, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + c);
  // Bottom-right
  ctx.moveTo(x + w, y + h - c);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - c, y + h);
  // Bottom-left
  ctx.moveTo(x + c, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.stroke();
}

export function clearOverlayCanvas(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

export function drawDetectionsOverlay(
  canvas: HTMLCanvasElement | null,
  detections: BoundingBoxDetection[],
  mediaWidth: number,
  mediaHeight: number,
  mirrored = false
) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  const targetW = Math.max(1, Math.round(rect.width * dpr));
  const targetH = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, rect.width, rect.height);

  if (!detections.length || !mediaWidth || !mediaHeight) {
    ctx.restore();
    return;
  }

  const drawRect = getContainedRect(rect.width, rect.height, mediaWidth, mediaHeight);

  // Draw order: normal first, attention second, violation LAST (always crisp on top)
  const rank = (k: BoundingBoxDetection['kind']) =>
    k === 'violation' ? 2 : k === 'attention' ? 1 : 0;
  const ordered = [...detections].sort((a, b) => rank(a.kind) - rank(b.kind));

  const boxesToLabel: Array<{
    box: PillRect;
    label: string;
    badgeBg: string;
    kind: BoundingBoxDetection['kind'];
  }> = [];

  // Pass 1: Slim minimalist frames & corner brackets (clean even when students sit close)
  for (const det of ordered) {
    const [ymin, xmin, ymax, xmax] = det.box_2d;
    const rawX = drawRect.x + xmin * drawRect.w;
    const rawW = (xmax - xmin) * drawRect.w;
    const rawY = drawRect.y + ymin * drawRect.h;
    const rawH = (ymax - ymin) * drawRect.h;
    const baseX = mirrored ? drawRect.x + drawRect.w - (rawX - drawRect.x) - rawW : rawX;

    // Subtle 2px inset keeps neighboring student borders visually separated
    const inset = rawW > 22 && rawH > 22 ? 2 : 0;
    const x = baseX + inset;
    const y = rawY + inset;
    const w = Math.max(8, rawW - inset * 2);
    const h = Math.max(8, rawH - inset * 2);

    let lineColor = 'rgba(16, 185, 129, 0.42)';
    let cornerColor = '#10b981';
    let badgeBg = 'rgba(5, 150, 105, 0.90)';
    let fill = 'rgba(16, 185, 129, 0)';

    if (det.kind === 'violation') {
      lineColor = 'rgba(239, 68, 68, 0.62)';
      cornerColor = '#ef4444';
      badgeBg = 'rgba(220, 38, 38, 0.94)';
      fill = 'rgba(239, 68, 68, 0.07)';
    } else if (det.kind === 'attention') {
      lineColor = 'rgba(245, 158, 11, 0.52)';
      cornerColor = '#f59e0b';
      badgeBg = 'rgba(217, 119, 6, 0.92)';
      fill = 'rgba(245, 158, 11, 0.04)';
    }

    if (det.kind !== 'normal') {
      ctx.fillStyle = fill;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, 4);
      } else {
        ctx.rect(x, y, w, h);
      }
      ctx.fill();
    }

    // Hairline box outline
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = lineColor;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, 4);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.stroke();

    // Crisp corner brackets
    drawCornerBrackets(ctx, x, y, w, h, 10, cornerColor);

    boxesToLabel.push({
      box: { x, y, w, h },
      label: det.label,
      badgeBg,
      kind: det.kind,
    });
  }

  // Pass 2: Non-overlapping compact label pills (place violations first so they get prime spot)
  const placedPills: PillRect[] = [];
  ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const labelOrder = [...boxesToLabel].sort((a, b) => rank(b.kind) - rank(a.kind));

  for (const item of labelOrder) {
    const textWidth = ctx.measureText(item.label).width;
    const padX = 5;
    const pillW = Math.ceil(textWidth + padX * 2);
    const pillH = 16;

    const placed = placePillNonOverlapping(item.box, pillW, pillH, drawRect, placedPills);
    placedPills.push(placed);

    ctx.fillStyle = item.badgeBg;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(placed.x, placed.y, placed.w, placed.h, 4);
    } else {
      ctx.rect(placed.x, placed.y, placed.w, placed.h);
    }
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, placed.x + padX, placed.y + placed.h / 2 + 0.5);
  }

  ctx.restore();
}
