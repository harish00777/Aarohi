import { useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Copy, MessageCircle, Printer, RefreshCw, Share2 } from 'lucide-react';
import { formatInterviewReportText, formatInterviewShareSummary } from '../lib/interviewReport';
import type { InterviewReport, ReportTier } from '../lib/types';
import { BreathingExercise } from './BreathingExercise';

interface InterviewReportBodyProps {
  report: InterviewReport;
  onRegenerate: () => void;
  onContinueTalking: (report: InterviewReport) => void;
}

const TIER_STYLES: Record<ReportTier, string> = {
  Steady: 'bg-[#E8D8C3] text-[#391220] border-[#581B32]/20',
  Watch: 'bg-[#F8E9E1] text-[#581B32] border-[#581B32]/30',
  Talk: 'bg-[#E9C4C0] text-[#391220] border-[#581B32]/45',
  Urgent: 'bg-[#581B32] text-[#FFF8E7] border-[#391220]',
  FirstLook: 'bg-white/80 text-[#581B32] border-[#581B32]/25',
};

const CONF_BARS = { low: 1, medium: 2, high: 3 } as const;

export function InterviewReportBody({
  report,
  onRegenerate,
  onContinueTalking,
}: InterviewReportBodyProps) {
  const [notice, setNotice] = useState<'copied' | 'shared' | null>(null);
  const [showBreathing, setShowBreathing] = useState(false);
  const [breathSignal, setBreathSignal] = useState(0);

  const flash = (kind: 'copied' | 'shared') => {
    setNotice(kind);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const copySafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopy = async () => {
    if (await copySafely(formatInterviewReportText(report))) flash('copied');
  };

  const handleShare = async () => {
    const text = formatInterviewShareSummary(report);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: `Aarohi Check-in · ${report.dateLabel}`, text });
        flash('shared');
        return;
      }
    } catch {
      // Fall through to copy
    }
    if (await copySafely(text)) flash('shared');
  };

  return (
    <div data-testid="report-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="lbl mr-1">Your check-in conversation</span>
          <span className={`rounded-full border px-3.5 py-1 text-xs font-semibold uppercase tracking-wider ${TIER_STYLES[report.overallTier]}`}>
            {report.overallTier}
          </span>
          <span className="rounded-full border border-[#581B32]/20 bg-white/75 px-3 py-1 text-xs font-medium text-[#581B32]">
            {report.modeLabel}
          </span>
          {report.isOfflineFallback && (
            <>
              <span className="rounded-full border border-[#581B32]/20 bg-white/75 px-3 py-1 text-xs text-[#80505D]">
                Offline report
              </span>
              <button type="button" onClick={onRegenerate} className="no-print reply-chip !px-3 !py-1 text-xs">
                Retry AI report
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2" aria-label={`Confidence ${report.confidence}`}>
          <span className="text-xs font-medium capitalize text-[#80505D]">Confidence: {report.confidence}</span>
          <div className="flex gap-1" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span key={n} className={`h-2 w-4 rounded-full ${n <= CONF_BARS[report.confidence] ? 'bg-[#581B32]' : 'bg-[#581B32]/15'}`} />
            ))}
          </div>
        </div>
      </div>

      <h3 className="serif mt-4 text-2xl leading-tight text-[#391220] sm:text-3xl">{report.headline}</h3>
      <p className="mt-3 max-w-3xl text-[0.98rem] leading-relaxed text-[#391220]">{report.summary}</p>
      <p className="mt-1.5 text-xs text-[#80505D]">{report.confidenceReason}</p>

      <div className="mt-5 rounded-2xl border border-[#581B32]/15 bg-[#F8E9E1]/75 px-4 py-3 text-sm">
        <span className="font-semibold capitalize text-[#581B32]">{report.agreement}: </span>
        <span className="text-[#391220]">{report.agreementNote}</span>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-4 space-y-2.5">
          <div className="lbl">What your voice showed</div>
          {report.voiceFindings.map((vf) => (
            <div key={vf.signal} className="flex items-start gap-2.5 rounded-xl bg-white/60 p-3 text-xs">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#F8E9E1] text-[#581B32]" aria-hidden="true">
                {vf.direction === 'up' ? <ArrowUp className="h-3 w-3" /> : vf.direction === 'down' ? <ArrowDown className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
              </span>
              <div>
                <div className="font-semibold text-[#391220]">{vf.signal}</div>
                <div className="text-[#80505D]">{vf.plainMeaning}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="lbl">What you told me</span>
            <span className="rounded-full bg-[#E8D8C3]/80 px-2.5 py-0.5 text-xs font-medium capitalize text-[#391220]">
              Mood: {report.conversationFindings.mood}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-white/60 p-2.5"><b className="text-[#581B32]">Sleep:</b> {report.conversationFindings.sleep}</div>
            <div className="rounded-xl bg-white/60 p-2.5"><b className="text-[#581B32]">Energy:</b> {report.conversationFindings.energy}</div>
            <div className="rounded-xl bg-white/60 p-2.5"><b className="text-[#581B32]">Stress:</b> {report.conversationFindings.stress}</div>
            <div className="rounded-xl bg-white/60 p-2.5"><b className="text-[#581B32]">Social:</b> {report.conversationFindings.socialContact}</div>
          </div>
          {report.conversationFindings.themes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {report.conversationFindings.themes.map((t) => (
                <span key={t.theme} className="rounded-full border border-[#581B32]/20 bg-white/80 px-3 py-1 text-xs font-medium text-[#391220]">
                  {t.theme} ×{t.mentions}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-4">
            <div className="lbl">What’s going well</div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-[#391220]">
              {report.strengths.map((s) => <li key={s}>{s}</li>)}
            </ul>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {report.whatToTry.map((card) => (
              <div key={card.title} className="flex flex-col justify-between rounded-2xl border border-[#581B32]/12 bg-white/55 p-4">
                <div>
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#391220]">
                    <span>{card.title}</span>
                    <span className="tabular-nums text-xs text-[#80505D]">{card.minutes}m</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#80505D]">{card.why}</p>
                </div>
                {/breath/i.test(card.title) && (
                  <button
                    type="button"
                    onClick={() => { setShowBreathing(true); setBreathSignal((s) => s + 1); }}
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
          {showBreathing && <BreathingExercise autoStartSignal={breathSignal} />}
          <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-4">
            <div className="lbl">Things to reflect on this week</div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-[#391220]">
              {report.followUpQuestions.map((q) => <li key={q}>{q}</li>)}
            </ul>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#581B32]/25 bg-[#F8E9E1]/85 px-4 py-3">
            <span className="text-xs text-[#391220]">{report.whenToTalkToSomeone}</span>
            <a href="tel:14416" className="btn-pill sm">Tele-MANAS 14416</a>
          </div>
        </div>
      </div>

      <div className="no-print mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#581B32]/12 pt-5">
        <button type="button" onClick={handleCopy} className="btn-pill ghost sm">
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {notice === 'copied' ? 'Copied' : 'Copy'}
        </button>
        <button type="button" onClick={() => window.print()} className="btn-pill ghost sm">
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Download PDF
        </button>
        <button type="button" onClick={handleShare} className="btn-pill ghost sm">
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          {notice === 'shared' ? 'Summary copied' : 'Share with trusted person'}
        </button>
        <button type="button" onClick={onRegenerate} className="btn-pill ghost sm">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Regenerate
        </button>
        <button type="button" onClick={() => onContinueTalking(report)} className="btn-pill sm">
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Continue talking with Aarohi
        </button>
      </div>
      <p className="mt-4 text-xs text-[#80505D]">{report.disclaimer}</p>
    </div>
  );
}
