import { CALIBRATION_TARGET } from './baseline';
import { sanitizeNonDiagnosticText } from './report';
import type {
  CheckInEntry,
  InterviewAnswer,
  InterviewReport,
  InterviewThemeFinding,
  ReportChangeItem,
  ReportTier,
  TriageResult,
} from './types';

const DISCLAIMER =
  'Aarohi is a voice-wellbeing tool, not a medical diagnosis. Only you and a qualified clinician can interpret health needs in full context.';

function extractThemesFromAnswers(answers: InterviewAnswer[]): InterviewThemeFinding[] {
  const rules: Array<{ theme: string; rx: RegExp; note: string }> = [
    { theme: 'sleep', rx: /sleep|rest|tired|insomnia|wake|bed|नींद|தூக்கம்/i, note: 'Mentioned around sleep or rest.' },
    { theme: 'energy', rx: /energy|drain|empty|fatigue|exhaust|ऊर्जा|ஆற்றல்/i, note: 'Reflected on daily energy.' },
    { theme: 'deadlines', rx: /work|study|deadline|pressure|plate|stress|काम|வேலை/i, note: 'Noted mental load or pressure.' },
    { theme: 'appetite', rx: /meal|eat|appetite|food|hungry|खाना|பசி/i, note: 'Shared routine and meals context.' },
    { theme: 'social', rx: /friend|family|talk|isolat|alone|quiet|दोस्त|நண்பர்கள்/i, note: 'Reflected on connection with others.' },
    { theme: 'calm', rx: /calm|enjoy|joy|peace|moment|good|well|सुकून|நிம்மதி/i, note: 'Noted moments of steadiness or ease.' },
  ];

  const findings: InterviewThemeFinding[] = [];
  for (const r of rules) {
    let mentions = 0;
    for (const a of answers) {
      if (r.rx.test(a.answer) || (a.domain === r.theme && a.answer.trim().length > 0)) {
        mentions++;
      }
    }
    if (mentions > 0) {
      findings.push({ theme: r.theme, mentions, note: r.note });
    }
  }
  return findings.sort((a, b) => b.mentions - a.mentions).slice(0, 5);
}

function summarizeDomain(answers: InterviewAnswer[], domain: InterviewAnswer['domain'], fallback: string): string {
  const hit = answers.find((a) => a.domain === domain);
  return hit ? `"${hit.answer}"` : fallback;
}

