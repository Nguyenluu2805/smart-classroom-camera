import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregatePointsByMinute,
  applyTemporalPersistence,
  combineConfidence,
  compareWithPreviousSessions,
  computeMvpMetrics,
  createPersistenceTracker,
  findLowFocusWindows,
  generateExecutiveSummary,
  getClassStatusSummary,
} from '../src/lib/classroomAnalytics.ts';
import { assessFrameLighting } from '../src/lib/sceneDetector.ts';

test('applyTemporalPersistence holds single-frame violations in monitoring and confirms on consecutive scans (TC04/TC05)', () => {
  const t0 = createPersistenceTracker();
  const s1 = applyTemporalPersistence(
    { phone_count: 1, sleeping_count: 0, talking_count: 0, leaving_seat_count: 0 },
    t0,
    2
  );
  assert.equal(s1.confirmed.phone, 0);
  assert.equal(s1.monitoring.phone, 1);
  assert.equal(s1.confirmedTotal, 0);

  const s2 = applyTemporalPersistence(
    { phone_count: 2, sleeping_count: 0, talking_count: 0, leaving_seat_count: 0 },
    s1.tracker,
    2
  );
  assert.equal(s2.confirmed.phone, 2);
  assert.equal(s2.monitoring.phone, 0);
  assert.equal(s2.confirmedTotal, 2);

  // Clears cleanly when behavior stops
  const s3 = applyTemporalPersistence(
    { phone_count: 0, sleeping_count: 0, talking_count: 0, leaving_seat_count: 0 },
    s2.tracker,
    2
  );
  assert.equal(s3.tracker.phone, 0);
  assert.equal(s3.confirmedTotal, 0);
});

test('assessFrameLighting flags dark, overexposed, and low-contrast frames (TC06)', () => {
  assert.equal(assessFrameLighting(new Uint8Array(100).fill(20)).quality, 'low');
  assert.equal(assessFrameLighting(new Uint8Array(100).fill(240)).quality, 'low');
  assert.equal(assessFrameLighting(new Uint8Array(100).fill(128)).quality, 'low'); // zero contrast

  // Good alternating brightness & contrast
  const good = new Uint8Array(100);
  for (let i = 0; i < 100; i++) good[i] = i % 2 === 0 ? 75 : 175;
  assert.equal(assessFrameLighting(good).quality, 'high');
});

test('combineConfidence takes minimum of AI and lighting confidence', () => {
  const combined = combineConfidence('high', '', { quality: 'low', note: 'Phòng tối.' });
  assert.equal(combined.level, 'low');
  assert.match(combined.reason, /Phòng tối/);
});

test('getClassStatusSummary produces accurate 3-level status and low-confidence warning', () => {
  const base = {
    present_count: 10,
    facing_board_percent: 80,
    head_down_count: 0,
    hand_raise_count: 1,
    phone_count: 0,
    sleeping_count: 0,
    talking_count: 0,
    leaving_seat_count: 0,
    summary: '',
    suggestion: '',
    detections: [],
  };
  assert.equal(getClassStatusSummary({ ...base, focus_percent: 85 }, 0).label, 'Tập trung tốt');
  assert.equal(getClassStatusSummary({ ...base, focus_percent: 65 }, 0).label, 'Bắt đầu giảm');
  assert.equal(getClassStatusSummary({ ...base, focus_percent: 45 }, 0).label, 'Cần tương tác');
  assert.equal(
    getClassStatusSummary({ ...base, focus_percent: 90, confidence_level: 'low' }, 0).label,
    'Độ tin cậy thấp'
  );
});

test('aggregatePointsByMinute and findLowFocusWindows summarize sustained drops cleanly', () => {
  const mk = (iso, focus, activity = 'lecture') => ({
    id: iso,
    timestamp: iso,
    mode: 'wide',
    source: 'camera',
    activity,
    present_count: 10,
    focus_percent: focus,
    facing_board_percent: focus,
    note_taking_count: 2,
    interaction_count: 1,
    head_down_count: 0,
    hand_raise_count: 1,
    phone_count: 0,
    sleeping_count: 0,
    talking_count: 0,
    leaving_seat_count: 0,
    summary: '',
    suggestion: '',
    detections: [],
  });

  const pts = [
    mk('2026-12-31T08:00:10+07:00', 80),
    mk('2026-12-31T08:00:40+07:00', 90),
    mk('2026-12-31T08:01:10+07:00', 50),
    mk('2026-12-31T08:02:10+07:00', 45),
    mk('2026-12-31T08:03:10+07:00', 30, 'break'), // break excluded from low-focus warning
    mk('2026-12-31T08:04:10+07:00', 82),
  ];

  const buckets = aggregatePointsByMinute(pts);
  assert.equal(buckets.length, 5);
  assert.equal(buckets[0].avgFocus, 85);
  const windows = findLowFocusWindows(buckets, 60);
  assert.equal(windows.length, 1);
  assert.equal(windows[0].minutes, 2);
  assert.equal(windows[0].minFocus, 45);
});

