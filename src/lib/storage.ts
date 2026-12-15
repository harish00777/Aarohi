import type { AarohiReport, CheckInEntry, EmotionalMemoryItem, InterviewReport } from './types';

const KEYS = {
  history: 'aarohi_history_v1',
  reports: 'aarohi_reports_v1',
  interviewReports: 'aarohi_interview_reports_v1',
  memory: 'aarohi_memory_v1',
  memoryEnabled: 'aarohi_memory_enabled_v1',
  liveConsent: 'aarohi_live_consent_v1',
} as const;

export function loadHistory(): CheckInEntry[] {
  try {
    const raw = window.localStorage.getItem(KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: CheckInEntry[]): void {
  try {
    window.localStorage.setItem(KEYS.history, JSON.stringify(entries));
  } catch {
    // Ignore storage quota or private browsing failures gracefully
  }
}

export function loadReports(): AarohiReport[] {
  try {
    const raw = window.localStorage.getItem(KEYS.reports);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReports(reports: AarohiReport[]): void {
  try {
    window.localStorage.setItem(KEYS.reports, JSON.stringify(reports));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadInterviewReports(): InterviewReport[] {
  try {
    const raw = window.localStorage.getItem(KEYS.interviewReports);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInterviewReports(reports: InterviewReport[]): void {
  try {
    window.localStorage.setItem(KEYS.interviewReports, JSON.stringify(reports));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadEmotionalMemory(): EmotionalMemoryItem[] {
  try {
    const raw = window.localStorage.getItem(KEYS.memory);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEmotionalMemory(items: EmotionalMemoryItem[]): void {
  try {
    window.localStorage.setItem(KEYS.memory, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export function loadMemoryEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(KEYS.memoryEnabled);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveMemoryEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(KEYS.memoryEnabled, String(enabled));
  } catch {
    // Ignore
  }
}

export function loadLiveConsent(): boolean {
  try {
    return window.localStorage.getItem(KEYS.liveConsent) === 'true';
  } catch {
    return false;
  }
}

export function saveLiveConsent(agreed: boolean): void {
  try {
    window.localStorage.setItem(KEYS.liveConsent, String(agreed));
  } catch {
    // Ignore
  }
}

export function clearAllAarohiData(): void {
  try {
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}

export function exportAarohiDataJson(
  history: CheckInEntry[],
  memory: EmotionalMemoryItem[],
  reports: AarohiReport[] = [],
  interviewReports: InterviewReport[] = [],
): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      note: 'Aarohi wellbeing feature history — raw audio is never stored.',
      checkIns: history,
      voiceReports: reports,
      interviewReports,
      emotionalMemory: memory,
    },
    null,
    2,
  );
}
