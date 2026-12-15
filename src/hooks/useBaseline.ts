import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeBaseline, generateDemoHistory } from '../lib/baseline';
import { buildTemplateNarrative, generateTriageNarrative } from '../lib/gemini';
import {
  clearAllAarohiData,
  exportAarohiDataJson,
  loadEmotionalMemory,
  loadHistory,
  loadMemoryEnabled,
  saveEmotionalMemory,
  saveHistory,
  saveMemoryEnabled,
} from '../lib/storage';
import { evaluateTriage } from '../lib/triage';
import type {
  CheckInEntry,
  ContextFlags,
  EmotionalMemoryItem,
  InterviewAnswer,
  VoiceFeatures,
} from '../lib/types';
import { useReportStore } from './useReportStore';

export function useBaseline(onCrisisDetected?: () => void) {
  const [history, setHistory] = useState<CheckInEntry[]>(() => loadHistory());
  const [memory, setMemory] = useState<EmotionalMemoryItem[]>(() => loadEmotionalMemory());
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(() => loadMemoryEnabled());
  const [narrative, setNarrative] = useState<string>('');
  const [isNarrating, setIsNarrating] = useState<boolean>(false);

  const historyRef = useRef<CheckInEntry[]>(history);
  historyRef.current = history;

  const upsertMemoryThemes = useCallback(
    (themes: string[], valence: number) => {
      if (!memoryEnabled || themes.length === 0) return;
      setMemory((prev) => {
        const map = new Map(prev.map((item) => [item.theme, item]));
        const now = new Date().toISOString();
        for (const raw of themes) {
          const theme = raw.trim().toLowerCase();
          if (!theme) continue;
          const existing = map.get(theme);
          map.set(theme, {
            id: existing?.id ?? `mem-${theme}-${Date.now()}`,
            theme,
            count: (existing?.count ?? 0) + 1,
            lastValence: valence,
            updatedAt: now,
          });
        }
        const next = Array.from(map.values()).sort((a, b) => b.count - a.count);
        saveEmotionalMemory(next);
        return next;
      });
    },
    [memoryEnabled],
  );

  const reportStore = useReportStore({
    onCrisisDetected,
    onSyncInterviewThemes: (items, valence) => {
      upsertMemoryThemes(
        items.map((i) => i.theme),
        valence,
      );
    },
  });

  const isSampleData = useMemo(
    () => history.length > 0 && history.every((entry) => Boolean(entry.isDemo)),
    [history],
  );
  const baseline = useMemo(() => computeBaseline(history), [history]);
  const triage = useMemo(() => evaluateTriage(history), [history]);

  useEffect(() => {
    let cancelled = false;
    if (history.length === 0) {
      setNarrative('');
      setIsNarrating(false);
      return;
    }
    setNarrative(buildTemplateNarrative(triage));
    if (triage.tier === 'Calibrating' || triage.tier === 'Uncertain') {
      setIsNarrating(false);
      return;
    }
    setIsNarrating(true);
    void generateTriageNarrative(triage).then((text) => {
      if (!cancelled) {
        setNarrative(text);
        setIsNarrating(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [history, triage]);

  const addCheckIn = useCallback(
    (features: VoiceFeatures, context: ContextFlags) => {
      const now = new Date();
      const entry: CheckInEntry = {
        id: `chk-${now.getTime()}`,
        timestamp: now.toISOString(),
        dateLabel: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        features,
        context,
        isDemo: false,
      };
      const next = [...historyRef.current.filter((item) => !item.isDemo), entry];
      historyRef.current = next;
      saveHistory(next);
      setHistory(next);
      void reportStore.runVoiceReport(entry, next, true);
    },
    [reportStore],
  );

  const loadSampleData = useCallback(() => {
    const demo = generateDemoHistory();
    historyRef.current = demo;
    saveHistory(demo);
    setHistory(demo);
    const latest = demo[demo.length - 1];
    if (latest) void reportStore.runVoiceReport(latest, demo, true);
  }, [reportStore]);

  const generateInterviewReportNow = useCallback(
    (answers: InterviewAnswer[]) => reportStore.runInterviewReport(answers, historyRef.current, true),
    [reportStore],
  );

  const regenerateActiveReport = useCallback(() => {
    const active = reportStore.activeItem;
    if (!active) return;
    if (active.kind === 'interview') {
      void reportStore.runInterviewReport(
        active.report.answers,
        historyRef.current,
        false,
        active.report.id,
      );
      return;
    }
    const idx = historyRef.current.findIndex((i) => i.id === active.report.checkInId);
    const resolved = idx >= 0 ? idx : historyRef.current.length - 1;
    if (resolved < 0) return;
    const slice = historyRef.current.slice(0, resolved + 1);
    void reportStore.runVoiceReport(slice[slice.length - 1], slice, false);
  }, [reportStore]);

  const deleteAllData = useCallback(() => {
    clearAllAarohiData();
    historyRef.current = [];
    setHistory([]);
    reportStore.resetAllReports();
    setMemory([]);
    setMemoryEnabled(true);
    setNarrative('');
  }, [reportStore]);

  const exportDataJson = useCallback(() => {
    const json = exportAarohiDataJson(history, memory, reportStore.reports, reportStore.interviewReports);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aarohi-wellbeing-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [history, memory, reportStore.interviewReports, reportStore.reports]);

  return {
    history,
    reports: reportStore.reports,
    interviewReports: reportStore.interviewReports,
    activeItem: reportStore.activeItem,
    generatingKind: reportStore.generatingKind,
    generationStep: reportStore.generationStep,
    reportScrollSeq: reportStore.reportScrollSeq,
    isSampleData,
    baseline,
    triage,
    narrative,
    isNarrating,
    memory,
    memoryEnabled,
    addCheckIn,
    loadSampleData,
    generateInterviewReportNow,
    regenerateActiveReport,
    selectReport: reportStore.selectReport,
    deleteSavedReport: reportStore.deleteSavedReport,
    deleteAllData,
    exportDataJson,
    toggleMemoryEnabled: (enabled: boolean) => {
      setMemoryEnabled(enabled);
      saveMemoryEnabled(enabled);
    },
    upsertMemoryThemes,
    removeMemoryTheme: (id: string) => {
      setMemory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        saveEmotionalMemory(next);
        return next;
      });
    },
  };
}
