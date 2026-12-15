import {
  CALIBRATION_TARGET,
  MAD_FLOORS,
  mad,
  median,
  robustZScore,
  stabilityMetric,
} from './baseline';
import type { BaselineSummary, CheckInEntry, VoiceSegment } from './types';

export interface RadarAxis {
  key: string;
  label: string;
  currentRadius: number; // 0..1 where 0.55 = personal median
  bandInner: number;
  bandOuter: number;
  currentText: string;
  usualText: string;
  zScore: number;
}

export interface DriftContribution {
  key: string;
  label: string;
  sharePct: number;
  zScore: number;
  directionText: string;
}

export interface ChangePointResult {
  detected: boolean;
  changeDateLabel: string | null;
  shiftScore: number;
  note: string;
}

export interface DriftRadarAnalysis {
  axes: RadarAxis[];
  contributions: DriftContribution[];
  changePoint: ChangePointResult;
  totalStrain: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function analyzeDriftRadar(
  history: CheckInEntry[],
  baseline: BaselineSummary,
): DriftRadarAnalysis {
  const latest = history[history.length - 1];
  const activeVals = history.map((h) => 100 - h.features.percentSilent);
  const activeMed = median(activeVals);
  const activeMad = Math.max(mad(activeVals, activeMed), 4);

  const zPause = robustZScore(
    latest.features.meanPauseSec,
    baseline.stats.meanPauseSec.median,
    baseline.stats.meanPauseSec.mad,
    MAD_FLOORS.meanPauseSec,
  );
  const zPace = robustZScore(
    latest.features.speechRateWpm,
    baseline.stats.speechRateWpm.median,
    baseline.stats.speechRateWpm.mad,
    MAD_FLOORS.speechRateWpm,
  );
  const zPitch = robustZScore(
    latest.features.pitchRangeHz,
    baseline.stats.pitchRangeHz.median,
    baseline.stats.pitchRangeHz.mad,
    MAD_FLOORS.pitchRangeHz,
  );
  const zDelay = robustZScore(
    latest.features.responseDelaySec,
    baseline.stats.responseDelaySec.median,
    baseline.stats.responseDelaySec.mad,
    MAD_FLOORS.responseDelaySec,
  );
  const curStab = stabilityMetric(latest);
  const zStab = robustZScore(
    curStab,
    baseline.stats.stabilityPct.median,
    baseline.stats.stabilityPct.mad,
    MAD_FLOORS.stabilityPct,
  );
  const curActive = 100 - latest.features.percentSilent;
  const zActive = robustZScore(curActive, activeMed, activeMad, 4);

  const toRadius = (z: number) => clamp(0.55 + z * 0.14, 0.16, 0.96);

  const axes: RadarAxis[] = [
    {
      key: 'meanPauseSec',
      label: 'Pauses',
      currentRadius: toRadius(zPause),
      bandInner: 0.41,
      bandOuter: 0.69,
      currentText: `${latest.features.meanPauseSec.toFixed(2)}s`,
      usualText: `${baseline.stats.meanPauseSec.median.toFixed(2)}s`,
      zScore: Number(zPause.toFixed(2)),
    },
    {
      key: 'speechRateWpm',
      label: 'Pace',
      currentRadius: toRadius(zPace),
      bandInner: 0.41,
      bandOuter: 0.69,
      currentText: `${latest.features.speechRateWpm} wpm`,
      usualText: `${Math.round(baseline.stats.speechRateWpm.median)} wpm`,
      zScore: Number(zPace.toFixed(2)),
    },
    {
      key: 'pitchRangeHz',
      label: 'Pitch span',
      currentRadius: toRadius(zPitch),
      bandInner: 0.41,
      bandOuter: 0.69,
      currentText: `${latest.features.pitchRangeHz.toFixed(0)} Hz`,
      usualText: `${baseline.stats.pitchRangeHz.median.toFixed(0)} Hz`,
      zScore: Number(zPitch.toFixed(2)),
    },
    {
      key: 'responseDelaySec',
      label: 'Start delay',
      currentRadius: toRadius(zDelay),
      bandInner: 0.41,
      bandOuter: 0.69,
      currentText: `${latest.features.responseDelaySec.toFixed(2)}s`,
      usualText: `${baseline.stats.responseDelaySec.median.toFixed(2)}s`,
      zScore: Number(zDelay.toFixed(2)),
    },
    {
      key: 'stabilityPct',
      label: 'Steadiness',
      currentRadius: toRadius(zStab),
      bandInner: 0.41,
      bandOuter: 0.69,
      currentText: `${curStab.toFixed(1)}%`,
      usualText: `${baseline.stats.stabilityPct.median.toFixed(1)}%`,
      zScore: Number(zStab.toFixed(2)),
    },
    {
      key: 'activeSpeech',
      label: 'Voice active',
      currentRadius: toRadius(zActive),
      bandInner: 0.41,
      bandOuter: 0.69,
      currentText: `${curActive.toFixed(0)}%`,
      usualText: `${activeMed.toFixed(0)}%`,
      zScore: Number(zActive.toFixed(2)),
    },
  ];

  // SHAP-style contribution share of total drift
  const weights = [0.26, 0.22, 0.2, 0.14, 0.1, 0.08];
  const rawImpacts = axes.map((ax, i) => ({
    ax,
    impact: Math.max(0.02, Math.abs(ax.zScore) * weights[i]),
  }));
  const impactSum = rawImpacts.reduce((s, r) => s + r.impact, 0);

  const contributions: DriftContribution[] = rawImpacts
    .map((r, idx) => {
      const sharePct = Math.round((r.impact / impactSum) * 100);
      const z = r.ax.zScore;
      let directionText = 'near usual';
      if (Math.abs(z) >= 0.75) {
        if (idx === 0 || idx === 3) directionText = z > 0 ? 'longer' : 'shorter';
        else if (idx === 1) directionText = z > 0 ? 'faster' : 'slower';
        else if (idx === 2) directionText = z > 0 ? 'wider' : 'narrower';
        else if (idx === 4) directionText = z > 0 ? 'rougher' : 'smoother';
        else directionText = z > 0 ? 'more active' : 'quieter';
      }
      return {
        key: r.ax.key,
        label: r.ax.label,
        sharePct,
        zScore: z,
        directionText,
      };
    })
    .sort((a, b) => b.sharePct - a.sharePct);

  // Normalize rounding so shares sum cleanly to 100%
  const roundedTotal = contributions.reduce((s, c) => s + c.sharePct, 0);
  if (contributions.length > 0 && roundedTotal !== 100) {
    contributions[0].sharePct += 100 - roundedTotal;
  }

  // Change-point detector over history (sliding mean shift across calibrated series)
  const dailyStrains = history.map((entry) => {
    const p = Math.max(0, robustZScore(entry.features.meanPauseSec, baseline.stats.meanPauseSec.median, baseline.stats.meanPauseSec.mad, MAD_FLOORS.meanPauseSec));
    const r = Math.max(0, -robustZScore(entry.features.speechRateWpm, baseline.stats.speechRateWpm.median, baseline.stats.speechRateWpm.mad, MAD_FLOORS.speechRateWpm));
    const f = Math.max(0, -robustZScore(entry.features.pitchRangeHz, baseline.stats.pitchRangeHz.median, baseline.stats.pitchRangeHz.mad, MAD_FLOORS.pitchRangeHz));
    return 0.4 * p + 0.35 * r + 0.25 * f;
  });

  let bestShift = 0;
  let bestIdx = -1;
  if (history.length >= CALIBRATION_TARGET) {
    for (let split = 4; split < dailyStrains.length; split++) {
      const before = dailyStrains.slice(0, split);
      const after = dailyStrains.slice(split);
      const meanBefore = before.reduce((a, b) => a + b, 0) / before.length;
      const meanAfter = after.reduce((a, b) => a + b, 0) / after.length;
      const diff = meanAfter - meanBefore;
      if (diff > bestShift) {
        bestShift = diff;
        bestIdx = split;
      }
    }
  }

  const detected = bestShift >= 0.7 && bestIdx >= 0;
  const changeDateLabel = detected ? history[bestIdx].dateLabel : null;
  const changePoint: ChangePointResult = {
    detected,
    changeDateLabel,
    shiftScore: Number(bestShift.toFixed(2)),
    note: detected
      ? `Change-point detector flagged a sustained upward shift starting around ${changeDateLabel}.`
      : 'No sustained change-point detected across your recent check-ins.',
  };

  return {
    axes,
    contributions,
    changePoint,
    totalStrain: Number((dailyStrains[dailyStrains.length - 1] ?? 0).toFixed(2)),
  };
}

export function resolveTimelineSegments(entry: CheckInEntry): VoiceSegment[] {
  if (entry.features.segments && entry.features.segments.length > 0) {
    return entry.features.segments;
  }
  const f = entry.features;
  const dur = Math.max(5, f.durationSec || 30);
  const segs: VoiceSegment[] = [];
  let cursor = Number(Math.min(dur * 0.25, Math.max(0.2, f.responseDelaySec)).toFixed(2));
  segs.push({ kind: 'silence', startSec: 0, endSec: cursor });

  const count = Math.max(1, f.pauseCount);
  const totalSilence = f.meanPauseSec * count;
  const speechBudget = Math.max(4, dur - cursor - totalSilence - 0.3);
  const speechPiece = speechBudget / (count + 1);

  for (let i = 0; i < count; i++) {
    const sEnd = Number(Math.min(dur - 0.2, cursor + speechPiece).toFixed(2));
    if (sEnd > cursor) segs.push({ kind: 'speech', startSec: cursor, endSec: sEnd });
    cursor = sEnd;

    const pDur = i === Math.floor(count / 2) ? Math.max(f.maxPauseSec, f.meanPauseSec) : f.meanPauseSec;
    const pEnd = Number(Math.min(dur - 0.1, cursor + pDur).toFixed(2));
    if (pEnd > cursor) segs.push({ kind: 'silence', startSec: cursor, endSec: pEnd });
    cursor = pEnd;
  }

  if (cursor < dur) {
    segs.push({ kind: 'speech', startSec: cursor, endSec: dur });
  }
  return segs;
}
