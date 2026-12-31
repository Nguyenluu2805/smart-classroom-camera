import type {
  AnalysisResult,
  BoundingBoxDetection,
  CameraMode,
  ClassifiedError,
} from '@/types/classroom';

export function buildClassroomPrompt(
  mode: CameraMode,
  stage: 'quick' | 'deep' = 'deep'
): string {
  const modeContext =
    mode === 'near'
      ? 'Chế độ WEBCAM GẦN (1 người hoặc nhóm nhỏ trước camera): quan sát kỹ khuôn mặt, hướng nhìn, tư thế cúi đầu, cầm điện thoại, ngủ gật và mức độ tập trung.'
      : 'Chế độ CAMERA TOÀN LỚP (góc rộng): đếm tất cả người hiện diện trong lớp học, quan sát từng người về hướng mặt về bảng, cúi đầu ghi chép/mất tập trung, giơ tay, dùng điện thoại, ngủ gật/gục bàn, nói chuyện riêng hoặc rời chỗ.';

  const stageInstruction =
    stage === 'quick'
      ? 'CHẾ ĐỘ QUÉT SƠ BỘ TỨC THÌ: phản hồi cực nhanh, ước lượng gọn số người, % tập trung, đếm vi phạm rõ ràng nhất, 1 câu nhận xét rất ngắn và khung bao chính.'
      : 'CHẾ ĐỘ PHÂN TÍCH KỸ: kiểm tra cẩn thận từng người trong khung hình (đặc biệt tránh đếm trùng/sót sĩ số ở góc rộng), xác minh chính xác các hành vi dùng điện thoại, ngủ gật/gục bàn, nói chuyện riêng, rời chỗ và giơ tay trước khi trả về JSON.';

  return `Bạn là hệ thống AI phân tích mức độ tập trung và tương tác trong lớp học để hỗ trợ giảng viên cải thiện bài giảng.
${modeContext}
${stageInstruction}

QUY TẮC BẮT BUỘC:
- TUYỆT ĐỐI KHÔNG nhận diện danh tính, không đoán tên, giới tính, tuổi hay thông tin cá nhân của bất kỳ ai.
- Chỉ trả về JSON hợp lệ duy nhất (không giải thích thêm bên ngoài JSON).
- Nếu không thấy người nào trong khung hình, đặt tất cả các số bằng 0 và detections là [].
- TÁCH RIÊNG TỪNG NGƯỜI & KHUNG BAO GỌN:
  + Mỗi sinh viên thấy được trong khung hình (kể cả người ngồi sát cạnh hoặc khuất một phần phía sau người phía trước) phải có 1 phần tử riêng trong detections.
  + KHÔNG gộp 2 người vào chung 1 khung bao. KHÔNG tạo 2 khung bao trùng lặp cho cùng 1 người.
  + Đặt box_2d [ymin, xmin, ymax, xmax] thang 0-1000 ÔM SÁT đầu, vai và phần thân trên của người đó (không kéo rộng tràn sang bàn ghế hoặc người bên cạnh).
- PHÂN BIỆT RÕ GHI BÀI VÀ MẤT TẬP TRUNG (RẤT QUAN TRỌNG):
  + Sinh viên cúi xuống nhìn vở/cầm bút ghi chép/laptop học tập là ĐANG TẬP TRUNG -> đếm vào "note_taking_count" (KHÔNG tính vào mất tập trung hay ngủ gật), gắn nhãn "Ghi chép".
  + Chỉ tính "sleeping_count" khi gục hẳn đầu xuống bàn/khoanh tay ngủ. Chỉ tính "head_down_count" khi cúi đầu xao nhãng không ghi bài.
  + "interaction_count": tổng số lượt tương tác tích cực (giơ tay, đứng lên phát biểu, trao đổi thảo luận học tập).
- ĐÁNH GIÁ ĐỘ TIN CẬY KHUNG HÌNH:
  + "confidence_level": "high" (rõ nét), "medium" (hơi tối/xa/che một phần), hoặc "low" (quá tối, ngược sáng, mờ, che khuất nhiều người).
  + "confidence_reason": ghi ngắn gọn lý do nếu không phải "high", để "" nếu "high".
- Nhãn label chỉ dùng cụm từ tiếng Việt ngắn: "Tập trung", "Ghi chép", "Cúi đầu", "Giơ tay", "Điện thoại", "Ngủ gật", "Nói chuyện", "Rời chỗ".
- Nhận xét ngắn (tối đa 1 câu tiếng Việt) và gợi ý hành động giảng dạy mang tính xây dựng (tối đa 1 câu, tuyệt đối không đề xuất kỷ luật, trừ điểm hay xếp hạng sinh viên).

Hãy trả về đúng cấu trúc JSON sau:
{
  "present_count": <số nguyên >= 0>,
  "focus_percent": <số 0-100>,
  "facing_board_percent": <số 0-100>,
  "note_taking_count": <số nguyên >= 0>,
  "interaction_count": <số nguyên >= 0>,
  "head_down_count": <số nguyên >= 0>,
  "hand_raise_count": <số nguyên >= 0>,
  "phone_count": <số nguyên >= 0>,
  "sleeping_count": <số nguyên >= 0>,
  "talking_count": <số nguyên >= 0>,
  "leaving_seat_count": <số nguyên >= 0>,
  "confidence_level": "high",
  "confidence_reason": "",
  "summary": "<nhận xét ngắn gọn 1 câu>",
  "suggestion": "<gợi ý hành động cho giảng viên 1 câu>",
  "detections": [
    {
      "box_2d": [ymin, xmin, ymax, xmax],
      "label": "Tập trung"
    }
  ]
}`;
}

