import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Printer,
  RefreshCw,
  Share2,
} from 'lucide-react';
import {
  REPORT_STEPS,
  formatReportText,
  formatTrustedShareSummary,
} from '../lib/report';
import type { AarohiReport, ReportTier } from '../lib/types';
import { BreathingExercise } from './BreathingExercise';

interface ReportCardProps {
  reports: AarohiReport[];
  activeReport: AarohiReport | null;
  isGenerating: boolean;
  generationStep: number;
  scrollSeq: number;
  onSelectReport: (id: string) => void;
  onRegenerate: () => void;
}

const TIER_STYLES: Record<ReportTier, string> = {
  Steady: 'bg-[#E8D8C3] text-[#391220] border-[#581B32]/20',
  Watch: 'bg-[#F8E9E1] text-[#581B32] border-[#581B32]/30',
  Talk: 'bg-[#E9C4C0] text-[#391220] border-[#581B32]/45',
  Urgent: 'bg-[#581B32] text-[#FFF8E7] border-[#391220]',
  FirstLook: 'bg-white/80 text-[#581B32] border-[#581B32]/25',
};

const CONFIDENCE_BARS: Record<AarohiReport['confidence'], number> = {
  low: 1,
  medium: 2,
  high: 3,
};

export function ReportCard({
  reports,
  activeReport,
  isGenerating,
  generationStep,
  scrollSeq,
  onSelectReport,
  onRegenerate,
}: ReportCardProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const wasGeneratingRef = useRef(false);
  const [actionNotice, setActionNotice] = useState<'copied' | 'shared' | null>(null);
  const [breathStartSignal, setBreathStartSignal] = useState(0);
  const [showBreathing, setShowBreathing] = useState(false);

  useEffect(() => {
    if (scrollSeq > 0) {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [scrollSeq]);

  useEffect(() => {
    if (wasGeneratingRef.current && !isGenerating && scrollSeq > 0 && activeReport) {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    wasGeneratingRef.current = isGenerating;
  }, [isGenerating, scrollSeq, activeReport]);

  if (!isGenerating && !activeReport) return null;

  const notifyAction = (kind: 'copied' | 'shared') => {
    setActionNotice(kind);
    window.setTimeout(() => setActionNotice(null), 2600);
  };

  const handleCopyReport = async () => {
    if (!activeReport) return;
    try {
      await navigator.clipboard.writeText(formatReportText(activeReport));
      notifyAction('copied');
    } catch {
      // Clipboard unavailable
    }
  };

  const handleShareTrusted = async () => {
    if (!activeReport) return;
    const summaryText = formatTrustedShareSummary(activeReport);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Aarohi Wellbeing Check-in · ${activeReport.dateLabel}`,
          text: summaryText,
        });
        notifyAction('shared');
        return;
      }
      await navigator.clipboard.writeText(summaryText);
      notifyAction('shared');
    } catch {
      try {
        await navigator.clipboard.writeText(summaryText);
        notifyAction('shared');
      } catch {
        // Ignore cancelled share or unavailable clipboard
      }
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const startBreathingFromCard = () => {
    setShowBreathing(true);
    setBreathStartSignal((s) => s + 1);
  };

  return (
    <section id="report-card" ref={sectionRef} className="wrap -mt-4 pb-10">
      {isGenerating ? (
        <div
          className="glass rounded-[32px] p-6 sm:p-8"
          data-testid="generating-report-panel"
          role="status"
          aria-live="polite"
        >
          <span className="lbl">Personal voice insight</span>
          <h3 className="aarohi-h3 mt-2">Generating your report</h3>
          <p className="mt-1 text-sm text-[#80505D]">
            Comparing only your computed vocal metrics with your personal history — never raw audio.
          </p>

          <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {REPORT_STEPS.map((label, idx) => {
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
      ) : (
        activeReport && (
          <div className="glass rounded-[32px] p-6 sm:p-8" data-testid="report-card">
            {reports.length > 1 && (
              <div className="no-print mb-5 flex flex-wrap items-center gap-2 border-b border-[#581B32]/12 pb-4">
                <span className="lbl mr-1">Saved reports</span>
                {reports.slice(0, 6).map((item) => {
                  const selected = item.id === activeReport.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectReport(item.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        selected
                          ? 'border-[#581B32] bg-[#581B32] text-[#FFF8E7]'
                          : 'border-[#581B32]/20 bg-white/55 text-[#581B32] hover:bg-white/80'
                      }`}
                    >
                      {item.dateLabel} · {item.tier}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`rounded-full border px-4 py-1 text-xs font-semibold uppercase tracking-wider ${
                    TIER_STYLES[activeReport.tier]
                  }`}
                >
                  {activeReport.tier === 'FirstLook'
                    ? `FirstLook · ${activeReport.checkInNumber}/${activeReport.calibrationTarget}`
                    : activeReport.tier}
                </span>

                {activeReport.isOfflineFallback && (
                  <>
                    <span className="rounded-full border border-[#581B32]/20 bg-white/75 px-3 py-1 text-xs font-medium text-[#80505D]">
                      Offline report
                    </span>
                    <button
                      type="button"
                      onClick={onRegenerate}
                      className="no-print reply-chip !px-3 !py-1 text-xs"
                    >
                      Retry AI report
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2.5" aria-label={`Confidence ${activeReport.confidence}`}>
                <span className="text-xs font-medium capitalize text-[#80505D]">
                  Confidence: {activeReport.confidence}
                </span>
                <div className="flex gap-1" aria-hidden="true">
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={`h-2 w-4 rounded-full ${
                        step <= CONFIDENCE_BARS[activeReport.confidence]
                          ? 'bg-[#581B32]'
                          : 'bg-[#581B32]/15'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <h3 className="serif mt-4 text-2xl leading-tight text-[#391220] sm:text-3xl">
              {activeReport.headline}
            </h3>
            <p className="mt-3 max-w-3xl text-[0.98rem] leading-relaxed text-[#391220]">
              {activeReport.summary}
            </p>
            <p className="mt-2 text-xs text-[#80505D]">{activeReport.confidenceReason}</p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeReport.measurements.map((m) => (
                <div
                  key={m.label}
                  className="rounded-2xl border border-[#581B32]/10 bg-white/55 px-4 py-3"
                >
                  <div className="text-xs text-[#80505D]">{m.label}</div>
                  <div className="tabular-nums mt-0.5 text-lg font-semibold text-[#391220]">
                    {m.value}
                  </div>
                  <div className="mt-0.5 text-xs text-[#80505D]">{m.vsUsual}</div>
                </div>
              ))}
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-7">
                <div>
                  <div className="lbl mb-2.5">What changed</div>
                  <div className="space-y-2.5">
                    {activeReport.whatChanged.map((item) => (
                      <div
                        key={item.signal}
                        className="flex items-start gap-3 rounded-2xl border border-[#581B32]/10 bg-white/50 px-4 py-3"
                      >
                        <span
                          className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#F8E9E1] text-[#581B32]"
                          aria-hidden="true"
                        >
                          {item.direction === 'up' ? (
                            <ArrowUp className="h-3.5 w-3.5" />
                          ) : item.direction === 'down' ? (
                            <ArrowDown className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowRight className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div>
                          <div className="text-sm font-semibold text-[#391220]">{item.signal}</div>
                          <div className="text-sm text-[#80505D]">{item.plainMeaning}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {activeReport.possibleContext.length > 0 && (
                  <div>
                    <div className="lbl mb-2">Possible context</div>
                    <div className="flex flex-wrap gap-2">
                      {activeReport.possibleContext.map((ctx) => (
                        <span
                          key={ctx}
                          className="rounded-full border border-[#581B32]/20 bg-[#F8E9E1]/80 px-3.5 py-1.5 text-xs font-medium text-[#581B32]"
                        >
                          {ctx}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="lbl mb-2.5">What to try</div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {activeReport.whatToTry.map((card) => {
                      const isBreathing = /breath/i.test(card.title);
                      return (
                        <div
                          key={card.title}
                          className="flex flex-col justify-between rounded-2xl border border-[#581B32]/12 bg-white/55 p-4"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-[#391220]">
                                {card.title}
                              </span>
                              <span className="tabular-nums text-xs text-[#80505D]">
                                {card.minutes}m
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#80505D]">
                              {card.why}
                            </p>
                          </div>
                          {isBreathing && (
                            <button
                              type="button"
                              onClick={startBreathingFromCard}
                              className="no-print reply-chip mt-3 w-full text-center text-xs"
                            >
                              Start breathing
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-5">
                {showBreathing && <BreathingExercise autoStartSignal={breathStartSignal} />}

                <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-5">
                  <div className="lbl">When to talk to someone</div>
                  <p className="mt-2 text-sm leading-relaxed text-[#391220]">
                    {activeReport.whenToTalkToSomeone}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-5">
                  <div className="lbl">Questions to ask a clinician</div>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-[#391220]">
                    {activeReport.questionsToAskAClinician.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#581B32]/25 bg-[#F8E9E1]/85 px-4 py-3.5">
                  <span className="text-sm font-medium text-[#391220]">
                    Need to talk to someone?
                  </span>
                  <a href="tel:14416" className="btn-pill sm">
                    Talk to someone: Tele-MANAS 14416
                  </a>
                </div>
              </div>
            </div>

            <div className="no-print mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#581B32]/12 pt-5">
              <button type="button" onClick={handleCopyReport} className="btn-pill ghost sm">
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {actionNotice === 'copied' ? 'Copied' : 'Copy'}
              </button>
              <button type="button" onClick={handlePrintPdf} className="btn-pill ghost sm">
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Download as PDF
              </button>
              <button type="button" onClick={handleShareTrusted} className="btn-pill ghost sm">
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                {actionNotice === 'shared' ? 'Summary copied to share' : 'Share with trusted person'}
              </button>
              <button type="button" onClick={onRegenerate} className="btn-pill sm">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Regenerate
              </button>
            </div>

            <p className="mt-4 text-xs text-[#80505D]">{activeReport.disclaimer}</p>
          </div>
        )
      )}
    </section>
  );
}
