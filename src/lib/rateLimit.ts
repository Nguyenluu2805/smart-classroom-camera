interface UserBucket {
  timestamps: number[];
  lastDeepAt: number;
  lastQuickAt: number;
}

const buckets = new Map<number, UserBucket>();
const MIN_INTERVAL_MS = 3000;
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 40;

export function checkAnalyzeRateLimit(
  userId: number,
  stage: 'quick' | 'deep' = 'deep'
): { allowed: boolean; retryAfterSec?: number; reason?: string } {
  const now = Date.now();
  const current = buckets.get(userId) ?? { timestamps: [], lastDeepAt: 0, lastQuickAt: 0 };
  const lastStageAt = stage === 'quick' ? current.lastQuickAt : current.lastDeepAt;

  // Enforce minimum interval per stage so parallel quick + deep calls in the same cycle both pass cleanly
  if (now - lastStageAt < MIN_INTERVAL_MS) {
    const waitSec = Math.ceil((MIN_INTERVAL_MS - (now - lastStageAt)) / 1000);
    return {
      allowed: false,
      retryAfterSec: waitSec,
      reason: `Vui lòng đợi ${waitSec} giây trước lần phân tích tiếp theo.`,
    };
  }

  current.timestamps = current.timestamps.filter((t) => now - t < WINDOW_MS);
  if (current.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = current.timestamps[0];
    const waitSec = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    return {
      allowed: false,
      retryAfterSec: waitSec,
      reason: `Đã đạt giới hạn ${MAX_REQUESTS_PER_WINDOW} lượt/phút. Thử lại sau ${waitSec} giây.`,
    };
  }

  current.timestamps.push(now);
  if (stage === 'quick') {
    current.lastQuickAt = now;
  } else {
    current.lastDeepAt = now;
  }
  buckets.set(userId, current);
  return { allowed: true };
}
