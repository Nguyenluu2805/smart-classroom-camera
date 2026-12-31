import type {
  AnalysisResult,
  ConfidenceLevel,
  ConfirmedViolations,
  LessonActivity,
  MetricPoint,
  SessionRecord,
} from '@/types/classroom';

export interface PersistenceTracker {
  phone: number;
  sleeping: number;
  talking: number;
  leaving: number;
}

export interface PersistenceEvaluation {
  tracker: PersistenceTracker;
  confirmed: ConfirmedViolations;
  monitoring: ConfirmedViolations;
  confirmedTotal: number;
  monitoringTotal: number;
}

export function createPersistenceTracker(): PersistenceTracker {
  return { phone: 0, sleeping: 0, talking: 0, leaving: 0 };
}

/**
 * Temporal persistence filter (Report Rule 2, TC04, TC05):
 * A violation is only formally alerted after appearing for `requiredCycles`
 * consecutive scans. Single-frame flickers stay in "monitoring" state.
 */
export function applyTemporalPersistence(
  result: Pick<
    AnalysisResult,
    'phone_count' | 'sleeping_count' | 'talking_count' | 'leaving_seat_count'
  >,
  prev: PersistenceTracker,
  requiredCycles = 2
): PersistenceEvaluation {
  const req = Math.max(1, Math.round(requiredCycles));
  const next: PersistenceTracker = {
    phone: result.phone_count > 0 ? prev.phone + 1 : 0,
    sleeping: result.sleeping_count > 0 ? prev.sleeping + 1 : 0,
    talking: result.talking_count > 0 ? prev.talking + 1 : 0,
    leaving: result.leaving_seat_count > 0 ? prev.leaving + 1 : 0,
  };

  const confirmed: ConfirmedViolations = {
    phone: next.phone >= req ? result.phone_count : 0,
    sleeping: next.sleeping >= req ? result.sleeping_count : 0,
    talking: next.talking >= req ? result.talking_count : 0,
    leaving: next.leaving >= req ? result.leaving_seat_count : 0,
  };

  const monitoring: ConfirmedViolations = {
    phone: next.phone > 0 && next.phone < req ? result.phone_count : 0,
    sleeping: next.sleeping > 0 && next.sleeping < req ? result.sleeping_count : 0,
    talking: next.talking > 0 && next.talking < req ? result.talking_count : 0,
    leaving: next.leaving > 0 && next.leaving < req ? result.leaving_seat_count : 0,
  };

  const confirmedTotal =
    confirmed.phone + confirmed.sleeping + confirmed.talking + confirmed.leaving;
  const monitoringTotal =
    monitoring.phone + monitoring.sleeping + monitoring.talking + monitoring.leaving;

  return { tracker: next, confirmed, monitoring, confirmedTotal, monitoringTotal };
}

const CONF_RANK: Record<ConfidenceLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

export function combineConfidence(
  aiLevel: ConfidenceLevel | undefined,
  aiReason: string | undefined,
  lighting: { quality: ConfidenceLevel; note: string }
): { level: ConfidenceLevel; reason: string } {
  const a: ConfidenceLevel = aiLevel ?? 'high';
  const l: ConfidenceLevel = lighting.quality;
  const level: ConfidenceLevel = CONF_RANK[l] < CONF_RANK[a] ? l : a;

  const parts: string[] = [];
  if (lighting.note) parts.push(lighting.note);
  if (aiReason && aiReason.trim()) parts.push(aiReason.trim());

  return {
    level,
    reason: parts.join(' ').trim(),
  };
}

export interface ClassStatusSummary {
  label: string;
  tone: 'good' | 'warn' | 'alert' | 'muted';
  hint: string;
}

/**
 * Driver-dashboard 3-level class status (Report Sections 1 & 3.4).
 */
export function getClassStatusSummary(
  latest: AnalysisResult | null,
  confirmedViolationTotal = 0
): ClassStatusSummary {
  if (!latest) {
    return {
      label: 'Chưa có dữ liệu',
      tone: 'muted',
      hint: 'Bật camera hoặc chọn Demo để bắt đầu theo dõi trạng thái lớp.',
    };
  }
  if (latest.confidence_level === 'low') {
    return {
      label: 'Độ tin cậy thấp',
      tone: 'warn',
      hint: latest.confidence_reason || 'Ánh sáng yếu hoặc góc khuất — nên chỉnh lại camera trước khi kết luận.',
    };
  }
  if (latest.focus_percent < 55 || confirmedViolationTotal >= 2) {
    return {
      label: 'Cần tương tác',
      tone: 'alert',
      hint: 'Nên tạm dừng 1–2 phút để đặt câu hỏi, thảo luận ngắn hoặc cho lớp nghỉ giải lao.',
    };
  }
  if (latest.focus_percent < 75 || confirmedViolationTotal === 1) {
    return {
      label: 'Bắt đầu giảm',
      tone: 'warn',
      hint: 'Mức tập trung có dấu hiệu giảm — cân nhắc đổi hoạt động hoặc tương tác nhẹ.',
    };
  }
  return {
    label: 'Tập trung tốt',
    tone: 'good',
    hint: 'Lớp theo dõi bài ổn định. Tiếp tục duy trì nhịp giảng hiện tại.',
  };
}

export interface MinuteBucket {
  minuteKey: string; // YYYY-MM-DDTHH:mm
  label: string; // HH:mm
  sampleCount: number;
  avgFocus: number;
  avgFacing: number;
  avgPresent: number;
  interactionTotal: number;
  noteTakingAvg: number;
  violationTotal: number;
  activity: LessonActivity;
}

