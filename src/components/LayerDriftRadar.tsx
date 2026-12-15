import { useMemo } from 'react';
import { CALIBRATION_TARGET } from '../lib/baseline';
import { analyzeDriftRadar } from '../lib/driftRadar';
import type { BaselineSummary, CheckInEntry } from '../lib/types';
import { LayerCard, type LayerStatus } from './LayerCard';

interface LayerDriftRadarProps {
  history: CheckInEntry[];
  baseline: BaselineSummary;
  onLoadDemo: () => void;
}

const CX = 150;
const CY = 150;
const MAX_R = 104;

function polar(angleRad: number, radiusNorm: number): [number, number] {
  const r = radiusNorm * MAX_R;
  return [CX + r * Math.cos(angleRad), CY + r * Math.sin(angleRad)];
}

function polyPoints(pts: [number, number][]): string {
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

export function LayerDriftRadar({ history, baseline, onLoadDemo }: LayerDriftRadarProps) {
  const analysis = useMemo(
    () => (baseline.calibrated && history.length > 0 ? analyzeDriftRadar(history, baseline) : null),
    [history, baseline],
  );

  const status: LayerStatus = !baseline.calibrated
    ? 'Needs 7 check-ins'
    : analysis?.changePoint.detected
      ? 'Active'
      : 'Ready';

  return (
    <LayerCard
      number={2}
      name="Drift Radar"
      subtitle="Six vocal signals mapped against your personal baseline band, with a change-point detector and contribution breakdown."
      status={status}
      depth={1}
    >
      {!analysis ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#581B32]/20 bg-white/40 p-6 text-center">
          <p className="serif text-xl text-[#391220]">
            Drift Radar unlocks after {CALIBRATION_TARGET} check-ins ({history.length} /{' '}
            {CALIBRATION_TARGET}).
          </p>
          <p className="mt-1.5 max-w-md text-xs text-[#80505D]">
            Complete {CALIBRATION_TARGET - history.length} more check-in
            {CALIBRATION_TARGET - history.length === 1 ? '' : 's'} or load demo data to inspect the
            6-feature radar and drift attribution.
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
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="flex flex-col items-center lg:col-span-5">
            <svg
              viewBox="0 0 300 300"
              className="h-auto w-full max-w-[300px]"
              role="img"
              aria-label="6-feature vocal drift radar compared with your personal baseline band"
            >
              {[0.25, 0.41, 0.55, 0.69, 0.9].map((ring) => (
                <circle
                  key={ring}
                  cx={CX}
                  cy={CY}
                  r={ring * MAX_R}
                  fill="none"
                  stroke="rgba(88,27,50,0.12)"
                  strokeDasharray={ring === 0.55 ? '3 3' : undefined}
                />
              ))}

              {analysis.axes.map((ax, i) => {
                const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 6;
                const [ex, ey] = polar(angle, 0.96);
                const [lx, ly] = polar(angle, 1.15);
                return (
                  <g key={ax.key}>
                    <line
                      x1={CX}
                      y1={CY}
                      x2={ex}
                      y2={ey}
                      stroke="rgba(88,27,50,0.14)"
                    />
                    <text
                      x={lx}
                      y={ly + 3}
                      textAnchor="middle"
                      className="fill-[#391220] text-[10.5px] font-medium"
                    >
                      {ax.label}
                    </text>
                  </g>
                );
              })}

              {/* Baseline outer & inner band polygon */}
              <polygon
                points={polyPoints(
                  analysis.axes.map((ax, i) =>
                    polar(-Math.PI / 2 + (i * 2 * Math.PI) / 6, ax.bandOuter),
                  ),
                )}
                fill="#E9C4C0"
                fillOpacity={0.48}
                stroke="#AC8A8C"
                strokeWidth={1}
              />
              <polygon
                points={polyPoints(
                  analysis.axes.map((ax, i) =>
                    polar(-Math.PI / 2 + (i * 2 * Math.PI) / 6, ax.bandInner),
                  ),
                )}
                fill="#FFF8E7"
                fillOpacity={0.78}
                stroke="#AC8A8C"
                strokeDasharray="2 3"
                strokeWidth={1}
              />

              {/* Current check-in polygon */}
              <polygon
                points={polyPoints(
                  analysis.axes.map((ax, i) =>
                    polar(-Math.PI / 2 + (i * 2 * Math.PI) / 6, ax.currentRadius),
                  ),
                )}
                fill="#581B32"
                fillOpacity={0.18}
                stroke="#581B32"
                strokeWidth={2.2}
              />

              {analysis.axes.map((ax, i) => {
                const [px, py] = polar(
                  -Math.PI / 2 + (i * 2 * Math.PI) / 6,
                  ax.currentRadius,
                );
                return (
                  <circle
                    key={ax.key}
                    cx={px}
                    cy={py}
                    r={3.5}
                    fill="#581B32"
                    stroke="#FFF8E7"
                    strokeWidth={1.3}
                  />
                );
              })}
            </svg>

            <div className="mt-1 flex flex-wrap justify-center gap-4 text-[11px] text-[#80505D]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-4 rounded-full bg-[#E9C4C0]" />
                Your usual band
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#581B32]" />
                Latest note
              </span>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-7">
            <div
              className={`rounded-2xl border px-4 py-3 text-sm ${
                analysis.changePoint.detected
                  ? 'border-[#581B32]/35 bg-[#F8E9E1]/85 text-[#391220]'
                  : 'border-[#581B32]/12 bg-white/55 text-[#391220]'
              }`}
            >
              <div className="lbl">Change-point detector</div>
              <p className="mt-1 text-sm">{analysis.changePoint.note}</p>
            </div>

            <div className="rounded-2xl border border-[#581B32]/12 bg-white/50 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="lbl">Why this flag (drift share)</span>
                <span className="text-xs text-[#80505D]">Relative feature contribution</span>
              </div>
              <div className="space-y-2.5">
                {analysis.contributions.map((item) => (
                  <div key={item.key}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#391220]">
                        {item.label}{' '}
                        <span className="font-normal text-[#80505D]">({item.directionText})</span>
                      </span>
                      <span className="tabular-nums font-semibold text-[#581B32]">
                        {item.sharePct}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#581B32]/10">
                      <div
                        className="h-full rounded-full bg-[#581B32]"
                        style={{ width: `${item.sharePct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </LayerCard>
  );
}
