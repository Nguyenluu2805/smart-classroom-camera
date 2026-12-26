'use client';

import {
  AlertTriangle,
  ArrowDown,
  Clock,
  Compass,
  Hand,
  MessageSquareWarning,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import type { AnalysisResult } from '@/types/classroom';
import { formatTimeVN } from '@/lib/sessionExport';

interface MetricsPanelProps {
  latest: AnalysisResult | null;
  lastUpdated: string | null;
  sampleCount: number;
  stageLabel?: string | null;
  isRefining?: boolean;
}

export function MetricsPanel({
  latest,
  lastUpdated,
  sampleCount,
  stageLabel,
  isRefining = false,
}: MetricsPanelProps) {
  const present = latest ? latest.present_count : null;
  const focus = latest ? latest.focus_percent : null;
  const facing = latest ? latest.facing_board_percent : null;
  const headDown = latest ? latest.head_down_count : null;
  const handRaise = latest ? latest.hand_raise_count : null;
  const phone = latest ? latest.phone_count : 0;
  const sleeping = latest ? latest.sleeping_count : 0;
  const talking = latest ? latest.talking_count : 0;
  const leaving = latest ? latest.leaving_seat_count : 0;

  const hasPhoneOrSleep = latest !== null && (phone > 0 || sleeping > 0);
  const hasTalkOrLeave = latest !== null && (talking > 0 || leaving > 0);

  // Circular SVG ring math
  const ringSize = 104;
  const strokeWidth = 8;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedFocus = focus !== null ? Math.max(0, Math.min(100, focus)) : 0;
  const dashOffset =
    focus !== null ? circumference * (1 - clampedFocus / 100) : circumference;

  const ringStrokeColor =
    focus === null
      ? '#cbd5e1'
      : focus >= 75
        ? '#059669'
        : focus >= 50
          ? '#334155'
          : '#d97706';

  return (
    <div className="studio-card flex flex-col gap-3 rounded-2xl p-4 sm:p-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-slate-900">
          Chỉ số lớp học
        </h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100/90 px-2 py-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
          <Clock className="h-3 w-3" />
          {lastUpdated ? formatTimeVN(lastUpdated) : 'Chưa cập nhật'}
        </span>
      </div>

      {/* Hero Bento Card: Circular Focus Ring + Present + Facing Board Bar */}
      <div className="flex items-center gap-4 rounded-xl border border-slate-200/80 bg-gradient-to-b from-slate-50/90 to-white p-3.5 sm:gap-5 sm:p-4">
        {/* Circular Progress Ring */}
        <div className="relative shrink-0" style={{ width: ringSize, height: ringSize }}>
          <svg
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            className="-rotate-90"
            role="img"
            aria-label={focus !== null ? `Tập trung ${focus}%` : 'Chưa có dữ liệu tập trung'}
          >
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={strokeWidth}
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold tracking-[-0.03em] text-slate-900 tabular-nums">
              {focus !== null ? `${focus}%` : '—'}
            </span>
            <span className="text-[10px] font-medium text-slate-500">Tập trung</span>
          </div>
        </div>

        {/* Right Side Stacked KPIs */}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <Users className="h-3.5 w-3.5 text-[#334155]" />
              <span>Hiện diện</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-[-0.03em] text-slate-900 tabular-nums">
                {present !== null ? present : '—'}
              </span>
              {present !== null && (
                <span className="text-[11px] font-medium text-slate-400">người</span>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                <Compass className="h-3.5 w-3.5 text-[#334155]" />
                Hướng về bảng
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {facing !== null ? `${facing}%` : '—'}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-[#334155] transition-all duration-700 ease-out"
                style={{ width: `${facing !== null ? Math.max(0, Math.min(100, facing)) : 0}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Posture Bento Row */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/55 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <ArrowDown className="h-3.5 w-3.5 text-slate-400" />
            <span>Cúi đầu</span>
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 tabular-nums">
            {headDown !== null ? headDown : '—'}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/55 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <Hand className="h-3.5 w-3.5 text-slate-400" />
            <span>Giơ tay</span>
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 tabular-nums">
            {handRaise !== null ? handRaise : '—'}
          </span>
        </div>
      </div>

      {/* Violation Alert Bento Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div
          data-testid="violation-phone-sleep"
          className={`rounded-xl border p-3 transition-all ${
            hasPhoneOrSleep
              ? 'border-red-300/90 bg-red-50/90 text-red-950 ring-1 ring-red-200/60'
              : 'border-slate-200/80 bg-white text-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium">
              <Smartphone
                className={`h-3.5 w-3.5 shrink-0 ${hasPhoneOrSleep ? 'text-red-600' : 'text-slate-400'}`}
              />
              <span className="truncate">Điện thoại / Ngủ gật</span>
            </div>
            {hasPhoneOrSleep && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                <AlertTriangle className="h-2.5 w-2.5" />
                Cảnh báo
              </span>
            )}
          </div>
          <div className="mt-1.5 text-lg font-bold tracking-tight tabular-nums">
            {latest !== null ? `${phone} / ${sleeping}` : '—'}
          </div>
        </div>

        <div
          data-testid="violation-talk-leave"
          className={`rounded-xl border p-3 transition-all ${
            hasTalkOrLeave
              ? 'border-amber-300/90 bg-amber-50/90 text-amber-950 ring-1 ring-amber-200/60'
              : 'border-slate-200/80 bg-white text-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium">
              <MessageSquareWarning
                className={`h-3.5 w-3.5 shrink-0 ${hasTalkOrLeave ? 'text-amber-600' : 'text-slate-400'}`}
              />
              <span className="truncate">Nói chuyện / Rời chỗ</span>
            </div>
            {hasTalkOrLeave && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                <AlertTriangle className="h-2.5 w-2.5" />
                Lưu ý
              </span>
            )}
          </div>
          <div className="mt-1.5 text-lg font-bold tracking-tight tabular-nums">
            {latest !== null ? `${talking} / ${leaving}` : '—'}
          </div>
        </div>
      </div>

      {/* AI Insight Card */}
      <div className="rounded-xl border border-slate-200/80 bg-slate-50/85 p-3.5">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#334155]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Nhận xét AI</span>
          </div>
          <div className="flex items-center gap-1.5">
            {stageLabel && (
              <span
                data-testid="analysis-stage-pill"
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  isRefining
                    ? 'border border-amber-200 bg-amber-50 text-amber-800'
                    : 'border border-slate-200 bg-white text-slate-600'
                }`}
              >
                {isRefining && (
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
                )}
                {stageLabel}
              </span>
            )}
            {sampleCount > 0 && (
              <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                #{sampleCount}
              </span>
            )}
          </div>
        </div>
        <p data-testid="ai-summary" className="text-xs leading-relaxed text-slate-800">
          {latest
            ? latest.summary
            : 'Chưa có dữ liệu. Bật camera hoặc chọn Demo rồi bấm bắt đầu để AI phân tích khung hình thật.'}
        </p>
        {latest?.suggestion && (
          <p className="mt-2 border-t border-slate-200/75 pt-2 text-[11px] leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-700">Gợi ý:</span> {latest.suggestion}
          </p>
        )}
      </div>

      <p className="px-0.5 text-[11px] leading-relaxed text-slate-400">
        Chỉ số chỉ hỗ trợ cải thiện giảng dạy, tuyệt đối không dùng để kỷ luật, trừ điểm hay xếp hạng sinh viên.
      </p>
    </div>
  );
}