function toSafeInt(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.round(n));
}

function toSafePercent(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function classifyLabelKind(label: string): 'normal' | 'attention' | 'violation' {
  const lower = label.toLowerCase();
  if (
    lower.includes('điện thoại') ||
    lower.includes('dien thoai') ||
    lower.includes('phone') ||
    lower.includes('ngủ') ||
    lower.includes('ngu') ||
    lower.includes('sleep') ||
    lower.includes('nói chuyện') ||
    lower.includes('noi chuyen') ||
    lower.includes('talk') ||
    lower.includes('rời chỗ') ||
    lower.includes('roi cho') ||
    lower.includes('leave')
  ) {
    return 'violation';
  }
  if (
    lower.includes('cúi') ||
    lower.includes('cui') ||
    lower.includes('giơ tay') ||
    lower.includes('gio tay') ||
    lower.includes('hand')
  ) {
    return 'attention';
  }
  return 'normal';
}

function normalizeLabel(raw: unknown): string {
  if (typeof raw !== 'string') return 'Đang quan sát';
  const cleaned = raw.trim().slice(0, 32);
  return cleaned || 'Đang quan sát';
}

/**
 * Normalizes bounding boxes supporting both 0..1 and 0..1000 coordinate scales.
 * Returns null if the box is invalid or degenerate.
 */
export function normalizeBox2d(
  rawBox: unknown,
  forceScale1000 = false
): [number, number, number, number] | null {
  if (!Array.isArray(rawBox) || rawBox.length !== 4) return null;
  const nums = rawBox.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return null;

  let [ymin, xmin, ymax, xmax] = nums;
  const maxVal = Math.max(ymin, xmin, ymax, xmax);

  // If any coordinate exceeds 1, or caller determined batch uses 0..1000 scale, divide by 1000.
  if (maxVal > 1.001 || (forceScale1000 && maxVal <= 1000)) {
    ymin /= 1000;
    xmin /= 1000;
    ymax /= 1000;
    xmax /= 1000;
  }

  // Clamp to valid [0, 1] range
  ymin = Math.max(0, Math.min(1, ymin));
  xmin = Math.max(0, Math.min(1, xmin));
  ymax = Math.max(0, Math.min(1, ymax));
  xmax = Math.max(0, Math.min(1, xmax));

  // Reject inverted or tiny/zero-area boxes
  if (ymax - ymin < 0.015 || xmax - xmin < 0.015) return null;

  return [ymin, xmin, ymax, xmax];
}

/**
 * Computes Intersection-over-Union (0..1) for normalized [ymin, xmin, ymax, xmax] boxes.
 */
export function computeBoxIoU(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  const interY1 = Math.max(a[0], b[0]);
  const interX1 = Math.max(a[1], b[1]);
  const interY2 = Math.min(a[2], b[2]);
  const interX2 = Math.min(a[3], b[3]);
  const interH = Math.max(0, interY2 - interY1);
  const interW = Math.max(0, interX2 - interX1);
  const interArea = interH * interW;
  if (interArea <= 0) return 0;

  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const union = areaA + areaB - interArea;
  return union > 0 ? interArea / union : 0;
}

/**
 * Removes near-duplicate boxes drawn over the exact same person while keeping
 * distinct adjacent/partially-occluded people intact.
 * Violations take priority over attention and normal labels.
 */
export function dedupeOverlappingDetections(
  detections: BoundingBoxDetection[],
  iouThreshold = 0.72
): BoundingBoxDetection[] {
  const priority = (k: BoundingBoxDetection['kind']) =>
    k === 'violation' ? 3 : k === 'attention' ? 2 : 1;

  const sorted = [...detections].sort((a, b) => priority(b.kind) - priority(a.kind));
  const kept: BoundingBoxDetection[] = [];

  for (const det of sorted) {
    const cy = (det.box_2d[0] + det.box_2d[2]) / 2;
    const cx = (det.box_2d[1] + det.box_2d[3]) / 2;
    const isDuplicate = kept.some((existing) => {
      const iou = computeBoxIoU(det.box_2d, existing.box_2d);
      if (iou < iouThreshold) return false;
      const ecy = (existing.box_2d[0] + existing.box_2d[2]) / 2;
      const ecx = (existing.box_2d[1] + existing.box_2d[3]) / 2;
      const minDim = Math.min(
        det.box_2d[2] - det.box_2d[0],
        det.box_2d[3] - det.box_2d[1],
        existing.box_2d[2] - existing.box_2d[0],
        existing.box_2d[3] - existing.box_2d[1]
      );
      const centerDist = Math.hypot(cy - ecy, cx - ecx);
      return centerDist < Math.max(0.06, minDim * 0.65);
    });
    if (!isDuplicate) {
      kept.push(det);
    }
  }

  return kept;
}

function extractJsonObject(rawText: string): string | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();

  // Fast path: raw string is already JSON
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed;
  }

  // Try extracting from markdown fenced block ```json ... ```
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    const inner = fenceMatch[1].trim();
    if (inner.startsWith('{')) return inner;
  }

  // Fallback: locate outermost { ... }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return null;
}

