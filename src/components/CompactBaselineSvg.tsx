import { useEffect, useMemo, useRef, useState } from 'react';
import { CALIBRATION_TARGET } from '../lib/baseline';
import type { BaselineSummary, CheckInEntry } from '../lib/types';

type MetricKey = 'meanPauseSec' | 'speechRateWpm' | 'pitchRangeHz';

interface CompactBaselineSvgProps {
  history: CheckInEntry[];
  baseline: BaselineSummary;
  isSampleData: boolean;
  onLoadDemo: () => void;
}

const METRICS: Record<MetricKey, { label: string; unit: string; dp: number }> = {
  meanPauseSec: { label: 'Pause length', unit: ' s', dp: 2 },
  speechRateWpm: { label: 'Speaking pace', unit: ' wpm', dp: 0 },
  pitchRangeHz: { label: 'Pitch range', unit: ' Hz', dp: 0 },
};

function smoothPath(pts: [number, number][]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const cx = (ax + bx) / 2;
    d += ` C${cx},${ay} ${cx},${by} ${bx},${by}`;
  }
  return d;
}

export function CompactBaselineSvg({
  history,
  baseline,
  isSampleData,
  onLoadDemo,
}: CompactBaselineSvgProps) {
  const [metric, setMetric] = useState<MetricKey>('meanPauseSec');
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, history.length - 1));
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setSelectedIdx(Math.max(0, history.length - 1));
  }, [history.length]);

  const meta = METRICS[metric];
  const values = useMemo(() => history.map((h) => h.features[metric]), [history, metric]);
  const stat = baseline.stats[metric];
  const band = values.length > 0 ? { lo: stat.p10, hi: stat.p90 } : { lo: 0, hi: 1 };

  const domain = useMemo(() => {
    if (values.length === 0) return [0, 1];
    const minV = Math.min(...values, band.lo);
    const maxV = Math.max(...values, band.hi);
    const pad = Math.max((maxV - minV) * 0.24, metric === 'meanPauseSec' ? 0.12 : 6);
    return [Math.max(0, minV - pad), maxV + pad];
  }, [band.hi, band.lo, metric, values]);

  const W = 560;
  const H = 200;
  const L = 44;
  const R = 16;
  const T = 14;
  const B = 28;
  const getX = (i: number) =>
    history.length <= 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (history.length - 1);
  const getY = (v: number) => {
    const span = Math.max(1e-5, domain[1] - domain[0]);
    return T + (1 - (v - domain[0]) / span) * (H - T - B);
  };

  const points: [number, number][] = values.map((v, i) => [getX(i), getY(v)]);
  const safeIdx = Math.max(0, Math.min(history.length - 1, selectedIdx));
  const activeEntry = history[safeIdx];
  const activeVal = values[safeIdx] ?? 0;

  const pickIndex = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || history.length <= 1) return;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const idx = Math.round(((x - L) / (W - L - R)) * (history.length - 1));
    setSelectedIdx(Math.max(0, Math.min(history.length - 1, idx)));
  };

  return (
    <div className="rounded-2xl border border-[#581B32]/12 bg-white/45 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="seg-tabs" role="tablist" aria-label="Voice measure">
          {(Object.keys(METRICS) as MetricKey[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={metric === k}
              onClick={() => setMetric(k)}
            >
              {METRICS[k].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSampleData && (
            <span className="rounded-full bg-[#581B32] px-2.5 py-0.5 text-[11px] font-medium text-[#FFF8E7]">
              Sample data
            </span>
          )}
          <button type="button" onClick={onLoadDemo} className="btn-pill ghost sm">
            Load demo data
          </button>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="flex min-h-[175px] flex-col items-center justify-center rounded-xl border border-dashed border-[#581B32]/20 bg-white/40 p-4 text-center">
          <p className="serif text-lg text-[#391220]">Your baseline chart starts with day 1.</p>
          <p className="mt-1 max-w-sm text-xs text-[#80505D]">
            Record a real 30-second check-in on the left, or load demo data to preview 14 days.
          </p>
        </div>
      ) : (
        <>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="block h-auto w-full cursor-crosshair touch-pan-y"
            role="img"
            tabIndex={0}
            aria-label={`Compact baseline chart for ${meta.label}`}
            onPointerMove={(e) => pickIndex(e.clientX)}
            onPointerDown={(e) => pickIndex(e.clientX)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                setSelectedIdx((i) => Math.max(0, i - 1));
                e.preventDefault();
              } else if (e.key === 'ArrowRight') {
                setSelectedIdx((i) => Math.min(history.length - 1, i + 1));
                e.preventDefault();
              }
            }}
          >
            {baseline.calibrated && (
              <rect
                x={L}
                y={Math.min(getY(band.hi), getY(band.lo))}
                width={W - L - R}
                height={Math.max(8, Math.abs(getY(band.lo) - getY(band.hi)))}
                rx={10}
                fill="#E9C4C0"
                fillOpacity={0.55}
              />
            )}
            {points.length > 1 && (
              <path d={smoothPath(points)} fill="none" stroke="#581B32" strokeWidth={2.2} />
            )}
            {points.map(([px, py], idx) => (
              <circle
                key={history[idx].id}
                cx={px}
                cy={py}
                r={idx === safeIdx ? 5 : 3.2}
                fill={idx === safeIdx ? '#581B32' : '#FFF8E7'}
                stroke="#581B32"
                strokeWidth={1.6}
              />
            ))}
            <text x={L} y={H - 8} className="fill-[#80505D] text-[11px]">
              {history[0].dateLabel}
            </text>
            {history.length > 1 && (
              <text x={W - R} y={H - 8} textAnchor="end" className="fill-[#80505D] text-[11px]">
                {history[history.length - 1].dateLabel}
              </text>
            )}
          </svg>
          {activeEntry && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#80505D]">
              <span className="font-medium text-[#391220]">
                {activeEntry.dateLabel}:{' '}
                <span className="tabular-nums">
                  {activeVal.toFixed(meta.dp)}
                  {meta.unit}
                </span>
              </span>
              <span>
                {baseline.calibrated
                  ? `Usual band: ${band.lo.toFixed(meta.dp)}–${band.hi.toFixed(meta.dp)}${meta.unit}`
                  : `Calibrating ${history.length} of ${CALIBRATION_TARGET}`}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