export function aggregatePointsByMinute(points: MetricPoint[]): MinuteBucket[] {
  if (!points.length) return [];
  const map = new Map<string, MetricPoint[]>();

  for (const p of points) {
    const dt = new Date(p.timestamp);
    if (Number.isNaN(dt.getTime())) continue;
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}T${String(dt.getHours()).padStart(2, '0')}:${String(
      dt.getMinutes()
    ).padStart(2, '0')}`;
    const arr = map.get(key) ?? [];
    arr.push(p);
    map.set(key, arr);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, arr]) => {
      const avg = (vals: number[]) =>
        vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : 0;

      // Dominant activity within the minute
      const actCount = new Map<LessonActivity, number>();
      for (const p of arr) {
        const a: LessonActivity = p.activity ?? 'lecture';
        actCount.set(a, (actCount.get(a) ?? 0) + 1);
      }
      let dominantActivity: LessonActivity = 'lecture';
      let maxCnt = -1;
      for (const [act, cnt] of actCount.entries()) {
        if (cnt > maxCnt) {
          maxCnt = cnt;
          dominantActivity = act;
        }
      }

      const violationTotal = arr.reduce((sum, p) => {
        if (p.confirmedViolations) {
          return (
            sum +
            p.confirmedViolations.phone +
            p.confirmedViolations.sleeping +
            p.confirmedViolations.talking +
            p.confirmedViolations.leaving
          );
        }
        return (
          sum +
          p.phone_count +
          p.sleeping_count +
          p.talking_count +
          p.leaving_seat_count
        );
      }, 0);

      const interactionTotal = arr.reduce(
        (sum, p) => sum + (p.interaction_count ?? p.hand_raise_count),
        0
      );

      return {
        minuteKey: key,
        label: key.slice(11, 16),
        sampleCount: arr.length,
        avgFocus: avg(arr.map((p) => p.focus_percent)),
        avgFacing: avg(arr.map((p) => p.facing_board_percent)),
        avgPresent: avg(arr.map((p) => p.present_count)),
        interactionTotal,
        noteTakingAvg: avg(arr.map((p) => p.note_taking_count ?? 0)),
        violationTotal,
        activity: dominantActivity,
      };
    });
}

export interface LowFocusWindow {
  startLabel: string;
  endLabel: string;
  minutes: number;
  minFocus: number;
  activity: LessonActivity;
}

export function findLowFocusWindows(
  buckets: MinuteBucket[],
  threshold = 60
): LowFocusWindow[] {
  const windows: LowFocusWindow[] = [];
  let current: MinuteBucket[] = [];

  const flush = () => {
    if (current.length > 0) {
      windows.push({
        startLabel: current[0].label,
        endLabel: current[current.length - 1].label,
        minutes: current.length,
        minFocus: Math.min(...current.map((b) => b.avgFocus)),
        activity: current[0].activity,
      });
      current = [];
    }
  };

  for (const b of buckets) {
    if (b.avgFocus < threshold && b.activity !== 'break') {
      current.push(b);
    } else {
      flush();
    }
  }
  flush();
  return windows;
}

export interface MvpEvaluationMetrics {
  // 1. Accuracy vs manual observation
  manualCheckCount: number;
  maePresent: number | null;
  maeFocus: number | null;
  trendMatchPct: number | null;
  // 2. Average latency
  avgLatencyMs: number | null;
  // 3. False positive rate
  flaggedAlertCount: number;
  falsePositiveCount: number;
  falsePositiveRatePct: number | null;
}

export function computeMvpMetrics(session: SessionRecord): MvpEvaluationMetrics {
  const mc = session.manualChecks;
  const manualCheckCount = mc.length;
  const maePresent = manualCheckCount
    ? Number((mc.reduce((s, c) => s + c.absErrorPresent, 0) / manualCheckCount).toFixed(2))
    : null;
  const maeFocus = manualCheckCount
    ? Number((mc.reduce((s, c) => s + c.absErrorFocus, 0) / manualCheckCount).toFixed(1))
    : null;

  // Trend match: how often manual and AI agree on focus bucket (>=75 high / 55-74 mid / <55 low)
  const bucketOf = (v: number) => (v >= 75 ? 'high' : v >= 55 ? 'mid' : 'low');
  const trendMatchPct = manualCheckCount
    ? Math.round(
        (mc.filter((c) => bucketOf(c.manual.focus_percent) === bucketOf(c.ai.focus_percent)).length /
          manualCheckCount) *
          100
      )
    : null;

  const latencies = session.points
    .map((p) => p.latencyMs)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  const avgLatencyMs = latencies.length
    ? Math.round(latencies.reduce((s, v) => s + v, 0) / latencies.length)
    : null;

  const alertPoints = session.points.filter((p) => {
    const v = p.confirmedViolations
      ? p.confirmedViolations.phone +
        p.confirmedViolations.sleeping +
        p.confirmedViolations.talking +
        p.confirmedViolations.leaving
      : p.phone_count + p.sleeping_count + p.talking_count + p.leaving_seat_count;
    return v > 0;
  });
  const flaggedAlertCount = alertPoints.length;
  const falsePositiveCount = alertPoints.filter((p) => p.falsePositive === true).length;
  const falsePositiveRatePct =
    flaggedAlertCount > 0
      ? Math.round((falsePositiveCount / flaggedAlertCount) * 100)
      : null;

  return {
    manualCheckCount,
    maePresent,
    maeFocus,
    trendMatchPct,
    avgLatencyMs,
    flaggedAlertCount,
    falsePositiveCount,
    falsePositiveRatePct,
  };
}
