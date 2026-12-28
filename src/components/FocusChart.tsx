'use client';

import type { MetricPoint } from '@/types/classroom';
import { formatTimeVN } from '@/lib/sessionExport';

interface FocusChartProps {
  points: MetricPoint[];
  height?: number;
}

export function FocusChart({ points, height = 180 }: FocusChartProps) {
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

  const width = 560;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const xFor = (idx: number) =>
    points.length === 1 ? padL + innerW / 2 : padL + (idx / (points.length - 1)) * innerW;
  const yFor = (val: number) => padT + ((100 - Math.max(0, Math.min(100, val))) / 100) * innerH;

  const focusPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.focus_percent).toFixed(1)}`)
    .join(' ');
  const facingPath = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.facing_board_percent).toFixed(1)}`
    )
    .join(' ');

  const ticks = [0, 50, 100];
  const firstLabel = formatTimeVN(points[0].timestamp);
  const lastLabel = formatTimeVN(points[points.length - 1].timestamp);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-[#334155]" />
          Tập trung (%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-slate-400" />
          Hướng về bảng (%)
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible rounded-lg border border-slate-200 bg-white"
        role="img"
        aria-label="Biểu đồ tập trung và hướng mặt về bảng theo thời gian"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              y1={yFor(t)}
              x2={width - padR}
              y2={yFor(t)}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={yFor(t) + 3.5}
              textAnchor="end"
              fontSize="10"
              fill="#64748b"
            >
              {t}%
            </text>
          </g>
        ))}

        {points.length > 1 && (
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

        {points.map((p, i) => (
          <g key={p.id}>
            <circle cx={xFor(i)} cy={yFor(p.facing_board_percent)} r="2.5" fill="#94a3b8" />
            <circle cx={xFor(i)} cy={yFor(p.focus_percent)} r="3.5" fill="#334155" />
          </g>
        ))}

        <text x={padL} y={height - 8} fontSize="10" fill="#64748b">
          {firstLabel}
        </text>
        {points.length > 1 && (
          <text x={width - padR} y={height - 8} textAnchor="end" fontSize="10" fill="#64748b">
            {lastLabel}
          </text>
        )}
      </svg>
    </div>
  );
}
