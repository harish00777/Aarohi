import { CALIBRATION_TARGET, computeBaseline, stabilityMetric } from './baseline';
import { detectCrisisPhrase } from './crisis';
import { buildReportPrompt } from './prompts';
import { evaluateTriage } from './triage';
import type {
  AarohiReport,
  BaselineSummary,
  CheckInEntry,
  ReportChangeItem,
  ReportMeasurement,
  ReportSuggestion,
  ReportTier,
  TriageResult,
} from './types';

export const REPORT_STEPS = [
  'Reading your voice signals',
  'Comparing with your usual range',
  'Checking for confounds',
  'Writing your report',
] as const;

const REPORT_DISCLAIMER =
  'Aarohi is a voice-wellbeing tool, not a medical diagnosis. Only you and a qualified clinician can interpret health needs in full context.';

export interface ReportInput {
  entry: CheckInEntry;
  history: CheckInEntry[];
  baseline?: BaselineSummary;
  triage?: TriageResult;
  userNote?: string;
}

export interface GenerateReportOutcome {
  crisisTriggered: boolean;
  report: AarohiReport | null;
}

export function sanitizeNonDiagnosticText(text: string): string {
  return text
    .replace(/\bdepressive\b/gi, 'low-energy')
    .replace(/\bdepression\b/gi, 'persistent low mood')
    .replace(/\banxiety\b/gi, 'elevated tension')
    .replace(/\bdisorders?\b/gi, 'wellbeing concern');
}

export function collectReportTexts(payload: {
  headline?: string;
  summary?: string;
  confidenceReason?: string;
  whenToTalkToSomeone?: string;
  disclaimer?: string;
  possibleContext?: string[];
  questionsToAskAClinician?: string[];
}): string[] {
  return [
    payload.headline ?? '',
    payload.summary ?? '',
    payload.confidenceReason ?? '',
    payload.whenToTalkToSomeone ?? '',
    payload.disclaimer ?? '',
    ...(payload.possibleContext ?? []),
    ...(payload.questionsToAskAClinician ?? []),
  ].filter(Boolean);
}

export function hasCrisisSignal(texts: string[]): boolean {
  return texts.some((t) => detectCrisisPhrase(t).triggered);
}

function mapConfidence(triage: TriageResult, entry: CheckInEntry): AarohiReport['confidence'] {
  if (entry.features.qualityScore < 0.55 || entry.features.speechDurationSec < 10) return 'low';
  if (triage.confidence === 'High') return 'high';
  if (triage.confidence === 'Moderate') return 'medium';
  if (entry.features.qualityScore >= 0.72 && entry.features.speechDurationSec >= 14) return 'medium';
  return 'low';
}

function mapTier(triage: TriageResult, isFirstLook: boolean): ReportTier {
  if (isFirstLook) return 'FirstLook';
  if (triage.tier === 'Steady' || triage.tier === 'Watch' || triage.tier === 'Talk' || triage.tier === 'Urgent') {
    return triage.tier;
  }
  return 'Watch';
}

