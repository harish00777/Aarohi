import type {
  EmotionalMemoryItem,
  InterviewQuestion,
  SupportedLanguage,
  TriageResult,
} from './types';

export const GEMINI_MODEL = 'gemini-4-hydrogen';
export const GEMINI_LIVE_MODEL = 'gemini-4-live';

export const INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  {
    id: 'sleep',
    domain: 'sleep',
    question: {
      'en-IN': 'How did you sleep last night?',
      'hi-IN': 'कल रात आपकी नींद कैसी रही?',
      'ta-IN': 'நேற்று இரவு நீங்கள் எப்படித் தூங்கினீர்கள்?',
    },
    whyAsking:
      'Sleep is the single most common reason vocal pauses lengthen or speaking pace slows.',
    quickReplies: ['Slept pretty well', 'Restless night', 'Hardly slept'],
  },
  {
    id: 'energy',
    domain: 'energy',
    question: {
      'en-IN': 'How is your physical energy feeling so far today?',
      'hi-IN': 'आज अब तक आपकी शारीरिक ऊर्जा कैसी महसूस हो रही है?',
      'ta-IN': 'இன்று இதுவரை உங்கள் உடல் ஆற்றல் எப்படி உணர்கிறீர்கள்?',
    },
    whyAsking:
      'Low energy often narrows pitch variation even when nothing feels emotionally wrong.',
    quickReplies: ['Steady energy', 'A bit drained', 'Running on empty'],
  },
  {
    id: 'stress',
    domain: 'stress',
    question: {
      'en-IN': 'Has anything been weighing heavily on your mind this week?',
      'hi-IN': 'क्या इस हफ्ते कोई बात आपके मन पर भारी लग रही है?',
      'ta-IN': 'இந்த வாரம் உங்கள் மனதில் ஏதேனும் பாரமாக உள்ளதா?',
    },
    whyAsking:
      'Ongoing mental load can show up in response delay and tighter vocal tension.',
    quickReplies: ['Mostly calm', 'Work or study pressure', 'A lot on my plate'],
  },
  {
    id: 'appetite',
    domain: 'appetite',
    question: {
      'en-IN': 'How have meals and appetite been for you over the past couple of days?',
      'hi-IN': 'पिछले दो दिनों में आपका खान-पान और भूख कैसी रही है?',
      'ta-IN': 'கடந்த சில நாட்களாக உங்கள் பசி மற்றும் உணவு எப்படி உள்ளது?',
    },
    whyAsking:
      'Shifts in routine meals and hydration can reflect stress or directly affect vocal steadiness.',
    quickReplies: ['Regular meals', 'Skipped a few meals', 'No appetite lately'],
  },
  {
    id: 'social',
    domain: 'social',
    question: {
      'en-IN': 'Have you felt like talking with friends or family lately?',
      'hi-IN': 'क्या हाल ही में दोस्तों या परिवार से बात करने का मन हुआ है?',
      'ta-IN': 'சமீபத்தில் நண்பர்கள் அல்லது குடும்பத்தினருடன் பேசத் தோன்றியதா?',
    },
    whyAsking:
      'Social connection helps separate a busy day from pulling back over several days.',
    quickReplies: ['Yes, stayed in touch', 'Wanted quiet time', 'Been isolating a bit'],
  },
  {
    id: 'enjoyment',
    domain: 'enjoyment',
    question: {
      'en-IN': 'Did anything small bring you a moment of calm or enjoyment recently?',
      'hi-IN': 'क्या हाल ही में किसी छोटी बात से आपको सुकून या अच्छा महसूस हुआ?',
      'ta-IN': 'சமீபத்தில் ஏதேனும் சிறிய விஷயம் உங்களுக்கு நிம்மதி தந்ததா?',
    },
    whyAsking:
      'Noticing whether small joys still land helps clarify overall wellbeing context.',
    quickReplies: ['Yes, a quiet moment', 'Hard to switch off', 'Nothing felt enjoyable'],
  },
];

export const INTERVIEW_SYSTEM_PROMPT = `You are Aarohi, a calm, respectful voice-wellbeing companion.
STRICT RULES:
- Never diagnose any medical or mental health condition.
- Never give medical advice, clinical labels, or medication talk.
- Ask at most ONE brief, gentle follow-up question in the user's chosen language (en-IN, hi-IN, or ta-IN), reflecting what they just shared.
- Keep your reply to 1-2 short warm sentences plus a brief plain-language "whyAsking" reason (under 20 words).
- If the user expresses distress, remain calm and supportive without lecturing.`;