export function parseGeminiResponse(rawText: string): AnalysisResult {
  const jsonText = extractJsonObject(rawText);
  if (!jsonText) {
    throw new Error('Phản hồi từ hệ thống AI không chứa JSON hợp lệ.');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    throw new Error('Không thể phân tích cú pháp JSON từ hệ thống AI.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Cấu trúc JSON từ hệ thống AI không đúng định dạng đối tượng.');
  }

  const rawDetections = Array.isArray(parsed.detections) ? parsed.detections : [];
  // Detect whether batch uses 0-1000 scale across all boxes
  const uses1000Scale = rawDetections.some((d) => {
    if (!d || typeof d !== 'object') return false;
    const b = (d as Record<string, unknown>).box_2d;
    return Array.isArray(b) && b.some((v) => Number(v) > 1.001);
  });

  const detections: BoundingBoxDetection[] = [];
  for (const item of rawDetections) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const normalized = normalizeBox2d(obj.box_2d, uses1000Scale);
    if (!normalized) continue;
    const label = normalizeLabel(obj.label);
    detections.push({
      box_2d: normalized,
      label,
      kind: classifyLabelKind(label),
    });
  }

  const dedupedDetections = dedupeOverlappingDetections(detections);
  const presentCount = toSafeInt(parsed.present_count, dedupedDetections.length);
  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim().slice(0, 220)
      : 'Đã cập nhật kết quả quan sát khung hình.';
  const suggestion =
    typeof parsed.suggestion === 'string' && parsed.suggestion.trim()
      ? parsed.suggestion.trim().slice(0, 220)
      : 'Tiếp tục duy trì nhịp giảng dạy và tương tác với lớp.';

  const handRaiseCount = toSafeInt(parsed.hand_raise_count, 0);
  const interactionCount = Math.max(handRaiseCount, toSafeInt(parsed.interaction_count, handRaiseCount));
  const rawConf = typeof parsed.confidence_level === 'string' ? parsed.confidence_level.toLowerCase().trim() : '';
  const confidenceLevel =
    rawConf === 'low' || rawConf === 'medium' || rawConf === 'high' ? rawConf : 'high';
  const confidenceReason =
    typeof parsed.confidence_reason === 'string' ? parsed.confidence_reason.trim().slice(0, 160) : '';

  return {
    present_count: presentCount,
    focus_percent: toSafePercent(parsed.focus_percent, 0),
    facing_board_percent: toSafePercent(parsed.facing_board_percent, 0),
    note_taking_count: toSafeInt(parsed.note_taking_count, 0),
    interaction_count: interactionCount,
    head_down_count: toSafeInt(parsed.head_down_count, 0),
    hand_raise_count: handRaiseCount,
    phone_count: toSafeInt(parsed.phone_count, 0),
    sleeping_count: toSafeInt(parsed.sleeping_count, 0),
    talking_count: toSafeInt(parsed.talking_count, 0),
    leaving_seat_count: toSafeInt(parsed.leaving_seat_count, 0),
    confidence_level: confidenceLevel,
    confidence_reason: confidenceReason,
    summary,
    suggestion,
    detections: dedupedDetections,
  };
}

