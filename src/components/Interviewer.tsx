import { useEffect, useRef, useState } from 'react';
import { runAssistantToolIntent } from '../lib/assistantTools';
import { detectCrisisPhrase } from '../lib/crisis';
import { extractAnswerThemes, generateInterviewFollowUp, pickNextInterviewQuestion } from '../lib/gemini';
import { INTERVIEW_QUESTIONS } from '../lib/prompts';
import type {
  ChatMessage,
  EmotionalMemoryItem,
  InterviewAnswer,
  InterviewQuestion,
  InterviewReport,
  SupportedLanguage,
} from '../lib/types';
import { useInterviewerVoice } from '../hooks/useInterviewerVoice';
import { InterviewerSidebar } from './InterviewerSidebar';

interface InterviewerProps {
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  memory: EmotionalMemoryItem[];
  memoryEnabled: boolean;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  onUpsertMemory: (themes: string[], valence: number) => void;
  onRemoveMemory: (id: string) => void;
  onCrisisDetected: () => void;
  onFinishInterview: (answers: InterviewAnswer[]) => Promise<InterviewReport | null>;
  latestInterviewReport: InterviewReport | null;
  continueContext: { seq: number; report: InterviewReport | null };
}

const TOTAL_Q = INTERVIEW_QUESTIONS.length;
const LANG_LABELS: Record<SupportedLanguage, string> = {
  'en-IN': 'English (IN)',
  'hi-IN': 'हिन्दी (Hindi)',
  'ta-IN': 'தமிழ் (Tamil)',
};