test('computeMvpMetrics computes accuracy trend match, avg latency, and false positive rate', () => {
  const session = {
    id: 's1',
    mode: 'wide',
    source: 'camera',
    sessionDate: '2026-12-31',
    shiftCode: 'CA1',
    className: 'CNTT-K21',
    subjectName: '',
    roomName: '',
    startedAt: '2026-12-31T08:00:00Z',
    endedAt: '2026-12-31T08:10:00Z',
    points: [
      {
        id: 'p1',
        timestamp: '2026-12-31T08:01:00Z',
        mode: 'wide',
        source: 'camera',
        present_count: 10,
        focus_percent: 60,
        facing_board_percent: 60,
        head_down_count: 0,
        hand_raise_count: 0,
        phone_count: 1,
        sleeping_count: 0,
        talking_count: 0,
        leaving_seat_count: 0,
        latencyMs: 1200,
        falsePositive: true,
        summary: '',
        suggestion: '',
        detections: [],
      },
      {
        id: 'p2',
        timestamp: '2026-12-31T08:02:00Z',
        mode: 'wide',
        source: 'camera',
        present_count: 10,
        focus_percent: 65,
        facing_board_percent: 65,
        head_down_count: 0,
        hand_raise_count: 0,
        phone_count: 0,
        sleeping_count: 1,
        talking_count: 0,
        leaving_seat_count: 0,
        latencyMs: 1800,
        falsePositive: false,
        summary: '',
        suggestion: '',
        detections: [],
      },
    ],
    manualChecks: [
      {
        id: 'm1',
        timestamp: '2026-12-31T08:01:00Z',
        manual: { present_count: 10, focus_percent: 62, head_down_count: 0, hand_raise_count: 0, phone_count: 0, sleeping_count: 0, talking_count: 0, leaving_seat_count: 0, note: '' },
        ai: { present_count: 10, focus_percent: 60, head_down_count: 0, hand_raise_count: 0, phone_count: 1, sleeping_count: 0, talking_count: 0, leaving_seat_count: 0 },
        absErrorPresent: 0,
        absErrorFocus: 2,
        absErrorViolations: 1,
      },
    ],
  };

  const mvp = computeMvpMetrics(session);
  assert.equal(mvp.avgLatencyMs, 1500);
  assert.equal(mvp.flaggedAlertCount, 2);
  assert.equal(mvp.falsePositiveCount, 1);
  assert.equal(mvp.falsePositiveRatePct, 50);
  assert.equal(mvp.trendMatchPct, 100);
});

test('generateExecutiveSummary produces 3 grounded sentences or honest empty message', () => {
  const empty = {
    id: 'empty',
    mode: 'wide',
    source: 'camera',
    sessionDate: '2026-12-31',
    shiftCode: 'CA1',
    className: 'CNTT-K21',
    subjectName: '',
    roomName: '',
    startedAt: '2026-12-31T08:00:00Z',
    endedAt: null,
    points: [],
    manualChecks: [],
  };
  assert.equal(generateExecutiveSummary(empty).length, 1);
  assert.match(generateExecutiveSummary(empty)[0], /chưa ghi nhận/);

  const active = {
    ...empty,
    id: 's-act',
    points: [
      {
        id: 'p1',
        timestamp: '2026-12-31T08:00:00+07:00',
        mode: 'wide',
        source: 'camera',
        present_count: 20,
        focus_percent: 82,
        facing_board_percent: 80,
        interaction_count: 3,
        head_down_count: 0,
        hand_raise_count: 3,
        phone_count: 0,
        sleeping_count: 0,
        talking_count: 0,
        leaving_seat_count: 0,
        summary: '',
        suggestion: '',
        detections: [],
      },
      {
        id: 'p2',
        timestamp: '2026-12-31T08:01:00+07:00',
        mode: 'wide',
        source: 'camera',
        present_count: 22,
        focus_percent: 48,
        facing_board_percent: 50,
        interaction_count: 1,
        head_down_count: 2,
        hand_raise_count: 1,
        phone_count: 1,
        sleeping_count: 0,
        talking_count: 0,
        leaving_seat_count: 0,
        summary: '',
        suggestion: '',
        detections: [],
      },
    ],
  };
  const lines = generateExecutiveSummary(active);
  assert.equal(lines.length, 3);
  assert.match(lines[0], /65%/);
  assert.match(lines[1], /48%/);
  assert.match(lines[2], /Gợi ý:/);
});

test('compareWithPreviousSessions prefers same class and computes exact deltas', () => {
  const mkSess = (id, className, focus, handRaise, phone) => ({
    id,
    mode: 'wide',
    source: 'camera',
    sessionDate: '2026-12-31',
    shiftCode: 'CA1',
    className,
    subjectName: '',
    roomName: '',
    startedAt: '2026-12-31T08:00:00Z',
    endedAt: '2026-12-31T09:00:00Z',
    points: [
      {
        id: `${id}-p1`,
        timestamp: '2026-12-31T08:00:00Z',
        mode: 'wide',
        source: 'camera',
        present_count: 15,
        focus_percent: focus,
        facing_board_percent: focus,
        head_down_count: 0,
        hand_raise_count: handRaise,
        phone_count: phone,
        sleeping_count: 0,
        talking_count: 0,
        leaving_seat_count: 0,
        summary: '',
        suggestion: '',
        detections: [],
      },
    ],
    manualChecks: [],
  });

  const cur = mkSess('cur', 'CNTT-K21A', 82, 5, 1);
  const prevSame = mkSess('p1', ' cntt-k21a ', 72, 2, 3);
  const prevOther = mkSess('p2', 'KT-K22', 40, 0, 10);

  const cmpSame = compareWithPreviousSessions(cur, [cur, prevSame, prevOther]);
  assert.ok(cmpSame);
  assert.equal(cmpSame.scope, 'same_class');
  assert.equal(cmpSame.previousCount, 1);
  assert.equal(cmpSame.focusDelta, 10);
  assert.equal(cmpSame.interactionDelta, 3);
  assert.equal(cmpSame.violationDelta, -2);

  const cmpAll = compareWithPreviousSessions(cur, [cur, prevOther]);
  assert.ok(cmpAll);
  assert.equal(cmpAll.scope, 'all_sessions');
  assert.equal(cmpAll.focusDelta, 42);

  assert.equal(compareWithPreviousSessions(cur, [cur]), null);
});
