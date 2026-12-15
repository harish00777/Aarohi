import { useEffect, useState } from 'react';

interface BreathingExerciseProps {
  autoStartSignal: number;
}

const BREATH_TOTAL_SEC = 240;

export function BreathingExercise({ autoStartSignal }: BreathingExerciseProps) {
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(BREATH_TOTAL_SEC);

  useEffect(() => {
    if (autoStartSignal > 0) {
      setSecondsLeft(BREATH_TOTAL_SEC);
      setRunning(true);
    }
  }, [autoStartSignal]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((sec) => {
        if (sec <= 1) {
          setRunning(false);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const cycleSec = (BREATH_TOTAL_SEC - secondsLeft) % 14;
  const cue = !running
    ? 'Ready for 4 minutes'
    : cycleSec < 4
      ? 'Breathe in gently (4s)'
      : cycleSec < 8
        ? 'Hold softly (4s)'
        : 'Exhale slowly (6s)';
  const scale = !running ? 1 : cycleSec < 4 ? 1.24 : cycleSec < 8 ? 1.24 : 0.9;

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div
      className="no-print flex flex-col items-center justify-between rounded-2xl border border-[#581B32]/15 bg-white/55 p-6 text-center"
      data-testid="breathing-exercise"
    >
      <div>
        <span className="lbl">Grounded pause</span>
        <h4 className="aarohi-h3 mt-1 !text-xl">4-minute paced breathing</h4>
      </div>

      <div className="my-5 flex flex-col items-center">
        <div
          className="grid h-28 w-28 place-items-center rounded-full bg-[#E9C4C0]/75 transition-transform duration-1000 ease-in-out"
          style={{ transform: `scale(${scale})` }}
        >
          <span className="tabular-nums serif text-2xl text-[#581B32]">
            {mins}:{secs}
          </span>
        </div>
        <p className="mt-4 text-sm font-medium text-[#581B32]" aria-live="polite">
          {cue}
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (secondsLeft === 0) setSecondsLeft(BREATH_TOTAL_SEC);
            setRunning((r) => !r);
          }}
          className="btn-pill sm"
        >
          {running ? 'Pause breathing' : 'Start breathing'}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setSecondsLeft(BREATH_TOTAL_SEC);
          }}
          className="reply-chip text-xs"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
