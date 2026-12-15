import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateInterviewReport } from '../lib/interviewReport';
import { generateAarohiReport } from '../lib/report';
import {
  loadInterviewReports,
  loadReports,
  saveInterviewReports,
  saveReports,
} from '../lib/storage';
import type {
  AarohiReport,
  CheckInEntry,
  InterviewAnswer,
  InterviewReport,
} from '../lib/types';

export type ActiveReportSelection =
  | { kind: 'voice'; id: string }
  | { kind: 'interview'; id: string };

export function useReportStore(params: {
  onCrisisDetected?: () => void;
  onSyncInterviewThemes?: (themes: Array<{ theme: string; mentions: number }>, valence: number) => void;
}) {
  const [reports, setReports] = useState<AarohiReport[]>(() => loadReports());
  const [interviewReports, setInterviewReports] = useState<InterviewReport[]>(() =>
    loadInterviewReports(),
  );
  const [selection, setSelection] = useState<ActiveReportSelection | null>(() => {
    const v = loadReports()[0];
    const iv = loadInterviewReports()[0];
    if (iv && (!v || iv.createdAt >= v.createdAt)) return { kind: 'interview', id: iv.id };
    return v ? { kind: 'voice', id: v.id } : null;
  });

  const [generatingKind, setGeneratingKind] = useState<'voice' | 'interview' | null>(null);
  const [generationStep, setGenerationStep] = useState<number>(0);
  const [reportScrollSeq, setReportScrollSeq] = useState<number>(0);

  const onCrisisRef = useRef(params.onCrisisDetected);
  onCrisisRef.current = params.onCrisisDetected;
  const onThemesRef = useRef(params.onSyncInterviewThemes);
  onThemesRef.current = params.onSyncInterviewThemes;

  const runCounterRef = useRef(0);
  const stepTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (stepTimerRef.current !== null) window.clearInterval(stepTimerRef.current);
    };
  }, []);

  const startStepAnimation = useCallback((triggerScroll: boolean) => {
    if (stepTimerRef.current !== null) window.clearInterval(stepTimerRef.current);
    setGenerationStep(0);
    if (triggerScroll) setReportScrollSeq((s) => s + 1);
    stepTimerRef.current = window.setInterval(() => {
      setGenerationStep((prev) => (prev < 3 ? prev + 1 : prev));
    }, 360);
  }, []);

  const finishStepAnimation = useCallback(async (startedAt: number) => {
    const elapsed = Date.now() - startedAt;
    if (elapsed < 1200) {
      await new Promise((r) => window.setTimeout(r, 1200 - elapsed));
    }
    if (stepTimerRef.current !== null) {
      window.clearInterval(stepTimerRef.current);
      stepTimerRef.current = null;
    }
    setGenerationStep(3);
    setGeneratingKind(null);
  }, []);

  const runVoiceReport = useCallback(
    async (entry: CheckInEntry, entryHistory: CheckInEntry[], triggerScroll: boolean) => {
      const runId = ++runCounterRef.current;
      const startedAt = Date.now();
      setGeneratingKind('voice');
      startStepAnimation(triggerScroll);

      const outcome = await generateAarohiReport({ entry, history: entryHistory });
      await finishStepAnimation(startedAt);
      if (runCounterRef.current !== runId) return;

      if (outcome.crisisTriggered) {
        onCrisisRef.current?.();
        return;
      }
      if (outcome.report) {
        const rep = outcome.report;
        setReports((prev) => {
          const next = [rep, ...prev.filter((r) => r.checkInId !== rep.checkInId)].slice(0, 30);
          saveReports(next);
          return next;
        });
        setSelection({ kind: 'voice', id: rep.id });
      }
    },
    [finishStepAnimation, startStepAnimation],
  );

  const runInterviewReport = useCallback(
    async (answers: InterviewAnswer[], history: CheckInEntry[], triggerScroll = true, replaceId?: string) => {
      const runId = ++runCounterRef.current;
      const startedAt = Date.now();
      setGeneratingKind('interview');
      startStepAnimation(triggerScroll);

      const outcome = await generateInterviewReport({ answers, history });
      await finishStepAnimation(startedAt);
      if (runCounterRef.current !== runId) return null;

      if (outcome.crisisTriggered) {
        onCrisisRef.current?.();
        return null;
      }
      if (outcome.report) {
        const rep = replaceId ? { ...outcome.report, id: replaceId } : outcome.report;
        const moodVal =
          rep.conversationFindings.mood === 'lighter'
            ? 0.5
            : rep.conversationFindings.mood === 'heavier'
              ? -0.5
              : 0;
        if (rep.conversationFindings.themes.length > 0) {
          onThemesRef.current?.(rep.conversationFindings.themes, moodVal);
        }
        setInterviewReports((prev) => {
          const next = [rep, ...prev.filter((r) => r.id !== rep.id)].slice(0, 30);
          saveInterviewReports(next);
          return next;
        });
        setSelection({ kind: 'interview', id: rep.id });
        return rep;
      }
      return null;
    },
    [finishStepAnimation, startStepAnimation],
  );

  const activeItem = useMemo(() => {
    if (selection?.kind === 'interview') {
      const hit = interviewReports.find((r) => r.id === selection.id);
      if (hit) return { kind: 'interview' as const, report: hit };
    }
    if (selection?.kind === 'voice') {
      const hit = reports.find((r) => r.id === selection.id);
      if (hit) return { kind: 'voice' as const, report: hit };
    }
    const v = reports[0];
    const iv = interviewReports[0];
    if (iv && (!v || iv.createdAt >= v.createdAt)) return { kind: 'interview' as const, report: iv };
    return v ? { kind: 'voice' as const, report: v } : null;
  }, [interviewReports, reports, selection]);

  const deleteSavedReport = useCallback((kind: 'voice' | 'interview', id: string) => {
    if (kind === 'voice') {
      setReports((prev) => {
        const next = prev.filter((r) => r.id !== id);
        saveReports(next);
        return next;
      });
    } else {
      setInterviewReports((prev) => {
        const next = prev.filter((r) => r.id !== id);
        saveInterviewReports(next);
        return next;
      });
    }
    setSelection((prev) => (prev?.kind === kind && prev.id === id ? null : prev));
  }, []);

  const resetAllReports = useCallback(() => {
    runCounterRef.current += 1;
    if (stepTimerRef.current !== null) {
      window.clearInterval(stepTimerRef.current);
      stepTimerRef.current = null;
    }
    setReports([]);
    setInterviewReports([]);
    setSelection(null);
    setGeneratingKind(null);
    setGenerationStep(0);
  }, []);

  return {
    reports,
    interviewReports,
    activeItem,
    generatingKind,
    generationStep,
    reportScrollSeq,
    runVoiceReport,
    runInterviewReport,
    selectReport: (kind: 'voice' | 'interview', id: string) => setSelection({ kind, id }),
    deleteSavedReport,
    resetAllReports,
  };
}
