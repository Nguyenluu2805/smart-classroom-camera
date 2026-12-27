import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClassroomPrompt,
  classifyGeminiError,
  computeBoxIoU,
  dedupeOverlappingDetections,
  extractTextFromGeminiPayload,
  normalizeBox2d,
  parseGeminiResponse,
} from '../src/lib/geminiParser.ts';

test('buildClassroomPrompt includes privacy rule and mode/stage instruction', () => {
  const near = buildClassroomPrompt('near');
  const wide = buildClassroomPrompt('wide');
  const quick = buildClassroomPrompt('wide', 'quick');
  const deep = buildClassroomPrompt('wide', 'deep');
  assert.match(near, /WEBCAM GẦN/i);
  assert.match(wide, /CAMERA TOÀN LỚP/i);
  assert.match(near, /KHÔNG nhận diện danh tính/i);
  assert.match(wide, /box_2d/i);
  assert.match(quick, /SƠ BỘ TỨC THÌ/i);
  assert.match(deep, /PHÂN TÍCH KỸ/i);
});

test('parseGeminiResponse handles valid JSON with 0-1000 coordinates', () => {
  const raw = JSON.stringify({
    present_count: 10,
    focus_percent: 82,
    facing_board_percent: 85,
    head_down_count: 1,
    hand_raise_count: 2,
    phone_count: 1,
    sleeping_count: 0,
    talking_count: 2,
    leaving_seat_count: 0,
    summary: 'Lớp khá tập trung, có 1 người dùng điện thoại.',
    suggestion: 'Đặt một câu hỏi ngắn để kéo lại sự chú ý.',
    detections: [
      { box_2d: [100, 200, 500, 400], label: 'Tập trung' },
      { box_2d: [250, 550, 750, 800], label: 'Điện thoại' },
    ],
  });

  const res = parseGeminiResponse(raw);
  assert.equal(res.present_count, 10);
  assert.equal(res.focus_percent, 82);
  assert.equal(res.phone_count, 1);
  assert.equal(res.detections.length, 2);
  // Violations are prioritized first by dedupeOverlappingDetections
  const phoneDet = res.detections.find((d) => d.label === 'Điện thoại');
  const normalDet = res.detections.find((d) => d.label === 'Tập trung');
  assert.ok(phoneDet && normalDet);
  assert.deepEqual(normalDet.box_2d, [0.1, 0.2, 0.5, 0.4]);
  assert.equal(normalDet.kind, 'normal');
  assert.equal(phoneDet.kind, 'violation');
});

test('parseGeminiResponse handles markdown-fenced JSON and 0-1 coordinates', () => {
  const raw = `Dưới đây là kết quả:\n\`\`\`json\n{
    "present_count": 3,
    "focus_percent": 115,
    "facing_board_percent": -10,
    "detections": [
      { "box_2d": [0.1, 0.2, 0.6, 0.5], "label": "Giơ tay" }
    ]
  }\n\`\`\``;

  const res = parseGeminiResponse(raw);
  assert.equal(res.present_count, 3);
  assert.equal(res.focus_percent, 100); // clamped
  assert.equal(res.facing_board_percent, 0); // clamped
  assert.deepEqual(res.detections[0].box_2d, [0.1, 0.2, 0.6, 0.5]);
  assert.equal(res.detections[0].kind, 'attention');
});

test('normalizeBox2d drops invalid, inverted, and tiny boxes', () => {
  assert.equal(normalizeBox2d(null), null);
  assert.equal(normalizeBox2d([1, 2, 3]), null);
  assert.equal(normalizeBox2d([NaN, 0, 1, 1]), null);
  assert.equal(normalizeBox2d([0.8, 0.2, 0.3, 0.5]), null); // ymax < ymin
  assert.equal(normalizeBox2d([0.2, 0.2, 0.205, 0.5]), null); // too tiny
  assert.deepEqual(normalizeBox2d([120, 340, 560, 780]), [0.12, 0.34, 0.56, 0.78]);
});

test('parseGeminiResponse throws clear error on malformed JSON', () => {
  assert.throws(() => parseGeminiResponse('not json at all'), /JSON/);
  assert.throws(() => parseGeminiResponse('{broken: true}'), /JSON/);
});

test('classifyGeminiError classifies key, quota, network, and timeout correctly', () => {
  const keyErr = classifyGeminiError(400, 'API key not valid. Please pass a valid API key.');
  assert.equal(keyErr.code, 'INVALID_KEY');
  assert.equal(keyErr.shouldPause, true);

  const quotaErr = classifyGeminiError(429, 'Quota exceeded for quota metric');
  assert.equal(quotaErr.code, 'QUOTA_EXCEEDED');
  assert.equal(quotaErr.shouldPause, true);

  const netErr = classifyGeminiError(null, 'Failed to fetch');
  assert.equal(netErr.code, 'NETWORK');
  assert.equal(netErr.shouldPause, true);

  const timeoutErr = classifyGeminiError(null, 'timeout');
  assert.equal(timeoutErr.code, 'TIMEOUT');
  assert.equal(timeoutErr.shouldPause, false);
});

test('extractTextFromGeminiPayload reads standard response shape', () => {
  const text = extractTextFromGeminiPayload({
    candidates: [{ content: { parts: [{ text: '{"present_count":2}' }] } }],
  });
  assert.equal(text, '{"present_count":2}');
});

test('computeBoxIoU computes intersection over union accurately', () => {
  assert.equal(computeBoxIoU([0, 0, 0.5, 0.5], [0, 0, 0.5, 0.5]), 1);
  assert.equal(computeBoxIoU([0, 0, 0.2, 0.2], [0.5, 0.5, 0.8, 0.8]), 0);
  const partial = computeBoxIoU([0.1, 0.1, 0.5, 0.5], [0.1, 0.3, 0.5, 0.7]);
  assert.ok(partial > 0.3 && partial < 0.4); // 1/3 ≈ 0.333
});

test('dedupeOverlappingDetections drops duplicates prioritizing violations and keeps adjacent people', () => {
  const kept = dedupeOverlappingDetections([
    { box_2d: [0.2, 0.2, 0.5, 0.4], label: 'Tập trung', kind: 'normal' },
    { box_2d: [0.21, 0.21, 0.51, 0.41], label: 'Điện thoại', kind: 'violation' }, // duplicate of same person
    { box_2d: [0.2, 0.38, 0.5, 0.58], label: 'Cúi đầu', kind: 'attention' }, // distinct neighbor
  ]);
  assert.equal(kept.length, 2);
  assert.equal(kept[0].label, 'Điện thoại');
  assert.equal(kept[1].label, 'Cúi đầu');
});
