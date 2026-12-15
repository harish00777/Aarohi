import type { RecorderStatus } from '../hooks/useRecorder';
import type { VoiceFeatures } from '../lib/types';

interface CheckInProps {
  status: RecorderStatus;
  remainingSec: number;
  progress: number;
  message: string;
  lastFeatures: VoiceFeatures | null;
  waveformCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onRequestStart: () => void;
  onStopEarly: () => void;
}

const CIRCUMFERENCE = 502.65;

export function CheckIn({
  status,
  remainingSec,
  progress,
  message,
  lastFeatures,
  waveformCanvasRef,
  onRequestStart,
  onStopEarly,
}: CheckInProps) {
  const isRecording = status === 'recording';
  const offset = CIRCUMFERENCE * progress;

  return (
    <section id="begin" className="aarohi-section">
      <div className="wrap grid justify-items-center gap-5 text-center">
        <span className="lbl rv">30-second voice check-in</span>
        <h2 className="aarohi-h2 rv" style={{ '--d': 80 } as React.CSSProperties}>
          Start with <em className="accent">thirty seconds.</em>
        </h2>
        <p className="max-w-lg text-sm text-[#80505D]">
          Speak naturally about your morning, how you rested, or what is on your mind. Nothing is
          captured until you read and accept the consent check.
        </p>

        <div className="relative mt-2 h-[176px] w-[176px]">
          <svg width="176" height="176" viewBox="0 0 176 176" aria-hidden="true">
            <circle
              cx="88"
              cy="88"
              r="80"
              fill="none"
              stroke="rgba(88,27,50,0.15)"
              strokeWidth="2.5"
            />
            <circle
              cx="88"
              cy="88"
              r="80"
              fill="none"
              stroke="#581B32"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={offset}
              transform="rotate(-90 88 88)"
            />
          </svg>
          <div className="tabular-nums serif absolute inset-0 grid place-items-center text-[2.4rem] text-[#391220]">
            0:{String(remainingSec).padStart(2, '0')}
          </div>
        </div>

        <div className="glass w-full max-w-md rounded-2xl px-4 py-3">
          <canvas
            ref={waveformCanvasRef}
            width={400}
            height={56}
            className="block h-14 w-full"
            aria-label="Live microphone waveform"
          />
          {!isRecording && (
            <p className="mt-1 text-xs text-[#80505D]">
              Live waveform appears here while recording.
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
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
              {status === 'processing'
                ? 'Measuring features...'
                : 'Begin 30-second check-in'}
              <span className="ar" aria-hidden="true">→</span>
            </button>
          )}
        </div>

        {message && (
          <p
            className={`max-w-lg text-sm ${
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

        {lastFeatures && status === 'done' && (
          <div className="glass grid w-full max-w-2xl grid-cols-2 gap-3 rounded-2xl p-4 text-left text-xs sm:grid-cols-4">
            <div>
              <div className="text-[#80505D]">Speech active</div>
              <div className="tabular-nums text-sm font-semibold text-[#391220]">
                {lastFeatures.speechDurationSec}s
              </div>
            </div>
            <div>
              <div className="text-[#80505D]">Mean pause</div>
              <div className="tabular-nums text-sm font-semibold text-[#391220]">
                {lastFeatures.meanPauseSec}s ({lastFeatures.pauseCount} pauses)
              </div>
            </div>
            <div>
              <div className="text-[#80505D]">Pitch median / range</div>
              <div className="tabular-nums text-sm font-semibold text-[#391220]">
                {lastFeatures.medianPitchHz} / {lastFeatures.pitchRangeHz} Hz
              </div>
            </div>
            <div>
              <div className="text-[#80505D]">Pace · Noise floor</div>
              <div className="tabular-nums text-sm font-semibold text-[#391220]">
                {lastFeatures.speechRateWpm} wpm · {lastFeatures.noiseFloorDb} dB
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
