export type CameraMode = 'near' | 'wide';

export type ShiftCode = 'CA1' | 'CA2' | 'CA3' | 'CA4' | 'CA5';

export interface ClassShiftMeta {
  code: ShiftCode;
  name: string;
  startTime: string;
  endTime: string;
  sortOrder: number;
}

export const CLASS_SHIFTS: ClassShiftMeta[] = [
  { code: 'CA1', name: 'Ca 1', startTime: '07:00', endTime: '09:30', sortOrder: 1 },
  { code: 'CA2', name: 'Ca 2', startTime: '09:40', endTime: '12:10', sortOrder: 2 },
  { code: 'CA3', name: 'Ca 3', startTime: '13:00', endTime: '15:30', sortOrder: 3 },
  { code: 'CA4', name: 'Ca 4', startTime: '15:40', endTime: '18:10', sortOrder: 4 },
  { code: 'CA5', name: 'Ca 5', startTime: '18:15', endTime: '20:45', sortOrder: 5 },
];

export function getShiftMeta(code: ShiftCode): ClassShiftMeta {
  return CLASS_SHIFTS.find((s) => s.code === code) ?? CLASS_SHIFTS[0];
}

export function getTodayDateISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDefaultShiftForNow(date = new Date()): ShiftCode {
  const mins = date.getHours() * 60 + date.getMinutes();
  if (mins < 9 * 60 + 35) return 'CA1';
  if (mins < 12 * 60 + 30) return 'CA2';
  if (mins < 15 * 60 + 35) return 'CA3';
  if (mins < 18 * 60 + 12) return 'CA4';
  return 'CA5';
}

export interface SessionContextInfo {
  sessionDate: string; // YYYY-MM-DD
  shiftCode: ShiftCode;
  className: string;
  subjectName: string;
  roomName: string;
}

export type DemoScenarioId =
  | 'demo_lesson_flow'
  | 'demo_focused'
  | 'demo_discussion'
  | 'demo_tired'
  | 'demo_violation'
  | 'demo_near_focused'
  | 'demo_near_distracted';

export type SourceType = 'camera' | DemoScenarioId | 'upload';

export interface DemoScenarioMeta {
  id: DemoScenarioId;
  title: string;
  subtitle: string;
  group: CameraMode;
  videoSrc: string;
  tone: 'good' | 'info' | 'warn' | 'alert';
}

export const DEMO_SCENARIOS: DemoScenarioMeta[] = [
  {
    id: 'demo_lesson_flow',
    title: 'Tiết học liên hoàn (4 chặng)',
    subtitle: 'Tập trung → Mệt mỏi → Vi phạm → Hỏi đáp & giơ tay.',
    group: 'wide',
    videoSrc: '/demo/lop-tiet-hoc-lien-hoan.mp4',
    tone: 'info',
  },
  {
    id: 'demo_focused',
    title: 'Lớp tập trung',
    subtitle: 'Học nghiêm túc, chú ý nghe giảng và ghi chép.',
    group: 'wide',
    videoSrc: '/demo/lop-tap-trung.mp4',
    tone: 'good',
  },
  {
    id: 'demo_discussion',
    title: 'Thảo luận & giơ tay',
    subtitle: 'Tương tác sôi nổi, nhiều sinh viên giơ tay phát biểu.',
    group: 'wide',
    videoSrc: '/demo/lop-thao-luan.mp4',
    tone: 'info',
  },
  {
    id: 'demo_tired',
    title: 'Lớp mệt mỏi cuối giờ',
    subtitle: 'Chống cằm, cúi đầu, uể oải, giảm tập trung.',
    group: 'wide',
    videoSrc: '/demo/lop-met-moi.mp4',
    tone: 'warn',
  },
  {
    id: 'demo_violation',
    title: 'Lớp có vi phạm',
    subtitle: 'Dùng điện thoại, ngủ gật, nói chuyện riêng, rời chỗ.',
    group: 'wide',
    videoSrc: '/demo/lop-co-vi-pham.mp4',
    tone: 'alert',
  },
  {
    id: 'demo_near_focused',
    title: 'Chính diện · Tập trung',
    subtitle: 'Nhìn thẳng, ghi chép và giơ tay trước webcam.',
    group: 'near',
    videoSrc: '/demo/chinh-dien-tap-trung.mp4',
    tone: 'good',
  },
  {
    id: 'demo_near_distracted',
    title: 'Chính diện · Mất tập trung',
    subtitle: 'Dùng điện thoại và ngủ gật gục bàn trước webcam.',
    group: 'near',
    videoSrc: '/demo/chinh-dien-vi-pham.mp4',
    tone: 'alert',
  },
];

export function isDemoSource(source: SourceType): source is DemoScenarioId {
  return source.startsWith('demo_');
}

export function getDemoScenarioMeta(id: DemoScenarioId): DemoScenarioMeta | undefined {
  return DEMO_SCENARIOS.find((s) => s.id === id);
}

export type SystemStatus = 'ready' | 'analyzing' | 'stopped' | 'error';

export type AppRunMode = 'personal' | 'server';

