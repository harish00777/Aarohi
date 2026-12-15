import { isLiveSupported } from '../lib/liveClient';
import type { EmotionalMemoryItem } from '../lib/types';

interface InterviewerSidebarProps {
  memory: EmotionalMemoryItem[];
  memoryEnabled: boolean;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  onRemoveMemory: (id: string) => void;
  liveConsent: boolean;
  liveState: 'off' | 'connecting' | 'active';
  onChangeLiveConsent: (agreed: boolean) => void;
  onToggleLiveMode: () => void;
  onInterruptLive: () => void;
}

export function InterviewerSidebar({
  memory,
  memoryEnabled,
  onToggleMemoryEnabled,
  onRemoveMemory,
  liveConsent,
  liveState,
  onChangeLiveConsent,
  onToggleLiveMode,
  onInterruptLive,
}: InterviewerSidebarProps) {
  return (
    <div className="sec-head rv !mb-0 lg:col-span-5">
      <span className="lbl">Adaptive interviewer</span>
      <h2 className="aarohi-h2">
        One question, then the <em className="accent">next right one.</em>
      </h2>
      <p>
        Aarohi asks one gentle context question at a time and explains why. After 3 answers you can
        finish for a combined voice + conversation report.
      </p>

      <div className="mt-4 rounded-2xl border border-[#581B32]/15 bg-white/45 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#80505D]">
            Emotional Memory
          </span>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#581B32]">
            <input
              type="checkbox"
              checked={memoryEnabled}
              onChange={(e) => onToggleMemoryEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#581B32]"
            />
            <span>{memoryEnabled ? 'Memory on' : 'Memory off'}</span>
          </label>
        </div>
        <p className="mt-1 text-xs text-[#80505D]">
          Recurring themes extracted locally from your replies and reports. Delete any chip anytime.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {memory.length === 0 ? (
            <span className="text-xs italic text-[#80505D]">No themes saved yet.</span>
          ) : (
            memory.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#581B32]/25 bg-white/75 px-3 py-1 text-xs text-[#391220]"
              >
                <span>
                  {item.theme} ×{item.count}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveMemory(item.id)}
                  aria-label={`Delete theme ${item.theme}`}
                  className="ml-0.5 rounded-full px-1 font-bold text-[#80505D] hover:text-[#581B32]"
                >
                  ×
                </button>
              </span>
            ))
          )}
        </div>
      </div>

      {isLiveSupported() && (
        <div className="mt-3 rounded-2xl border border-[#581B32]/15 bg-white/45 p-4">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#391220]">
            <input
              type="checkbox"
              checked={liveConsent}
              onChange={(e) => onChangeLiveConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#581B32]"
            />
            <span>
              <strong>Optional Live Voice Mode:</strong> allow streaming 16kHz voice audio to
              Gemini Live for spoken conversation (default off).
            </span>
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!liveConsent}
              onClick={onToggleLiveMode}
              className="btn-pill ghost sm"
            >
              {liveState === 'off'
                ? 'Talk to the interviewer'
                : liveState === 'connecting'
                  ? 'Connecting...'
                  : 'End live talk'}
            </button>
            {liveState === 'active' && (
              <button type="button" onClick={onInterruptLive} className="reply-chip text-xs">
                Interrupt
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
