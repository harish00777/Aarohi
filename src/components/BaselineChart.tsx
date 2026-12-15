import { useEffect, useMemo, useRef, useState } from 'react';
import { CALIBRATION_TARGET } from '../lib/baseline';
import type { BaselineSummary, CheckInEntry } from '../lib/types';

type MetricKey = 'meanPauseSec' | 'speechRateWpm' | 'pitchRangeHz';

interface BaselineChartProps {
  history: CheckInEntry[];
  baseline: BaselineSummary;
  isSampleData: boolean;
  onLoadDemo: () => void;
}

const METRICS: Record<
  MetricKey,
  { label: string; unit: string; dp: number; higherWord: string; lowerWord: string }
> = {
  meanPauseSec: {
    label: 'Pause length',
    unit: ' s',
    dp: 2,
    higherWord: 'longer',
    lowerWord: 'shorter',
  },
  speechRateWpm: {
    label: 'Speaking pace',
    unit: ' wpm',
    dp: 0,
    higherWord: 'faster',
    lowerWord: 'slower',
  },
  pitchRangeHz: {
    label: 'Pitch range',
    unit: ' Hz',
    dp: 0,
    higherWord: 'wider',
    lowerWord: 'narrower',
  },
};

function smoothPath(pts: [number, number][]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const cx = (a[0] + b[0]) / 2;
    d += ` C${cx},${a[1]} ${cx},${b[1]} ${b[0]},${b[1]}`;
  }
  return d;
}

