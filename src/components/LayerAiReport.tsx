import { useEffect, useMemo, useRef } from 'react';
import { Check } from 'lucide-react';
import { INTERVIEW_REPORT_STEPS } from '../lib/interviewReport';
import { REPORT_STEPS } from '../lib/report';
import type { AarohiReport, InterviewReport } from '../lib/types';
import { InterviewReportBody } from './InterviewReportBody';
import { LayerCard, type LayerStatus } from './LayerCard';
import { ReportBody } from './ReportBody';

type ActiveReportItem =
  | { kind: 'voice'; report: AarohiReport }
  | { kind: 'interview'; report: InterviewReport };

interface LayerAiReportProps {
  voiceReports: AarohiReport[];
  interviewReports: InterviewReport[];
  activeItem: ActiveReportItem | null;
  generatingKind: 'voice' | 'interview' | null;
  generationStep: number;
  scrollSeq: number;
  onSelectReport: (kind: 'voice' | 'interview', id: string) => void;
  onDeleteReport: (kind: 'voice' | 'interview', id: string) => void;
  onRegenerate: () => void;
  onContinueTalking: (report: InterviewReport) => void;
  onLoadDemo: () => void;
}

export function LayerAiReport({
  voiceReports,
  interviewReports,
  activeItem,
  generatingKind,
  generationStep,
  scrollSeq,
  onSelectReport,
  onDeleteReport,
  onRegenerate,
  onContinueTalking,
  onLoadDemo,
}: LayerAiReportProps) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const wasGeneratingRef = useRef(false);

  useEffect(() => {
    if (scrollSeq > 0) anchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [scrollSeq]);

  useEffect(() => {
    if (wasGeneratingRef.current && !generatingKind && scrollSeq > 0 && activeItem) {
      anchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    wasGeneratingRef.current = Boolean(generatingKind);
  }, [generatingKind, scrollSeq, activeItem]);

  const pastReports = useMemo(() => {
    const items = [
      ...voiceReports.map((r) => ({
        kind: 'voice' as const,
        id: r.id,
        createdAt: r.createdAt,
        dateLabel: r.dateLabel,
        tier: r.tier,
      })),
      ...interviewReports.map((r) => ({
        kind: 'interview' as const,
        id: r.id,
        createdAt: r.createdAt,
        dateLabel: r.dateLabel,
        tier: r.overallTier,
      })),
    ];
    return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [interviewReports, voiceReports]);

  const steps = generatingKind === 'interview' ? INTERVIEW_REPORT_STEPS : REPORT_STEPS;
  const status: LayerStatus = generatingKind ? 'Active' : activeItem ? 'Ready' : 'Locked';

  return (
    <div ref={anchorRef} id="report-card">
      <LayerCard
        number={4}
        name="AI Report"
        subtitle="Plain-language voice and guided-interview synthesis compared against your own baseline, with unified report history."
        status={status}
        depth={3}
      >
        {generatingKind ? (
          <div data-testid="generating-report-panel" role="status" aria-live="polite">
            <h3 className="aarohi-h3">Generating your report</h3>
            <p className="mt-1 text-sm text-[#80505D]">
              {generatingKind === 'interview'
                ? 'Blending your conversation answers with your computed voice metrics — never raw audio.'
                : 'Reading only computed vocal numbers — raw audio never leaves your browser.'}
            </p>
            <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((label, idx) => {
                const done = idx < generationStep;
                const current = idx === generationStep;
                return (
                  <li
                    key={label}
                    className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition-all ${
                      current
                        ? 'border-[#581B32]/40 bg-white/80 font-medium text-[#391220] shadow-sm'
                        : done
                          ? 'border-[#581B32]/15 bg-[#F8E9E1]/70 text-[#581B32]'
                          : 'border-[#581B32]/10 bg-white/35 text-[#80505D]/70'
                    }`}
                  >
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${
                        done
                          ? 'bg-[#581B32] text-[#FFF8E7]'
                          : current
                            ? 'animate-pulse bg-[#E9C4C0] text-[#581B32]'
                            : 'bg-[#581B32]/10 text-[#80505D]'
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
                    </span>
                    <span>{label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : activeItem ? (
          <div>
            {pastReports.length > 0 && (
              <div className="no-print mb-5 flex flex-wrap items-center gap-2 border-b border-[#581B32]/12 pb-4">
                <span className="lbl mr-1">Past reports</span>
                {pastReports.slice(0, 10).map((item) => {
                  const selected =
                    activeItem.kind === item.kind && activeItem.report.id === item.id;
                  return (
                    <span
                      key={`${item.kind}-${item.id}`}
                      className={`inline-flex items-center gap-1 rounded-full border pl-3 pr-1.5 py-1 text-xs font-medium transition ${
                        selected
                          ? 'border-[#581B32] bg-[#581B32] text-[#FFF8E7]'
                          : 'border-[#581B32]/20 bg-white/60 text-[#391220]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectReport(item.kind, item.id)}
                        className="inline-flex items-center gap-1.5"
                      >
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] uppercase ${
                            selected ? 'bg-[#FFF8E7]/20 text-[#FFF8E7]' : 'bg-[#F8E9E1] text-[#581B32]'
                          }`}
                        >
                          {item.kind}
                        </span>
                        <span>
                          {item.dateLabel} · {item.tier}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReport(item.kind, item.id)}
                        aria-label={`Delete ${item.kind} report ${item.dateLabel}`}
                        className={`ml-0.5 rounded-full px-1.5 font-bold ${
                          selected ? 'text-[#FFF8E7]/80 hover:text-white' : 'text-[#80505D] hover:text-[#581B32]'
                        }`}
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {activeItem.kind === 'interview' ? (
              <InterviewReportBody
                report={activeItem.report}
                onRegenerate={onRegenerate}
                onContinueTalking={onContinueTalking}
              />
            ) : (
              <ReportBody report={activeItem.report} onRegenerate={onRegenerate} />
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#581B32]/20 bg-white/40 p-6 text-center">
            <p className="serif text-xl text-[#391220]">
              Your AI report appears right after a voice check-in or guided conversation.
            </p>
            <p className="mt-1.5 max-w-md text-xs text-[#80505D]">
              Start a 30-second check-in in Layer 01, finish 3+ questions with the interviewer, or
              load demo data.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <a href="#begin" className="btn-pill sm">
                Record check-in
              </a>
              <button type="button" onClick={onLoadDemo} className="btn-pill ghost sm">
                Load demo data
              </button>
            </div>
          </div>
        )}
      </LayerCard>
    </div>
  );
}
