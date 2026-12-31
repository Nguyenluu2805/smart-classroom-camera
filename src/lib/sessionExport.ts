import type { ManualCheckRecord, SessionRecord, TestCaseRecord } from '@/types/classroom';
import {
  SOURCE_LABELS,
  DEMO_SCENARIO_LABELS,
  getActivityLabel,
  getShiftMeta,
  isDemoSource,
} from '@/types/classroom';
import {
  computeMvpMetrics,
  generateExecutiveSummary,
  type MvpEvaluationMetrics,
} from './classroomAnalytics';

export function formatTimeVN(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatDateTimeVN(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatSourceFull(source: SessionRecord['source']): string {
  if (isDemoSource(source)) {
    return `${SOURCE_LABELS[source]} (${DEMO_SCENARIO_LABELS[source]})`;
  }
  return SOURCE_LABELS[source];
}

export function computeSessionSummary(session: SessionRecord) {
  const pts = session.points;
  const count = pts.length;

  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

  const avgPresent = avg(pts.map((p) => p.present_count));
  const maxPresent = pts.length ? Math.max(...pts.map((p) => p.present_count)) : 0;
  const avgFocus = avg(pts.map((p) => p.focus_percent));
  const avgFacingBoard = avg(pts.map((p) => p.facing_board_percent));

  const totalNoteTaking = pts.reduce((a, p) => a + (p.note_taking_count ?? 0), 0);
  const totalInteraction = pts.reduce(
    (a, p) => a + (p.interaction_count ?? p.hand_raise_count),
    0
  );
  const totalHeadDown = pts.reduce((a, p) => a + p.head_down_count, 0);
  const totalHandRaise = pts.reduce((a, p) => a + p.hand_raise_count, 0);
  const totalPhone = pts.reduce((a, p) => a + p.phone_count, 0);
  const totalSleeping = pts.reduce((a, p) => a + p.sleeping_count, 0);
  const totalTalking = pts.reduce((a, p) => a + p.talking_count, 0);
  const totalLeaving = pts.reduce((a, p) => a + p.leaving_seat_count, 0);
  const totalViolations = totalPhone + totalSleeping + totalTalking + totalLeaving;

  const startMs = new Date(session.startedAt).getTime();
  const endMs = session.endedAt ? new Date(session.endedAt).getTime() : Date.now();
  const durationSec = Math.max(0, Math.round((endMs - startMs) / 1000));

  const manualCount = session.manualChecks.length;
  const maePresent = manualCount
    ? Number(
        (
          session.manualChecks.reduce((a, c) => a + c.absErrorPresent, 0) / manualCount
        ).toFixed(2)
      )
    : null;
  const maeFocus = manualCount
    ? Number(
        (
          session.manualChecks.reduce((a, c) => a + c.absErrorFocus, 0) / manualCount
        ).toFixed(2)
      )
    : null;

  return {
    sampleCount: count,
    durationSec,
    avgPresent,
    maxPresent,
    avgFocus,
    avgFacingBoard,
    totalNoteTaking,
    totalInteraction,
    totalHeadDown,
    totalHandRaise,
    totalPhone,
    totalSleeping,
    totalTalking,
    totalLeaving,
    totalViolations,
    maePresent,
    maeFocus,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildSessionCsv(session: SessionRecord): string {
  const summary = computeSessionSummary(session);
  const mvp = computeMvpMetrics(session);
  const shift = getShiftMeta(session.shiftCode);
  const lines: string[] = [];

  lines.push('BÁO CÁO BUỔI HỌC - CAMERA THÔNG MINH QUẢN LÝ LỚP HỌC');
  lines.push(`Tác giả đề tài,Lưu Xuân Hoàng Nguyên`);
  lines.push(`Ngày học,${escapeCsvCell(session.sessionDate)}`);
  lines.push(`Ca học,${escapeCsvCell(`${shift.name} (${shift.startTime}–${shift.endTime})`)}`);
  lines.push(`Lớp học,${escapeCsvCell(session.className || 'Chưa đặt tên lớp')}`);
  lines.push(`Môn học,${escapeCsvCell(session.subjectName || '—')}`);
  lines.push(`Phòng học,${escapeCsvCell(session.roomName || '—')}`);
  lines.push(`Chế độ,${escapeCsvCell(session.mode === 'near' ? 'Webcam gần' : 'Camera toàn lớp')}`);
  lines.push(`Nguồn hình,${escapeCsvCell(formatSourceFull(session.source))}`);
  lines.push(`Bắt đầu,${escapeCsvCell(formatDateTimeVN(session.startedAt))}`);
  lines.push(`Kết thúc,${escapeCsvCell(session.endedAt ? formatDateTimeVN(session.endedAt) : '')}`);
  lines.push(`Số lần phân tích,${summary.sampleCount}`);
  lines.push(`Hiện diện TB,${summary.avgPresent}`);
  lines.push(`Tập trung TB (%),${summary.avgFocus}`);
  lines.push(`Hướng mặt về bảng TB (%),${summary.avgFacingBoard}`);
  lines.push(`Tổng lượt tương tác,${summary.totalInteraction}`);
  lines.push(`Tổng lượt điện thoại,${summary.totalPhone}`);
  lines.push(`Tổng lượt ngủ gật,${summary.totalSleeping}`);
  lines.push(`Tổng lượt nói chuyện riêng,${summary.totalTalking}`);
  lines.push(`Tổng lượt rời chỗ,${summary.totalLeaving}`);
  lines.push(`Tổng lượt vi phạm,${summary.totalViolations}`);
  lines.push(`Độ trễ TB (ms),${mvp.avgLatencyMs ?? '—'}`);
  lines.push(`Tỷ lệ cảnh báo giả (%),${mvp.falsePositiveRatePct ?? '—'}`);
  if (session.teacherNote) {
    lines.push(`Ghi chú giảng viên,${escapeCsvCell(session.teacherNote)}`);
  }
  const execSummary = generateExecutiveSummary(session);
  lines.push('');
  lines.push('TÓM TẮT ĐIỀU HÀNH BUỔI HỌC');
  execSummary.forEach((line, idx) => {
    lines.push(`${idx + 1},${escapeCsvCell(line)}`);
  });
  lines.push('');

  lines.push(
    [
      'Thời điểm',
      'Hoạt động',
      'Hiện diện',
      'Tập trung (%)',
      'Hướng về bảng (%)',
      'Ghi chép',
      'Tương tác',
      'Cúi đầu',
      'Giơ tay',
      'Điện thoại',
      'Ngủ gật',
      'Nói chuyện riêng',
      'Rời chỗ',
      'Độ tin cậy',
      'Độ trễ (ms)',
      'Báo giả',
      'Nhận xét',
      'Gợi ý',
    ].join(',')
  );

  for (const pt of session.points) {
    lines.push(
      [
        escapeCsvCell(formatDateTimeVN(pt.timestamp)),
        escapeCsvCell(getActivityLabel(pt.activity)),
        pt.present_count,
        pt.focus_percent,
        pt.facing_board_percent,
        pt.note_taking_count ?? 0,
        pt.interaction_count ?? pt.hand_raise_count,
        pt.head_down_count,
        pt.hand_raise_count,
        pt.phone_count,
        pt.sleeping_count,
        pt.talking_count,
        pt.leaving_seat_count,
        escapeCsvCell(pt.confidence_level ?? 'high'),
        pt.latencyMs ?? '',
        pt.falsePositive ? 'Có' : 'Không',
        escapeCsvCell(pt.summary),
        escapeCsvCell(pt.suggestion),
      ].join(',')
    );
  }

  if (session.manualChecks.length > 0) {
    lines.push('');
    lines.push('ĐỐI CHIẾU QUAN SÁT THỦ CÔNG');
    lines.push(
      [
        'Thời điểm',
        'Hiện diện (Thủ công)',
        'Hiện diện (AI)',
        'Sai lệch Hiện diện',
        'Tập trung % (Thủ công)',
        'Tập trung % (AI)',
        'Sai lệch Tập trung %',
        'Sai lệch Vi phạm',
        'Ghi chú',
      ].join(',')
    );
    for (const c of session.manualChecks as ManualCheckRecord[]) {
      lines.push(
        [
          escapeCsvCell(formatDateTimeVN(c.timestamp)),
          c.manual.present_count,
          c.ai.present_count,
          c.absErrorPresent,
          c.manual.focus_percent,
          c.ai.focus_percent,
          c.absErrorFocus,
          c.absErrorViolations,
          escapeCsvCell(c.manual.note),
        ].join(',')
      );
    }
  }

  // UTF-8 BOM so Excel renders Vietnamese diacritics properly
  return '\uFEFF' + lines.join('\r\n');
}

export function downloadCsv(session: SessionRecord) {
  const csv = buildSessionCsv(session);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date(session.startedAt).toISOString().slice(0, 16).replace(/[:T]/g, '-');
  a.href = url;
  a.download = `bao-cao-lop-hoc-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const TEST_STATUS_LABEL: Record<TestCaseRecord['status'], string> = {
  pending: 'Chưa thử',
  pass: 'Đạt',
  fail: 'Chưa đạt',
};

export function downloadTestCasesCsv(cases: TestCaseRecord[], mvp: MvpEvaluationMetrics) {
  const lines: string[] = [];
  lines.push('BẢNG KẾT QUẢ KIỂM CHỨNG TC01–TC07 - CAMERA THÔNG MINH QUẢN LÝ LỚP HỌC');
  lines.push('Tác giả đề tài,Lưu Xuân Hoàng Nguyên');
  lines.push(`Ngày xuất,${escapeCsvCell(formatDateTimeVN(new Date().toISOString()))}`);
  lines.push(`Khớp xu hướng (%),${mvp.trendMatchPct ?? '—'}`);
  lines.push(`MAE Tập trung (%),${mvp.maeFocus ?? '—'}`);
  lines.push(`Độ trễ TB (ms),${mvp.avgLatencyMs ?? '—'}`);
  lines.push(`Tỷ lệ cảnh báo giả (%),${mvp.falsePositiveRatePct ?? '—'}`);
  lines.push('');
  lines.push(['Mã TC', 'Kịch bản kiểm thử', 'Tiêu chí đạt', 'Trạng thái', 'Ghi chú thực nghiệm'].join(','));

  for (const tc of cases) {
    lines.push(
      [
        escapeCsvCell(tc.id),
        escapeCsvCell(tc.title),
        escapeCsvCell(tc.criteria),
        escapeCsvCell(TEST_STATUS_LABEL[tc.status]),
        escapeCsvCell(tc.note),
      ].join(',')
    );
  }

  const csv = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `ket-qua-kiem-chung-TC01-TC07-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
