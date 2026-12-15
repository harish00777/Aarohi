import assert from 'node:assert/strict';
import test from 'node:test';
import { computeBaseline, generateDemoHistory } from './baseline';
import { analyzeDriftRadar, resolveTimelineSegments } from './driftRadar';

test('analyzeDriftRadar produces 6 axes and SHAP contributions summing to 100%', () => {
  const history = generateDemoHistory();
  const baseline = computeBaseline(history);
  const analysis = analyzeDriftRadar(history, baseline);

  assert.equal(analysis.axes.length, 6);
  assert.equal(analysis.contributions.length, 6);
  const sum = analysis.contributions.reduce((acc, c) => acc + c.sharePct, 0);
  assert.equal(sum, 100);
  assert.equal(analysis.changePoint.detected, true);
  assert.ok(analysis.changePoint.changeDateLabel);
});

test('analyzeDriftRadar stays quiet when history is steady', () => {
  const steady = generateDemoHistory().slice(0, 10);
  const baseline = computeBaseline(steady);
  const analysis = analyzeDriftRadar(steady, baseline);

  assert.equal(analysis.changePoint.detected, false);
});

test('resolveTimelineSegments returns speech and silence blocks covering duration', () => {
  const latest = generateDemoHistory()[13];
  const segs = resolveTimelineSegments(latest);

  assert.ok(segs.length >= 4);
  assert.ok(segs.some((s) => s.kind === 'speech'));
  assert.ok(segs.some((s) => s.kind === 'silence'));
});
