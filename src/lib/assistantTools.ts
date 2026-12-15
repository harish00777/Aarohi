import { detectCrisisPhrase } from './crisis';
import type { InterviewReport } from './types';

export interface AssistantToolOutcome {
  handled: boolean;
  crisisTriggered?: boolean;
  reply?: string;
  toolChip?: string;
  shouldStartGuided?: boolean;
}

export async function runAssistantToolIntent(params: {
  text: string;
  latestInterviewReport: InterviewReport | null;
}): Promise<AssistantToolOutcome> {
  const { text, latestInterviewReport } = params;
  if (detectCrisisPhrase(text).triggered) {
    return { handled: true, crisisTriggered: true };
  }

  const wantsReport = /\b(latest|last)\s+(interview|conversation|check-?in)\s+report\b|\bgetLatestInterviewReport\b/i.test(
    text,
  );
  const wantsGuided = /\b(start|begin|new|restart)\s+(guided\s+)?(check-?in|interview)\b|\bstartGuidedCheckIn\b/i.test(
    text,
  );

  if (!wantsReport && !wantsGuided) {
    return { handled: false };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch('/api/gemini/assistant-tools', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: text }),
      signal: controller.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as {
        toolCalls?: Array<{ name: string }>;
        reply?: string;
      };
      const names = (data.toolCalls ?? []).map((t) => t.name);
      if (names.includes('startGuidedCheckIn') || wantsGuided) {
        return {
          handled: true,
          shouldStartGuided: true,
          toolChip: 'Aarohi started a guided check-in',
          reply: 'Let’s take this one question at a time. How did you sleep last night?',
        };
      }
      if (names.includes('getLatestInterviewReport') || wantsReport) {
        return formatLatestReportToolReply(latestInterviewReport);
      }
    }
  } catch {
    // Offline fallback below
  } finally {
    window.clearTimeout(timer);
  }

  if (wantsGuided) {
    return {
      handled: true,
      shouldStartGuided: true,
      toolChip: 'Aarohi started a guided check-in',
      reply: 'Let’s take this one question at a time. How did you sleep last night?',
    };
  }
  return formatLatestReportToolReply(latestInterviewReport);
}

function formatLatestReportToolReply(report: InterviewReport | null): AssistantToolOutcome {
  if (!report) {
    return {
      handled: true,
      toolChip: 'Aarohi checked your latest interview report',
      reply:
        'You do not have a saved guided check-in report yet. Answer at least 3 questions here and tap "Finish and get my report" whenever you are ready.',
    };
  }
  const topThemes = report.conversationFindings.themes
    .slice(0, 3)
    .map((t) => `${t.theme} (×${t.mentions})`)
    .join(', ');
  return {
    handled: true,
    toolChip: 'Aarohi checked your latest interview report',
    reply: `${report.dateLabel} (${report.modeLabel} · ${report.overallTier}): ${report.headline}. ${
      topThemes ? `Top themes: ${topThemes}. ` : ''
    }${report.agreementNote}`,
  };
}
