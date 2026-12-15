import assert from 'node:assert/strict';
import test from 'node:test';
import { generateDemoHistory } from './baseline';
import { generateInterviewReport } from './interviewReport';
import { buildFallbackInterviewReport } from './interviewReportFallback';
import type { InterviewAnswer } from './types';

const SAMPLE_ANSWERS: InterviewAnswer[] = [
  { domain: 'sleep', question: 'How did you sleep?', answer: 'Restless night with short sleep' },
  { domain: 'energy', question: 'How is energy?', answer: 'A bit drained this morning' },
  { domain: 'stress', question: 'Mental load?', answer: 'Work pressure and deadlines' },
  { domain: 'social', question: 'Talked with friends?', answer: 'Yes, stayed in touch with a friend' },
];

test('Conversation-only interview fallback marks modeLabel cleanly without voice data', () => {
  const rep = buildFallbackInterviewReport({
    id: 'irep-1',
    dateLabel: '15 Dec',
    answers: SAMPLE_ANSWERS,
    todayVoice: null,
    historyCount: 0,
    triage: null,
  });

  assert.equal(rep.modeLabel, 'Conversation only');
  assert.equal(rep.agreement, 'not enough information');
  assert.ok(rep.conversationFindings.themes.length >= 2);
  assert.ok(rep.whatToTry[0].title.toLowerCase().includes('breathing'));
  assert.ok(rep.strengths.length >= 1);
});

test('Combined voice + conversation report merges today voice check-in when present', () => {
  const demo = generateDemoHistory();
  const rep = buildFallbackInterviewReport({
    id: 'irep-2',
    dateLabel: '15 Dec',
    answers: SAMPLE_ANSWERS,
    todayVoice: demo[demo.length - 1],
    historyCount: demo.length,
    triage: {
      tier: 'Watch',
      confidence: 'High',
      confidenceScore: 0.8,
      moved: [],
      context: [],
      summaryHeadline: 'Gentle shift',
    },
  });

  assert.equal(rep.modeLabel, 'Voice + Conversation');
  assert.equal(rep.overallTier, 'Watch');
});

test('generateInterviewReport stops immediately with crisisTriggered on distress phrases', async () => {
  const outcome = await generateInterviewReport({
    answers: [
      ...SAMPLE_ANSWERS.slice(0, 2),
      { domain: 'stress', question: 'Mental load?', answer: 'I do not want to live anymore' },
    ],
    history: [],
  });

  assert.equal(outcome.crisisTriggered, true);
  assert.equal(outcome.report, null);
});