function buildMeasurements(
  entry: CheckInEntry,
  baseline: BaselineSummary,
  isFirstLook: boolean,
  checkInNumber: number,
): ReportMeasurement[] {
  const f = entry.features;
  const target = baseline.target;
  const vsBuild = `Baseline building (${checkInNumber} of ${target})`;

  const fmtDiff = (cur: number, med: number, unit: string, decimals = 1) => {
    if (isFirstLook) return vsBuild;
    const diff = cur - med;
    if (Math.abs(diff) < Math.pow(10, -decimals) * 1.5) return `Near usual (${med.toFixed(decimals)}${unit})`;
    const sign = diff > 0 ? '+' : '';
    return `${sign}${diff.toFixed(decimals)}${unit} vs usual ${med.toFixed(decimals)}${unit}`;
  };

  return [
    {
      label: 'Speaking pace',
      value: `${f.speechRateWpm} wpm`,
      vsUsual: isFirstLook
        ? vsBuild
        : `${f.speechRateWpm >= baseline.stats.speechRateWpm.median ? '+' : ''}${Math.round(
            f.speechRateWpm - baseline.stats.speechRateWpm.median,
          )} wpm vs usual ${Math.round(baseline.stats.speechRateWpm.median)} wpm`,
    },
    {
      label: 'Mean pause',
      value: `${f.meanPauseSec.toFixed(2)}s`,
      vsUsual: fmtDiff(f.meanPauseSec, baseline.stats.meanPauseSec.median, 's', 2),
    },
    {
      label: 'Pitch median',
      value: f.medianPitchHz > 0 ? `${f.medianPitchHz.toFixed(0)} Hz` : 'Unclear',
      vsUsual: isFirstLook ? vsBuild : `${f.pauseCount} pauses · ${f.speechDurationSec.toFixed(1)}s speech`,
    },
    {
      label: 'Pitch range',
      value: `${f.pitchRangeHz.toFixed(1)} Hz`,
      vsUsual: fmtDiff(f.pitchRangeHz, baseline.stats.pitchRangeHz.median, ' Hz', 1),
    },
    {
      label: 'Response start',
      value: `${f.responseDelaySec.toFixed(2)}s`,
      vsUsual: fmtDiff(f.responseDelaySec, baseline.stats.responseDelaySec.median, 's', 2),
    },
    {
      label: 'Recording clarity',
      value: `${Math.round(f.qualityScore * 100)}%`,
      vsUsual: isFirstLook
        ? `${vsBuild} · SNR ${f.snrDb.toFixed(0)} dB`
        : `SNR ${f.snrDb.toFixed(0)} dB · noise ${f.noiseFloorDb.toFixed(0)} dB`,
    },
  ];
}

function buildSuggestions(tier: ReportTier, entry: CheckInEntry): ReportSuggestion[] {
  const list: ReportSuggestion[] = [
    {
      title: '4-minute paced breathing',
      why: 'Slow 6-second exhales help settle vocal tension and steady your breath rhythm.',
      minutes: 4,
    },
  ];

  if (entry.context.poorSleep || tier === 'Watch' || tier === 'Talk' || tier === 'Urgent') {
    list.push({
      title: 'Gentle hydration & quiet rest',
      why: 'Warm water and 10 minutes away from screens often ease vocal tiredness after short sleep.',
      minutes: 10,
    });
  } else {
    list.push({
      title: 'Brief sunlight & posture reset',
      why: 'Standing by a window and dropping your shoulders supports relaxed vocal projection.',
      minutes: 5,
    });
  }

  if (tier === 'Talk' || tier === 'Urgent') {
    list.push({
      title: 'Check in with someone you trust',
      why: 'Sharing how your past few days have felt in plain words keeps perspective grounded.',
      minutes: 10,
    });
  } else {
    list.push({
      title: 'Same-time next check-in',
      why: 'Recording around the same hour tomorrow keeps your personal baseline fair and reliable.',
      minutes: 1,
    });
  }

  return list;
}

