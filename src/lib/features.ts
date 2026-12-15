import type { ExtractionOutcome, VoiceFeatures } from './types';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function medianSmall(vals: number[]): number {
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function estimateFramePitch(
  samples: Float32Array,
  start: number,
  winLen: number,
  sampleRate: number,
  minRms: number,
): number | null {
  if (start + winLen > samples.length) return null;
  const minLag = Math.max(2, Math.floor(sampleRate / 400));
  const maxLag = Math.min(winLen - 2, Math.ceil(sampleRate / 75));
  if (maxLag <= minLag) return null;

  let energy = 0;
  for (let i = 0; i < winLen; i++) {
    const v = samples[start + i];
    energy += v * v;
  }
  const frameRms = Math.sqrt(energy / winLen);
  if (frameRms < minRms || energy < 1e-6) return null;

  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let num = 0;
    let denA = 0;
    let denB = 0;
    const limit = winLen - lag;
    for (let i = 0; i < limit; i++) {
      const a = samples[start + i];
      const b = samples[start + i + lag];
      num += a * b;
      denA += a * a;
      denB += b * b;
    }
    const denom = Math.sqrt(denA * denB);
    if (denom <= 1e-8) continue;
    const corr = num / denom;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  // Clarity threshold: require strong periodic correlation so unvoiced/noisy frames are skipped
  if (bestLag < 0 || bestCorr < 0.62) return null;
  return sampleRate / bestLag;
}

export function extractVoiceFeatures(
  samples: Float32Array,
  sampleRate: number,
): ExtractionOutcome {
  const durationSec = sampleRate > 0 ? samples.length / sampleRate : 0;
  const emptyFeatures: VoiceFeatures = {
    durationSec,
    speechDurationSec: 0,
    pauseCount: 0,
    meanPauseSec: 0,
    maxPauseSec: 0,
    percentSilent: 100,
    responseDelaySec: durationSec,
    medianPitchHz: 0,
    pitchRangeHz: 0,
    speechRateSps: 0,
    speechRateWpm: 0,
    jitterPct: 0,
    shimmerPct: 0,
    noiseFloorDb: -60,
    snrDb: 0,
    qualityScore: 0,
  };

  if (samples.length < sampleRate * 2 || sampleRate < 8000) {
    return {
      valid: false,
      rejectionReason: 'Recording was too short to analyse. Please speak for at least 10 seconds.',
      features: emptyFeatures,
    };
  }

  const hopSec = 0.01;
  const frameSec = 0.02;
  const hopLen = Math.max(1, Math.round(sampleRate * hopSec));
  const frameLen = Math.max(2, Math.round(sampleRate * frameSec));
  const pitchWinLen = Math.max(frameLen, Math.round(sampleRate * 0.04));

  const rmsFrames: number[] = [];
  const peakFrames: number[] = [];

  for (let start = 0; start + frameLen <= samples.length; start += hopLen) {
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < frameLen; i++) {
      const v = samples[start + i];
      sumSq += v * v;
      const absV = v < 0 ? -v : v;
      if (absV > peak) peak = absV;
    }
    rmsFrames.push(Math.sqrt(sumSq / frameLen));
    peakFrames.push(peak);
  }

  if (rmsFrames.length === 0) {
    return {
      valid: false,
      rejectionReason: 'Could not read audio frames. Please try again.',
      features: emptyFeatures,
    };
  }

  const sortedRms = [...rmsFrames].sort((a, b) => a - b);
  const noiseRms = Math.max(percentile(sortedRms, 0.12), 1e-5);
  const speechPeakRms = Math.max(percentile(sortedRms, 0.92), noiseRms);
  const noiseFloorDb = 20 * Math.log10(noiseRms);
  const snrDb = 20 * Math.log10(speechPeakRms / noiseRms);

  // Adaptive threshold between noise floor and speech envelope
  const threshold = Math.max(noiseRms * 2.4, Math.min(speechPeakRms * 0.24, 0.03), 0.008);

  // Voice activity detection with 100ms hangover (10 frames)
  const hangoverFrames = 10;
  const rawVoiced = rmsFrames.map((r) => r >= threshold);
  const vad: boolean[] = new Array(rawVoiced.length).fill(false);
  let hangoverLeft = 0;
  for (let i = 0; i < rawVoiced.length; i++) {
    if (rawVoiced[i]) {
      vad[i] = true;
      hangoverLeft = hangoverFrames;
    } else if (hangoverLeft > 0) {
      vad[i] = true;
      hangoverLeft--;
    }
  }

  let voicedCount = 0;
  let firstVoicedIdx = -1;
  let lastVoicedIdx = -1;
  for (let i = 0; i < vad.length; i++) {
    if (vad[i]) {
      voicedCount++;
      if (firstVoicedIdx === -1) firstVoicedIdx = i;
      lastVoicedIdx = i;
    }
  }

  const speechDurationSec = voicedCount * hopSec;
  const percentSilent = ((vad.length - voicedCount) / vad.length) * 100;
  const responseDelaySec = firstVoicedIdx === -1 ? durationSec : firstVoicedIdx * hopSec;

  // Build speech & silence timeline blocks directly from VAD frames (merging tiny <120ms blips)
  const segments: Array<{ kind: 'speech' | 'silence'; startSec: number; endSec: number }> = [];
  if (vad.length > 0) {
    let runKind: 'speech' | 'silence' = vad[0] ? 'speech' : 'silence';
    let runStart = 0;
    for (let i = 1; i <= vad.length; i++) {
      const kind: 'speech' | 'silence' = i < vad.length ? (vad[i] ? 'speech' : 'silence') : runKind;
      if (i === vad.length || kind !== runKind) {
        const startSec = Number((runStart * hopSec).toFixed(2));
        const endSec = Number((i * hopSec).toFixed(2));
        if (endSec - startSec >= 0.08 || segments.length === 0) {
          const prev = segments[segments.length - 1];
          if (prev && prev.kind === runKind) {
            prev.endSec = endSec;
          } else {
            segments.push({ kind: runKind, startSec, endSec });
          }
        }
        runKind = kind;
        runStart = i;
      }
    }
  }

  // Pauses: contiguous silence > 250ms strictly between first and last voiced frame
  const pauses: number[] = [];
  if (firstVoicedIdx !== -1 && lastVoicedIdx > firstVoicedIdx) {
    let silentRun = 0;
    for (let i = firstVoicedIdx; i <= lastVoicedIdx; i++) {
      if (!vad[i]) {
        silentRun++;
      } else {
        if (silentRun * hopSec >= 0.25) {
          pauses.push(silentRun * hopSec);
        }
        silentRun = 0;
      }
    }
  }

  const pauseCount = pauses.length;
  const meanPauseSec =
    pauseCount > 0 ? pauses.reduce((acc, v) => acc + v, 0) / pauseCount : 0;
  const maxPauseSec = pauseCount > 0 ? Math.max(...pauses) : 0;

  // Pitch across strictly voiced frames (energy above voiced threshold & correlation >= 0.62)
  const rawPitches: number[] = [];
  const voicedPeaks: number[] = [];
  const pitchRmsFloor = threshold * 1.15;
  for (let i = 0; i < vad.length; i += 2) {
    if (!vad[i]) continue;
    voicedPeaks.push(peakFrames[i]);
    if (rmsFrames[i] < pitchRmsFloor) continue;
    const hz = estimateFramePitch(samples, i * hopLen, pitchWinLen, sampleRate, pitchRmsFloor);
    if (hz !== null) rawPitches.push(hz);
  }

  // 5-frame median filter to suppress isolated glottal / sub-harmonic spikes
  const medFilteredPitches = rawPitches.map((_, idx) => {
    const startIdx = Math.max(0, idx - 2);
    const endIdx = Math.min(rawPitches.length, idx + 3);
    return medianSmall(rawPitches.slice(startIdx, endIdx));
  });

  // Reject octave jumps (> 1.8x or < 0.55x of running median)
  const cleanPitches: number[] = [];
  if (medFilteredPitches.length > 0) {
    const seedMedian = medianSmall(medFilteredPitches);
    for (const f0 of medFilteredPitches) {
      const runningMed =
        cleanPitches.length >= 3
          ? medianSmall(cleanPitches.slice(Math.max(0, cleanPitches.length - 15)))
          : seedMedian;
      if (f0 <= runningMed * 1.8 && f0 >= runningMed * 0.55) {
        cleanPitches.push(f0);
      }
    }
  }

  const pitches = cleanPitches;
  const sortedPitches = [...pitches].sort((a, b) => a - b);
  const medianPitchHz = percentile(sortedPitches, 0.5);
  const pitchRangeHz =
    sortedPitches.length >= 4
      ? percentile(sortedPitches, 0.9) - percentile(sortedPitches, 0.1)
      : 0;

  // Jitter: cycle-to-cycle period perturbation approximation across valid pitch estimates
  let jitterPct = 0;
  if (pitches.length >= 3) {
    const periods = pitches.map((f) => 1 / f);
    const meanPeriod = periods.reduce((a, b) => a + b, 0) / periods.length;
    let diffSum = 0;
    let diffCount = 0;
    for (let i = 1; i < periods.length; i++) {
      const ratio = Math.abs(periods[i] - periods[i - 1]) / meanPeriod;
      if (ratio < 0.25) {
        diffSum += ratio;
        diffCount++;
      }
    }
    jitterPct = diffCount > 0 ? Math.min(10, (diffSum / diffCount) * 100) : 0;
  }

  // Shimmer: frame peak amplitude perturbation approximation across voiced frames
  let shimmerPct = 0;
  if (voicedPeaks.length >= 3) {
    const meanPeak = voicedPeaks.reduce((a, b) => a + b, 0) / voicedPeaks.length;
    if (meanPeak > 1e-6) {
      let diffSum = 0;
      for (let i = 1; i < voicedPeaks.length; i++) {
        diffSum += Math.abs(voicedPeaks[i] - voicedPeaks[i - 1]) / meanPeak;
      }
      shimmerPct = Math.min(25, (diffSum / (voicedPeaks.length - 1)) * 100);
    }
  }

  // Syllable peaks on smoothed energy envelope (60ms box filter, min distance 130ms)
  const smoothRms = rmsFrames.map((_, idx) => {
    let acc = 0;
    let count = 0;
    for (let k = Math.max(0, idx - 3); k <= Math.min(rmsFrames.length - 1, idx + 3); k++) {
      acc += rmsFrames[k];
      count++;
    }
    return acc / count;
  });

  let syllablePeaks = 0;
  let lastPeakIdx = -100;
  const minPeakGapFrames = 13; // 130 ms
  for (let i = 2; i < smoothRms.length - 2; i++) {
    if (!vad[i]) continue;
    const cur = smoothRms[i];
    if (
      cur >= threshold * 1.15 &&
      cur > smoothRms[i - 1] &&
      cur >= smoothRms[i + 1] &&
      cur > smoothRms[i - 2] &&
      cur >= smoothRms[i + 2] &&
      i - lastPeakIdx >= minPeakGapFrames
    ) {
      syllablePeaks++;
      lastPeakIdx = i;
    }
  }

  const speechRateSps = speechDurationSec > 0 ? syllablePeaks / speechDurationSec : 0;
  const speechRateWpm = Math.round(speechRateSps * 40);

  // Quality score (0..1)
  const snrScore = Math.max(0, Math.min(1, (snrDb - 6) / 24));
  const speechCoverage = Math.max(0, Math.min(1, speechDurationSec / 14));
  const pitchCoverage = pitches.length > 0 ? Math.min(1, pitches.length / 25) : 0;
  const qualityScore = Number(
    (0.45 * snrScore + 0.35 * speechCoverage + 0.2 * pitchCoverage).toFixed(2),
  );

  const features: VoiceFeatures = {
    durationSec: Number(durationSec.toFixed(2)),
    speechDurationSec: Number(speechDurationSec.toFixed(2)),
    pauseCount,
    meanPauseSec: Number(meanPauseSec.toFixed(3)),
    maxPauseSec: Number(maxPauseSec.toFixed(3)),
    percentSilent: Number(percentSilent.toFixed(1)),
    responseDelaySec: Number(responseDelaySec.toFixed(2)),
    medianPitchHz: Number(medianPitchHz.toFixed(1)),
    pitchRangeHz: Number(pitchRangeHz.toFixed(1)),
    speechRateSps: Number(speechRateSps.toFixed(2)),
    speechRateWpm,
    jitterPct: Number(jitterPct.toFixed(2)),
    shimmerPct: Number(shimmerPct.toFixed(2)),
    noiseFloorDb: Number(noiseFloorDb.toFixed(1)),
    snrDb: Number(snrDb.toFixed(1)),
    qualityScore,
    segments,
  };

  if (speechDurationSec < 8) {
    return {
      valid: false,
      rejectionReason: `We heard ${speechDurationSec.toFixed(1)}s of clear speech (at least 8s is needed). Please speak naturally and re-record.`,
      features,
    };
  }

  if (noiseFloorDb > -22 || snrDb < 7) {
    return {
      valid: false,
      rejectionReason:
        'Background noise is too high to measure your voice reliably. Please move to a quieter spot and re-record.',
      features,
    };
  }

  return { valid: true, features };
}
