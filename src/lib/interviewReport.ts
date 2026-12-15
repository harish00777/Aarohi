import { CALIBRATION_TARGET, computeBaseline } from './baseline';
import { detectCrisisPhrase } from './crisis';
import { buildInterviewReportPrompt } from './interviewPrompts';
import { buildFallbackInterviewReport } from './interviewReportFallback';
import { collectReportTexts, hasCrisisSignal, sanitizeNonDiagnosticText } from './report';
import { evaluateTriage } from './triage';
import type { CheckInEntry, InterviewAnswer, InterviewReport, ReportTier } from './types';

export const INTERVIEW_REPORT_STEPS = [
  'Reading your answers',
  'Combining with your voice signals',
  'Checking for confounds',
  'Writing your report',
] as const;

export function findTodayVoiceEntry(history: CheckInEntry[]): CheckInEntry | null {
  if (history.length === 0) return null;
  const latest = history[history.length - 1];
  const todayKey = new Date().toDateString();
  const entryDay = new Date(latest.timestamp).toDateString();
  return entryDay === todayKey ? latest : null;
}

export async function generateInterviewReport(params: {
  answers: InterviewAnswer[];
  history: CheckInEntry[];
}): Promise<{ crisisTriggered: boolean; report: InterviewReport | null }> {
  const { answers, history } = params;
  if (hasCrisisSignal(answers.map((a) => a.answer))) {
    return { crisisTriggered: true, report: null };
  }

  const now = new Date();
  const dateLabel = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const id = `irep-${now.getTime()}`;
  const todayVoice = findTodayVoiceEntry(history);
  const triage = todayVoice && history.length >= CALIBRATION_TARGET ? evaluateTriage(history) : null;
  if (todayVoice && history.length >= CALIBRATION_TARGET) computeBaseline(history);

  const fallback = buildFallbackInterviewReport({
    id,
    dateLabel,
    answers,
    todayVoice,
    historyCount: history.length,
    triage,
  });

  const prompt = buildInterviewReportPrompt({
    dateLabel,
    hasTodayVoice: Boolean(todayVoice),
    voiceContext:
      todayVoice && triage
        ? {
            features: {
              speechDurationSec: todayVoice.features.speechDurationSec,
              meanPauseSec: todayVoice.features.meanPauseSec,
              pitchRangeHz: todayVoice.features.pitchRangeHz,
              speechRateWpm: todayVoice.features.speechRateWpm,
              responseDelaySec: todayVoice.features.responseDelaySec,
              qualityScore: todayVoice.features.qualityScore,
              snrDb: todayVoice.features.snrDb,
            },
            triage,
          }
        : null,
    answers,
  });

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch('/api/gemini/interview-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { crisisTriggered: false, report: { ...fallback, isOfflineFallback: true } };
    }

    const raw = (await res.json()) as Record<string, unknown>;
    const validTiers: ReportTier[] = ['Steady', 'Watch', 'Talk', 'Urgent', 'FirstLook'];
    const tier = validTiers.includes(raw.overallTier as ReportTier)
      ? (raw.overallTier as ReportTier)
      : fallback.overallTier;

    const cf = (raw.conversationFindings ?? {}) as Record<string, unknown>;
    const rawThemes = Array.isArray(cf.themes) ? cf.themes : fallback.conversationFindings.themes;
    const rawTry = Array.isArray(raw.whatToTry) && raw.whatToTry.length > 0
      ? raw.whatToTry.slice(0, 3).map((t) => {
          const obj = t as Record<string, unknown>;
          return {
            title: sanitizeNonDiagnosticText(String(obj.title ?? 'Gentle pause')),
            why: sanitizeNonDiagnosticText(String(obj.why ?? '')),
            minutes: Math.max(1, Math.round(Number(obj.minutes) || 4)),
          };
        })
      : fallback.whatToTry;
    if (!rawTry.some((t) => /breath/i.test(t.title))) rawTry[0] = fallback.whatToTry[0];

    const normalized: InterviewReport = {
      ...fallback,
      headline: sanitizeNonDiagnosticText(String(raw.headline || fallback.headline)),
      summary: sanitizeNonDiagnosticText(String(raw.summary || fallback.summary)),
      overallTier: tier,
      confidence:
        raw.confidence === 'high' || raw.confidence === 'medium' || raw.confidence === 'low'
          ? raw.confidence
          : fallback.confidence,
      confidenceReason: sanitizeNonDiagnosticText(
        String(raw.confidenceReason || fallback.confidenceReason),
      ),
      voiceFindings: Array.isArray(raw.voiceFindings) && raw.voiceFindings.length > 0
        ? raw.voiceFindings.slice(0, 4).map((v) => {
            const o = v as Record<string, unknown>;
            const dir = o.direction === 'up' || o.direction === 'down' ? o.direction : 'steady';
            return {
              signal: sanitizeNonDiagnosticText(String(o.signal ?? 'Voice signal')),
              direction: dir,
              plainMeaning: sanitizeNonDiagnosticText(String(o.plainMeaning ?? '')),
            };
          })
        : fallback.voiceFindings,
      conversationFindings: {
        themes: rawThemes.slice(0, 6).map((t) => {
          const o = t as Record<string, unknown>;
          return {
            theme: sanitizeNonDiagnosticText(String(o.theme ?? 'reflection')).toLowerCase(),
            mentions: Math.max(1, Math.round(Number(o.mentions) || 1)),
            note: sanitizeNonDiagnosticText(String(o.note ?? '')),
          };
        }),
        mood:
          cf.mood === 'lighter' || cf.mood === 'heavier' || cf.mood === 'mixed'
            ? cf.mood
            : fallback.conversationFindings.mood,
        energy: sanitizeNonDiagnosticText(String(cf.energy || fallback.conversationFindings.energy)),
        sleep: sanitizeNonDiagnosticText(String(cf.sleep || fallback.conversationFindings.sleep)),
        stress: sanitizeNonDiagnosticText(String(cf.stress || fallback.conversationFindings.stress)),
        socialContact: sanitizeNonDiagnosticText(
          String(cf.socialContact || fallback.conversationFindings.socialContact),
        ),
      },
      agreement:
        raw.agreement === 'voice and words agree' ||
        raw.agreement === 'differ' ||
        raw.agreement === 'not enough information'
          ? raw.agreement
          : fallback.agreement,
      agreementNote: sanitizeNonDiagnosticText(String(raw.agreementNote || fallback.agreementNote)),
      strengths:
        Array.isArray(raw.strengths) && raw.strengths.length > 0
          ? raw.strengths.slice(0, 4).map((s) => sanitizeNonDiagnosticText(String(s)))
          : fallback.strengths,
      whatToTry: rawTry,
      followUpQuestions:
        Array.isArray(raw.followUpQuestions) && raw.followUpQuestions.length > 0
          ? raw.followUpQuestions.slice(0, 3).map((s) => sanitizeNonDiagnosticText(String(s)))
          : fallback.followUpQuestions,
      whenToTalkToSomeone: sanitizeNonDiagnosticText(
        String(raw.whenToTalkToSomeone || fallback.whenToTalkToSomeone),
      ),
      questionsToAskAClinician:
        Array.isArray(raw.questionsToAskAClinician) && raw.questionsToAskAClinician.length > 0
          ? raw.questionsToAskAClinician.slice(0, 4).map((s) => sanitizeNonDiagnosticText(String(s)))
          : fallback.questionsToAskAClinician,
      disclaimer: sanitizeNonDiagnosticText(String(raw.disclaimer || fallback.disclaimer)),
      isOfflineFallback: false,
    };

    if (
      hasCrisisSignal(collectReportTexts(normalized)) ||
      normalized.strengths.some((s) => detectCrisisPhrase(s).triggered)
    ) {
      return { crisisTriggered: true, report: null };
    }
    return { crisisTriggered: false, report: normalized };
  } catch {
    return { crisisTriggered: false, report: { ...fallback, isOfflineFallback: true } };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function formatInterviewReportText(report: InterviewReport): string {
  return [
    `Your check-in conversation · ${report.dateLabel} (${report.modeLabel})`,
    `Tier: ${report.overallTier} · Confidence: ${report.confidence}`,
    '',
    report.headline,
    report.summary,
    '',
    `Agreement: ${report.agreement} — ${report.agreementNote}`,
    `Themes: ${report.conversationFindings.themes.map((t) => `${t.theme} (×${t.mentions})`).join(', ')}`,
    `What's going well: ${report.strengths.join(' ')}`,
    `Support (India): Tele-MANAS 14416`,
    report.disclaimer,
  ].join('\n');
}

export function formatInterviewShareSummary(report: InterviewReport): string {
  return [
    `Aarohi Guided Check-in Summary (${report.dateLabel}) — ${report.modeLabel}`,
    `${report.headline} (${report.overallTier})`,
    report.summary,
    `Agreement: ${report.agreementNote}`,
    report.whenToTalkToSomeone,
  ].join('\n\n');
}
