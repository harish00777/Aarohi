import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDemoHistory } from './baseline';
import { evaluateTriage } from './triage';
import type { CheckInEntry } from './types';

function cloneEntry(base: CheckInEntry, overrides: Partial<CheckInEntry>): CheckInEntry {
  return {
    ...base,
    ...overrides,
    features: { ...base.features, ...(overrides.features ?? {}) },
    context: { ...base.context, ...(overrides.context ?? {}) },
  };
}

test('evaluateTriage never judges before 7 check-ins', () => {
  const demo = generateDemoHistory();
  const res = evaluateTriage(demo.slice(0, 5));
  assert.equal(res.tier, 'Calibrating');
});

test('one odd day is capped at Watch while multi-day drift escalates to Talk/Urgent', () => {
  const demo = generateDemoHistory();
  const baseline13 = demo.slice(0, 13);

  // One heavily drifted day with no prior drift -> at most Watch
  const oneOddDay = [
    ...baseline13,
    cloneEntry(demo[13], {
      id: 'odd-1',
      context: { poorSleep: false, coldOrThroat: false, noisyRoom: false },
      features: { ...demo[13].features, meanPauseSec: 1.1, speechRateWpm: 112, pitchRangeHz: 22 },
    }),
  ];
  const singleRes = evaluateTriage(oneOddDay);
  assert.equal(singleRes.tier, 'Watch');

  // Three consecutive drifted days -> Talk or Urgent
  const sustained = [
    ...baseline13,
    cloneEntry(demo[13], { id: 'd1', context: { poorSleep: false, coldOrThroat: false, noisyRoom: false } }),
    cloneEntry(demo[13], { id: 'd2', context: { poorSleep: false, coldOrThroat: false, noisyRoom: false } }),
    cloneEntry(demo[13], { id: 'd3', context: { poorSleep: false, coldOrThroat: false, noisyRoom: false } }),
  ];
  const multiRes = evaluateTriage(sustained);
  assert.ok(multiRes.tier === 'Talk' || multiRes.tier === 'Urgent');
});

test('Confound Shield lowers confidence and lists context, Confidence Gate returns Uncertain on thin signal', () => {
  const demo = generateDemoHistory();
  const noisy = [
    ...demo.slice(0, 13),
    cloneEntry(demo[13], {
      id: 'noisy-1',
      context: { poorSleep: true, coldOrThroat: true, noisyRoom: true },
      features: { ...demo[13].features, qualityScore: 0.45, speechDurationSec: 8.5, noiseFloorDb: -24 },
    }),
  ];
  const res = evaluateTriage(noisy);
  assert.equal(res.tier, 'Uncertain');
  assert.equal(res.summaryHeadline, "Not enough signal, let's re-check");
  assert.ok(res.context.length >= 2);
});
