interface CrisisBannerProps {
  open: boolean;
  onClose: () => void;
}

export function CrisisBanner({ open, onClose }: CrisisBannerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#391220]/92 p-5 text-[#FFF8E7] backdrop-blur-md"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="crisis-title"
    >
      <div className="w-full max-w-xl rounded-[32px] border border-[#E9C4C0]/35 bg-[#581B32] p-8 shadow-2xl">
        <span className="text-xs font-semibold uppercase tracking-widest text-[#E9C4C0]">
          Immediate support
        </span>
        <h2 id="crisis-title" className="aarohi-h2 mt-2 !text-[2.2rem] text-[#FFF8E7]">
          You do not have to carry this alone.
        </h2>
        <p className="mt-4 text-base leading-relaxed text-[#F8E9E1]">
          It sounds like you may be going through a very difficult moment. Aarohi paused voice
          scoring right away so you can connect with real human support.
        </p>

        <div className="mt-6 grid gap-3">
          <a
            href="tel:14416"
            className="flex items-center justify-between rounded-2xl bg-[#FFF8E7] px-5 py-4 font-semibold text-[#391220] no-underline transition hover:bg-[#F8E9E1]"
          >
            <span>Call Tele-MANAS (India · 24/7 free helpline)</span>
            <span className="tabular-nums text-lg text-[#581B32]">14416 →</span>
          </a>

          <a
            href="tel:18008914416"
            className="flex items-center justify-between rounded-2xl border border-[#E9C4C0]/40 bg-white/10 px-5 py-3.5 text-sm font-medium text-[#FFF8E7] no-underline transition hover:bg-white/15"
          >
            <span>Tele-MANAS toll-free alternate</span>
            <span className="tabular-nums">1800-891-4416</span>
          </a>

          <div className="rounded-2xl border border-[#E9C4C0]/25 bg-black/15 p-4 text-sm text-[#F8E9E1]">
            <p className="font-semibold text-[#FFF8E7]">Other steps you can take right now:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                Reach out to a trusted person — a friend, partner, parent, or colleague — and let
                them sit with you or talk on the phone.
              </li>
              <li>
                If you are in immediate physical danger, call local emergency services (112 in
                India, 911/988 in the US, 999 in the UK) or go to the nearest hospital emergency
                room.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#E9C4C0]/50 px-5 py-2.5 text-sm font-medium text-[#FFF8E7] transition hover:bg-white/10"
          >
            Return to Aarohi
          </button>
        </div>
      </div>
    </div>
  );
}
