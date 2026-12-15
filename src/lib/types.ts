export type TriageTier = 'Steady' | 'Watch' | 'Talk' | 'Urgent' | 'Calibrating' | 'Uncertain';

export type SupportedLanguage = 'en-IN' | 'hi-IN' | 'ta-IN';

export interface ContextFlags {
  poorSleep: boolean;
  coldOrThroat: boolean;
  noisyRoom: boolean;
}

export interface VoiceSegment {
  kind: 'speech' | 'silence';
  startSec: number;
  endSec: number;
}

export interface VoiceFeatures {
  durationSec: number;
  speechDurationSec: number;
  pauseCount: number;
  meanPauseSec: number;
  maxPauseSec: number;
  percentSilent: number;
  responseDelaySec: number;
  medianPitchHz: number;
  pitchRangeHz: number;
  speechRateSps: number;
  speechRateWpm: number;
  jitterPct: number;
  shimmerPct: number;
  noiseFloorDb: number;
  snrDb: number;
  qualityScore: number;
  segments?: VoiceSegment[];
}

export interface ExtractionOutcome {
  valid: boolean;
  rejectionReason?: string;
  features: VoiceFeatures;
}

export interface CheckInEntry {
  id: string;
  timestamp: string;
  dateLabel: string;
  features: VoiceFeatures;
  context: ContextFlags;
  isDemo?: boolean;
}

export interface FeatureStat {
  median: number;
  mad: number;
  p10: number;
  p90: number;
  min: number;
  max: number;
}

export interface BaselineSummary {
  calibrated: boolean;
  count: number;
  target: number;
  stats: {
    meanPauseSec: FeatureStat;
    speechRateWpm: FeatureStat;
    pitchRangeHz: FeatureStat;
    responseDelaySec: FeatureStat;
    stabilityPct: FeatureStat;
  };
}

export interface FeatureDrift {
  key: 'meanPauseSec' | 'speechRateWpm' | 'pitchRangeHz' | 'responseDelaySec' | 'stabilityPct';
  label: string;
  plainChange: string;
  zScore: number;
  direction: 'higher' | 'lower' | 'steady';
  currentValue: number;
  baselineMedian: number;
  unit: string;
}

export interface TriageResult {
  tier: TriageTier;
  confidence: 'High' | 'Moderate' | 'Low';
  confidenceScore: number;
  moved: FeatureDrift[];
  context: string[];
  summaryHeadline: string;
}

export interface EmotionalMemoryItem {
  id: string;
  theme: string;
  count: number;
  lastValence: number;
  updatedAt: string;
}

export interface InterviewExtraction {
  themes: string[];
  valence: number;
  safetyFlag: boolean;
}

export interface InterviewQuestion {
  id: string;
  domain: 'sleep' | 'energy' | 'appetite' | 'stress' | 'social' | 'enjoyment';
  question: Record<SupportedLanguage, string>;
  whyAsking: string;
  quickReplies: string[];
}

export interface ChatMessage {
  id: string;
  role: 'ai' | 'user';
  text: string;
  domain?: InterviewQuestion['domain'];
  whyAsking?: string;
  toolChip?: string;
}

export type ReportTier = 'Steady' | 'Watch' | 'Talk' | 'Urgent' | 'FirstLook';

export interface ReportChangeItem {
  signal: string;
  direction: 'up' | 'down' | 'steady';
  plainMeaning: string;
}

export interface ReportMeasurement {
  label: string;
  value: string;
  vsUsual: string;
}

export interface ReportSuggestion {
  title: string;
  why: string;
  minutes: number;
}

export interface AarohiReport {
  id: string;
  checkInId: string;
  createdAt: string;
  dateLabel: string;
  checkInNumber: number;
  calibrationTarget: number;
  headline: string;
  summary: string;
  tier: ReportTier;
  confidence: 'low' | 'medium' | 'high';
  confidenceReason: string;
  whatChanged: ReportChangeItem[];
  measurements: ReportMeasurement[];
  possibleContext: string[];
  whatToTry: ReportSuggestion[];
  whenToTalkToSomeone: string;
  questionsToAskAClinician: string[];
  disclaimer: string;
  isOfflineFallback?: boolean;
}

export interface InterviewAnswer {
  domain: InterviewQuestion['domain'];
  question: string;
  answer: string;
}

export interface InterviewThemeFinding {
  theme: string;
  mentions: number;
  note: string;
}

export interface InterviewReport {
  id: string;
  createdAt: string;
  dateLabel: string;
  modeLabel: 'Voice + Conversation' | 'Conversation only';
  checkInId?: string;
  answers: InterviewAnswer[];
  headline: string;
  summary: string;
  overallTier: ReportTier;
  confidence: 'low' | 'medium' | 'high';
  confidenceReason: string;
  voiceFindings: ReportChangeItem[];
  conversationFindings: {
    themes: InterviewThemeFinding[];
    mood: 'lighter' | 'mixed' | 'heavier';
    energy: string;
    sleep: string;
    stress: string;
    socialContact: string;
  };
  agreement: 'voice and words agree' | 'differ' | 'not enough information';
  agreementNote: string;
  strengths: string[];
  whatToTry: ReportSuggestion[];
  followUpQuestions: string[];
  whenToTalkToSomeone: string;
  questionsToAskAClinician: string[];
  disclaimer: string;
  isOfflineFallback?: boolean;
}

