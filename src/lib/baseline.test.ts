import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CALIBRATION_TARGET,
  computeBaseline,
  generateDemoHistory,
  mad,
  median,
  robustZScore,
} from './baseline';

test('median and MAD compute robust statistics accurately', () => {
  assert.equal(median([1, 3, 2, 100, 4]), 3);
  assert.equal(mad([1, 2, 3, 4, 5], 3), 1);
  // Constant input uses floor in robustZScore
  assert.ok(Math.abs(robustZScore(0.7, 0.6, 0, 0.05) - 1.349) < 1e-6);
});

test('computeBaseline refuses calibration before 7 check-ins', () => {
  const demo = generateDemoHistory();
  const partial = computeBaseline(demo.slice(0, CALIBRATION_TARGET - 1));
  assert.equal(partial.calibrated, false);
  assert.equal(partial.count, 6);

  const ready = computeBaseline(demo.slice(0, CALIBRATION_TARGET));
  assert.equal(ready.calibrated, true);
  assert.equal(ready.count, 7);
});

test('generateDemoHistory seeds 13 baseline days plus 1 drifted day', () => {
  const demo = generateDemoHistory();
  assert.equal(demo.length, 14);
  assert.equal(demo.every((d) => d.isDemo), true);
  assert.ok(demo[13].features.meanPauseSec > demo[0].features.meanPauseSec);
});
