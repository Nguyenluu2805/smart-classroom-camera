import type { AnalysisResult, ConfidenceLevel, CostProfile } from '@/types/classroom';

export const SCENE_CHANGE_THRESHOLD = 13; // % global MAD — responsive to real scene cuts even under similar lighting
export const ZONE_DIFF_THRESHOLD = 14; // % MAD per zone in 4x3 grid
export const SCENE_CUT_MIN_ZONES = 5; // If >= 5 of 12 zones shift significantly, it's a scene change
export const UNCHANGED_FRAME_THRESHOLD = 2.0; // % global MAD — only skip truly static/frozen frames
export const SCENE_DEBOUNCE_MS = 260; // Fast settle after cut
export const DEEP_SETTLE_MS = 900; // Wait before invoking deep model after a scene cut
export const SCENE_POLL_MS = 200; // 5 checks/sec for instant stale-overlay clearing
export const SCENE_COOLDOWN_MS = 2800; // Allows snappy back-to-back scene switches without spamming

export type EscalationReason = 'always' | 'violation' | 'focus_drop' | 'periodic' | 'none';

/**
 * Pure decision function determining whether to escalate a frame from
 * fast scan to the deep model.
 */
export function shouldEscalateToDeepModel(params: {
  costProfile: CostProfile;
  quickResult: Pick<
    AnalysisResult,
    'focus_percent' | 'phone_count' | 'sleeping_count' | 'talking_count' | 'leaving_seat_count'
  >;
  prevFocusPercent: number | null;
  msSinceLastDeep: number;
  deepIntervalMs: number;
}): { escalate: boolean; reason: EscalationReason } {
  if (params.costProfile === 'max_accuracy') {
    return { escalate: true, reason: 'always' };
  }

  const r = params.quickResult;
  const violationCount =
    (r.phone_count || 0) +
    (r.sleeping_count || 0) +
    (r.talking_count || 0) +
    (r.leaving_seat_count || 0);

  if (violationCount > 0) {
    return { escalate: true, reason: 'violation' };
  }

  if (
    params.prevFocusPercent !== null &&
    params.prevFocusPercent - r.focus_percent >= 15
  ) {
    return { escalate: true, reason: 'focus_drop' };
  }

  if (
    !Number.isFinite(params.msSinceLastDeep) ||
    params.msSinceLastDeep >= params.deepIntervalMs
  ) {
    return { escalate: true, reason: 'periodic' };
  }

  return { escalate: false, reason: 'none' };
}

/**
 * Computes normalized Mean Absolute Difference (0..100%) between two grayscale luma buffers.
 */
export function computeFrameDiffPercent(
  a: Uint8Array | null | undefined,
  b: Uint8Array | null | undefined
): number {
  if (!a || !b || a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += Math.abs(a[i] - b[i]);
  }
  return (sum / (a.length * 255)) * 100;
}

/**
 * Detects real scene cuts using BOTH global MAD and a 4x3 multi-zone grid check.
 * Catches cuts between similarly-lit classroom angles reliably while ignoring tiny noise.
 */
