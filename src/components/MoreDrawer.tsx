'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  EyeOff,
  FileText,
  LineChart,
  Loader2,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AnalysisResult,
  ApiUsageStats,
  AppRunMode,
  AppSettings,
  AuthUser,
  CostProfile,
  GeminiModelId,
  ManualCheckInput,
  ManualCheckRecord,
  MetricPoint,
  SessionContextInfo,
  SessionRecord,
  ShiftCode,
  TestCaseId,
  TestCaseRecord,
  TestCaseStatus,
} from '@/types/classroom';
import {
  CLASS_SHIFTS,
  COST_PROFILES,
  DEFAULT_TEST_CASES,
  GEMINI_MODELS,
  getActivityLabel,
  getShiftMeta,
} from '@/types/classroom';
import type { CameraDeviceInfo } from '@/hooks/useCamera';
import { computeMvpMetrics } from '@/lib/classroomAnalytics';
import { testGeminiApiKey } from '@/lib/geminiClient';
import {
  computeSessionSummary,
  downloadCsv,
  downloadTestCasesCsv,
  formatTimeVN,
} from '@/lib/sessionExport';
import { FocusChart } from './FocusChart';

const STORAGE_KEY_TC_CHECKLIST = 'smart_classroom_tc_checklist_v1';

type DrawerTab = 'session' | 'device' | 'chart' | 'manual' | 'settings';

interface MoreDrawerProps {
  open: boolean;
  initialTab?: DrawerTab;
  onClose: () => void;
  sessionInfo: SessionContextInfo;
  onUpdateSessionInfo: (patch: Partial<SessionContextInfo>) => void;
  savedSessions: SessionRecord[];
  onViewSavedSession: (session: SessionRecord) => void;
  onDeleteSavedSession: (id: string) => void;
  devices: CameraDeviceInfo[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectCameraDevice: (deviceId: string) => void;
  onUploadFile: (file: File) => void;
  points: MetricPoint[];
  onToggleFalsePositive: (pointId: string) => void;
  latest: AnalysisResult | null;
  manualChecks: ManualCheckRecord[];
  onAddManualCheck: (input: ManualCheckInput) => void;
  hasSessionData: boolean;
  onOpenReport: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  onDeleteApiKey: () => void;
  authUser: AuthUser | null;
  onAuthChange: (user: AuthUser | null) => void;
  usageStats: ApiUsageStats;
}

const INTERVAL_OPTIONS = [5, 8, 12, 15, 30];

export function MoreDrawer({
  open,
  initialTab,
  onClose,
  sessionInfo,
  onUpdateSessionInfo,
  savedSessions,
  onViewSavedSession,
  onDeleteSavedSession,
  devices,
  settings,
  onUpdateSettings,
  onSelectCameraDevice,
  onUploadFile,
  points,
  onToggleFalsePositive,
  latest,
  manualChecks,
  onAddManualCheck,
  hasSessionData,
  onOpenReport,
  apiKey,
  onSaveApiKey,
  onDeleteApiKey,
  authUser,
  onAuthChange,
  usageStats,
}: MoreDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab || 'session');
  const [historyShiftFilter, setHistoryShiftFilter] = useState<string>('');

