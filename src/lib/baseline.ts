import type { BaselineSummary, CheckInEntry, FeatureStat } from './types';

export const CALIBRATION_TARGET = 7;

export const MAD_FLOORS = {
  meanPauseSec: 0.045,
  speechRateWpm: 5,
  pitchRangeHz: 6,
  responseDelaySec: 0.15,
  stabilityPct: 0.6,
} as const;

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function percentileValue(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function mad(values: number[], med?: number): number {
  if (values.length === 0) return 0;
  const m = med ?? median(values);
  const deviations = values.map((v) => Math.abs(v - m));
  return median(deviations);
}

export function robustZScore(x: number, med: number, madVal: number, floor: number): number {
  const denom = Math.max(madVal, floor);
  return (0.6745 * (x - med)) / denom;
}

export function stabilityMetric(entry: CheckInEntry): number {
  // Combine jitter and shimmer approximations into a single stability index
  return entry.features.jitterPct + entry.features.shimmerPct * 0.25;
}

function buildFeatureStat(values: number[], floor: number): FeatureStat {
  if (values.length === 0) {
    return { median: 0, mad: floor, p10: 0, p90: 0, min: 0, max: 0 };
  }
  const med = median(values);
  const rawMad = mad(values, med);
  return {
    median: med,
    mad: Math.max(rawMad, floor),
    p10: percentileValue(values, 0.1),
    p90: percentileValue(values, 0.9),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

export function computeBaseline(history: CheckInEntry[]): BaselineSummary {
  const count = history.length;
  // Use prior check-ins when >= 8 so today's check-in is compared against the user's prior baseline,
  // or all 7 when exactly at 7 calibration check-ins.
  const refSlice = count > CALIBRATION_TARGET ? history.slice(0, -1) : history;

  return {
    calibrated: count >= CALIBRATION_TARGET,
    count,
    target: CALIBRATION_TARGET,
    stats: {
      meanPauseSec: buildFeatureStat(
        refSlice.map((e) => e.features.meanPauseSec),
        MAD_FLOORS.meanPauseSec,
      ),
      speechRateWpm: buildFeatureStat(
        refSlice.map((e) => e.features.speechRateWpm),
        MAD_FLOORS.speechRateWpm,
      ),
      pitchRangeHz: buildFeatureStat(
        refSlice.map((e) => e.features.pitchRangeHz),
        MAD_FLOORS.pitchRangeHz,
      ),
      responseDelaySec: buildFeatureStat(
        refSlice.map((e) => e.features.responseDelaySec),
        MAD_FLOORS.responseDelaySec,
      ),
      stabilityPct: buildFeatureStat(
        refSlice.map((e) => stabilityMetric(e)),
        MAD_FLOORS.stabilityPct,
      ),
    },
  };
}

function buildDemoSegments(
  durationSec: number,
  delaySec: number,
  pauseCount: number,
  meanPauseSec: number,
  maxPauseSec: number,
) {
  const segs: Array<{ kind: 'speech' | 'silence'; startSec: number; endSec: number }> = [];
  let cursor = Number(Math.max(0.2, delaySec).toFixed(2));
  segs.push({ kind: 'silence', startSec: 0, endSec: cursor });

  const count = Math.max(2, pauseCount);
  const totalPause = meanPauseSec * count;
  const speechBudget = Math.max(6, durationSec - cursor - totalPause - 0.4);
  const speechChunk = speechBudget / (count + 1);

  for (let i = 0; i < count; i++) {
    const sEnd = Number(Math.min(durationSec - 0.3, cursor + speechChunk).toFixed(2));
    if (sEnd > cursor) segs.push({ kind: 'speech', startSec: cursor, endSec: sEnd });
    cursor = sEnd;

    const pLen = i === Math.floor(count / 2) ? maxPauseSec : meanPauseSec;
    const pEnd = Number(Math.min(durationSec - 0.15, cursor + pLen).toFixed(2));
    if (pEnd > cursor) segs.push({ kind: 'silence', startSec: cursor, endSec: pEnd });
    cursor = pEnd;
  }

  if (cursor < durationSec) {
    segs.push({ kind: 'speech', startSec: cursor, endSec: durationSec });
  }
  return segs;
}

export function generateDemoHistory(): CheckInEntry[] {
  const baseDate = new Date('2026-12-02T09:00:00Z');
  const pauses = [0.58, 0.62, 0.55, 0.64, 0.6, 0.57, 0.66, 0.61, 0.59, 0.63, 0.56, 0.65, 0.6, 0.93];
  const paces = [142, 138, 145, 140, 137, 143, 141, 139, 144, 140, 138, 142, 141, 121];
  const ranges = [42, 45, 40, 44, 41, 46, 43, 39, 44, 42, 41, 45, 43, 27];
  const delays = [0.65, 0.7, 0.6, 0.72, 0.68, 0.64, 0.75, 0.69, 0.62, 0.71, 0.66, 0.68, 0.65, 1.38];

  return pauses.map((pause, idx) => {
    const dt = new Date(baseDate.getTime() + idx * 86400000);
    const label = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const isDrifted = idx === 13;
    const wpm = paces[idx];
    const pauseCount = isDrifted ? 11 : 7;
    const maxPauseSec = Number((pause * 1.65).toFixed(2));
    return {
      id: `demo-${idx + 1}`,
      timestamp: dt.toISOString(),
      dateLabel: label,
      isDemo: true,
      context: {
        poorSleep: isDrifted,
        coldOrThroat: false,
        noisyRoom: false,
      },
      features: {
        durationSec: 30,
        speechDurationSec: isDrifted ? 19.2 : 22.8,
        pauseCount,
        meanPauseSec: pause,
        maxPauseSec,
        percentSilent: isDrifted ? 36 : 24,
        responseDelaySec: delays[idx],
        medianPitchHz: isDrifted ? 176 : 184,
        pitchRangeHz: ranges[idx],
        speechRateSps: Number((wpm / 40).toFixed(2)),
        speechRateWpm: wpm,
        jitterPct: isDrifted ? 2.1 : 1.15,
        shimmerPct: isDrifted ? 5.2 : 3.1,
        noiseFloorDb: -46,
        snrDb: 28,
        qualityScore: isDrifted ? 0.86 : 0.92,
        segments: buildDemoSegments(30, delays[idx], pauseCount, pause, maxPauseSec),
      },
    };
  });
}