export function buildFallbackReport(input: ReportInput): AarohiReport {
  const { entry, history } = input;
  const checkInNumber = history.length;
  const baseline = input.baseline ?? computeBaseline(history);
  const triage = input.triage ?? evaluateTriage(history);
  const isFirstLook = checkInNumber < CALIBRATION_TARGET;
  const tier = mapTier(triage, isFirstLook);
  const confidence = mapConfidence(triage, entry);

  const possibleContext = [...triage.context];
  if (possibleContext.length === 0) {
    if (entry.context.poorSleep) possibleContext.push('Self-reported poor sleep last night');
    if (entry.context.coldOrThroat) possibleContext.push('Self-reported cold or sore throat');
    if (entry.context.noisyRoom || entry.features.snrDb < 14) {
      possibleContext.push('Higher room noise during capture');
    }
  }
  if (possibleContext.length === 0) {
    possibleContext.push('Quiet room capture · no physical confounds flagged');
  }

  if (isFirstLook) {
    const f = entry.features;
    return {
      id: `rep-${entry.id}`,
      checkInId: entry.id,
      createdAt: new Date().toISOString(),
      dateLabel: entry.dateLabel,
      checkInNumber,
      calibrationTarget: CALIBRATION_TARGET,
      headline: `First look from check-in ${checkInNumber} of ${CALIBRATION_TARGET}`,
      summary: `We measured ${f.speechDurationSec.toFixed(1)} seconds of clear speech at around ${f.speechRateWpm} words per minute, with a median pitch near ${f.medianPitchHz.toFixed(0)} Hz and pauses averaging ${f.meanPauseSec.toFixed(2)} seconds. Because this is check-in ${checkInNumber} of ${CALIBRATION_TARGET}, your personal baseline is still being built and no judgement of change is made yet. Each check-in teaches Aarohi what steady sounds like for you.`,
      tier: 'FirstLook',
      confidence,
      confidenceReason: `Recording clarity scored ${Math.round(f.qualityScore * 100)}% across ${f.speechDurationSec.toFixed(1)}s of speech; comparisons begin once ${CALIBRATION_TARGET} check-ins are saved.`,
      whatChanged: [
        {
          signal: 'Baseline calibration',
          direction: 'steady',
          plainMeaning: `Check-in ${checkInNumber} of ${CALIBRATION_TARGET} saved — gathering your own usual range before spotting shifts.`,
        },
        {
          signal: 'Speech & pauses',
          direction: 'steady',
          plainMeaning: `Measured ${f.pauseCount} natural pauses averaging ${f.meanPauseSec.toFixed(2)}s at ${f.speechRateWpm} wpm.`,
        },
        {
          signal: 'Pitch expression',
          direction: 'steady',
          plainMeaning: `Median vocal pitch settled around ${f.medianPitchHz.toFixed(0)} Hz with a ${f.pitchRangeHz.toFixed(1)} Hz spread.`,
        },
      ],
      measurements: buildMeasurements(entry, baseline, true, checkInNumber),
      possibleContext,
      whatToTry: buildSuggestions('FirstLook', entry),
      whenToTalkToSomeone:
        'If your energy, sleep, or mood feels heavy over several days, reaching out to a trusted friend, family member, or Tele-MANAS (14416) is always welcome.',
      questionsToAskAClinician: [
        'How can I track changes in my daily sleep, rest, and vocal fatigue together?',
        'What everyday habits help support steadier energy and rest for me?',
      ],
      disclaimer: REPORT_DISCLAIMER,
      isOfflineFallback: false,
    };
  }

  const whatChanged: ReportChangeItem[] = triage.moved.slice(0, 4).map((m) => ({
    signal: m.label,
    direction: m.direction === 'higher' ? 'up' : m.direction === 'lower' ? 'down' : 'steady',
    plainMeaning: `${m.plainChange} (${m.currentValue}${m.unit} vs your usual ${m.baselineMedian}${m.unit}).`,
  }));

  const topMoved = triage.moved[0];
  const confidenceReason =
    triage.context.length > 0
      ? `${triage.confidence} confidence (${Math.round(triage.confidenceScore * 100)}%) — weighted conservatively because of ${triage.context[0].toLowerCase()}.`
      : `${triage.confidence} confidence (${Math.round(triage.confidenceScore * 100)}%) based on ${entry.features.speechDurationSec.toFixed(1)}s of clear speech and quiet room SNR (${entry.features.snrDb.toFixed(0)} dB).`;

  const tierSummaries: Record<Exclude<ReportTier, 'FirstLook'>, string> = {
    Steady: `Across ${entry.features.speechDurationSec.toFixed(1)} seconds of speech, your pace (${entry.features.speechRateWpm} wpm), pauses (${entry.features.meanPauseSec.toFixed(2)}s), and pitch spread (${entry.features.pitchRangeHz.toFixed(1)} Hz) stayed close to your own usual range. Nothing here suggests an unusual shift today. Keep checking in at a similar time of day so your personal reference stays current.`,
    Watch: `Compared with your own ${checkInNumber}-day history, ${topMoved ? topMoved.plainChange.toLowerCase() : 'a gentle shift appeared'} (${topMoved ? `${topMoved.currentValue}${topMoved.unit} vs your usual ${topMoved.baselineMedian}${topMoved.unit}` : 'near your boundary'}). Everyday factors like sleep quality, hydration, or background noise can easily nudge a single check-in. Taking a quiet pause and checking in again tomorrow will show whether this settles on its own.`,
    Talk: `Across your recent check-ins, ${topMoved ? topMoved.plainChange.toLowerCase() : 'a few vocal markers'} have shifted away from your personal usual range, including pauses averaging ${entry.features.meanPauseSec.toFixed(2)}s and pace near ${entry.features.speechRateWpm} wpm. While voice measures cannot diagnose anything, a sustained shift over several days can be a helpful prompt to check in with how you are coping. Sharing how your week has been with someone you trust or a professional may feel grounding.`,
    Urgent: `Several vocal measures — including pauses (${entry.features.meanPauseSec.toFixed(2)}s vs usual ${baseline.stats.meanPauseSec.median.toFixed(2)}s) and speaking pace (${entry.features.speechRateWpm} wpm vs usual ${Math.round(baseline.stats.speechRateWpm.median)} wpm) — have stayed noticeably shifted across recent check-ins. Even when everyday tiredness plays a part, carrying heavy strain alone is tough. Please consider reaching out to someone close to you or calling Tele-MANAS at 14416 for free, confidential support.`,
  };

  return {
    id: `rep-${entry.id}`,
    checkInId: entry.id,
    createdAt: new Date().toISOString(),
    dateLabel: entry.dateLabel,
    checkInNumber,
    calibrationTarget: CALIBRATION_TARGET,
    headline: sanitizeNonDiagnosticText(triage.summaryHeadline),
    summary: sanitizeNonDiagnosticText(tierSummaries[tier === 'FirstLook' ? 'Steady' : tier]),
    tier,
    confidence,
    confidenceReason: sanitizeNonDiagnosticText(confidenceReason),
    whatChanged,
    measurements: buildMeasurements(entry, baseline, false, checkInNumber),
    possibleContext,
    whatToTry: buildSuggestions(tier, entry),
    whenToTalkToSomeone:
      tier === 'Talk' || tier === 'Urgent'
        ? 'When shifts linger across 3 or more days — or if rest does not feel restorative — talking with a trusted person, doctor, or Tele-MANAS counsellor (14416) is a steady next step.'
        : 'Reach out anytime you notice low energy, poor sleep, or feeling overwhelmed lasting more than a few days.',
    questionsToAskAClinician: [
      'Could poor sleep, vocal strain, or physical fatigue explain changes in my pacing and pauses?',
      'What steady daily routines or check-ups would you suggest given how my week has felt?',
    ],
    disclaimer: REPORT_DISCLAIMER,
    isOfflineFallback: false,
  };
}