  // API key editing inside drawer
  const [keyDraft, setKeyDraft] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    setKeyDraft(apiKey);
  }, [apiKey]);
  const [testingKey, setTestingKey] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Manual check form
  const [manualForm, setManualForm] = useState<ManualCheckInput>({
    present_count: 0,
    focus_percent: 80,
    head_down_count: 0,
    hand_raise_count: 0,
    phone_count: 0,
    sleeping_count: 0,
    talking_count: 0,
    leaving_seat_count: 0,
    note: '',
  });
  const [manualMsg, setManualMsg] = useState<string | null>(null);

  // TC01–TC07 verification checklist (persisted in localStorage)
  const [testCases, setTestCases] = useState<TestCaseRecord[]>(DEFAULT_TEST_CASES);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_TC_CHECKLIST);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TestCaseRecord>[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTestCases(
            DEFAULT_TEST_CASES.map((def) => {
              const found = parsed.find((x) => x.id === def.id);
              return found
                ? {
                    ...def,
                    status:
                      found.status === 'pass' || found.status === 'fail' ? found.status : 'pending',
                    note: typeof found.note === 'string' ? found.note : '',
                  }
                : def;
            })
          );
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const persistTestCases = (next: TestCaseRecord[]) => {
    setTestCases(next);
    try {
      window.localStorage.setItem(STORAGE_KEY_TC_CHECKLIST, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleUpdateTestCase = (
    id: TestCaseId,
    patch: Partial<Pick<TestCaseRecord, 'status' | 'note'>>
  ) => {
    persistTestCases(testCases.map((tc) => (tc.id === id ? { ...tc, ...patch } : tc)));
  };

  const liveMvp = computeMvpMetrics({
    id: 'live',
    mode: 'wide',
    source: 'camera',
    sessionDate: sessionInfo.sessionDate,
    shiftCode: sessionInfo.shiftCode,
    className: sessionInfo.className,
    subjectName: sessionInfo.subjectName,
    roomName: sessionInfo.roomName,
    startedAt: '',
    endedAt: null,
    points,
    manualChecks,
  });

  // Server login form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<{ ok: boolean; msg: string } | null>(null);

  if (!open) return null;

  const handleTestKey = async () => {
    const target = keyDraft.trim() || apiKey;
    setKeyFeedback(null);
    setTestingKey(true);
    try {
      const res = await testGeminiApiKey(target, settings.model);
      setKeyFeedback({ ok: res.ok, msg: res.message });
    } finally {
      setTestingKey(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!latest) {
      setManualMsg('Chưa có kết quả AI để đối chiếu. Hãy phân tích ít nhất 1 khung hình trước.');
      return;
    }
    onAddManualCheck(manualForm);
    setManualMsg('Đã lưu lượt đối chiếu thủ công.');
    setManualForm((prev) => ({ ...prev, note: '' }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMsg(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthMsg({ ok: false, msg: data?.error || 'Đăng nhập không thành công.' });
        return;
      }
      onAuthChange(data.user as AuthUser);
      setPassword('');
      setAuthMsg({ ok: true, msg: `Đã đăng nhập: ${data.user.displayName}` });
    } catch {
      setAuthMsg({ ok: false, msg: 'Lỗi kết nối máy chủ.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    setAuthBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      onAuthChange(null);
      setAuthMsg({ ok: true, msg: 'Đã đăng xuất.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const tabs: { id: DrawerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'session', label: 'Buổi học', icon: <CalendarClock className="h-3.5 w-3.5" /> },
    { id: 'device', label: 'Thiết bị', icon: <Camera className="h-3.5 w-3.5" /> },
    { id: 'chart', label: 'Biểu đồ', icon: <LineChart className="h-3.5 w-3.5" /> },
    { id: 'manual', label: 'Đối chiếu', icon: <ClipboardCheck className="h-3.5 w-3.5" /> },
    { id: 'settings', label: 'Cài đặt', icon: <Settings className="h-3.5 w-3.5" /> },
  ];

  const filteredHistory = savedSessions.filter(
    (s) => !historyShiftFilter || s.shiftCode === historyShiftFilter
  );

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-[0_24px_60px_-16px_rgba(15,23,42,0.22)] sm:rounded-l-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-slate-900">Chức năng bổ sung</h2>
          <div className="flex items-center gap-2">
            {hasSessionData && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReport();
                }}
                data-testid="drawer-report-btn"
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Lưu & Báo cáo</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Đóng"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Drawer Segmented Pill Tabs */}
        <div className="overflow-x-auto border-b border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
          <div className="flex min-w-max gap-1 rounded-xl border border-slate-200/75 bg-slate-100/90 p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                data-testid={`drawer-tab-${t.id}`}
                className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-all ${
                  tab === t.id
                    ? 'bg-white text-[#334155] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {tab === 'session' && (
            <>
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Thông tin ca / buổi học hiện tại
                </h3>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Ca học</span>
                    <select
                      value={sessionInfo.shiftCode}
                      onChange={(e) =>
                        onUpdateSessionInfo({ shiftCode: e.target.value as ShiftCode })
                      }
                      data-testid="session-shift-select"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#334155] focus:outline-none"
                    >
                      {CLASS_SHIFTS.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.name} ({s.startTime}–{s.endTime})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Ngày học</span>
                    <input
                      type="date"
                      value={sessionInfo.sessionDate}
                      onChange={(e) =>
                        onUpdateSessionInfo({ sessionDate: e.target.value })
                      }
                      data-testid="session-date-input"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#334155] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600">Tên lớp học</span>
                  <input
                    type="text"
                    value={sessionInfo.className}
                    onChange={(e) => onUpdateSessionInfo({ className: e.target.value })}
                    placeholder="Ví dụ: CNTT-K21A"
                    data-testid="session-class-input"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#334155] focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Môn học</span>
                    <input
                      type="text"
                      value={sessionInfo.subjectName}
                      onChange={(e) => onUpdateSessionInfo({ subjectName: e.target.value })}
                      placeholder="Ví dụ: Lập trình Web"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#334155] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Phòng học</span>
                    <input
                      type="text"
                      value={sessionInfo.roomName}
                      onChange={(e) => onUpdateSessionInfo({ roomName: e.target.value })}
                      placeholder="Ví dụ: A3-204"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#334155] focus:outline-none"
                    />
                  </label>
                </div>

                <p className="text-[11px] text-slate-500">
                  Mỗi khi bấm <strong>Kết thúc phiên</strong>, buổi học sẽ được lưu tách biệt theo ngày và ca học (tuyệt đối không lưu video/ảnh).
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Lịch sử buổi học ({filteredHistory.length})
                  </h3>
                  <select
                    value={historyShiftFilter}
                    onChange={(e) => setHistoryShiftFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                  >
                    <option value="">Tất cả ca</option>
                    {CLASS_SHIFTS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    Chưa có buổi học nào được lưu cho bộ lọc này.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {filteredHistory.map((s) => {
                      const sm = computeSessionSummary(s);
                      const sh = getShiftMeta(s.shiftCode);
                      return (
                        <div
                          key={s.id}
                          className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-900">
                                {s.className || 'Chưa đặt tên lớp'}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {s.sessionDate} · {sh.name} ({sh.startTime}–{sh.endTime})
                                {s.roomName ? ` · P.${s.roomName}` : ''}
                              </div>
                              {s.subjectName && (
                                <div className="text-[11px] text-slate-500">{s.subjectName}</div>
                              )}
                            </div>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#334155] tabular-nums">
                              TT {sm.avgFocus}%
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                            <span className="tabular-nums">
                              Max {sm.maxPresent} ng · {sm.totalViolations} VP · {sm.sampleCount} mẫu
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onViewSavedSession(s);
                                }}
                                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Xem
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadCsv(s)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Download className="h-3 w-3" />
                                CSV
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSavedSession(s.id)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                aria-label="Xóa buổi học"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
          {tab === 'device' && (
            <>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Chọn camera cụ thể
                </h3>
                {devices.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                    Bật camera một lần để trình duyệt cấp quyền và liệt kê danh sách camera khả dụng.
                  </p>
                ) : (
                  <select
                    value={settings.selectedDeviceId}
                    onChange={(e) => onSelectCameraDevice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#334155] focus:outline-none"
                  >
                    <option value="">Tự động theo chế độ (Trước / Sau)</option>
                    {devices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Tải ảnh hoặc video lớp học từ máy
                </h3>
                <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-[#334155] hover:bg-slate-100/70">
                  <Upload className="h-5 w-5 text-[#334155]" />
                  <div className="text-xs font-medium text-slate-800">
                    Chọn file ảnh (.jpg, .png, .webp) hoặc video (.mp4, .webm)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    File chỉ xử lý trên trình duyệt, không lưu lên máy chủ. Chỉ gửi khung hình tới hệ thống AI để phân tích.
                  </div>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    data-testid="upload-file-input"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        onUploadFile(file);
                        onClose();
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                <h4 className="font-semibold text-slate-800">Nguồn và giấy phép video demo mẫu</h4>
                <p>
                  7 video mẫu không rung (gồm cả kịch bản liên hoàn 4 chặng, góc toàn lớp và cam chính diện):{' '}
                  <code className="rounded bg-slate-200/70 px-1">lop-tiet-hoc-lien-hoan.mp4</code>,{' '}
                  <code className="rounded bg-slate-200/70 px-1">lop-tap-trung.mp4</code>,{' '}
                  <code className="rounded bg-slate-200/70 px-1">lop-thao-luan.mp4</code>,{' '}
                  <code className="rounded bg-slate-200/70 px-1">lop-met-moi.mp4</code>,{' '}
                  <code className="rounded bg-slate-200/70 px-1">lop-co-vi-pham.mp4</code>,{' '}
                  <code className="rounded bg-slate-200/70 px-1">chinh-dien-tap-trung.mp4</code> và{' '}
                  <code className="rounded bg-slate-200/70 px-1">chinh-dien-vi-pham.mp4</code> là tư liệu mô phỏng
                  tổng hợp bằng AI (không chứa khuôn mặt sinh viên thật), tạo riêng cho đề tài{' '}
                  <strong>Camera thông minh quản lý lớp học</strong>.
                </p>
                <p>
                  Giấy phép: <strong>CC0 / Nội bộ đề tài</strong> — được phép dùng miễn phí để trình diễn và kiểm thử
                  luồng phân tích AI. Kết quả trên màn hình vẫn do AI phân tích trực tiếp, không dựng sẵn số liệu.
                </p>
              </div>
            </>
          )}

          {tab === 'chart' && (
            <>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Biểu đồ tập trung theo thời gian
                </h3>
                <FocusChart points={points} height={190} />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Nhật ký sự kiện ({points.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">Không lưu ảnh nhận diện</span>
                </div>

                {points.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                    Chưa có sự kiện nào được ghi nhận trong phiên hiện tại.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {[...points].reverse().map((p) => {
                      const vCount =
                        p.phone_count + p.sleeping_count + p.talking_count + p.leaving_seat_count;
                      return (
                        <div
                          key={p.id}
                          className={`rounded-lg border p-2.5 text-xs ${
                            p.falsePositive
                              ? 'border-slate-300 bg-slate-50/80'
                              : vCount > 0
                                ? 'border-amber-200 bg-amber-50/50'
                                : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 font-medium text-slate-800">
                            <span className="inline-flex items-center gap-1.5">
                              <span>{formatTimeVN(p.timestamp)}</span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {getActivityLabel(p.activity)}
                              </span>
                            </span>
                            <span className="text-[11px] text-slate-600 tabular-nums">
                              {p.present_count} ng · {p.focus_percent}% TT
                              {p.latencyMs ? ` · ${(p.latencyMs / 1000).toFixed(1)}s` : ''}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-600">{p.summary}</p>
                          {vCount > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[11px] font-medium text-red-700">
                                ĐT {p.phone_count}, Ngủ {p.sleeping_count}, NC {p.talking_count}, RC{' '}
                                {p.leaving_seat_count}
                              </p>
                              <button
                                type="button"
                                onClick={() => onToggleFalsePositive(p.id)}
                                data-testid={`fp-toggle-${p.id}`}
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                                  p.falsePositive
                                    ? 'border-slate-400 bg-slate-200 text-slate-800'
                                    : 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                                }`}
                              >
                                {p.falsePositive ? 'Đã đánh dấu: Báo giả' : 'Đúng / Đánh dấu báo giả'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'manual' && (
            <>
              <form onSubmit={handleManualSubmit} className="space-y-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Nhập quan sát thực tế để đối chiếu AI
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {latest
                      ? `Kết quả AI gần nhất: ${latest.present_count} người · ${latest.focus_percent}% tập trung · ${latest.phone_count + latest.sleeping_count + latest.talking_count + latest.leaving_seat_count} vi phạm.`
                      : 'Chưa có kết quả AI mới nhất. Hãy chạy phân tích trước khi đối chiếu.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      ['present_count', 'Hiện diện (người)'],
                      ['focus_percent', 'Tập trung (%)'],
                      ['head_down_count', 'Cúi đầu'],
                      ['hand_raise_count', 'Giơ tay'],
                      ['phone_count', 'Dùng điện thoại'],
                      ['sleeping_count', 'Ngủ gật'],
                      ['talking_count', 'Nói chuyện riêng'],
                      ['leaving_seat_count', 'Rời chỗ'],
                    ] as Array<[keyof ManualCheckInput, string]>
                  ).map(([field, label]) => (
                    <label key={field} className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">{label}</span>
                      <input
                        type="number"
                        min={0}
                        max={field === 'focus_percent' ? 100 : 500}
                        value={manualForm[field] as number}
                        onChange={(e) =>
                          setManualForm((prev) => ({
                            ...prev,
                            [field]: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#334155] focus:outline-none"
                      />
                    </label>
                  ))}
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600">Ghi chú (tùy chọn)</span>
                  <input
                    type="text"
                    value={manualForm.note}
                    onChange={(e) => setManualForm((prev) => ({ ...prev, note: e.target.value }))}
                    placeholder="Ví dụ: Góc cuối lớp hơi ngược sáng"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#334155] focus:outline-none"
                  />
                </label>

                <button
                  type="submit"
                  data-testid="manual-compare-submit"
                  className="w-full rounded-lg bg-[#334155] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1e293b]"
                >
                  Lưu đối chiếu
                </button>

                {manualMsg && (
                  <p className="text-xs font-medium text-slate-700">{manualMsg}</p>
                )}
              </form>

              {manualChecks.length > 0 && (
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <h4 className="text-xs font-semibold text-slate-800">
                    Lịch sử đối chiếu ({manualChecks.length})
                  </h4>
                  <div className="space-y-2">
                    {[...manualChecks].reverse().map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px]"
                      >
                        <div className="flex justify-between font-semibold text-slate-800">
                          <span>{formatTimeVN(c.timestamp)}</span>
                          <span>Sai lệch: ±{c.absErrorPresent} người · ±{c.absErrorFocus}%</span>
                        </div>
                        <div className="mt-1 grid grid-cols-2 gap-1 text-slate-600">
                          <span>Thủ công: {c.manual.present_count} người, {c.manual.focus_percent}%</span>
                          <span>AI: {c.ai.present_count} người, {c.ai.focus_percent}%</span>
                        </div>
                        {c.manual.note && (
                          <div className="mt-1 italic text-slate-500">{c.manual.note}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* TC01–TC07 Verification Checklist (Stage 3 Report) */}
              <div
                data-testid="tc-checklist-section"
                className="space-y-3 border-t border-slate-200 pt-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Bảng kiểm chứng TC01–TC07
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Theo Báo cáo Giai đoạn 3 · Tự động lưu trên trình duyệt.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => downloadTestCasesCsv(testCases, liveMvp)}
                      data-testid="export-tc-csv-btn"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#334155] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1e293b]"
                    >
                      <Download className="h-3 w-3" />
                      Xuất CSV TC01–TC07
                    </button>
                    <button
                      type="button"
                      onClick={() => persistTestCases(DEFAULT_TEST_CASES)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Đặt lại
                    </button>
                  </div>
                </div>

                {/* Live MVP metrics summary */}
                <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-center text-[11px]">
                  <div>
                    <div className="text-[10px] text-slate-500">Khớp xu hướng</div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      {liveMvp.trendMatchPct !== null ? `${liveMvp.trendMatchPct}%` : '—'}
                    </div>
                  </div>
                  <div className="border-x border-slate-200">
                    <div className="text-[10px] text-slate-500">Độ trễ TB</div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      {liveMvp.avgLatencyMs !== null
                        ? `${(liveMvp.avgLatencyMs / 1000).toFixed(2)}s`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Tỷ lệ báo giả</div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      {liveMvp.falsePositiveRatePct !== null
                        ? `${liveMvp.falsePositiveRatePct}%`
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* 7 test case rows */}
                <div className="space-y-2">
                  {testCases.map((tc) => (
                    <div
                      key={tc.id}
                      className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">
                            <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-[#334155]">
                              {tc.id}
                            </span>
                            {tc.title}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">{tc.criteria}</div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            ['pending', 'Chưa thử'],
                            ['pass', 'Đạt'],
                            ['fail', 'Chưa đạt'],
                          ] as Array<[TestCaseStatus, string]>
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handleUpdateTestCase(tc.id, { status: val })}
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                              tc.status === val
                                ? val === 'pass'
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : val === 'fail'
                                    ? 'border-red-600 bg-red-600 text-white'
                                    : 'border-[#334155] bg-[#334155] text-white'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={tc.note}
                        onChange={(e) => handleUpdateTestCase(tc.id, { note: e.target.value })}
                        placeholder="Ghi chú kết quả thực nghiệm..."
                        className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-800 focus:border-[#334155] focus:bg-white focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'settings' && (
            <>
              {/* Run mode */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Chế độ vận hành
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['personal', 'Cá nhân (Key trên máy)'],
                      ['server', 'Máy chủ (Nhiều người)'],
                    ] as Array<[AppRunMode, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateSettings({ runMode: val })}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                        settings.runMode === val
                          ? 'border-[#334155] bg-[#334155] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* API Key (Personal Mode) */}
              {settings.runMode === 'personal' && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">API Key cá nhân</span>
                    {apiKey && (
                      <span className="text-[11px] font-medium text-emerald-700">Đã lưu trên máy</span>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={keyDraft}
                      onChange={(e) => setKeyDraft(e.target.value)}
                      placeholder="Nhập key mới để cập nhật..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-2.5 pr-8 text-xs text-slate-900 focus:border-[#334155] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (keyDraft.trim()) {
                          onSaveApiKey(keyDraft.trim());
                          setKeyFeedback({ ok: true, msg: 'Đã lưu API key vào trình duyệt.' });
                        }
                      }}
                      className="rounded-lg bg-[#334155] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1e293b]"
                    >
                      Lưu key
                    </button>
                    <button
                      type="button"
                      onClick={handleTestKey}
                      disabled={testingKey || !(keyDraft.trim() || apiKey)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {testingKey && <Loader2 className="h-3 w-3 animate-spin" />}
                      Kiểm tra
                    </button>
                    {apiKey && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteApiKey();
                          setKeyDraft('');
                          setKeyFeedback({ ok: true, msg: 'Đã xóa API key khỏi trình duyệt.' });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        Xóa key
                      </button>
                    )}
                  </div>
                  {keyFeedback && (
                    <div
                      className={`flex items-center gap-1.5 text-[11px] ${
                        keyFeedback.ok ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {keyFeedback.ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{keyFeedback.msg}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Server Auth (Server Mode) */}
              {settings.runMode === 'server' && (
                <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      Tài khoản máy chủ (Giảng viên / Quản trị)
                    </span>
                    {authUser?.role === 'admin' && (
                      <Link
                        href="/admin"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#334155] underline"
                      >
                        <ShieldCheck className="h-3 w-3" />
                        Trang quản trị
                      </Link>
                    )}
                  </div>

                  {authUser ? (
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <div>
                        <div className="font-semibold text-slate-800">{authUser.displayName}</div>
                        <div className="text-[11px] text-slate-500">
                          {authUser.username} · Vai trò:{' '}
                          {authUser.role === 'admin' ? 'Quản trị' : 'Giảng viên'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleLogout}
                        disabled={authBusy}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <LogOut className="h-3 w-3" />
                        Đăng xuất
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleLogin} className="space-y-2">
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Tên đăng nhập"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        required
                      />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mật khẩu"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        required
                      />
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#334155] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e293b]"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Đăng nhập máy chủ</span>
                      </button>
                      <p className="text-[11px] text-slate-500">
                        Chế độ máy chủ dùng <code className="rounded bg-slate-200/70 px-1">AI_API_KEY</code>{' '}
                        trong biến môi trường backend, không lưu key người dùng.
                      </p>
                    </form>
                  )}

                  {authMsg && (
                    <p className={`text-[11px] ${authMsg.ok ? 'text-emerald-700' : 'text-red-700'}`}>
                      {authMsg.msg}
                    </p>
                  )}
                </div>
              )}

              {/* Cost Optimization Profile */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Chế độ tối ưu chi phí
                  </h3>
                  <span className="text-[11px] font-medium text-emerald-700">
                    Giảm tới 80–90%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {COST_PROFILES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`cost-profile-${p.id}`}
                      onClick={() =>
                        onUpdateSettings({
                          costProfile: p.id as CostProfile,
                          intervalSeconds: p.intervalSeconds,
                          skipUnchangedFrames: p.skipUnchanged,
                        })
                      }
                      className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                        settings.costProfile === p.id
                          ? 'border-[#334155] bg-[#334155] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  {COST_PROFILES.find((p) => p.id === settings.costProfile)?.subtitle}
                </p>

                {/* Live API Call Counter */}
                <div
                  data-testid="usage-stats-box"
                  className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center"
                >
                  <div>
                    <div className="text-[10px] text-slate-500">Quét nhanh</div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums">
                      {usageStats.quickCalls}
                    </div>
                  </div>
                  <div className="border-x border-slate-200">
                    <div className="text-[10px] text-slate-500">Phân tích sâu</div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums">
                      {usageStats.deepCalls}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Bỏ qua tĩnh</div>
                    <div className="text-sm font-bold text-emerald-700 tabular-nums">
                      {usageStats.skippedStaticFrames}
                    </div>
                  </div>
                </div>
              </div>

              {/* Interval & Model */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Chu kỳ quét (chỉnh tay)
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {INTERVAL_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateSettings({ intervalSeconds: sec })}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        settings.intervalSeconds === sec
                          ? 'border-[#334155] bg-[#334155] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {sec} giây
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Mô hình AI
                </h3>
                <select
                  value={settings.model}
                  onChange={(e) => onUpdateSettings({ model: e.target.value as GeminiModelId })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#334155] focus:outline-none"
                >
                  {GEMINI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700">
                  <input
                    type="checkbox"
                    checked={settings.twoStageAnalysis}
                    onChange={(e) =>
                      onUpdateSettings({ twoStageAnalysis: e.target.checked })
                    }
                    data-testid="two-stage-toggle"
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-[#334155]"
                  />
                  <span>
                    <strong className="text-slate-900">Phân tích 2 bước:</strong> quét sơ bộ tức thì
                    bằng mô hình nhanh để hiện kết quả sớm, sau đó phân tích sâu bằng mô hình đã chọn.
                    Tốn thêm lượt gọi API khi kích hoạt phân tích sâu.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700">
                  <input
                    type="checkbox"
                    checked={settings.skipUnchangedFrames}
                    onChange={(e) =>
                      onUpdateSettings({ skipUnchangedFrames: e.target.checked })
                    }
                    data-testid="skip-unchanged-toggle"
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-[#334155]"
                  />
                  <span>
                    <strong className="text-slate-900">Bỏ qua khung hình đứng yên:</strong>{' '}
                    chỉ bỏ qua khi hình gần như không đổi (&lt; 2%), tự đồng bộ lại mỗi 35–50s.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700">
                  <input
                    type="checkbox"
                    checked={settings.sceneChangeFastTrack}
                    onChange={(e) =>
                      onUpdateSettings({ sceneChangeFastTrack: e.target.checked })
                    }
                    data-testid="scene-fast-track-toggle"
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-[#334155]"
                  />
                  <span>
                    <strong className="text-slate-900">Quét tức thì khi chuyển cảnh (Tầng 0 Canvas):</strong>{' '}
                    nhạy đa vùng 4×3 (&ge; 13%, cooldown 2.8s), xóa ngay khung bao cũ khi đổi cảnh để không bị lệch và quét nhanh tức thì.
                  </span>
                </label>

                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[11px] font-semibold text-slate-800">
                    Ngưỡng xác nhận hành vi theo thời lượng (chống báo giả)
                  </div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => onUpdateSettings({ persistenceCycles: n })}
                        className={`flex-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                          settings.persistenceCycles === n
                            ? 'border-[#334155] bg-[#334155] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {n === 2 ? '2 chu kỳ (Khuyên dùng)' : `${n} chu kỳ`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Usage Guide & Author */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                <h4 className="text-xs font-semibold text-slate-800">Hướng dẫn & Giới hạn hệ thống</h4>
                <ul className="list-disc space-y-1 pl-4">
                  <li>Chỉ hỗ trợ giảng viên điều chỉnh nhịp giảng dạy (đặt câu hỏi, thảo luận, nghỉ ngắn).</li>
                  <li>Không nhận diện danh tính, không điểm danh bằng khuôn mặt, không lưu video hay ghi âm.</li>
                  <li>Độ chính xác phụ thuộc ánh sáng, góc đặt camera và độ rõ khung hình.</li>
                  <li>Khung hình chỉ được gửi tới máy chủ AI khi người dùng chủ động bật phân tích.</li>
                </ul>
                <p className="border-t border-slate-200 pt-2 text-slate-500">
                  Tác giả đề tài: <strong className="text-slate-700">Lưu Xuân Hoàng Nguyên</strong>
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
