'use client';

import { Download, Printer, X } from 'lucide-react';
import type { SessionRecord } from '@/types/classroom';
import { getActivityLabel, getShiftMeta } from '@/types/classroom';
import {
  aggregatePointsByMinute,
  compareWithPreviousSessions,
  computeMvpMetrics,
  findLowFocusWindows,
  generateExecutiveSummary,
} from '@/lib/classroomAnalytics';
import { BrandLogo } from './BrandLogo';
import {
  computeSessionSummary,
  downloadCsv,
  formatDateTimeVN,
  formatSourceFull,
  formatTimeVN,
} from '@/lib/sessionExport';
import { FocusChart } from './FocusChart';

interface SessionReportModalProps {
  session: SessionRecord | null;
  savedSessions?: SessionRecord[];
  onClose: () => void;
  onStartNewSession: () => void;
  onUpdateTeacherNote?: (sessionId: string, note: string) => void;
}

export function SessionReportModal({
  session,
  savedSessions = [],
  onClose,
  onStartNewSession,
  onUpdateTeacherNote,
}: SessionReportModalProps) {
  if (!session) return null;

  const summary = computeSessionSummary(session);
  const mvp = computeMvpMetrics(session);
  const execSummary = generateExecutiveSummary(session);
  const comparison = compareWithPreviousSessions(session, savedSessions);
  const minuteBuckets = aggregatePointsByMinute(session.points);
  const lowWindows = findLowFocusWindows(minuteBuckets, 60);
  const shift = getShiftMeta(session.shiftCode);
  const mins = Math.floor(summary.durationSec / 60);
  const secs = summary.durationSec % 60;
  const formatDelta = (val: number, suffix = '') =>
    val > 0 ? `+${val}${suffix}` : `${val}${suffix}`;

  return (
    <div
      data-testid="session-report-modal"
      className="print-only-root fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4 backdrop-blur-[1px]"
    >
      <div className="print-sheet relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Top bar */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Báo cáo tổng kết phiên học</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadCsv(session)}
              data-testid="download-csv-btn"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Tải CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              data-testid="print-pdf-btn"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#334155] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1e293b]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>In / Lưu PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Đóng"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Printable content */}
        <div className="space-y-5 overflow-y-auto p-5 text-xs text-slate-800">
          <div className="border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5">
              <BrandLogo className="h-8 w-8 shrink-0" />
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  Báo cáo Camera thông minh quản lý lớp học
                </h1>
                <p className="text-slate-500">
                  Tác giả đề tài: <strong>Lưu Xuân Hoàng Nguyên</strong> · Mã phiên:{' '}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px] font-medium text-slate-700">
                    {session.id}
                  </code>
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div className="rounded bg-slate-50 p-2">
                <div className="text-slate-500">Ngày · Ca học</div>
                <div className="font-semibold text-slate-800">
                  {session.sessionDate} · {shift.name}
                </div>
                <div className="text-[10px] text-slate-400">
                  {shift.startTime}–{shift.endTime}
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2">
                <div className="text-slate-500">Lớp · Phòng</div>
                <div className="font-semibold text-slate-800">
                  {session.className || 'Chưa đặt tên lớp'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {[session.subjectName, session.roomName].filter(Boolean).join(' · ') || '—'}
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2">
                <div className="text-slate-500">Chế độ · Nguồn</div>
                <div className="font-semibold text-slate-800">
                  {session.mode === 'near' ? 'Webcam gần' : 'Toàn lớp'}
                </div>
                <div className="truncate text-[10px] text-slate-400">
                  {formatSourceFull(session.source)}
                </div>
              </div>
              <div className="rounded bg-slate-50 p-2">
                <div className="text-slate-500">Thời lượng / Mẫu</div>
                <div className="font-semibold text-slate-800">
                  {mins}p {secs}s · {summary.sampleCount} lượt
                </div>
                <div className="text-[10px] text-slate-400">
                  {formatDateTimeVN(session.startedAt)}
                </div>
              </div>
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">Hiện diện TB / Cao nhất</div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {summary.avgPresent} <span className="text-sm font-normal text-slate-400">/ {summary.maxPresent}</span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">Tập trung trung bình</div>
              <div className="mt-1 text-xl font-bold text-slate-900">{summary.avgFocus}%</div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">Hướng mặt về bảng TB</div>
              <div className="mt-1 text-xl font-bold text-slate-900">{summary.avgFacingBoard}%</div>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50/60 p-3">
              <div className="text-[11px] text-red-700">Tổng lượt vi phạm</div>
              <div className="mt-1 text-xl font-bold text-red-800">{summary.totalViolations}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
            <div className="rounded border border-slate-200 px-3 py-2">
              Điện thoại: <strong>{summary.totalPhone}</strong>
            </div>
            <div className="rounded border border-slate-200 px-3 py-2">
              Ngủ gật: <strong>{summary.totalSleeping}</strong>
            </div>
            <div className="rounded border border-slate-200 px-3 py-2">
              Nói chuyện riêng: <strong>{summary.totalTalking}</strong>
            </div>
            <div className="rounded border border-slate-200 px-3 py-2">
              Rời chỗ: <strong>{summary.totalLeaving}</strong>
            </div>
          </div>

          {/* Executive Summary (Academic Profile) */}
          <div
            data-testid="executive-summary-card"
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
          >
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Tóm tắt điều hành buổi học
            </h3>
            <ul className="space-y-1 text-[11px] leading-relaxed text-slate-700">
              {execSummary.map((line, i) => (
                <li key={i}>• {line}</li>
              ))}
            </ul>
          </div>

          {/* Multi-session Comparison */}
          {comparison && (
            <div
              data-testid="session-comparison-card"
              className="rounded-lg border border-slate-200 bg-white p-3"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  So sánh với {comparison.previousCount} buổi đã lưu trước đó
                </h3>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                  {comparison.scope === 'same_class' ? 'Cùng lớp học' : 'Toàn bộ lịch sử'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2">
                  <div className="text-[10px] text-slate-500">Tập trung TB</div>
                  <div
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      comparison.focusDelta > 0
                        ? 'text-emerald-700'
                        : comparison.focusDelta < 0
                          ? 'text-red-700'
                          : 'text-slate-800'
                    }`}
                  >
                    {formatDelta(comparison.focusDelta, '%')}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Trước đó: {comparison.prevAvgFocus}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2">
                  <div className="text-[10px] text-slate-500">Lượt tương tác</div>
                  <div
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      comparison.interactionDelta > 0
                        ? 'text-emerald-700'
                        : comparison.interactionDelta < 0
                          ? 'text-amber-700'
                          : 'text-slate-800'
                    }`}
                  >
                    {formatDelta(comparison.interactionDelta)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Trước đó: {comparison.prevTotalInteraction}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2">
                  <div className="text-[10px] text-slate-500">Lượt vi phạm</div>
                  <div
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      comparison.violationDelta < 0
                        ? 'text-emerald-700'
                        : comparison.violationDelta > 0
                          ? 'text-red-700'
                          : 'text-slate-800'
                    }`}
                  >
                    {formatDelta(comparison.violationDelta)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Trước đó: {comparison.prevTotalViolations}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3 MVP Evaluation Metrics (Report Section 5) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              3 chỉ số đánh giá MVP (theo báo cáo giai đoạn 3)
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[10px] text-slate-500">Độ chính xác / Khớp xu hướng</div>
                <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {mvp.trendMatchPct !== null ? `${mvp.trendMatchPct}%` : '—'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {mvp.manualCheckCount > 0
                    ? `${mvp.manualCheckCount} đối chiếu · MAE TT ±${mvp.maeFocus}%`
                    : 'Chưa có đối chiếu thủ công'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[10px] text-slate-500">Độ trễ cập nhật TB</div>
                <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {mvp.avgLatencyMs !== null ? `${(mvp.avgLatencyMs / 1000).toFixed(2)}s` : '—'}
                </div>
                <div className="text-[10px] text-slate-400">
                  Từ lúc chụp đến khi lên dashboard
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[10px] text-slate-500">Tỷ lệ cảnh báo giả</div>
                <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {mvp.falsePositiveRatePct !== null ? `${mvp.falsePositiveRatePct}%` : '—'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {mvp.flaggedAlertCount > 0
                    ? `${mvp.falsePositiveCount}/${mvp.flaggedAlertCount} cảnh báo đánh dấu giả`
                    : 'Chưa phát sinh cảnh báo'}
                </div>
              </div>
            </div>
          </div>

          {/* Low-focus sustained windows */}
          {lowWindows.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
              <h3 className="mb-1.5 text-xs font-semibold text-amber-900">
                Khoảng thời gian tập trung giảm (&lt; 60%)
              </h3>
              <ul className="space-y-1 text-[11px] text-amber-900">
                {lowWindows.map((w, i) => (
                  <li key={`${w.startLabel}-${i}`}>
                    • <strong>{w.startLabel} – {w.endLabel}</strong> ({w.minutes} phút, thấp nhất{' '}
                    <strong>{w.minFocus}%</strong>) · Hoạt động: {getActivityLabel(w.activity)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Chart */}
          <div>
            <h3 className="mb-2 text-xs font-semibold text-slate-800">Diễn biến tập trung theo thời gian</h3>
            <FocusChart points={session.points} height={170} />
          </div>

          {/* Lecturer Note */}
          <div className="rounded-lg border border-slate-200 bg-white p-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-800">
                Ghi chú cuối buổi của giảng viên
              </span>
              <textarea
                rows={2}
                value={session.teacherNote ?? ''}
                onChange={(e) => onUpdateTeacherNote?.(session.id, e.target.value)}
                placeholder="Ví dụ: Phần giải thích thuật toán lúc 09:50 lớp giảm tập trung, buổi sau nên chèn ví dụ trực quan..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#334155] focus:outline-none"
              />
            </label>
          </div>

          {/* Manual Comparison */}
          {session.manualChecks.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-800">
                Đối chiếu quan sát thủ công (MAE hiện diện: {summary.maePresent}, MAE tập trung: {summary.maeFocus}%)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">Thời điểm</th>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">Thủ công</th>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">AI</th>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">Sai lệch</th>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {session.manualChecks.map((c) => (
                      <tr key={c.id} className="border-b border-slate-100 last:border-0">
                        <td className="px-2.5 py-1.5">{formatTimeVN(c.timestamp)}</td>
                        <td className="px-2.5 py-1.5">
                          {c.manual.present_count} ng · {c.manual.focus_percent}%
                        </td>
                        <td className="px-2.5 py-1.5">
                          {c.ai.present_count} ng · {c.ai.focus_percent}%
                        </td>
                        <td className="px-2.5 py-1.5">
                          ±{c.absErrorPresent} ng · ±{c.absErrorFocus}%
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-500">{c.manual.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Event Table */}
          {session.points.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-800">Chi tiết các lần phân tích</h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">Giờ</th>
                      <th className="border-b border-slate-200 px-2 py-1.5">HD</th>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">Tập trung</th>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">ĐT/Ngủ/NC/RC</th>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">Nhận xét</th>
                    </tr>
                  </thead>
                  <tbody>
                    {session.points.map((p) => (
                      <tr key={p.id} className="border-b border-slate-100 last:border-0">
                        <td className="whitespace-nowrap px-2.5 py-1.5">{formatTimeVN(p.timestamp)}</td>
                        <td className="px-2.5 py-1.5">{p.present_count}</td>
                        <td className="px-2.5 py-1.5">{p.focus_percent}%</td>
                        <td className="px-2.5 py-1.5">
                          {p.phone_count}/{p.sleeping_count}/{p.talking_count}/{p.leaving_seat_count}
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-600">{p.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Academic Signature Footer */}
          <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 text-[11px] text-slate-600">
            <div className="space-y-6">
              <div>
                <div className="font-semibold text-slate-800">Giảng viên phụ trách</div>
                <div className="text-[10px] text-slate-400">(Ký và ghi rõ họ tên)</div>
              </div>
              <div className="border-b border-dotted border-slate-300 pt-4" />
            </div>
            <div className="space-y-6 text-right">
              <div>
                <div className="font-semibold text-slate-800">Xác nhận hệ thống</div>
                <div className="text-[10px] text-slate-400">
                  Ngày xuất: {formatDateTimeVN(new Date().toISOString())}
                </div>
              </div>
              <div className="text-[10px] text-slate-500">
                Tác giả đề tài: <strong>Lưu Xuân Hoàng Nguyên</strong> · Mã phiên: {session.id}
              </div>
            </div>
          </div>

          <p className="border-t border-slate-200 pt-2 text-[10px] text-slate-400">
            Lưu ý: Báo cáo không chứa API key và không chứa hình ảnh sinh viên. Số liệu tổng hợp chỉ phục vụ cải thiện chất lượng giảng dạy, không dùng để kỷ luật, trừ điểm hay xếp hạng sinh viên.
          </p>
        </div>

        {/* Bottom action */}
        <div className="no-print flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartNewSession();
            }}
            className="rounded-lg bg-[#334155] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e293b]"
          >
            Bắt đầu phiên mới
          </button>
        </div>
      </div>
    </div>
  );
}