export function BaselineChart({
  history,
  baseline,
  isSampleData,
  onLoadDemo,
}: BaselineChartProps) {
  const [metric, setMetric] = useState<MetricKey>('meanPauseSec');
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, history.length - 1));
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setSelectedIdx(Math.max(0, history.length - 1));
  }, [history.length]);

  const meta = METRICS[metric];
  const values = useMemo(() => history.map((h) => h.features[metric]), [history, metric]);

  const band = useMemo(() => {
    const stat = baseline.stats[metric];
    if (values.length === 0) return { lo: 0, hi: 1 };
    return { lo: stat.p10, hi: stat.p90 };
  }, [baseline.stats, metric, values.length]);

  const domain = useMemo(() => {
    if (values.length === 0) return [0, 1];
    const minV = Math.min(...values, band.lo);
    const maxV = Math.max(...values, band.hi);
    const pad = Math.max((maxV - minV) * 0.22, metric === 'meanPauseSec' ? 0.12 : 6);
    return [Math.max(0, minV - pad), maxV + pad];
  }, [band.hi, band.lo, metric, values]);

  const W = 760;
  const H = 300;
  const L = 52;
  const R = 24;
  const T = 20;
  const B = 38;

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

  const pickIndexFromPointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || history.length <= 1) return;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const idx = Math.round(((x - L) / (W - L - R)) * (history.length - 1));
    setSelectedIdx(Math.max(0, Math.min(history.length - 1, idx)));
  };

  const ticks = [
    domain[0] + (domain[1] - domain[0]) * 0.15,
    domain[0] + (domain[1] - domain[0]) * 0.5,
    domain[0] + (domain[1] - domain[0]) * 0.85,
  ];

  const bandTop = getY(band.hi);
  const bandBottom = getY(band.lo);

  const statusWord =
    !baseline.calibrated
      ? 'calibrating'
      : activeVal > band.hi
        ? 'above'
        : activeVal < band.lo
          ? 'below'
          : 'within';

  return (
    <section id="baseline" className="aarohi-section">
      <div className="wrap">
        <div className="sec-head rv">
          <span className="lbl">Your personal baseline</span>
          <h2 className="aarohi-h2">
            Measured against <em className="accent">you</em>, nobody else.
          </h2>
          <p>
            The first {CALIBRATION_TARGET} check-ins learn your usual range without judging. Once
            calibrated, hover, tap, or use the Left and Right arrow keys to inspect any day.
          </p>
        </div>

        <div className="glass rv rounded-[32px] p-5 sm:p-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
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

            <div className="flex flex-wrap items-center gap-2.5">
              {isSampleData && (
                <span className="rounded-full bg-[#581B32] px-3 py-1 text-xs font-medium text-[#FFF8E7]">
                  Sample data
                </span>
              )}
              <span className="tabular-nums rounded-full border border-[#581B32]/25 px-3 py-1 text-xs font-medium text-[#80505D]">
                {Math.min(history.length, CALIBRATION_TARGET)} / {CALIBRATION_TARGET} check-ins
                {baseline.calibrated ? ' · calibrated' : ' · calibrating'}
              </span>
              <button type="button" onClick={onLoadDemo} className="btn-pill ghost sm">
                Load demo data
              </button>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#581B32]/20 bg-white/35 p-6 text-center">
              <p className="serif text-2xl text-[#391220]">
                No check-ins yet — your line starts with your first 30-second note.
              </p>
              <p className="mt-2 max-w-md text-sm text-[#80505D]">
                Record a real check-in below to start calibrating (0 / 7 check-ins), or load sample
                data to preview 13 baseline days plus 1 drifted day.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a href="#begin" className="btn-pill sm">
                  Record first check-in
                </a>
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${W} ${H}`}
                  className="block h-auto w-full cursor-crosshair touch-pan-y"
                  role="img"
                  tabIndex={0}
                  aria-label={`Chart of ${history.length} check-ins for ${meta.label}`}
                  onPointerMove={(e) => pickIndexFromPointer(e.clientX)}
                  onPointerDown={(e) => pickIndexFromPointer(e.clientX)}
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
                  <defs>
                    <linearGradient id="aarohiBandGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#E9C4C0" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#E8D8C3" stopOpacity="0.72" />
                    </linearGradient>
                  </defs>

                  {ticks.map((t, i) => {
                    const y = getY(t);
                    return (
                      <g key={i}>
                        <line
                          x1={L}
                          x2={W - R}
                          y1={y}
                          y2={y}
                          stroke="rgba(88,27,50,0.12)"
                        />
                        <text
                          x={L - 10}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-[#80505D] text-[12px]"
                        >
                          {t.toFixed(meta.dp)}
                        </text>
                      </g>
                    );
                  })}

                  {baseline.calibrated && (
                    <rect
                      x={L}
                      y={Math.min(bandTop, bandBottom)}
                      width={W - L - R}
                      height={Math.max(8, Math.abs(bandBottom - bandTop))}
                      rx={14}
                      fill="url(#aarohiBandGrad)"
                    />
                  )}

                  {points.length > 1 && (
                    <path
                      d={smoothPath(points)}
                      fill="none"
                      stroke="#581B32"
                      strokeWidth={2.4}
                      strokeLinecap="round"
                    />
                  )}

                  {points.map(([px, py], idx) => (
                    <g key={history[idx].id}>
                      {idx === safeIdx && (
                        <>
                          <line
                            x1={px}
                            x2={px}
                            y1={T}
                            y2={H - B}
                            stroke="#581B32"
                            strokeOpacity={0.35}
                            strokeDasharray="3 4"
                          />
                          <circle
                            cx={px}
                            cy={py}
                            r={12}
                            fill="none"
                            stroke="#581B32"
                            strokeOpacity={0.35}
                          />
                        </>
                      )}
                      <circle
                        cx={px}
                        cy={py}
                        r={idx === safeIdx ? 5.5 : 3.6}
                        fill={idx === safeIdx ? '#581B32' : '#FFF8E7'}
                        stroke="#581B32"
                        strokeWidth={1.7}
                      />
                    </g>
                  ))}

                  {history.length >= 1 && (
                    <>
                      <text
                        x={getX(0)}
                        y={H - 10}
                        textAnchor="start"
                        className="fill-[#80505D] text-[12px]"
                      >
                        {history[0].dateLabel}
                      </text>
                      {history.length > 2 && (
                        <text
                          x={getX(Math.floor((history.length - 1) / 2))}
                          y={H - 10}
                          textAnchor="middle"
                          className="fill-[#80505D] text-[12px]"
                        >
                          {history[Math.floor((history.length - 1) / 2)].dateLabel}
                        </text>
                      )}
                      {history.length > 1 && (
                        <text
                          x={getX(history.length - 1)}
                          y={H - 10}
                          textAnchor="end"
                          className="fill-[#80505D] text-[12px]"
                        >
                          {history[history.length - 1].dateLabel}
                        </text>
                      )}
                    </>
                  )}
                </svg>

                {activeEntry && (
                  <div
                    className="pointer-events-none absolute rounded-xl bg-[#391220] px-3 py-1.5 text-xs text-[#FFF8E7] shadow-lg"
                    style={{
                      left: `${Math.min(82, Math.max(18, (getX(safeIdx) / W) * 100))}%`,
                      top: '10px',
                      transform: 'translateX(-50%)',
                    }}
                  >
                    <span className="font-semibold">{activeEntry.dateLabel}</span>
                    {' · '}
                    <span className="tabular-nums">
                      {activeVal.toFixed(meta.dp)}
                      {meta.unit}
                    </span>
                    {baseline.calibrated && ` · ${statusWord} usual`}
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-4">
                <p className="serif max-w-[36rem] text-[1.35rem] leading-snug text-[#391220]">
                  {activeEntry?.dateLabel}: {activeVal.toFixed(meta.dp)}
                  {meta.unit}.{' '}
                  {baseline.calibrated ? (
                    <>
                      Your usual range is {band.lo.toFixed(meta.dp)} to {band.hi.toFixed(meta.dp)}
                      {meta.unit}. This sits <em className="accent">{statusWord}</em> your usual
                      {statusWord === 'above'
                        ? `, a little ${meta.higherWord}`
                        : statusWord === 'below'
                          ? `, a little ${meta.lowerWord}`
                          : ''}
                      .
                    </>
                  ) : (
                    <>
                      Still calibrating ({history.length} of {CALIBRATION_TARGET} check-ins) — no
                      comparison judgment yet.
                    </>
                  )}
                </p>

                <div className="flex items-center gap-5 text-xs text-[#80505D]">
                  {baseline.calibrated && (
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-block h-2.5 w-6 rounded-full bg-[#E9C4C0]" />
                      Your usual range
                    </span>
                  )}
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#581B32]" />
                    Check-in
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
