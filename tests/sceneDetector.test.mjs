import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFrameDiffPercent,
  detectSceneChange,
  SCENE_CHANGE_THRESHOLD,
  SCENE_CUT_MIN_ZONES,
  shouldEscalateToDeepModel,
  UNCHANGED_FRAME_THRESHOLD,
} from '../src/lib/sceneDetector.ts';

test('computeFrameDiffPercent returns 0 for identical buffers', () => {
  const a = new Uint8Array([10, 50, 120, 200]);
  const b = new Uint8Array([10, 50, 120, 200]);
  assert.equal(computeFrameDiffPercent(a, b), 0);
});

test('computeFrameDiffPercent identifies truly static frames below UNCHANGED_FRAME_THRESHOLD', () => {
  const a = new Uint8Array(100).fill(100);
  const b = new Uint8Array(100).fill(103); // 3 / 255 ≈ 1.18%
  const diff = computeFrameDiffPercent(a, b);
  assert.ok(diff < UNCHANGED_FRAME_THRESHOLD);
  assert.ok(diff < SCENE_CHANGE_THRESHOLD);
});

test('detectSceneChange catches global cuts and multi-zone shifts while ignoring minor jitter', () => {
  const w = 64;
  const h = 36;
  const base = new Uint8Array(w * h).fill(100);

  // Identical
  assert.equal(detectSceneChange(base, base, w, h).isSceneChange, false);

  // Minor camera jitter
  const jitter = new Uint8Array(w * h).fill(105);
  assert.equal(detectSceneChange(jitter, base, w, h).isSceneChange, false);

  // Global scene cut (>= 13%)
  const cut = new Uint8Array(w * h).fill(160); // 60 / 255 ≈ 23.5%
  const cutRes = detectSceneChange(cut, base, w, h);
  assert.equal(cutRes.isSceneChange, true);
  assert.ok(cutRes.globalDiff >= SCENE_CHANGE_THRESHOLD);

  // Multi-zone shift (change 6 of 12 zones significantly while keeping global average moderate)
  const zoned = new Uint8Array(base);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 48; x++) {
      zoned[y * w + x] = 160; // top-left 3x2 = 6 zones shifted ~23.5%
    }
  }
  const zoneRes = detectSceneChange(zoned, base, w, h);
  assert.equal(zoneRes.isSceneChange, true);
  assert.ok(zoneRes.changedZones >= SCENE_CUT_MIN_ZONES);
});

test('computeFrameDiffPercent handles null, empty, and mismatched lengths safely', () => {
  assert.equal(computeFrameDiffPercent(null, undefined), 0);
  assert.equal(computeFrameDiffPercent(new Uint8Array(0), new Uint8Array(0)), 0);
  assert.equal(computeFrameDiffPercent(new Uint8Array(4), new Uint8Array(5)), 0);
});

test('shouldEscalateToDeepModel skips deep model on calm normal frame in economy/balanced mode', () => {
  const res = shouldEscalateToDeepModel({
    costProfile: 'balanced',
    quickResult: {
      focus_percent: 82,
      phone_count: 0,
      sleeping_count: 0,
      talking_count: 0,
      leaving_seat_count: 0,
    },
    prevFocusPercent: 85,
    msSinceLastDeep: 15000,
    deepIntervalMs: 45000,
  });
  assert.deepEqual(res, { escalate: false, reason: 'none' });
});

test('shouldEscalateToDeepModel escalates on violation, >=15% focus drop, and periodic check', () => {
  const base = {
    costProfile: 'economy',
    prevFocusPercent: 85,
    msSinceLastDeep: 10000,
    deepIntervalMs: 60000,
  };

  assert.deepEqual(
    shouldEscalateToDeepModel({
      ...base,
      quickResult: {
        focus_percent: 80,
        phone_count: 1,
        sleeping_count: 0,
        talking_count: 0,
        leaving_seat_count: 0,
      },
    }),
    { escalate: true, reason: 'violation' }
  );

  assert.deepEqual(
    shouldEscalateToDeepModel({
      ...base,
      quickResult: {
        focus_percent: 65,
        phone_count: 0,
        sleeping_count: 0,
        talking_count: 0,
        leaving_seat_count: 0,
      },
    }),
    { escalate: true, reason: 'focus_drop' }
  );

  assert.deepEqual(
    shouldEscalateToDeepModel({
      ...base,
      msSinceLastDeep: 61000,
      quickResult: {
        focus_percent: 84,
        phone_count: 0,
        sleeping_count: 0,
        talking_count: 0,
        leaving_seat_count: 0,
      },
    }),
    { escalate: true, reason: 'periodic' }
  );
});

test('shouldEscalateToDeepModel always escalates in max_accuracy mode', () => {
  const res = shouldEscalateToDeepModel({
    costProfile: 'max_accuracy',
    quickResult: {
      focus_percent: 90,
      phone_count: 0,
      sleeping_count: 0,
      talking_count: 0,
      leaving_seat_count: 0,
    },
    prevFocusPercent: 90,
    msSinceLastDeep: 1000,
    deepIntervalMs: 45000,
  });
  assert.deepEqual(res, { escalate: true, reason: 'always' });
});
