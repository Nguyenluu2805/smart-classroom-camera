'use client';

import type { MetricPoint } from '@/types/classroom';
import { aggregatePointsByMinute } from '@/lib/classroomAnalytics';
import { formatTimeVN } from '@/lib/sessionExport';

interface FocusChartProps {
  points: MetricPoint[];
  height?: number;
  threshold?: number;
}

export function FocusChart({ points, height = 185, threshold = 60 }: FocusChartProps) {
  if (points.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500"
        style={{ height }}
      >
        Chưa có dữ liệu theo thời gian để vẽ biểu đồ.
      </div>
    );
  }

  // Automatically aggregate by minute once data spans >= 2 distinct minutes (per Report Section 2.2)
  const buckets = aggregatePointsByMinute(points);
  const useMinutes = buckets.length >= 2;

  const series = useMinutes
    ? buckets.map((b) => ({
        key: b.minuteKey,
        label: b.label,
        focus: b.avgFocus,
        facing: b.avgFacing,
      }))
    : points.map((p) => ({
        key: p.id,
        label: formatTimeVN(p.timestamp),
        focus: p.focus_percent,
        facing: p.facing_board_percent,
      }));

  const width = 560;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const xFor = (idx: number) =>
    series.length === 1 ? padL + innerW / 2 : padL + (idx / (series.length - 1)) * innerW;
  const yFor = (val: number) => padT + ((100 - Math.max(0, Math.min(100, val))) / 100) * innerH;

  const focusPath = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.focus).toFixed(1)}`)
    .join(' ');
  const facingPath = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.facing).toFixed(1)}`)
    .join(' ');

  const ticks = [0, 60, 100];
  const firstLabel = series[0].label;
  const lastLabel = series[series.length - 1].label;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-[#334155]" />
            Tập trung (%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-slate-400" />
            Hướng bảng (%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t border-dashed border-amber-500" />
            Ngưỡng {threshold}%
          </span>
        </div>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
          {useMinutes ? `Tổng hợp ${buckets.length} phút` : `${points.length} mẫu đầu`}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible rounded-lg border border-slate-200 bg-white"
        role="img"
        aria-label="Biểu đồ tập trung và hướng mặt về bảng theo thời gian"
      >
        {/* Low-focus zone shading under threshold */}
        <rect
          x={padL}
          y={yFor(threshold)}
          width={innerW}
          height={yFor(0) - yFor(threshold)}
          fill="rgba(245, 158, 11, 0.06)"
        />

        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              y1={yFor(t)}
              x2={width - padR}
              y2={yFor(t)}
              stroke={t === threshold ? '#f59e0b' : '#e2e8f0'}
              strokeWidth="1"
              strokeDasharray={t === threshold ? '5 4' : undefined}
            />
            <text
              x={padL - 6}
              y={yFor(t) + 3.5}
              textAnchor="end"
              fontSize="10"
              fill={t === threshold ? '#b45309' : '#64748b'}
            >
              {t}%
            </text>
          </g>
        ))}

        {series.length > 1 && (
          <>
            <path
              d={facingPath}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="1.75"
              strokeDasharray="4 4"
            />
            <path d={focusPath} fill="none" stroke="#334155" strokeWidth="2.25" />
          </>
        )}

        {series.map((p, i) => (
          <g key={p.key}>
            <circle cx={xFor(i)} cy={yFor(p.facing)} r="2.2" fill="#94a3b8" />
            <circle
              cx={xFor(i)}
              cy={yFor(p.focus)}
              r="3.5"
              fill={p.focus < threshold ? '#d97706' : '#334155'}
            />
          </g>
        ))}

        <text x={padL} y={height - 8} fontSize="10" fill="#64748b">
          {firstLabel}
        </text>
        {series.length > 1 && (
          <text x={width - padR} y={height - 8} textAnchor="end" fontSize="10" fill="#64748b">
            {lastLabel}
          </text>
        )}
      </svg>
    </div>
  );
}
