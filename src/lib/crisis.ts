export interface CrisisCheckResult {
  triggered: boolean;
  matchedLanguage?: 'en' | 'hi' | 'ta';
}

const ENGLISH_PATTERNS: RegExp[] = [
  /\b(kill\s+myself|end\s+my\s+life|take\s+my\s+own\s+life|end\s+it\s+all)\b/i,
  /\b(suicid(e|al)|self[-\s]?harm|hurt\s+myself|harm\s+myself|cut\s+myself)\b/i,
  /\b(want\s+to\s+die|wanna\s+die|wish\s+i\s+was\s+dead|wish\s+i\s+were\s+dead)\b/i,
  /\b(don'?t\s+want\s+to\s+live|do\s+not\s+want\s+to\s+live|no\s+reason\s+to\s+live|better\s+off\s+dead)\b/i,
  /\b(overdose|hang\s+myself|jump\s+off)\b/i,
];

const HINDI_PATTERNS: RegExp[] = [
  /आत्महत्या|खुदकुशी|जान\s*देना|जान\s*दे\s*(दूँगा|दूंगा|दूंगी|रहा|रही)|मरना\s*चाहत/,
  /जीना\s*नहीं\s*चाहत|खुद\s*को\s*(मार|नुकसान)|मर\s*(जाऊँगा|जाऊंगा|जाऊंगी)/,
  /\b(atmahatya|aatmahatya|khudkushi|jaan\s+dena|jaan\s+de\s+dunga|jaan\s+de\s+dungi)\b/i,
  /\b(marna\s+chahta|marna\s+chahti|jeena\s+nahi\s+chahta|jeena\s+nahi\s+chahti)\b/i,
  /\b(khud\s+ko\s+mar|khud\s+ko\s+nuksan|mar\s+jaunga|mar\s+jaungi|khatam\s+kar\s+lunga)\b/i,
];

const TAMIL_PATTERNS: RegExp[] = [
  /தற்கொலை|சாக\s*வேண்டும்|சாகணும்|வாழ\s*விருப்பம்\s*இல்லை|உயிரை\s*மாய்த்/,
  /என்னை\s*நானே\s*காயப்|இறந்து\s*விடலாம்|செத்து\s*போக/,
  /\b(tharkolai|tarkolai|saaga\s+vendum|saga\s+vendum|saaganum|saganum)\b/i,
  /\b(vaazha\s+viruppam\s+illai|vala\s+virupam\s+illai|uyirai\s+maythu)\b/i,
  /\b(ennai\s+naane\s+kayapadutha|sethudalam|sethu\s+poganum|sethupoganum)\b/i,
];

export function detectCrisisPhrase(input: string): CrisisCheckResult {
  const normalized = input.trim();
  if (!normalized) return { triggered: false };

  for (const rx of ENGLISH_PATTERNS) {
    if (rx.test(normalized)) return { triggered: true, matchedLanguage: 'en' };
  }
  for (const rx of HINDI_PATTERNS) {
    if (rx.test(normalized)) return { triggered: true, matchedLanguage: 'hi' };
  }
  for (const rx of TAMIL_PATTERNS) {
    if (rx.test(normalized)) return { triggered: true, matchedLanguage: 'ta' };
  }

  return { triggered: false };
}