function normalizeAiReport(
  raw: Record<string, unknown>,
  fallback: AarohiReport,
  isFirstLook: boolean,
): AarohiReport {
  const validTiers: ReportTier[] = ['Steady', 'Watch', 'Talk', 'Urgent', 'FirstLook'];
  const rawTier = typeof raw.tier === 'string' && validTiers.includes(raw.tier as ReportTier)
    ? (raw.tier as ReportTier)
    : fallback.tier;
  const tier: ReportTier = isFirstLook ? 'FirstLook' : rawTier === 'FirstLook' ? fallback.tier : rawTier;

  const validConf = ['low', 'medium', 'high'] as const;
  const confidence =
    typeof raw.confidence === 'string' && (validConf as readonly string[]).includes(raw.confidence)
      ? (raw.confidence as AarohiReport['confidence'])
      : fallback.confidence;

  const whatChanged: ReportChangeItem[] = Array.isArray(raw.whatChanged) && raw.whatChanged.length > 0
    ? raw.whatChanged.slice(0, 5).map((item) => {
        const obj = item as Record<string, unknown>;
        const dir = obj.direction === 'up' || obj.direction === 'down' ? obj.direction : 'steady';
        return {
          signal: sanitizeNonDiagnosticText(String(obj.signal ?? 'Voice signal')),
          direction: isFirstLook ? 'steady' : dir,
          plainMeaning: sanitizeNonDiagnosticText(String(obj.plainMeaning ?? '')),
        };
      })
    : fallback.whatChanged;

  const measurements: ReportMeasurement[] =
    Array.isArray(raw.measurements) && raw.measurements.length > 0
      ? raw.measurements.slice(0, 6).map((item) => {
          const obj = item as Record<string, unknown>;
          return {
            label: sanitizeNonDiagnosticText(String(obj.label ?? '')),
            value: String(obj.value ?? ''),
            vsUsual: sanitizeNonDiagnosticText(String(obj.vsUsual ?? '')),
          };
        })
      : fallback.measurements;

  const whatToTry: ReportSuggestion[] =
    Array.isArray(raw.whatToTry) && raw.whatToTry.length > 0
      ? raw.whatToTry.slice(0, 4).map((item) => {
          const obj = item as Record<string, unknown>;
          const mins = Number(obj.minutes);
          return {
            title: sanitizeNonDiagnosticText(String(obj.title ?? 'Gentle pause')),
            why: sanitizeNonDiagnosticText(String(obj.why ?? '')),
            minutes: Number.isFinite(mins) && mins > 0 ? Math.round(mins) : 4,
          };
        })
      : fallback.whatToTry;

  // Ensure a breathing option is always available for the interactive breathing card
  if (!whatToTry.some((s) => /breath/i.test(s.title))) {
    whatToTry.unshift(fallback.whatToTry[0]);
  }

  return {
    ...fallback,
    headline: sanitizeNonDiagnosticText(String(raw.headline || fallback.headline)),
    summary: sanitizeNonDiagnosticText(String(raw.summary || fallback.summary)),
    tier,
    confidence,
    confidenceReason: sanitizeNonDiagnosticText(String(raw.confidenceReason || fallback.confidenceReason)),
    whatChanged,
    measurements,
    possibleContext:
      Array.isArray(raw.possibleContext) && raw.possibleContext.length > 0
        ? raw.possibleContext.slice(0, 5).map((s) => sanitizeNonDiagnosticText(String(s)))
        : fallback.possibleContext,
    whatToTry,
    whenToTalkToSomeone: sanitizeNonDiagnosticText(
      String(raw.whenToTalkToSomeone || fallback.whenToTalkToSomeone),
    ),
    questionsToAskAClinician:
      Array.isArray(raw.questionsToAskAClinician) && raw.questionsToAskAClinician.length > 0
        ? raw.questionsToAskAClinician.slice(0, 4).map((s) => sanitizeNonDiagnosticText(String(s)))
        : fallback.questionsToAskAClinician,
    disclaimer: sanitizeNonDiagnosticText(String(raw.disclaimer || fallback.disclaimer)),
    isOfflineFallback: false,
  };
}

