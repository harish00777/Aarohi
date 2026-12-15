import { useMemo } from 'react';
import { resolveTimelineSegments } from '../lib/driftRadar';
import type { CheckInEntry } from '../lib/types';
import { LayerCard, type LayerStatus } from './LayerCard';

interface LayerSilentSignalsProps {
  history: CheckInEntry[];
  onLoadDemo: () => void;
}

export function LayerSilentSignals({ history, onLoadDemo }: LayerSilentSignalsProps) {
  const latest = history[history.length - 1];
  const segments = useMemo(() => (latest ? resolveTimelineSegments(latest) : []), [latest]);
  const status: LayerStatus = latest ? 'Ready' : 'Locked';

  const stats = useMemo(() => {
    if (!latest) return null;
    const f = latest.features;
    const pauses = segments.filter(
      (s) => s.kind === 'silence' && s.startSec > 0.1 && s.endSec - s.startSec >= 0.25,
    );
    const breathGaps = pauses.filter((p) => p.endSec - p.startSec <= 0.72).length;
    const longerPauses = Math.max(0, pauses.length - breathGaps);
    return {
      durationSec: Math.max(1, f.durationSec || 30),
      pauseCount: f.pauseCount,
      maxPauseSec: f.maxPauseSec,
      responseDelaySec: f.responseDelaySec,
      breathGaps,
      longerPauses,
    };
  }, [latest, segments]);

  return (
    <LayerCard
      number={3}
      name="Silent Signals"
      subtitle="Speech and pause blocks from your latest check-in, separating natural breath gaps from longer hesitations."
      status={status}
      depth={2}
    >
      {!latest || !stats ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#581B32]/20 bg-white/40 p-6 text-center">
          <p className="serif text-xl text-[#391220]">
            No recording measured yet for Silent Signals.
          </p>
          <p className="mt-1.5 max-w-md text-xs text-[#80505D]">
            Complete a 30-second note or load demo data to inspect the speech-vs-silence timeline.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            <a href="#begin" className="btn-pill sm">
              Record check-in
            </a>
            <button type="button" onClick={onLoadDemo} className="btn-pill ghost sm">
              Load demo data
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#581B32]/12 bg-white/55 p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="lbl">Latest timeline ({latest.dateLabel})</span>
              <div className="flex flex-wrap gap-3 text-[#80505D]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-3.5 rounded-sm bg-[#581B32]" />
                  Speech
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-3.5 rounded-sm bg-[#E9C4C0]" />
                  Breath gap (≤0.7s)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-3.5 rounded-sm bg-[#AC8A8C]" />
                  Long pause (&gt;0.7s)
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 600 54"
              className="block h-auto w-full"
              role="img"
              aria-label={`Speech and silence timeline across ${stats.durationSec} seconds`}
            >
              <rect x={0} y={8} width={600} height={26} rx={8} fill="rgba(88,27,50,0.08)" />
              {segments.map((seg, idx) => {
                const x = (seg.startSec / stats.durationSec) * 600;
                const w = Math.max(2, ((seg.endSec - seg.startSec) / stats.durationSec) * 600);
                const dur = seg.endSec - seg.startSec;
                const fill =
                  seg.kind === 'speech'
                    ? '#581B32'
                    : dur > 0.72
                      ? '#AC8A8C'
                      : '#E9C4C0';
                return (
                  <rect
                    key={`${seg.startSec}-${idx}`}
                    x={x}
                    y={8}
                    width={w}
                    height={26}
                    rx={3}
                    fill={fill}
                  />
                );
              })}
              <text x={0} y={50} className="fill-[#80505D] text-[10px]">
                0s
              </text>
              <text x={300} y={50} textAnchor="middle" className="fill-[#80505D] text-[10px]">
                {(stats.durationSec / 2).toFixed(0)}s
              </text>
              <text x={600} y={50} textAnchor="end" className="fill-[#80505D] text-[10px]">
                {stats.durationSec.toFixed(0)}s
              </text>
            </svg>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#581B32]/10 bg-white/55 p-4">
              <div className="text-xs text-[#80505D]">Pause count</div>
              <div className="tabular-nums mt-0.5 text-xl font-semibold text-[#391220]">
                {stats.pauseCount}
              </div>
              <p className="mt-1 text-xs text-[#80505D]">
                Silences over 250 ms inside your speech window.
              </p>
            </div>
            <div className="rounded-2xl border border-[#581B32]/10 bg-white/55 p-4">
              <div className="text-xs text-[#80505D]">Longest pause</div>
              <div className="tabular-nums mt-0.5 text-xl font-semibold text-[#391220]">
                {stats.maxPauseSec.toFixed(2)}s
              </div>
              <p className="mt-1 text-xs text-[#80505D]">
                {stats.maxPauseSec > 1.2
                  ? 'A noticeable thinking pause stood out.'
                  : 'Stayed brief and conversational.'}
              </p>
            </div>
            <div className="rounded-2xl border border-[#581B32]/10 bg-white/55 p-4">
              <div className="text-xs text-[#80505D]">Response delay</div>
              <div className="tabular-nums mt-0.5 text-xl font-semibold text-[#391220]">
                {stats.responseDelaySec.toFixed(2)}s
              </div>
              <p className="mt-1 text-xs text-[#80505D]">
                Time before your first spoken syllable began.
              </p>
            </div>
            <div className="rounded-2xl border border-[#581B32]/10 bg-white/55 p-4">
              <div className="text-xs text-[#80505D]">Breath gaps</div>
              <div className="tabular-nums mt-0.5 text-xl font-semibold text-[#391220]">
                {stats.breathGaps} quick · {stats.longerPauses} long
              </div>
              <p className="mt-1 text-xs text-[#80505D]">
                Quick pauses reflect normal breathing; longer ones mark pacing shifts.
              </p>
            </div>
          </div>
        </div>
      )}
    </LayerCard>
  );
}