export type GeminiModelId =
  | 'gemini-4-neon'
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.5-flash'
  | 'gemini-flash-latest';

export type AnalysisStage = 'quick' | 'deep';

export type AnalysisPhase =
  | 'idle'
  | 'scene_change'
  | 'quick'
  | 'deep'
  | 'done_quick'
  | 'done_deep';

export interface BoundingBoxDetection {
  /** Normalized coordinates [ymin, xmin, ymax, xmax] in range 0..1 */
  box_2d: [number, number, number, number];
  /** Short Vietnamese status label */
  label: string;
  /** Semantic category derived from label */
  kind: 'normal' | 'attention' | 'violation';
}

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type LessonActivity = 'lecture' | 'qa' | 'discussion' | 'exercise' | 'break';

export interface LessonActivityMeta {
  id: LessonActivity;
  label: string;
}

export const LESSON_ACTIVITIES: LessonActivityMeta[] = [
  { id: 'lecture', label: 'Giảng bài' },
  { id: 'qa', label: 'Hỏi đáp' },
  { id: 'discussion', label: 'Thảo luận' },
  { id: 'exercise', label: 'Bài tập' },
  { id: 'break', label: 'Nghỉ ngắn' },
];

export function getActivityLabel(id?: LessonActivity): string {
  return LESSON_ACTIVITIES.find((a) => a.id === id)?.label ?? 'Giảng bài';
}

export interface ConfirmedViolations {
  phone: number;
  sleeping: number;
  talking: number;
  leaving: number;
}

export interface AnalysisResult {
  present_count: number;
  focus_percent: number;
  facing_board_percent: number;
  note_taking_count?: number;
  interaction_count?: number;
  head_down_count: number;
  hand_raise_count: number;
  phone_count: number;
  sleeping_count: number;
  talking_count: number;
  leaving_seat_count: number;
  confidence_level?: ConfidenceLevel;
  confidence_reason?: string;
  summary: string;
  suggestion: string;
  detections: BoundingBoxDetection[];
}

export interface MetricPoint extends AnalysisResult {
  id: string;
  timestamp: string; // ISO string
  mode: CameraMode;
  source: SourceType;
  activity?: LessonActivity;
  latencyMs?: number;
  falsePositive?: boolean;
  confirmedViolations?: ConfirmedViolations;
}

export interface ManualCheckInput {
  present_count: number;
  focus_percent: number;
  head_down_count: number;
  hand_raise_count: number;
  phone_count: number;
  sleeping_count: number;
  talking_count: number;
  leaving_seat_count: number;
  note: string;
}

export interface ManualCheckRecord {
  id: string;
  timestamp: string;
  manual: ManualCheckInput;
  ai: Pick<
    AnalysisResult,
    | 'present_count'
    | 'focus_percent'
    | 'head_down_count'
    | 'hand_raise_count'
    | 'phone_count'
    | 'sleeping_count'
    | 'talking_count'
    | 'leaving_seat_count'
  >;
  absErrorPresent: number;
  absErrorFocus: number;
  absErrorViolations: number;
}

export interface SessionRecord {
  id: string;
  mode: CameraMode;
  source: SourceType;
  sessionDate: string; // YYYY-MM-DD
  shiftCode: ShiftCode;
  className: string;
  subjectName: string;
  roomName: string;
  startedAt: string;
  endedAt: string | null;
  teacherNote?: string;
  points: MetricPoint[];
  manualChecks: ManualCheckRecord[];
}

export type CostProfile = 'economy' | 'balanced' | 'max_accuracy';

export interface CostProfileMeta {
  id: CostProfile;
  label: string;
  subtitle: string;
  intervalSeconds: number;
  deepIntervalSeconds: number;
  skipUnchanged: boolean;
  maxUnchangedSec: number;
}

export const COST_PROFILES: CostProfileMeta[] = [
  {
    id: 'economy',
    label: 'Tiết kiệm',
    subtitle: 'Quét nhanh 15s, phân tích sâu khi có vi phạm / tụt TT / mỗi 60s',
    intervalSeconds: 15,
    deepIntervalSeconds: 60,
    skipUnchanged: true,
    maxUnchangedSec: 50,
  },
  {
    id: 'balanced',
    label: 'Cân bằng',
    subtitle: 'Khuyên dùng: mượt mà 10s, phân tích sâu khi có vi phạm / tụt TT / mỗi 45s',
    intervalSeconds: 10,
    deepIntervalSeconds: 45,
    skipUnchanged: true,
    maxUnchangedSec: 35,
  },
  {
    id: 'max_accuracy',
    label: 'Tối đa',
    subtitle: 'Phân tích song song cả 2 tầng mỗi 8s (tốn chi phí nhất, hợp demo ngắn)',
    intervalSeconds: 8,
    deepIntervalSeconds: 0,
    skipUnchanged: false,
    maxUnchangedSec: 0,
  },
];

export function getCostProfileMeta(id: CostProfile): CostProfileMeta {
  return COST_PROFILES.find((p) => p.id === id) ?? COST_PROFILES[0];
}

export interface ApiUsageStats {
  quickCalls: number;
  deepCalls: number;
  skippedStaticFrames: number;
}

