import {
  CALIBRATION_TARGET,
  MAD_FLOORS,
  computeBaseline,
  robustZScore,
  stabilityMetric,
} from './baseline';
import type { CheckInEntry, FeatureDrift, TriageResult, TriageTier } from './types';

function computeEntryStrain(entry: CheckInEntry, baseline: ReturnType<typeof computeBaseline>) {
  const zPause = robustZScore(
    entry.features.meanPauseSec,
    baseline.stats.meanPauseSec.median,
    baseline.stats.meanPauseSec.mad,
    MAD_FLOORS.meanPauseSec,
  );
  const zPace = robustZScore(
    entry.features.speechRateWpm,
    baseline.stats.speechRateWpm.median,
    baseline.stats.speechRateWpm.mad,
    MAD_FLOORS.speechRateWpm,
  );
  const zPitchRange = robustZScore(
    entry.features.pitchRangeHz,
    baseline.stats.pitchRangeHz.median,
    baseline.stats.pitchRangeHz.mad,
    MAD_FLOORS.pitchRangeHz,
  );
  const zDelay = robustZScore(
    entry.features.responseDelaySec,
    baseline.stats.responseDelaySec.median,
    baseline.stats.responseDelaySec.mad,
    MAD_FLOORS.responseDelaySec,
  );
  const zStability = robustZScore(
    stabilityMetric(entry),
    baseline.stats.stabilityPct.median,
    baseline.stats.stabilityPct.mad,
    MAD_FLOORS.stabilityPct,
  );

  // Directional concern: longer pauses (+), slower pace (-), narrower pitch (-), longer delay (+), rougher stability (+)
  const pauseStrain = Math.max(0, zPause);
  const paceStrain = Math.max(0, -zPace);
  const pitchStrain = Math.max(0, -zPitchRange);
  const delayStrain = Math.max(0, zDelay);
  const stabStrain = Math.max(0, zStability);

  const rawStrain =
    0.28 * pauseStrain +
    0.24 * paceStrain +
    0.22 * pitchStrain +
    0.14 * delayStrain +
    0.12 * stabStrain;

  return {
    rawStrain,
    zScores: { zPause, zPace, zPitchRange, zDelay, zStability },
  };
}

function buildDriftItems(
  latest: CheckInEntry,
  baseline: ReturnType<typeof computeBaseline>,
  z: ReturnType<typeof computeEntryStrain>['zScores'],
): FeatureDrift[] {
  const items: FeatureDrift[] = [
    {
      key: 'meanPauseSec',
      label: 'Pause length',
      plainChange:
        z.zPause > 0.85
          ? 'Pauses longer'
          : z.zPause < -0.85
            ? 'Pauses shorter'
            : 'Pauses near usual',
      zScore: Number(z.zPause.toFixed(2)),
      direction: z.zPause > 0.85 ? 'higher' : z.zPause < -0.85 ? 'lower' : 'steady',
      currentValue: latest.features.meanPauseSec,
      baselineMedian: Number(baseline.stats.meanPauseSec.median.toFixed(2)),
      unit: 's',
    },
    {
      key: 'speechRateWpm',
      label: 'Speaking pace',
      plainChange:
        z.zPace < -0.85
          ? 'Speech rate slower'
          : z.zPace > 0.85
            ? 'Speech rate faster'
            : 'Speaking pace near usual',
      zScore: Number(z.zPace.toFixed(2)),
      direction: z.zPace > 0.85 ? 'higher' : z.zPace < -0.85 ? 'lower' : 'steady',
      currentValue: latest.features.speechRateWpm,
      baselineMedian: Math.round(baseline.stats.speechRateWpm.median),
      unit: 'wpm',
    },
    {
      key: 'pitchRangeHz',
      label: 'Pitch range',
      plainChange:
        z.zPitchRange < -0.85
          ? 'Pitch range narrower'
          : z.zPitchRange > 0.85
            ? 'Pitch range wider'
            : 'Pitch expression near usual',
      zScore: Number(z.zPitchRange.toFixed(2)),
      direction: z.zPitchRange > 0.85 ? 'higher' : z.zPitchRange < -0.85 ? 'lower' : 'steady',
      currentValue: latest.features.pitchRangeHz,
      baselineMedian: Number(baseline.stats.pitchRangeHz.median.toFixed(1)),
      unit: 'Hz',
    },
    {
      key: 'responseDelaySec',
      label: 'Response start',
      plainChange:
        z.zDelay > 0.9
          ? 'Took longer to begin speaking'
          : 'Started speaking at usual pace',
      zScore: Number(z.zDelay.toFixed(2)),
      direction: z.zDelay > 0.9 ? 'higher' : 'steady',
      currentValue: latest.features.responseDelaySec,
      baselineMedian: Number(baseline.stats.responseDelaySec.median.toFixed(2)),
      unit: 's',
    },
    {
      key: 'stabilityPct',
      label: 'Voice steadiness',
      plainChange:
        z.zStability > 0.9
          ? 'Voice steadiness slightly rougher'
          : 'Voice steadiness near usual',
      zScore: Number(z.zStability.toFixed(2)),
      direction: z.zStability > 0.9 ? 'higher' : 'steady',
      currentValue: Number(stabilityMetric(latest).toFixed(2)),
      baselineMedian: Number(baseline.stats.stabilityPct.median.toFixed(2)),
      unit: '%',
    },
  ];

  return items.sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore));
}

