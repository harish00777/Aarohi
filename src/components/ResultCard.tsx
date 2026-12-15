import { useEffect, useState } from 'react';
import { CALIBRATION_TARGET } from '../lib/baseline';
import type { SupportedLanguage, TriageResult } from '../lib/types';

interface ResultCardProps {
  triage: TriageResult;
  checkInCount: number;
  narrative: string;
  isNarrating: boolean;
  language: SupportedLanguage;
  onTriggerCrisis?: () => void;
}

const TIER_STYLES: Record<string, string> = {
  Steady: 'bg-[#E8D8C3] text-[#391220] border-[#581B32]/20',
  Watch: 'bg-[#F8E9E1] text-[#581B32] border-[#581B32]/30',
  Talk: 'bg-[#E9C4C0] text-[#391220] border-[#581B32]/45',
  Urgent: 'bg-[#581B32] text-[#FFF8E7] border-[#391220]',
  Uncertain: 'bg-white/75 text-[#80505D] border-[#581B32]/25',
  Calibrating: 'bg-white/75 text-[#80505D] border-[#581B32]/25',
};

const BREATH_TOTAL_SEC = 240;

export function ResultCard({
  triage,
  checkInCount,
  narrative,
  isNarrating,
  language,
}: ResultCardProps) {
  const [breathRunning, setBreathRunning] = useState(false);
  const [breathLeft, setBreathLeft] = useState(BREATH_TOTAL_SEC);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!breathRunning) return;
    const id = window.setInterval(() => {
      setBreathLeft((sec) => {
        if (sec <= 1) {
          setBreathRunning(false);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathRunning]);

  const cycleSec = (BREATH_TOTAL_SEC - breathLeft) % 14;
  const breathCue =
    !breathRunning
      ? 'Ready for 4 minutes'
      : cycleSec < 4
        ? 'Breathe in gently (4s)'
        : cycleSec < 8
          ? 'Hold softly (4s)'
          : 'Exhale slowly (6s)';
  const circleScale =
    !breathRunning ? 1 : cycleSec < 4 ? 1.24 : cycleSec < 8 ? 1.24 : 0.9;

  const speakNarrative = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !narrative) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(narrative);
    utter.lang = language;
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  const copyTrustedSummary = async () => {
    const lines = [
      'Aarohi Voice Wellbeing Check-in (not a diagnosis)',
      `Status: ${triage.tier} (Confidence: ${triage.confidence})`,
      narrative,
      triage.context.length > 0 ? `Context noted: ${triage.context.join('; ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      // Fallback ignored if clipboard permission unavailable
    }
  };

  if (checkInCount === 0) return null;

  const breathMin = Math.floor(breathLeft / 60);
  const breathSec = String(breathLeft % 60).padStart(2, '0');

  return (
    <div className="wrap -mt-6 pb-8">
      <div className="glass rounded-[32px] p-6 sm:p-8" data-testid="result-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-full border px-4 py-1 text-xs font-semibold uppercase tracking-wider ${
                TIER_STYLES[triage.tier] ?? TIER_STYLES.Calibrating
              }`}
            >
              {triage.tier === 'Uncertain' ? "Not enough signal, let's re-check" : triage.tier}
            </span>
            <span className="text-xs font-medium text-[#80505D]">
              Confidence: {triage.confidence}
              {triage.confidenceScore > 0 ? ` (${Math.round(triage.confidenceScore * 100)}%)` : ''}
            </span>
          </div>

          {narrative && (
            <button type="button" onClick={speakNarrative} className="reply-chip text-xs">
              Read aloud
            </button>
          )}
        </div>

        <h3 className="aarohi-h3 mt-4">{triage.summaryHeadline}</h3>

        {triage.tier === 'Calibrating' ? (
          <p className="mt-3 text-sm text-[#80505D]">
            You have completed {checkInCount} of {CALIBRATION_TARGET} calibration check-ins. Aarohi
            never scores or compares until it learns your own 7-day baseline.
          </p>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-5">
                <p className="text-sm leading-relaxed text-[#391220]">
                  {isNarrating ? 'Preparing a plain-language note...' : narrative}
                </p>
              </div>

              <div>
                <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#80505D]">
                  What changed vs your baseline
                </div>
                <div className="space-y-2.5">
                  {triage.moved.slice(0, 4).map((item) => {
                    const pct = Math.min(100, Math.max(12, Math.abs(item.zScore) * 32));
                    return (
                      <div key={item.key} className="rounded-xl bg-white/45 px-4 py-2.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-[#391220]">{item.plainChange}</span>
                          <span className="tabular-nums text-xs text-[#80505D]">
                            {item.currentValue}
                            {item.unit} vs usual {item.baselineMedian}
                            {item.unit}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#581B32]/10">
                          <div
                            className="h-full rounded-full bg-[#581B32] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {triage.context.length > 0 && (
                <div className="rounded-2xl border border-[#581B32]/15 bg-[#F8E9E1]/75 p-4 text-sm text-[#391220]">
                  <span className="font-semibold text-[#581B32]">Possible context (Confound Shield): </span>
                  {triage.context.join(' · ')}. These everyday factors down-weight vocal drift so we
                  stay cautious.
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button type="button" onClick={copyTrustedSummary} className="btn-pill ghost sm">
                  {copied ? 'Copied summary' : 'Copy summary for a trusted person'}
                </button>
                <a href="tel:14416" className="btn-pill sm">
                  Talk to someone: Tele-MANAS 14416
                </a>
              </div>
            </div>

            <div className="flex flex-col items-center justify-between rounded-2xl border border-[#581B32]/15 bg-white/50 p-6 text-center lg:col-span-5">
              <div>
                <span className="lbl">Grounded pause</span>
                <h4 className="aarohi-h3 mt-1 !text-xl">4-minute paced breathing</h4>
              </div>

              <div className="my-5 flex flex-col items-center">
                <div
                  className="grid h-28 w-28 place-items-center rounded-full bg-[#E9C4C0]/70 transition-transform duration-1000 ease-in-out"
                  style={{ transform: `scale(${circleScale})` }}
                >
                  <span className="tabular-nums serif text-2xl text-[#581B32]">
                    {breathMin}:{breathSec}
                  </span>
                </div>
                <p className="mt-4 text-sm font-medium text-[#581B32]" aria-live="polite">
                  {breathCue}
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (breathLeft === 0) setBreathLeft(BREATH_TOTAL_SEC);
                    setBreathRunning((r) => !r);
                  }}
                  className="btn-pill sm"
                >
                  {breathRunning ? 'Pause breathing' : 'Start breathing'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBreathRunning(false);
                    setBreathLeft(BREATH_TOTAL_SEC);
                  }}
                  className="reply-chip text-xs"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