export interface AppSettings {
  runMode: AppRunMode;
  intervalSeconds: number;
  model: GeminiModelId;
  selectedDeviceId: string;
  twoStageAnalysis: boolean;
  sceneChangeFastTrack: boolean;
  costProfile: CostProfile;
  skipUnchangedFrames: boolean;
  persistenceCycles: number;
}

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: 'admin' | 'lecturer';
}

export type GeminiErrorCode =
  | 'INVALID_KEY'
  | 'QUOTA_EXCEEDED'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'AUTH_REQUIRED'
  | 'RATE_LIMITED'
  | 'MISSING_SERVER_KEY'
  | 'PARSE_ERROR'
  | 'UNKNOWN';

export interface ClassifiedError {
  code: GeminiErrorCode;
  message: string;
  shouldPause: boolean;
}

export const SOURCE_LABELS: Record<SourceType, string> = {
  camera: 'Camera trực tiếp',
  demo_lesson_flow: 'VIDEO DEMO MẪU',
  demo_focused: 'VIDEO DEMO MẪU',
  demo_discussion: 'VIDEO DEMO MẪU',
  demo_tired: 'VIDEO DEMO MẪU',
  demo_violation: 'VIDEO DEMO MẪU',
  demo_near_focused: 'VIDEO DEMO MẪU',
  demo_near_distracted: 'VIDEO DEMO MẪU',
  upload: 'File tự tải lên',
};

export const DEMO_SCENARIO_LABELS: Record<DemoScenarioId, string> = {
  demo_lesson_flow: 'Tiết học liên hoàn (4 chặng)',
  demo_focused: 'Lớp tập trung',
  demo_discussion: 'Thảo luận & giơ tay',
  demo_tired: 'Lớp mệt mỏi cuối giờ',
  demo_violation: 'Lớp có vi phạm',
  demo_near_focused: 'Chính diện · Tập trung',
  demo_near_distracted: 'Chính diện · Mất tập trung',
};

export const STATUS_LABELS: Record<SystemStatus, string> = {
  ready: 'Sẵn sàng',
  analyzing: 'Đang phân tích',
  stopped: 'Đã dừng',
  error: 'Lỗi',
};

export const GEMINI_MODELS: { id: GeminiModelId; label: string; note: string }[] = [
  { id: 'gemini-4-neon', label: 'Mô hình Phân tích sâu (Mặc định)', note: 'Độ chính xác cao cho phân tích sâu lớp học' },
  { id: 'gemini-3.5-flash-lite', label: 'Mô hình Nhanh (Tiết kiệm)', note: 'Phản hồi rất nhanh, tiết kiệm chi phí' },
  { id: 'gemini-3.5-flash', label: 'Mô hình Cân bằng', note: 'Phân tích chi tiết cho góc rộng đông người' },
  { id: 'gemini-flash-latest', label: 'Mô hình Tự động (Mới nhất)', note: 'Tự động dùng phiên bản nhanh mới nhất' },
];

export type TestCaseId = 'TC01' | 'TC02' | 'TC03' | 'TC04' | 'TC05' | 'TC06' | 'TC07';

export type TestCaseStatus = 'pending' | 'pass' | 'fail';

export interface TestCaseRecord {
  id: TestCaseId;
  title: string;
  criteria: string;
  status: TestCaseStatus;
  note: string;
}

export const DEFAULT_TEST_CASES: TestCaseRecord[] = [
  {
    id: 'TC01',
    title: 'Lớp nhìn lên bảng trong 5 phút',
    criteria: 'Tỷ lệ tập trung cao và ổn định, không cảnh báo giả.',
    status: 'pending',
    note: '',
  },
  {
    id: 'TC02',
    title: 'Sinh viên cúi xuống ghi bài',
    criteria: 'Không bị tính là mất tập trung hàng loạt.',
    status: 'pending',
    note: '',
  },
  {
    id: 'TC03',
    title: 'Nhiều sinh viên giơ tay khi đặt câu hỏi',
    criteria: 'Đếm được lượt giơ tay, mức tương tác tăng.',
    status: 'pending',
    note: '',
  },
  {
    id: 'TC04',
    title: 'Một số sinh viên dùng điện thoại kéo dài',
    criteria: 'Phát hiện và tổng hợp đúng nhóm hành vi.',
    status: 'pending',
    note: '',
  },
  {
    id: 'TC05',
    title: 'Sinh viên ngủ gật, gục xuống bàn',
    criteria: 'Ghi nhận sau ngưỡng thời gian, không báo ngay lập tức.',
    status: 'pending',
    note: '',
  },
  {
    id: 'TC06',
    title: 'Ánh sáng yếu, sinh viên ngồi xa, che khuất một phần',
    criteria: 'Hệ thống báo độ tin cậy thấp thay vì kết luận sai.',
    status: 'pending',
    note: '',
  },
  {
    id: 'TC07',
    title: 'So sánh với quan sát thủ công của trợ giảng',
    criteria: 'Chỉ số camera và quan sát thủ công cùng xu hướng.',
    status: 'pending',
    note: '',
  },
];
