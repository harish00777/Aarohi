import { useState } from 'react';
import type { ContextFlags } from '../lib/types';

interface ConsentModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: (context: ContextFlags) => void;
}

export function ConsentModal({ open, onCancel, onConfirm }: ConsentModalProps) {
  const [poorSleep, setPoorSleep] = useState(false);
  const [coldOrThroat, setColdOrThroat] = useState(false);
  const [noisyRoom, setNoisyRoom] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#391220]/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-title"
    >
      <div className="glass w-full max-w-lg rounded-[28px] bg-[#FFF8E7]/95 p-7 shadow-2xl">
        <span className="lbl">Before we listen</span>
        <h2 id="consent-title" className="aarohi-h2 mt-2 !text-[2rem]">
          Your voice stays <em className="accent">yours.</em>
        </h2>

        <ul className="mt-4 space-y-2.5 text-sm text-[#391220]">
          <li className="flex gap-2.5">
            <span className="font-semibold text-[#581B32]">1.</span>
            <span>
              <strong>What is measured:</strong> pause length, speaking pace, pitch range, response
              start, vocal steadiness, and room noise level — computed right in your browser.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="font-semibold text-[#581B32]">2.</span>
            <span>
              <strong>Raw audio is never stored:</strong> the audio buffer is discarded immediately
              after extracting numbers. Only feature measurements stay in local storage.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="font-semibold text-[#581B32]">3.</span>
            <span>
              <strong>Stop anytime:</strong> you can tap Stop early or delete your history whenever
              you choose. Aarohi is a wellbeing companion, not a diagnosis.
            </span>
          </li>
        </ul>

        <fieldset className="mt-5 rounded-2xl border border-[#581B32]/15 bg-white/55 p-4">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-[#80505D]">
            Optional context (Confound Shield)
          </legend>
          <p className="mb-3 text-xs text-[#80505D]">
            Let Aarohi know if any of these apply today so we don’t mistake everyday tiredness or a
            sore throat for emotional strain.
          </p>
          <div className="space-y-2 text-sm">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={poorSleep}
                onChange={(e) => setPoorSleep(e.target.checked)}
                className="h-4 w-4 accent-[#581B32]"
              />
              <span>Poor or short sleep last night</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={coldOrThroat}
                onChange={(e) => setColdOrThroat(e.target.checked)}
                className="h-4 w-4 accent-[#581B32]"
              />
              <span>Cold, cough, or sore throat</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={noisyRoom}
                onChange={(e) => setNoisyRoom(e.target.checked)}
                className="h-4 w-4 accent-[#581B32]"
              />
              <span>Noisy room or background chatter</span>
            </label>
          </div>
        </fieldset>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onCancel} className="btn-pill ghost sm">
            Not now
          </button>
          <button
            type="button"
            onClick={() => onConfirm({ poorSleep, coldOrThroat, noisyRoom })}
            className="btn-pill sm"
          >
            I agree · Start 30s check-in
          </button>
        </div>
      </div>
    </div>
  );
}
