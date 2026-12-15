import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Copy,
  Printer,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { formatReportText, formatTrustedShareSummary } from '../lib/report';
import type { AarohiReport, ReportTier } from '../lib/types';
import { BreathingExercise } from './BreathingExercise';

interface ReportBodyProps {
  report: AarohiReport;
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

export function ReportBody({ report, onRegenerate }: ReportBodyProps) {
  const [actionNotice, setActionNotice] = useState<'copied' | 'shared' | null>(null);
  const [breathStartSignal, setBreathStartSignal] = useState(0);
  const [showBreathing, setShowBreathing] = useState(false);

  const notify = (kind: 'copied' | 'shared') => {
    setActionNotice(kind);
    window.setTimeout(() => setActionNotice(null), 2600);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatReportText(report));
      notify('copied');
    } catch {
      // Clipboard unavailable
    }
  };

  const handleShare = async () => {
    const summaryText = formatTrustedShareSummary(report);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Aarohi Wellbeing Check-in · ${report.dateLabel}`,
          text: summaryText,
        });
        notify('shared');
        return;
      }
      await navigator.clipboard.writeText(summaryText);
      notify('shared');
    } catch {
      try {
        await navigator.clipboard.writeText(summaryText);
        notify('shared');
      } catch {
        // Ignore
      }
    }
  };

  return (
    <div data-testid="report-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`rounded-full border px-4 py-1 text-xs font-semibold uppercase tracking-wider ${
              TIER_STYLES[report.tier]
            }`}
          >
            {report.tier === 'FirstLook'
              ? `FirstLook · ${report.checkInNumber}/${report.calibrationTarget}`
              : report.tier}
          </span>
          {report.isOfflineFallback && (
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

        <div className="flex items-center gap-2.5" aria-label={`Confidence ${report.confidence}`}>
          <span className="text-xs font-medium capitalize text-[#80505D]">
            Confidence: {report.confidence}
          </span>
          <div className="flex gap-1" aria-hidden="true">
            {[1, 2, 3].map((step) => (
              <span
                key={step}
                className={`h-2 w-4 rounded-full ${
                  step <= CONFIDENCE_BARS[report.confidence] ? 'bg-[#581B32]' : 'bg-[#581B32]/15'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <h3 className="serif mt-4 text-2xl leading-tight text-[#391220] sm:text-3xl">
        {report.headline}
      </h3>
      <p className="mt-3 max-w-3xl text-[0.98rem] leading-relaxed text-[#391220]">
        {report.summary}
      </p>
      <p className="mt-2 text-xs text-[#80505D]">{report.confidenceReason}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {report.measurements.map((m) => (
          <div key={m.label} className="rounded-2xl border border-[#581B32]/10 bg-white/55 px-4 py-3">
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
              {report.whatChanged.map((item) => (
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

          {report.possibleContext.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {report.possibleContext.map((ctx) => (
                <span
                  key={ctx}
                  className="rounded-full border border-[#581B32]/20 bg-[#F8E9E1]/80 px-3.5 py-1.5 text-xs font-medium text-[#581B32]"
                >
                  {ctx}
                </span>
              ))}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            {report.whatToTry.map((card) => (
              <div
                key={card.title}
                className="flex flex-col justify-between rounded-2xl border border-[#581B32]/12 bg-white/55 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#391220]">{card.title}</span>
                    <span className="tabular-nums text-xs text-[#80505D]">{card.minutes}m</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#80505D]">{card.why}</p>
                </div>
                {/breath/i.test(card.title) && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowBreathing(true);
                      setBreathStartSignal((s) => s + 1);
                    }}
                    className="no-print reply-chip mt-3 w-full text-center text-xs"
                  >
                    Start breathing
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {showBreathing && <BreathingExercise autoStartSignal={breathStartSignal} />}

          <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-5">
            <div className="lbl">When to talk to someone</div>
            <p className="mt-2 text-sm leading-relaxed text-[#391220]">
              {report.whenToTalkToSomeone}
            </p>
          </div>

          <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-5">
            <div className="lbl">Questions to ask a clinician</div>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-[#391220]">
              {report.questionsToAskAClinician.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#581B32]/25 bg-[#F8E9E1]/85 px-4 py-3.5">
            <span className="text-sm font-medium text-[#391220]">Need to talk to someone?</span>
            <a href="tel:14416" className="btn-pill sm">
              Talk to someone: Tele-MANAS 14416
            </a>
          </div>
        </div>
      </div>

      <div className="no-print mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#581B32]/12 pt-5">
        <button type="button" onClick={handleCopy} className="btn-pill ghost sm">
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {actionNotice === 'copied' ? 'Copied' : 'Copy'}
        </button>
        <button type="button" onClick={() => window.print()} className="btn-pill ghost sm">
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Download as PDF
        </button>
        <button type="button" onClick={handleShare} className="btn-pill ghost sm">
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          {actionNotice === 'shared' ? 'Summary copied to share' : 'Share with trusted person'}
        </button>
        <button type="button" onClick={onRegenerate} className="btn-pill sm">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Regenerate
        </button>
      </div>

      <p className="mt-4 text-xs text-[#80505D]">{report.disclaimer}</p>
    </div>
  );
}
