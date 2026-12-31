'use client';

import {
  AlertTriangle,
  ArrowDown,
  Clock,
  Compass,
  Eye,
  Hand,
  MessageSquareWarning,
  PenLine,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import type { AnalysisResult, ConfirmedViolations } from '@/types/classroom';
import { getClassStatusSummary } from '@/lib/classroomAnalytics';
import { formatTimeVN } from '@/lib/sessionExport';

interface MetricsPanelProps {
  latest: AnalysisResult | null;
  lastUpdated: string | null;
  sampleCount: number;
  stageLabel?: string | null;
  isRefining?: boolean;
  lastLatencyMs?: number | null;
  confirmedViolations?: ConfirmedViolations | null;
  monitoringViolations?: ConfirmedViolations | null;
  persistenceCycles?: number;
}

const CONF_LABELS: Record<'high' | 'medium' | 'low', { text: string; cls: string }> = {
  high: { text: 'Tin cậy cao', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
  medium: { text: 'Tin cậy TB', cls: 'bg-amber-50 text-amber-800 border-amber-200/80' },
  low: { text: 'Tin cậy thấp', cls: 'bg-red-50 text-red-700 border-red-200/80' },
};

export function MetricsPanel({
  latest,
  lastUpdated,
  sampleCount,
  stageLabel,
  isRefining = false,
  lastLatencyMs = null,
  confirmedViolations = null,
  monitoringViolations = null,
  persistenceCycles = 2,
}: MetricsPanelProps) {
  const present = latest ? latest.present_count : null;
  const focus = latest ? latest.focus_percent : null;
  const facing = latest ? latest.facing_board_percent : null;
  const noteTaking = latest ? latest.note_taking_count ?? 0 : null;
  const interaction = latest ? latest.interaction_count ?? latest.hand_raise_count : null;
  const headDown = latest ? latest.head_down_count : null;

  const phone = latest ? latest.phone_count : 0;
  const sleeping = latest ? latest.sleeping_count : 0;
  const talking = latest ? latest.talking_count : 0;
  const leaving = latest ? latest.leaving_seat_count : 0;

  // Temporal persistence separation (TC04 / TC05 / Rule 2)
  const confPhone = confirmedViolations ? confirmedViolations.phone : phone;
  const confSleep = confirmedViolations ? confirmedViolations.sleeping : sleeping;
  const confTalk = confirmedViolations ? confirmedViolations.talking : talking;
  const confLeave = confirmedViolations ? confirmedViolations.leaving : leaving;

  const monPhoneSleep = monitoringViolations
    ? monitoringViolations.phone + monitoringViolations.sleeping
    : 0;
  const monTalkLeave = monitoringViolations
    ? monitoringViolations.talking + monitoringViolations.leaving
    : 0;

  const confirmedPhoneOrSleep = latest !== null && (confPhone > 0 || confSleep > 0);
  const confirmedTalkOrLeave = latest !== null && (confTalk > 0 || confLeave > 0);
  const monitoringPhoneOrSleep = latest !== null && !confirmedPhoneOrSleep && monPhoneSleep > 0;
  const monitoringTalkOrLeave = latest !== null && !confirmedTalkOrLeave && monTalkLeave > 0;

  const confirmedTotal = confPhone + confSleep + confTalk + confLeave;
  const driverStatus = getClassStatusSummary(latest, confirmedTotal);

  const confMeta = latest?.confidence_level ? CONF_LABELS[latest.confidence_level] : null;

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
      : latest?.confidence_level === 'low'
        ? '#f59e0b'
        : focus >= 75
          ? '#059669'
          : focus >= 55
            ? '#334155'
            : '#d97706';

  const statusToneCls =
    driverStatus.tone === 'good'
      ? 'border-emerald-200/80 bg-emerald-50/75 text-emerald-900'
      : driverStatus.tone === 'alert'
        ? 'border-red-200/85 bg-red-50/80 text-red-900'
        : driverStatus.tone === 'warn'
          ? 'border-amber-200/85 bg-amber-50/80 text-amber-900'
          : 'border-slate-200/75 bg-slate-50/70 text-slate-600';

  const statusDotCls =
    driverStatus.tone === 'good'
      ? 'bg-emerald-500'
      : driverStatus.tone === 'alert'
        ? 'bg-red-500'
        : driverStatus.tone === 'warn'
          ? 'bg-amber-500'
          : 'bg-slate-400';

  return (
    <div className="studio-card flex flex-col gap-3 rounded-2xl p-4 sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-slate-900">
          Chỉ số lớp học
        </h2>
        <div className="flex items-center gap-1.5">
          {confMeta && (
            <span
              data-testid="confidence-badge"
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${confMeta.cls}`}
              title={latest?.confidence_reason || ''}
            >
              {confMeta.text}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100/90 px-2 py-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
            <Clock className="h-3 w-3" />
            {lastUpdated ? formatTimeVN(lastUpdated) : 'Chưa cập nhật'}
            {lastLatencyMs ? ` · ${(lastLatencyMs / 1000).toFixed(1)}s` : ''}
          </span>
        </div>
      </div>

      {/* 3-level Driver Status Banner (Report Sections 1 & 3.4) */}
      <div
        data-testid="driver-status-banner"
        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${statusToneCls}`}
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotCls}`} />
        <div className="min-w-0 flex-1">
          <span className="font-semibold">{driverStatus.label}</span>
          <span className="ml-1.5 text-[11px] opacity-85">{driverStatus.hint}</span>
        </div>
      </div>

      {/* Low-confidence advisory (TC06) */}
      {latest?.confidence_level === 'low' && latest.confidence_reason && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{latest.confidence_reason}</span>
        </div>
      )}

      {/* Hero Bento Card: Circular Focus Ring + Present + Facing Board Bar */}
      <div className="flex items-center gap-4 rounded-xl border border-slate-200/80 bg-gradient-to-b from-slate-50/90 to-white p-3.5 sm:gap-5 sm:p-4">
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

      {/* Posture & Engagement Bento Row (TC02: Ghi chép separated from Cúi đầu xao nhãng) */}
      <div className="grid grid-cols-3 gap-2">
        <div
          className="rounded-xl border border-slate-200/80 bg-slate-50/55 px-2.5 py-2"
          title="Cúi xuống ghi bài được tính là tập trung"
        >
          <div className="flex items-center gap-1 text-[10px] font-medium text-emerald-700">
            <PenLine className="h-3 w-3" />
            <span>Ghi chép</span>
          </div>
          <div className="mt-1 text-lg font-bold tracking-tight text-slate-900 tabular-nums">
            {noteTaking !== null ? noteTaking : '—'}
          </div>
        </div>

        <div
          className="rounded-xl border border-slate-200/80 bg-slate-50/55 px-2.5 py-2"
          title="Giơ tay, phát biểu và thảo luận tích cực"
        >
          <div className="flex items-center gap-1 text-[10px] font-medium text-slate-600">
            <Hand className="h-3 w-3 text-[#334155]" />
            <span>Tương tác</span>
          </div>
          <div className="mt-1 text-lg font-bold tracking-tight text-slate-900 tabular-nums">
            {interaction !== null ? interaction : '—'}
          </div>
        </div>

        <div
          className="rounded-xl border border-slate-200/80 bg-slate-50/55 px-2.5 py-2"
          title="Cúi đầu xao nhãng (không ghi bài)"
        >
          <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500">
            <ArrowDown className="h-3 w-3 text-slate-400" />
            <span>Cúi đầu</span>
          </div>
          <div className="mt-1 text-lg font-bold tracking-tight text-slate-900 tabular-nums">
            {headDown !== null ? headDown : '—'}
          </div>
        </div>
      </div>

      {/* Violation Alert Bento Cards with Temporal Persistence (TC04/TC05) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div
          data-testid="violation-phone-sleep"
          className={`rounded-xl border p-3 transition-all ${
            confirmedPhoneOrSleep
              ? 'border-red-300/90 bg-red-50/90 text-red-950 ring-1 ring-red-200/60'
              : monitoringPhoneOrSleep
                ? 'border-amber-200/90 bg-amber-50/60 text-amber-950'
                : 'border-slate-200/80 bg-white text-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium">
              <Smartphone
                className={`h-3.5 w-3.5 shrink-0 ${
                  confirmedPhoneOrSleep
                    ? 'text-red-600'
                    : monitoringPhoneOrSleep
                      ? 'text-amber-600'
                      : 'text-slate-400'
                }`}
              />
              <span className="truncate">Điện thoại / Ngủ gật</span>
            </div>
            {confirmedPhoneOrSleep && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                <AlertTriangle className="h-2.5 w-2.5" />
                Cảnh báo
              </span>
            )}
            {monitoringPhoneOrSleep && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                <Eye className="h-2.5 w-2.5" />
                Theo dõi ({persistenceCycles} chu kỳ)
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
            confirmedTalkOrLeave
              ? 'border-amber-300/90 bg-amber-50/90 text-amber-950 ring-1 ring-amber-200/60'
              : monitoringTalkOrLeave
                ? 'border-slate-300 bg-slate-50 text-slate-800'
                : 'border-slate-200/80 bg-white text-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium">
              <MessageSquareWarning
                className={`h-3.5 w-3.5 shrink-0 ${
                  confirmedTalkOrLeave ? 'text-amber-600' : 'text-slate-400'
                }`}
              />
              <span className="truncate">Nói chuyện / Rời chỗ</span>
            </div>
            {confirmedTalkOrLeave && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                <AlertTriangle className="h-2.5 w-2.5" />
                Lưu ý
              </span>
            )}
            {monitoringTalkOrLeave && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                <Eye className="h-2.5 w-2.5" />
                Theo dõi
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
