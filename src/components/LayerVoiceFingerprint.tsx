import type { RecorderStatus } from '../hooks/useRecorder';
import { CALIBRATION_TARGET } from '../lib/baseline';
import type { BaselineSummary, CheckInEntry, VoiceFeatures } from '../lib/types';
import { CompactBaselineSvg } from './CompactBaselineSvg';
import { LayerCard, type LayerStatus } from './LayerCard';

interface LayerVoiceFingerprintProps {
  history: CheckInEntry[];
  baseline: BaselineSummary;
  isSampleData: boolean;
  status: RecorderStatus;
  remainingSec: number;
  progress: number;
  message: string;
  lastFeatures: VoiceFeatures | null;
  waveformCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onRequestStart: () => void;
  onStopEarly: () => void;
  onLoadDemo: () => void;
}

const CIRCUMFERENCE = 439.82;

export function LayerVoiceFingerprint({
  history,
  baseline,
  isSampleData,
  status,
  remainingSec,
  progress,
  message,
  lastFeatures,
  waveformCanvasRef,
  onRequestStart,
  onStopEarly,
  onLoadDemo,
}: LayerVoiceFingerprintProps) {
  const isRecording = status === 'recording';
  const offset = CIRCUMFERENCE * progress;
  const calCount = Math.min(history.length, CALIBRATION_TARGET);
  const calPct = Math.round((calCount / CALIBRATION_TARGET) * 100);
  const layerStatus: LayerStatus = isRecording
    ? 'Active'
    : baseline.calibrated
      ? 'Ready'
      : history.length > 0
        ? 'Needs 7 check-ins'
        : 'Needs 7 check-ins';

  return (
    <LayerCard
      number={1}
      name="Voice Fingerprint"
      subtitle="Speak for 30 seconds to extract pauses, pitch expression, and speaking pace against your own 7-day baseline."
      status={layerStatus}
      depth={0}
    >
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div id="begin" className="flex flex-col items-center gap-4 text-center lg:col-span-5">
          <div className="relative h-[156px] w-[156px]">
            <svg width="156" height="156" viewBox="0 0 156 156" aria-hidden="true">
              <circle
                cx="78"
                cy="78"
                r="70"
                fill="none"
                stroke="rgba(88,27,50,0.14)"
                strokeWidth="2.5"
              />
              <circle
                cx="78"
                cy="78"
                r="70"
                fill="none"
                stroke="#581B32"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={offset}
                transform="rotate(-90 78 78)"
              />
            </svg>
            <div className="tabular-nums serif absolute inset-0 grid place-items-center text-[2.1rem] text-[#391220]">
              0:{String(remainingSec).padStart(2, '0')}
            </div>
          </div>

          <div className="w-full rounded-2xl border border-[#581B32]/12 bg-white/55 px-3 py-2.5">
            <canvas
              ref={waveformCanvasRef}
              width={360}
              height={48}
              className="block h-12 w-full"
              aria-label="Live microphone waveform"
            />
            {!isRecording && (
              <p className="mt-1 text-[11px] text-[#80505D]">
                Live waveform draws here · raw audio discarded immediately
              </p>
            )}
          </div>

          {isRecording ? (
            <button
              type="button"
              onClick={onStopEarly}
              className="btn-pill"
              aria-pressed="true"
            >
              Stop & measure now
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestStart}
              disabled={status === 'processing'}
              className="btn-pill mag"
            >
              {status === 'processing' ? 'Measuring features...' : 'Begin 30-second check-in'}
              <span className="ar" aria-hidden="true">
                →
              </span>
            </button>
          )}

          {message && (
            <p
              className={`text-xs ${
                status === 'error' || status === 'rejected'
                  ? 'font-medium text-[#581B32]'
                  : 'text-[#80505D]'
              }`}
              role="status"
              aria-live="polite"
            >
              {message}
            </p>
          )}
        </div>

        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-[#581B32]/12 bg-white/50 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#80505D]">
                Baseline calibration progress
              </span>
              <span className="tabular-nums font-semibold text-[#391220]">
                {calCount} / {CALIBRATION_TARGET} check-ins
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#581B32]/10">
              <div
                className="h-full rounded-full bg-[#581B32] transition-all duration-500"
                style={{ width: `${calPct}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-[#80505D]">
              {baseline.calibrated
                ? 'Personal range calibrated — new notes are compared only against your own baseline.'
                : 'Aarohi listens without judging until 7 valid check-ins build your usual range.'}
            </p>
          </div>

          <CompactBaselineSvg
            history={history}
            baseline={baseline}
            isSampleData={isSampleData}
            onLoadDemo={onLoadDemo}
          />

          {lastFeatures && status === 'done' && (
            <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#581B32]/12 bg-white/55 p-3.5 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[#80505D]">Speech</div>
                <div className="tabular-nums font-semibold text-[#391220]">
                  {lastFeatures.speechDurationSec}s
                </div>
              </div>
              <div>
                <div className="text-[#80505D]">Mean pause</div>
                <div className="tabular-nums font-semibold text-[#391220]">
                  {lastFeatures.meanPauseSec}s ({lastFeatures.pauseCount})
                </div>
              </div>
              <div>
                <div className="text-[#80505D]">Pitch · span</div>
                <div className="tabular-nums font-semibold text-[#391220]">
                  {lastFeatures.medianPitchHz} / {lastFeatures.pitchRangeHz} Hz
                </div>
              </div>
              <div>
                <div className="text-[#80505D]">Pace · SNR</div>
                <div className="tabular-nums font-semibold text-[#391220]">
                  {lastFeatures.speechRateWpm} wpm · {lastFeatures.snrDb} dB
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </LayerCard>
  );
}