export function evaluateTriage(history: CheckInEntry[]): TriageResult {
  if (history.length < CALIBRATION_TARGET) {
    return {
      tier: 'Calibrating',
      confidence: 'Low',
      confidenceScore: 0,
      moved: [],
      context: [],
      summaryHeadline: `Learning your personal range (${history.length} / ${CALIBRATION_TARGET} check-ins)`,
    };
  }

  const baseline = computeBaseline(history);
  const latest = history[history.length - 1];
  const latestEval = computeEntryStrain(latest, baseline);
  const moved = buildDriftItems(latest, baseline, latestEval.zScores);

  // Confound Shield
  const context: string[] = [];
  let confoundWeight = 1;
  let confidencePenalty = 0;

  if (
    latest.context.noisyRoom ||
    latest.features.noiseFloorDb > -30 ||
    latest.features.snrDb < 14
  ) {
    context.push('Higher background noise during this check-in');
    confoundWeight *= 0.65;
    confidencePenalty += 0.22;
  }

  if (latest.context.coldOrThroat) {
    context.push('Self-reported cold or sore throat');
    confoundWeight *= 0.65;
    confidencePenalty += 0.2;
  }

  if (latest.context.poorSleep) {
    context.push('Self-reported poor sleep last night');
    confoundWeight *= 0.8;
    confidencePenalty += 0.12;
  }

  const qualityJump =
    latest.features.qualityScore < 0.64 ||
    (latestEval.zScores.zStability > 2.2 &&
      (latest.context.coldOrThroat || latest.features.noiseFloorDb > -32));
  if (qualityJump) {
    context.push('Recording clarity or vocal fold strain shifted sharply');
    confoundWeight *= 0.72;
    confidencePenalty += 0.2;
  }

  const rawConfidence =
    0.55 * latest.features.qualityScore +
    0.45 * Math.min(1, latest.features.speechDurationSec / 18) -
    confidencePenalty;
  const confidenceScore = Number(Math.max(0.1, Math.min(0.98, rawConfidence)).toFixed(2));

  // Confidence Gate: thin evidence returns Uncertain instead of forcing a tier
  if (
    latest.features.qualityScore < 0.55 ||
    latest.features.speechDurationSec < 10 ||
    confidenceScore < 0.42
  ) {
    return {
      tier: 'Uncertain',
      confidence: 'Low',
      confidenceScore,
      moved,
      context:
        context.length > 0
          ? context
          : ['Short speech window or variable recording clarity'],
      summaryHeadline: "Not enough signal, let's re-check",
    };
  }

  const confidence: TriageResult['confidence'] =
    confidenceScore >= 0.75 ? 'High' : confidenceScore >= 0.55 ? 'Moderate' : 'Low';

  // Persistence over the last 3-5 check-ins
  const recentWindow = history.slice(-5);
  const recentStrains = recentWindow.map((entry) => {
    const s = computeEntryStrain(entry, baseline).rawStrain;
    const entryConfound =
      (entry.context.noisyRoom ? 0.75 : 1) * (entry.context.coldOrThroat ? 0.75 : 1);
    return s * entryConfound;
  });

  const driftedRecentCount = recentStrains.filter((s) => s >= 1.1).length;
  const effectiveTodayStrain = latestEval.rawStrain * confoundWeight;
  const recentMeanStrain =
    recentStrains.reduce((a, b) => a + b, 0) / recentStrains.length;

  let tier: TriageTier = 'Steady';

  if (driftedRecentCount <= 1) {
    // One odd day is at most Watch
    tier = effectiveTodayStrain >= 1.15 ? 'Watch' : 'Steady';
  } else if (driftedRecentCount === 2) {
    tier = effectiveTodayStrain >= 1.75 || recentMeanStrain >= 1.55 ? 'Talk' : 'Watch';
  } else {
    // 3+ drifted days in last 5
    if (effectiveTodayStrain >= 2.25 && recentMeanStrain >= 1.85) {
      tier = 'Urgent';
    } else if (effectiveTodayStrain >= 1.2 || recentMeanStrain >= 1.25) {
      tier = 'Talk';
    } else {
      tier = 'Watch';
    }
  }

  const headlines: Record<Exclude<TriageTier, 'Calibrating' | 'Uncertain'>, string> = {
    Steady: 'Your voice sits within your usual personal range today.',
    Watch: 'A gentle shift showed up today compared with your usual range.',
    Talk: 'A pattern of changes across recent check-ins may be worth talking over.',
    Urgent: 'Several vocal shifts have persisted across recent days — reaching out can help.',
  };

  return {
    tier,
    confidence,
    confidenceScore,
    moved,
    context,
    summaryHeadline: headlines[tier],
  };
}