export function classifyGeminiError(status: number | null, message: string): ClassifiedError {
  const lower = (message || '').toLowerCase();

  if (
    status === 401 ||
    (status === 400 && (lower.includes('api key') || lower.includes('api_key_invalid'))) ||
    (status === 403 && (lower.includes('api key') || lower.includes('permission') || lower.includes('unregistered')))
  ) {
    return {
      code: 'INVALID_KEY',
      message: 'API key không hợp lệ hoặc không có quyền truy cập. Hệ thống đã tự tạm dừng.',
      shouldPause: true,
    };
  }

  if (
    status === 429 ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('exceeded')
  ) {
    return {
      code: 'QUOTA_EXCEEDED',
      message: 'Đã chạm giới hạn quota hoặc tần suất gọi API. Hệ thống đã tự tạm dừng để tránh tốn chi phí.',
      shouldPause: true,
    };
  }

  if (lower.includes('timeout') || lower.includes('quá thời gian') || lower.includes('aborterror')) {
    return {
      code: 'TIMEOUT',
      message: 'Hệ thống AI phản hồi quá chậm. Khung hình này được bỏ qua.',
      shouldPause: false,
    };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network') ||
    lower.includes('mất kết nối') ||
    lower.includes('enotfound')
  ) {
    return {
      code: 'NETWORK',
      message: 'Mất kết nối mạng hoặc không thể kết nối tới máy chủ AI. Hệ thống đã tự tạm dừng.',
      shouldPause: true,
    };
  }

  if (lower.includes('json')) {
    return {
      code: 'PARSE_ERROR',
      message: 'Máy chủ AI trả về dữ liệu không đúng định dạng JSON. Sẽ thử lại ở chu kỳ tiếp theo.',
      shouldPause: false,
    };
  }

  return {
    code: 'UNKNOWN',
    message: message || 'Không thể phân tích khung hình. Vui lòng thử lại.',
    shouldPause: status !== null && status >= 400 && status < 500,
  };
}

export function extractTextFromGeminiPayload(payload: unknown): string {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Phản hồi rỗng từ máy chủ AI.');
  }
  const candidates = (payload as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error('Hệ thống AI không trả về kết quả phân tích nào.');
  }
  const first = candidates[0] as { content?: { parts?: Array<{ text?: string }> } };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('Hệ thống AI trả về nội dung rỗng.');
  }
  const text = parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('\n')
    .trim();
  if (!text) {
    throw new Error('Hệ thống AI không trả về văn bản JSON.');
  }
  return text;
}