export function buildFallbackInterviewReport(params: {
  id: string;
  dateLabel: string;
  answers: InterviewAnswer[];
  todayVoice: CheckInEntry | null;
  historyCount: number;
  triage: TriageResult | null;
}): InterviewReport {
  const { id, dateLabel, answers, todayVoice, historyCount, triage } = params;
  const themes = extractThemesFromAnswers(answers);
  const joined = answers.map((a) => a.answer).join(' ').toLowerCase();

  const heavyHits = (joined.match(/hardly|drained|empty|isolat|pressure|plate|restless|no appetite|nothing/g) || []).length;
  const lightHits = (joined.match(/well|steady|calm|regular|in touch|quiet moment|good/g) || []).length;
  const mood: InterviewReport['conversationFindings']['mood'] =
    heavyHits > lightHits + 1 ? 'heavier' : lightHits > heavyHits ? 'lighter' : 'mixed';

  const strengths = answers
    .filter((a) => /well|steady|calm|regular|in touch|quiet moment|good/i.test(a.answer))
    .map((a) => `You noted ${a.domain} felt steady ("${a.answer}").`);
  if (strengths.length === 0) {
    strengths.push('You paused to check in and put words to how your week has felt.');
  }

  const hasCalibratedVoice = Boolean(todayVoice && triage && historyCount >= CALIBRATION_TARGET);
  const voiceFindings: ReportChangeItem[] = hasCalibratedVoice && triage
    ? triage.moved.slice(0, 4).map((m) => ({
        signal: m.label,
        direction: m.direction === 'higher' ? 'up' : m.direction === 'lower' ? 'down' : 'steady',
        plainMeaning: `${m.plainChange} (${m.currentValue}${m.unit} vs usual ${m.baselineMedian}${m.unit}).`,
      }))
    : todayVoice
      ? [
          {
            signal: 'Voice check-in saved',
            direction: 'steady',
            plainMeaning: `Baseline building (${historyCount} of ${CALIBRATION_TARGET}) — ${todayVoice.features.speechDurationSec.toFixed(1)}s clear speech at ${todayVoice.features.speechRateWpm} wpm.`,
          },
        ]
      : [
          {
            signal: 'No voice note today',
            direction: 'steady',
            plainMeaning: 'Conversation-only reflection — record a 30s voice check-in anytime to combine both.',
          },
        ];

  let agreement: InterviewReport['agreement'] = 'not enough information';
  let agreementNote = 'No calibrated voice check-in from today was available to compare with your words.';
  if (hasCalibratedVoice && triage) {
    const voiceShifted = triage.tier === 'Watch' || triage.tier === 'Talk' || triage.tier === 'Urgent';
    if ((voiceShifted && mood === 'heavier') || (!voiceShifted && mood === 'lighter')) {
      agreement = 'voice and words agree';
      agreementNote = 'Both your vocal pacing and what you shared in conversation point in a similar direction.';
    } else if (voiceShifted !== (mood === 'heavier') && mood !== 'mixed') {
      agreement = 'differ';
      agreementNote = 'Your vocal pace and your written reflections tell slightly different parts of the story today.';
    } else {
      agreement = 'voice and words agree';
      agreementNote = 'Your mixed day-to-day notes align gently with today’s subtle vocal read.';
    }
  }

  let overallTier: ReportTier = 'Steady';
  if (hasCalibratedVoice && triage) {
    overallTier = triage.tier === 'Calibrating' ? 'FirstLook' : triage.tier === 'Uncertain' ? 'Watch' : triage.tier;
  } else if (!todayVoice) {
    overallTier = mood === 'heavier' ? 'Watch' : 'Steady';
  } else {
    overallTier = 'FirstLook';
  }

  return {
    id,
    createdAt: new Date().toISOString(),
    dateLabel,
    modeLabel: todayVoice ? 'Voice + Conversation' : 'Conversation only',
    checkInId: todayVoice?.id,
    answers,
    headline: sanitizeNonDiagnosticText(
      todayVoice
        ? 'Your check-in conversation alongside today’s voice signals'
        : 'Conversation-only reflection from your guided check-in',
    ),
    summary: sanitizeNonDiagnosticText(
      `Across ${answers.length} reflections, you shared about ${themes.map((t) => t.theme).slice(0, 3).join(', ') || 'your daily routine'}. ${
        answers[0] ? `For sleep, you noted "${answers[0].answer}".` : ''
      } ${
        hasCalibratedVoice && triage
          ? `Combined with today’s voice check-in (${triage.tier}), ${agreementNote.toLowerCase()}`
          : 'Because no calibrated voice check-in from today is paired here, this summary relies on your own words alone.'
      } Nothing here is a medical diagnosis — it simply reflects what you shared back to you clearly.`,
    ),
    overallTier,
    confidence: hasCalibratedVoice ? 'medium' : 'low',
    confidenceReason: hasCalibratedVoice
      ? `Based on ${answers.length} interview replies paired with today’s calibrated voice check-in.`
      : `Conversation-only view across ${answers.length} replies without a full calibrated voice comparison from today.`,
    voiceFindings,
    conversationFindings: {
      themes,
      mood,
      sleep: summarizeDomain(answers, 'sleep', 'Not discussed'),
      energy: summarizeDomain(answers, 'energy', 'Not discussed'),
      stress: summarizeDomain(answers, 'stress', 'Not discussed'),
      socialContact: summarizeDomain(answers, 'social', 'Not discussed'),
    },
    agreement,
    agreementNote,
    strengths,
    whatToTry: [
      {
        title: '4-minute paced breathing',
        why: 'Slow 6-second exhales help settle vocal and physical tension right after a check-in.',
        minutes: 4,
      },
      {
        title: 'Protect one quiet rest block',
        why: 'Even 15 minutes away from screens and tasks helps replenish depleted energy.',
        minutes: 15,
      },
      {
        title: 'Reach out to one person',
        why: 'A short message to a friend or family member helps keep heavy weeks lighter.',
        minutes: 5,
      },
    ],
    followUpQuestions: [
      'Which small routine gave you the steadiest energy this week?',
      'What is one pressure you could lighten or postpone over the next two days?',
    ],
    whenToTalkToSomeone:
      'If heavier sleep, low energy, or stress lasts beyond a few days, reaching out to a trusted person, clinician, or Tele-MANAS (14416) can help.',
    questionsToAskAClinician: [
      'How might sleep quality and recent daily load be affecting my energy and vocal fatigue?',
      'What practical rest or recovery check-ins would you suggest over the next two weeks?',
    ],
    disclaimer: DISCLAIMER,
    isOfflineFallback: false,
  };
}