export function detectSceneChange(
  current: Uint8Array | null | undefined,
  baseline: Uint8Array | null | undefined,
  width = 64,
  height = 36
): { isSceneChange: boolean; globalDiff: number; changedZones: number } {
  if (
    !current ||
    !baseline ||
    current.length === 0 ||
    baseline.length === 0 ||
    current.length !== baseline.length
  ) {
    return { isSceneChange: false, globalDiff: 0, changedZones: 0 };
  }

  const globalDiff = computeFrameDiffPercent(current, baseline);
  const expectedLen = width * height;
  if (current.length !== expectedLen) {
    return {
      isSceneChange: globalDiff >= SCENE_CHANGE_THRESHOLD,
      globalDiff,
      changedZones: 0,
    };
  }

  const cols = 4;
  const rows = 3;
  const zoneW = Math.floor(width / cols);
  const zoneH = Math.floor(height / rows);
  let changedZones = 0;

  for (let zy = 0; zy < rows; zy++) {
    for (let zx = 0; zx < cols; zx++) {
      let sum = 0;
      let count = 0;
      const startY = zy * zoneH;
      const endY = zy === rows - 1 ? height : startY + zoneH;
      const startX = zx * zoneW;
      const endX = zx === cols - 1 ? width : startX + zoneW;

      for (let y = startY; y < endY; y++) {
        const rowOffset = y * width;
        for (let x = startX; x < endX; x++) {
          sum += Math.abs(current[rowOffset + x] - baseline[rowOffset + x]);
          count++;
        }
      }
      const zoneDiff = count > 0 ? (sum / (count * 255)) * 100 : 0;
      if (zoneDiff >= ZONE_DIFF_THRESHOLD) {
        changedZones++;
      }
    }
  }

  return {
    isSceneChange:
      globalDiff >= SCENE_CHANGE_THRESHOLD || changedZones >= SCENE_CUT_MIN_ZONES,
    globalDiff,
    changedZones,
  };
}

/**
 * Samples a video or image element down to a tiny 64x36 grayscale luma buffer
 * for instant zero-quota scene-change & static-frame detection on the browser.
 */
export function sampleFrameLuma(
  source: HTMLVideoElement | HTMLImageElement,
  reusableCanvas?: HTMLCanvasElement | null,
  width = 64,
  height = 36
): Uint8Array | null {
  const isVideo = source instanceof HTMLVideoElement;
  if (isVideo && source.readyState < 2) return null;
  const sw = isVideo ? source.videoWidth : source.naturalWidth;
  const sh = isVideo ? source.videoHeight : source.naturalHeight;
  if (!sw || !sh) return null;

  const canvas = reusableCanvas ?? document.createElement('canvas');
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const pixelCount = width * height;
  const luma = new Uint8Array(pixelCount);

  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    luma[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  }
  return luma;
}

/**
 * Evaluates frame brightness and contrast from the 64x36 grayscale luma buffer
 * for zero-cost low-light / glare / flat-visibility detection (TC06).
 */
export function assessFrameLighting(luma: Uint8Array | null | undefined): {
  brightness: number;
  contrast: number;
  quality: ConfidenceLevel;
  note: string;
} {
  if (!luma || luma.length === 0) {
    return { brightness: 128, contrast: 50, quality: 'high', note: '' };
  }
  let sum = 0;
  for (let i = 0; i < luma.length; i++) sum += luma[i];
  const mean = sum / luma.length;

  let varSum = 0;
  for (let i = 0; i < luma.length; i++) {
    const d = luma[i] - mean;
    varSum += d * d;
  }
  const std = Math.sqrt(varSum / luma.length);

  if (mean < 48) {
    return {
      brightness: Math.round(mean),
      contrast: Math.round(std),
      quality: 'low',
      note: 'Ánh sáng rất yếu / phòng tối, kết quả có thể sai số.',
    };
  }
  if (mean > 222) {
    return {
      brightness: Math.round(mean),
      contrast: Math.round(std),
      quality: 'low',
      note: 'Khung hình bị lóa / ngược sáng mạnh.',
    };
  }
  if (std < 18) {
    return {
      brightness: Math.round(mean),
      contrast: Math.round(std),
      quality: 'low',
      note: 'Độ tương phản thấp hoặc hình bị mờ / che khuất.',
    };
  }
  if (mean < 72 || mean > 205 || std < 28) {
    return {
      brightness: Math.round(mean),
      contrast: Math.round(std),
      quality: 'medium',
      note: 'Ánh sáng chưa tối ưu, nên kiểm tra lại góc đặt camera.',
    };
  }
  return {
    brightness: Math.round(mean),
    contrast: Math.round(std),
    quality: 'high',
    note: '',
  };
}