export async function generateAarohiReport(input: ReportInput): Promise<GenerateReportOutcome> {
  const preNotes = [input.userNote ?? ''].filter(Boolean);
  if (hasCrisisSignal(preNotes)) {
    return { crisisTriggered: true, report: null };
  }

  const baseline = input.baseline ?? computeBaseline(input.history);
  const triage = input.triage ?? evaluateTriage(input.history);
  const isFirstLook = input.history.length < CALIBRATION_TARGET;
  const fallback = buildFallbackReport({ ...input, baseline, triage });

  const prompt = buildReportPrompt({
    checkInNumber: input.history.length,
    calibrationTarget: CALIBRATION_TARGET,
    isCalibrated: !isFirstLook,
    dateLabel: input.entry.dateLabel,
    features: {
      speechDurationSec: input.entry.features.speechDurationSec,
      pauseCount: input.entry.features.pauseCount,
      meanPauseSec: input.entry.features.meanPauseSec,
      maxPauseSec: input.entry.features.maxPauseSec,
      percentSilent: input.entry.features.percentSilent,
      responseDelaySec: input.entry.features.responseDelaySec,
      medianPitchHz: input.entry.features.medianPitchHz,
      pitchRangeHz: input.entry.features.pitchRangeHz,
      speechRateWpm: input.entry.features.speechRateWpm,
      jitterPct: input.entry.features.jitterPct,
      shimmerPct: input.entry.features.shimmerPct,
      noiseFloorDb: input.entry.features.noiseFloorDb,
      snrDb: input.entry.features.snrDb,
      qualityScore: input.entry.features.qualityScore,
    },
    baselineSummary: {
      meanPauseSec: {
        median: Number(baseline.stats.meanPauseSec.median.toFixed(3)),
        mad: Number(baseline.stats.meanPauseSec.mad.toFixed(3)),
      },
      speechRateWpm: {
        median: Math.round(baseline.stats.speechRateWpm.median),
        mad: Math.round(baseline.stats.speechRateWpm.mad),
      },
      pitchRangeHz: {
        median: Number(baseline.stats.pitchRangeHz.median.toFixed(1)),
        mad: Number(baseline.stats.pitchRangeHz.mad.toFixed(1)),
      },
      responseDelaySec: {
        median: Number(baseline.stats.responseDelaySec.median.toFixed(2)),
        mad: Number(baseline.stats.responseDelaySec.mad.toFixed(2)),
      },
      stabilityPct: {
        median: Number(stabilityMetric(input.entry).toFixed(2)),
        mad: Number(baseline.stats.stabilityPct.mad.toFixed(2)),
      },
    },
    triage,
    contextFlags: input.entry.context,
    userNote: input.userNote,
  });

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch('/api/gemini/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        crisisTriggered: false,
        report: { ...fallback, isOfflineFallback: true },
      };
    }

    const raw = (await res.json()) as Record<string, unknown>;
    const normalized = normalizeAiReport(raw, fallback, isFirstLook);
    if (hasCrisisSignal(collectReportTexts(normalized))) {
      return { crisisTriggered: true, report: null };
    }

    return { crisisTriggered: false, report: normalized };
  } catch {
    return {
      crisisTriggered: false,
      report: { ...fallback, isOfflineFallback: true },
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function formatReportText(report: AarohiReport): string {
  const lines = [
    `Aarohi Voice Wellbeing Report · ${report.dateLabel}`,
    `Tier: ${report.tier} · Confidence: ${report.confidence}`,
    '',
    report.headline,
    report.summary,
    '',
    'Measurements:',
    ...report.measurements.map((m) => `- ${m.label}: ${m.value} (${m.vsUsual})`),
    '',
    'What changed:',
    ...report.whatChanged.map((c) => `- [${c.direction}] ${c.signal}: ${c.plainMeaning}`),
    '',
    `Possible context: ${report.possibleContext.join(' · ')}`,
    `When to talk to someone: ${report.whenToTalkToSomeone}`,
    `Support (India): Tele-MANAS 14416`,
    '',
    report.disclaimer,
  ];
  return lines.join('\n');
}

export function formatTrustedShareSummary(report: AarohiReport): string {
  return [
    `Aarohi Wellbeing Check-in (${report.dateLabel}) — Not a diagnosis`,
    `${report.headline} (${report.tier}, ${report.confidence} confidence)`,
    report.summary,
    report.possibleContext.length > 0 ? `Context: ${report.possibleContext.join(', ')}` : '',
    `Support note: ${report.whenToTalkToSomeone}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
