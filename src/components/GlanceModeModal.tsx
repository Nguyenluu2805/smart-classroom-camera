'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, Hand, ShieldAlert, Users, X } from 'lucide-react';
import type {
  AnalysisResult,
  ConfirmedViolations,
  MetricPoint,
  SessionContextInfo,
  SystemStatus,
} from '@/types/classroom';
import { STATUS_LABELS, getShiftMeta } from '@/types/classroom';
import { getClassStatusSummary } from '@/lib/classroomAnalytics';
import { BrandLogo } from './BrandLogo';

interface GlanceModeModalProps {
  open: boolean;
  onClose: () => void;
  latest: AnalysisResult | null;
  points: MetricPoint[];
  confirmedViolations: ConfirmedViolations | null;
  status: SystemStatus;
  sessionInfo: SessionContextInfo;
  lastUpdated: string | null;
}

const LOW_FOCUS_THRESHOLD = 60;
const SUSTAINED_LOW_MS = 120_000; // 2 minutes
const CHIME_COOLDOWN_MS = 180_000; // 3 minutes

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(659.25, now + 0.16); // E5
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Web Audio blocked or unavailable
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([120, 80, 120]);
    }
  } catch {
    // ignore
  }
}

export function GlanceModeModal({
  open,
  onClose,
  latest,
  points,
  confirmedViolations,
  status,
  sessionInfo,
  lastUpdated,
}: GlanceModeModalProps) {
  const [alertEnabled, setAlertEnabled] = useState(false); // OFF by default
  const lastChimeAtRef = useRef<number>(0);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !alertEnabled || points.length < 2) return;
    const latestPt = points[points.length - 1];
    if (latestPt.focus_percent >= LOW_FOCUS_THRESHOLD) return;

    const latestTs = new Date(latestPt.timestamp).getTime();
    let earliestLowTs = latestTs;
    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i];
      if (p.focus_percent < LOW_FOCUS_THRESHOLD && p.activity !== 'break') {
        earliestLowTs = new Date(p.timestamp).getTime();
      } else {
        break;
      }
    }

    const sustainedMs = latestTs - earliestLowTs;
    const now = Date.now();
    if (sustainedMs >= SUSTAINED_LOW_MS && now - lastChimeAtRef.current >= CHIME_COOLDOWN_MS) {
      lastChimeAtRef.current = now;
      playGentleChime();
    }
  }, [open, alertEnabled, points]);

  if (!open) return null;

  const confirmedTotal = confirmedViolations
    ? confirmedViolations.phone +
      confirmedViolations.sleeping +
      confirmedViolations.talking +
      confirmedViolations.leaving
    : 0;

  const summary = getClassStatusSummary(latest, confirmedTotal);
  const focus = latest ? Math.max(0, Math.min(100, latest.focus_percent)) : null;
  const shift = getShiftMeta(sessionInfo.shiftCode);

  const ringRadius = 76;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    focus !== null ? ringCircumference * (1 - focus / 100) : ringCircumference;

  const toneStyles = {
    good: {
      stroke: '#059669',
      badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      dot: 'bg-emerald-500',
      card: 'border-emerald-200/80 bg-emerald-50/40',
    },
    warn: {
      stroke: '#d97706',
      badge: 'border-amber-200 bg-amber-50 text-amber-800',
      dot: 'bg-amber-500',
      card: 'border-amber-200/80 bg-amber-50/40',
    },
    alert: {
      stroke: '#dc2626',
      badge: 'border-red-200 bg-red-50 text-red-800',
      dot: 'bg-red-500',
      card: 'border-red-200/80 bg-red-50/40',
    },
    muted: {
      stroke: '#94a3b8',
      badge: 'border-slate-200 bg-slate-100 text-slate-600',
      dot: 'bg-slate-400',
      card: 'border-slate-200 bg-slate-50',
    },
  }[summary.tone];

  const interactionCount = latest
    ? latest.interaction_count ?? latest.hand_raise_count
    : 0;

  return (
    <div
      data-testid="glance-mode-modal"
      className="no-print fixed inset-0 z-50 flex flex-col bg-[#f4f6f9]/95 backdrop-blur-md"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/80 px-5 py-3.5 sm:px-8">
        <div className="flex items-center gap-3">
          <BrandLogo className="h-8 w-8 shrink-0 rounded-lg" />
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Theo dõi từ xa · {sessionInfo.className || 'Lớp học hiện tại'}
            </div>
            <div className="text-[11px] text-slate-500">
              {shift.name} ({shift.startTime}–{shift.endTime}) · {STATUS_LABELS[status]}
              {lastUpdated ? ` · Cập nhật ${lastUpdated}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAlertEnabled((v) => !v)}
            data-testid="glance-alert-toggle"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              alertEnabled
                ? 'border-[#334155] bg-[#334155] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {alertEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
            <span>{alertEnabled ? 'Đang bật nhắc nhẹ' : 'Nhắc nhẹ: Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            data-testid="glance-close-btn"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            <span>Thoát</span>
          </button>
        </div>
      </div>

      {/* Main Centered Distance-Readable Card */}
      <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-2xl rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.16)] sm:p-10">
          <div className="flex flex-col items-center text-center">
            {/* Status Pill */}
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold ${toneStyles.badge}`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${toneStyles.dot}`} />
              {summary.label}
            </span>

            {/* Giant SVG Ring */}
            <div className="relative my-6 flex h-[180px] w-[180px] items-center justify-center">
              <svg
                width="180"
                height="180"
                viewBox="0 0 180 180"
                className="-rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="90"
                  cy="90"
                  r={ringRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="14"
                />
                <circle
                  cx="90"
                  cy="90"
                  r={ringRadius}
                  fill="none"
                  stroke={toneStyles.stroke}
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 0.6s ease, stroke 0.3s ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="text-5xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {focus !== null ? `${focus}%` : '—'}
                </div>
                <div className="mt-1 text-xs font-medium uppercase tracking-wider text-slate-500">
                  Tập trung
                </div>
              </div>
            </div>

            {/* 3 Large KPI Cards */}
            <div className="grid w-full grid-cols-3 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500">
                  <Users className="h-3.5 w-3.5" />
                  <span>Hiện diện</span>
                </div>
                <div className="mt-1.5 text-3xl font-bold text-slate-900 tabular-nums">
                  {latest ? latest.present_count : '—'}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500">
                  <Hand className="h-3.5 w-3.5" />
                  <span>Tương tác</span>
                </div>
                <div className="mt-1.5 text-3xl font-bold text-slate-900 tabular-nums">
                  {latest ? interactionCount : '—'}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Cảnh báo</span>
                </div>
                <div
                  className={`mt-1.5 text-3xl font-bold tabular-nums ${
                    confirmedTotal > 0 ? 'text-red-700' : 'text-slate-900'
                  }`}
                >
                  {latest ? confirmedTotal : '—'}
                </div>
              </div>
            </div>

            {/* 1-line Action Hint */}
            <div
              className={`mt-6 w-full rounded-2xl border px-5 py-3.5 text-sm font-medium text-slate-800 ${toneStyles.card}`}
            >
              {latest?.suggestion?.trim() || summary.hint}
            </div>

            <p className="mt-4 text-[11px] text-slate-400">
              Khi bật nhắc nhẹ, hệ thống chỉ phát chuông êm khi mức tập trung duy trì dưới 60% liên tục từ 2 phút trở lên.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
