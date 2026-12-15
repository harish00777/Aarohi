import {
  INTERVIEW_QUESTIONS,
  buildInterviewPrompt,
  buildNarratorPrompt,
} from './prompts';
import type {
  EmotionalMemoryItem,
  InterviewExtraction,
  InterviewQuestion,
  SupportedLanguage,
  TriageResult,
} from './types';

const REQUEST_TIMEOUT_MS = 9000;

async function postJsonWithTimeout<T>(url: string, body: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export function buildTemplateNarrative(triage: TriageResult): string {
  if (triage.tier === 'Calibrating') {
    return 'Aarohi is still learning your personal vocal rhythm. Once you complete 7 check-ins, we will compare each new day only against your own baseline.';
  }
  if (triage.tier === 'Uncertain') {
    return "There wasn't quite enough clear voice signal in this check-in to make a reliable comparison. Try recording again in a quieter room when you feel ready.";
  }

  const topTwo = triage.moved
    .filter((m) => m.direction !== 'steady')
    .slice(0, 2)
    .map((m) => `${m.plainChange.toLowerCase()} (${m.currentValue}${m.unit} vs your usual ${m.baselineMedian}${m.unit})`);

  const changeClause =
    topTwo.length > 0
      ? `Compared with your usual range, we noticed ${topTwo.join(' and ')}.`
      : 'Your pause length, speaking pace, and pitch range all sit close to your usual personal baseline.';

  const contextClause =
    triage.context.length > 0
      ? ` Keep in mind possible everyday factors: ${triage.context.join(', ').toLowerCase()}.`
      : '';

  const certaintyClause = ` Confidence in this comparison is ${triage.confidence.toLowerCase()}, and vocal shifts alone cannot tell the full story.`;
  return `${triage.summaryHeadline} ${changeClause}${contextClause}${certaintyClause}`;
}

export async function generateTriageNarrative(triage: TriageResult): Promise<string> {
  const fallback = buildTemplateNarrative(triage);
  if (triage.tier === 'Calibrating' || triage.tier === 'Uncertain') {
    return fallback;
  }

  try {
    const data = await postJsonWithTimeout<{ text?: string }>('/api/gemini/narrate', {
      prompt: buildNarratorPrompt(triage),
    });
    return data.text?.trim() || fallback;
  } catch {
    return fallback;
  }
}

export async function generateInterviewFollowUp(params: {
  language: SupportedLanguage;
  userMessage: string;
  nextQuestion: InterviewQuestion;
  memory: EmotionalMemoryItem[];
}): Promise<{ reply: string; whyAsking: string }> {
  const fallback = {
    reply: params.nextQuestion.question[params.language],
    whyAsking: params.nextQuestion.whyAsking,
  };

  try {
    const data = await postJsonWithTimeout<{ reply?: string }>('/api/gemini/interview', {
      prompt: buildInterviewPrompt(
        params.language,
        params.userMessage,
        params.nextQuestion,
        params.memory,
      ),
    });
    return {
      reply: data.reply?.trim() || fallback.reply,
      whyAsking: params.nextQuestion.whyAsking,
    };
  } catch {
    return fallback;
  }
}

function fallbackExtractThemes(text: string): InterviewExtraction {
  const lower = text.toLowerCase();
  const themes: string[] = [];
  if (/sleep|tired|insomnia|restless|नींद|தூக்கம்/.test(lower)) themes.push('sleep');
  if (/work|deadline|exam|office|stress|pressure|काम|வேலை/.test(lower)) themes.push('deadlines');
  if (/family|friend|alone|lonely|परिवार|குடும்பம்/.test(lower)) themes.push('social');
  if (/meal|eat|appetite|hungry|खाना|பசி/.test(lower)) themes.push('appetite');
  if (/energy|drain|exhaust|थकान|சோர்வு/.test(lower)) themes.push('energy');

  const neg = /hardly|drain|empty|stress|lonely|pressure|bad|exhaust/.test(lower);
  const pos = /well|calm|good|steady|enjoy|great|happy/.test(lower);
  const valence = neg && !pos ? -0.45 : pos && !neg ? 0.55 : 0;

  return { themes: themes.slice(0, 3), valence, safetyFlag: false };
}

export async function extractAnswerThemes(userText: string): Promise<InterviewExtraction> {
  const fallback = fallbackExtractThemes(userText);
  if (!userText.trim()) return fallback;

  try {
    const data = await postJsonWithTimeout<Partial<InterviewExtraction>>(
      '/api/gemini/extract',
      { text: userText },
    );
    if (Array.isArray(data.themes) && typeof data.valence === 'number') {
      return {
        themes: data.themes.slice(0, 3).map((t) => String(t).toLowerCase()),
        valence: Math.max(-1, Math.min(1, data.valence)),
        safetyFlag: Boolean(data.safetyFlag),
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function pickNextInterviewQuestion(
  askedDomains: Set<InterviewQuestion['domain']>,
): InterviewQuestion {
  const remaining = INTERVIEW_QUESTIONS.filter((q) => !askedDomains.has(q.domain));
  return remaining[0] ?? INTERVIEW_QUESTIONS[0];
}