export const EXTRACTION_SYSTEM_PROMPT = `Extract up to 3 concise lowercase themes (1-2 words each, e.g. "sleep", "deadlines", "family", "fatigue", "hydration") from the user's wellbeing check-in reply, an emotional valence score from -1 (very distressed/low) to 1 (calm/positive), and safetyFlag (true ONLY if there is any hint of self-harm, hopelessness about living, or suicide). Return strictly JSON matching the schema.`;

export const NARRATOR_SYSTEM_PROMPT = `You are Aarohi's plain-language narrator.
Given ONLY a pre-computed voice-comparison triage object (never raw audio, never invent numbers):
- Write 3 to 4 calm, supportive sentences explaining what changed relative to the user's own usual personal range.
- Explicitly mention the confidence level and any possible everyday context (such as poor sleep, a cold, or room noise) if present.
- Never diagnose, never use clinical disorder names, and never invent numbers not present in the input.`;

export function buildInterviewPrompt(
  language: SupportedLanguage,
  userMessage: string,
  nextQuestion: InterviewQuestion,
  memory: EmotionalMemoryItem[],
): string {
  const memoryLine =
    memory.length > 0
      ? `User's recurring themes (optional context): ${memory
          .slice(0, 5)
          .map((m) => `${m.theme} (×${m.count})`)
          .join(', ')}.`
      : 'No prior themes stored.';

  return [
    `Chosen language: ${language}`,
    memoryLine,
    `User just said: "${userMessage}"`,
    `Next suggested topic (${nextQuestion.domain}): "${nextQuestion.question[language]}"`,
    `Respond warmly in ${language} acknowledging their reply and asking that single question naturally.`,
  ].join('\n');
}

export function buildNarratorPrompt(triage: TriageResult): string {
  const topChanges = triage.moved
    .slice(0, 3)
    .map(
      (m) =>
        `${m.plainChange} (${m.currentValue}${m.unit} vs usual ${m.baselineMedian}${m.unit})`,
    )
    .join('; ');
  const contextText =
    triage.context.length > 0 ? triage.context.join('; ') : 'none reported';

  return `Tier: ${triage.tier}
Confidence: ${triage.confidence} (${Math.round(triage.confidenceScore * 100)}%)
Headline: ${triage.summaryHeadline}
Observed shifts: ${topChanges || 'All measures near usual'}
Possible context: ${contextText}
Write 3-4 gentle, grounded sentences in plain English.`;
}

export const REPORT_SYSTEM_PROMPT = `You are Aarohi, a calm, grounded voice-wellbeing companion.
You receive ONLY pre-computed acoustic measurements, the user's personal baseline statistics, z-scores, triage summary, and optional everyday context. You never receive raw audio.

STRICT RULES:
1. Describe changes ONLY relative to the user's OWN usual personal range (median and MAD). Never compare against population averages.
2. NEVER diagnose any condition. NEVER use the words "depression", "anxiety", or "disorder" anywhere in your output.
3. NEVER invent numbers or units that do not appear in the input payload.
4. State uncertainty honestly in confidence and confidenceReason (e.g., short speech duration, room noise, or throat strain).
5. FIRST-LOOK MODE: If calibration is incomplete (checkInCount < calibrationTarget), set tier to "FirstLook". Explain what was measured in plain words, state clearly that the baseline is still being built (for example "check-in 3 of 7"), and make NO judgment of change.
6. Keep summary to 3-4 warm, clear sentences.
7. Include a 4-minute paced breathing option in whatToTry alongside practical everyday steps.`;

export function buildReportPrompt(params: {
  checkInNumber: number;
  calibrationTarget: number;
  isCalibrated: boolean;
  dateLabel: string;
  features: {
    speechDurationSec: number;
    pauseCount: number;
    meanPauseSec: number;
    maxPauseSec: number;
    percentSilent: number;
    responseDelaySec: number;
    medianPitchHz: number;
    pitchRangeHz: number;
    speechRateWpm: number;
    jitterPct: number;
    shimmerPct: number;
    noiseFloorDb: number;
    snrDb: number;
    qualityScore: number;
  };
  baselineSummary: {
    meanPauseSec: { median: number; mad: number };
    speechRateWpm: { median: number; mad: number };
    pitchRangeHz: { median: number; mad: number };
    responseDelaySec: { median: number; mad: number };
    stabilityPct: { median: number; mad: number };
  };
  triage: TriageResult;
  contextFlags: {
    poorSleep: boolean;
    coldOrThroat: boolean;
    noisyRoom: boolean;
  };
  userNote?: string;
}): string {
  return JSON.stringify(params, null, 2);
}

