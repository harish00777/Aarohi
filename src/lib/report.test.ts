import assert from 'node:assert/strict';
import test from 'node:test';
import { generateDemoHistory } from './baseline';
import {
  buildFallbackReport,
  generateAarohiReport,
  sanitizeNonDiagnosticText,
} from './report';

test('FirstLook fallback triggers when fewer than 7 check-ins exist and avoids judgment', () => {
  const demo = generateDemoHistory().slice(0, 3);
  const report = buildFallbackReport({
    entry: demo[demo.length - 1],
    history: demo,
  });

  assert.equal(report.tier, 'FirstLook');
  assert.match(report.headline, /3 of 7/);
  assert.match(report.summary, /check-in 3 of 7/i);
  assert.ok(report.measurements.every((m) => /Baseline building/.test(m.vsUsual)));
  assert.ok(report.whatToTry.some((item) => /breath/i.test(item.title)));
});

test('Calibrated fallback report provides full structured measurements and changes', () => {
  const demo = generateDemoHistory();
  const report = buildFallbackReport({
    entry: demo[demo.length - 1],
    history: demo,
  });

  assert.notEqual(report.tier, 'FirstLook');
  assert.ok(report.measurements.length >= 4);
  assert.ok(report.whatChanged.length >= 3);
  assert.ok(report.questionsToAskAClinician.length >= 1);
  assert.ok(report.disclaimer.length > 10);
});

test('sanitizeNonDiagnosticText strips banned clinical labels', () => {
  const cleaned = sanitizeNonDiagnosticText(
    'This is not depression, anxiety, or any mental disorder.',
  );
  assert.equal(/depression|anxiety|disorder/i.test(cleaned), false);
});

test('generateAarohiReport aborts with crisisTriggered when crisis text is present', async () => {
  const demo = generateDemoHistory().slice(0, 2);
  const outcome = await generateAarohiReport({
    entry: demo[demo.length - 1],
    history: demo,
    userNote: 'I feel hopeless and do not want to live anymore',
  });

  assert.equal(outcome.crisisTriggered, true);
  assert.equal(outcome.report, null);

  const safeOutcome = await generateAarohiReport({
    entry: demo[demo.length - 1],
    history: demo,
    userNote: 'Slept well and feeling calm today',
  });
  assert.equal(safeOutcome.crisisTriggered, false);
  assert.ok(safeOutcome.report);
});