export function Interviewer(props: InterviewerProps) {
  const { language, onLanguageChange, memory, memoryEnabled, onToggleMemoryEnabled, onUpsertMemory, onRemoveMemory } = props;
  const { onCrisisDetected, onFinishInterview, latestInterviewReport, continueContext } = props;

  const firstQ = INTERVIEW_QUESTIONS[0];
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'init-1', role: 'ai', text: firstQ.question[language], domain: firstQ.domain, whyAsking: firstQ.whyAsking },
  ]);
  const [askedDomains, setAskedDomains] = useState<Set<InterviewQuestion['domain']>>(() => new Set([firstQ.domain]));
  const [currentQ, setCurrentQ] = useState<InterviewQuestion>(firstQ);
  const [answers, setAnswers] = useState<InterviewAnswer[]>([]);
  const [completed, setCompleted] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const followedReportIdsRef = useRef<Set<string>>(
    new Set(latestInterviewReport ? [latestInterviewReport.id] : []),
  );

  const voice = useInterviewerVoice({
    language,
    onCrisisDetected,
    onDictatedText: (spoken) => setDraft((prev) => (prev ? `${prev} ${spoken}` : spoken)),
    onLiveUserText: (text) => setMessages((prev) => [...prev, { id: `lu-${Date.now()}`, role: 'user', text }]),
    onLiveModelText: (text) => setMessages((prev) => [...prev, { id: `la-${Date.now()}`, role: 'ai', text }]),
  });

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'init-1'
        ? [{ id: 'init-1', role: 'ai', text: firstQ.question[language], domain: firstQ.domain, whyAsking: firstQ.whyAsking }]
        : prev,
    );
  }, [firstQ, language]);

  useEffect(() => {
    if (!latestInterviewReport || followedReportIdsRef.current.has(latestInterviewReport.id)) return;
    followedReportIdsRef.current.add(latestInterviewReport.id);
    const topTheme = latestInterviewReport.conversationFindings.themes[0]?.theme;
    const text = topTheme
      ? `Your report is ready. Since "${topTheme}" came up most, would you like to talk a bit more about how ${topTheme} has felt this week?`
      : 'Your check-in conversation report is ready above. Feel free to ask about it or reflect further anytime.';
    setMessages((prev) => [...prev, { id: `fu-${latestInterviewReport.id}`, role: 'ai', text }]);
  }, [latestInterviewReport]);

  useEffect(() => {
    if (continueContext.seq <= 0 || !continueContext.report) return;
    const r = continueContext.report;
    const themes = r.conversationFindings.themes.map((t) => t.theme).slice(0, 3).join(', ');
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setMessages((prev) => [
      ...prev,
      {
        id: `ctx-${continueContext.seq}`,
        role: 'ai',
        toolChip: 'Continuing from your check-in report',
        text: `I have your ${r.dateLabel} report in mind (${r.headline}${themes ? `; themes: ${themes}` : ''}). What part feels most helpful to talk through?`,
      },
    ]);
  }, [continueContext]);

  const resetInterview = () => {
    const q = INTERVIEW_QUESTIONS[0];
    setAskedDomains(new Set([q.domain]));
    setCurrentQ(q);
    setAnswers([]);
    setCompleted(false);
    setMessages([{ id: 'init-1', role: 'ai', text: q.question[language], domain: q.domain, whyAsking: q.whyAsking }]);
  };

  const triggerFinish = async (finalAnswers: InterviewAnswer[]) => {
    if (finalAnswers.length === 0 || busy) return;
    setCompleted(true);
    setBusy(true);
    await onFinishInterview(finalAnswers);
    setBusy(false);
  };

  const sendAnswer = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || busy) return;
    if (detectCrisisPhrase(text).triggered) { onCrisisDetected(); return; }

    setDraft('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }]);
    setBusy(true);

    const toolRes = await runAssistantToolIntent({ text, latestInterviewReport });
    if (toolRes.crisisTriggered) { setBusy(false); onCrisisDetected(); return; }
    if (toolRes.handled) {
      if (toolRes.shouldStartGuided) {
        const q = INTERVIEW_QUESTIONS[0];
        setAskedDomains(new Set([q.domain]));
        setCurrentQ(q);
        setAnswers([]);
        setCompleted(false);
      }
      setMessages((prev) => [...prev, { id: `tool-${Date.now()}`, role: 'ai', text: toolRes.reply ?? '', toolChip: toolRes.toolChip }]);
      setBusy(false);
      return;
    }

    const updatedAnswers: InterviewAnswer[] = [...answers, { domain: currentQ.domain, question: currentQ.question[language], answer: text }];
    setAnswers(updatedAnswers);

    const extraction = await extractAnswerThemes(text);
    if (extraction.safetyFlag) { setBusy(false); onCrisisDetected(); return; }
    if (memoryEnabled && extraction.themes.length > 0) onUpsertMemory(extraction.themes, extraction.valence);

    if (updatedAnswers.length >= TOTAL_Q || completed) {
      setCompleted(true);
      await onFinishInterview(updatedAnswers);
      setBusy(false);
      return;
    }

    const nextAsked = new Set(askedDomains);
    const nextQ = pickNextInterviewQuestion(nextAsked);
    nextAsked.add(nextQ.domain);
    setAskedDomains(nextAsked);
    setCurrentQ(nextQ);

    const followUp = await generateInterviewFollowUp({
      language,
      userMessage: text,
      nextQuestion: nextQ,
      memory: memoryEnabled ? memory : [],
    });
    setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'ai', text: followUp.reply, domain: nextQ.domain, whyAsking: followUp.whyAsking }]);
    setBusy(false);
  };

  const latestAi = [...messages].reverse().find((m) => m.role === 'ai');
  const qNum = Math.min(answers.length + 1, TOTAL_Q);

  return (
    <section ref={sectionRef} id="interviewer" className="aarohi-section">
      <div className="wrap grid items-start gap-8 lg:grid-cols-12">
        <InterviewerSidebar
          memory={memory} memoryEnabled={memoryEnabled} onToggleMemoryEnabled={onToggleMemoryEnabled}
          onRemoveMemory={onRemoveMemory} liveConsent={voice.liveConsent} liveState={voice.liveState}
          onChangeLiveConsent={voice.updateLiveConsent} onToggleLiveMode={() => void voice.toggleLiveMode()}
          onInterruptLive={voice.interruptLive}
        />

        <div className="glass rv grid gap-4 rounded-[32px] p-5 sm:p-7 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#581B32]/10 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums rounded-full bg-[#F8E9E1] px-3 py-1 text-xs font-semibold text-[#581B32]">
                {completed ? `Completed ${answers.length} of ${TOTAL_Q}` : `Question ${qNum} of ${TOTAL_Q}`}
              </span>
              <select aria-label="Language" value={language} onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)} className="rounded-full border border-[#581B32]/25 bg-white/75 px-3 py-1 text-xs font-medium text-[#391220]">
                {(Object.keys(LANG_LABELS) as SupportedLanguage[]).map((code) => <option key={code} value={code}>{LANG_LABELS[code]}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {answers.length >= 3 && !completed && (
                <button type="button" disabled={busy} onClick={() => void triggerFinish(answers)} className="btn-pill sm">
                  Finish and get my report
                </button>
              )}
              {latestAi && (
                <button type="button" onClick={() => { if ('speechSynthesis' in window) { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(latestAi.text); u.lang = language; u.rate = 0.96; window.speechSynthesis.speak(u); } }} className="reply-chip !px-3 !py-1 text-xs">
                  Read aloud
                </button>
              )}
              <button type="button" onClick={resetInterview} className="reply-chip !px-3 !py-1 text-xs">Start over</button>
            </div>
          </div>

          <div className="grid max-h-[300px] gap-3 overflow-y-auto pr-1" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className="grid gap-1">
                {m.toolChip && <span className="w-fit rounded-full bg-[#E8D8C3]/80 px-2.5 py-0.5 text-[11px] font-medium text-[#581B32]">{m.toolChip}</span>}
                <div className={`msg-bubble ${m.role === 'ai' ? 'ai' : 'me'}`}>{m.text}</div>
              </div>
            ))}
            {busy && <div className="msg-bubble ai opacity-70">Listening gently...</div>}
          </div>

          <div className="flex flex-wrap gap-2">
            {!completed && currentQ.quickReplies.map((reply) => (
              <button key={reply} type="button" disabled={busy} onClick={() => void sendAnswer(reply)} className="reply-chip text-sm">{reply}</button>
            ))}
            <button type="button" disabled={busy} onClick={() => void sendAnswer('Show my latest interview report')} className="reply-chip text-xs">Latest interview report</button>
            {completed && (
              <button type="button" disabled={busy} onClick={() => void sendAnswer('Start guided check-in')} className="reply-chip text-xs">Start guided check-in</button>
            )}
          </div>

          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void sendAnswer(draft); }}>
            <label htmlFor="interview-input" className="sr-only">Your reply</label>
            <input id="interview-input" type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Share a sentence in your own words..." className="min-w-[200px] flex-1 rounded-full border border-[#581B32]/25 bg-white/75 px-4 py-2.5 text-sm text-[#391220] placeholder:text-[#80505D]/70" />
            {voice.hasSpeechRec && (
              <button type="button" onClick={voice.startDictation} disabled={voice.listeningSpeech || busy} className="reply-chip text-sm">{voice.listeningSpeech ? 'Listening...' : 'Speak'}</button>
            )}
            <button type="submit" disabled={busy || !draft.trim()} className="btn-pill sm">Send</button>
          </form>

          {latestAi?.whyAsking && (
            <div className="border-t border-[#581B32]/15 pt-3 text-xs text-[#80505D]">
              <b className="text-[#581B32]">Why I’m asking: </b>{latestAi.whyAsking}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
