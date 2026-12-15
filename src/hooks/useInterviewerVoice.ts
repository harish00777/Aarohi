import { useEffect, useRef, useState } from 'react';
import { detectCrisisPhrase } from '../lib/crisis';
import { connectLiveInterviewer, isLiveSupported, type LiveSessionHandle } from '../lib/liveClient';
import { loadLiveConsent, saveLiveConsent } from '../lib/storage';
import type { SupportedLanguage } from '../lib/types';

interface UseInterviewerVoiceOptions {
  language: SupportedLanguage;
  onCrisisDetected: () => void;
  onDictatedText: (spoken: string) => void;
  onLiveUserText: (text: string) => void;
  onLiveModelText: (text: string) => void;
}

type SpeechRecCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
};

function getSpeechRecognition(): SpeechRecCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecCtor;
    webkitSpeechRecognition?: SpeechRecCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

export function useInterviewerVoice({
  language,
  onCrisisDetected,
  onDictatedText,
  onLiveUserText,
  onLiveModelText,
}: UseInterviewerVoiceOptions) {
  const [listeningSpeech, setListeningSpeech] = useState(false);
  const [liveConsent, setLiveConsent] = useState<boolean>(() => loadLiveConsent());
  const [liveState, setLiveState] = useState<'off' | 'connecting' | 'active'>('off');
  const liveRef = useRef<LiveSessionHandle | null>(null);

  useEffect(
    () => () => {
      liveRef.current?.close();
      liveRef.current = null;
    },
    [],
  );

  const startDictation = () => {
    const SR = getSpeechRecognition();
    if (!SR) return;
    const rec = new SR();
    rec.lang = language;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListeningSpeech(true);
    rec.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript ?? '';
      if (spoken && detectCrisisPhrase(spoken).triggered) {
        onCrisisDetected();
        return;
      }
      if (spoken) onDictatedText(spoken);
    };
    rec.onerror = () => setListeningSpeech(false);
    rec.onend = () => setListeningSpeech(false);
    rec.start();
  };

  const toggleLiveMode = async () => {
    if (liveState !== 'off') {
      liveRef.current?.close();
      liveRef.current = null;
      setLiveState('off');
      return;
    }
    if (!liveConsent || !isLiveSupported()) return;
    setLiveState('connecting');
    try {
      liveRef.current = await connectLiveInterviewer({
        onReady: () => setLiveState('active'),
        onUserTranscript: (t) => {
          if (detectCrisisPhrase(t).triggered) {
            liveRef.current?.close();
            liveRef.current = null;
            setLiveState('off');
            onCrisisDetected();
            return;
          }
          onLiveUserText(t);
        },
        onModelTranscript: onLiveModelText,
        onFallback: () => {
          liveRef.current = null;
          setLiveState('off');
        },
      });
    } catch {
      liveRef.current = null;
      setLiveState('off');
    }
  };

  const updateLiveConsent = (val: boolean) => {
    setLiveConsent(val);
    saveLiveConsent(val);
    if (!val && liveState !== 'off') void toggleLiveMode();
  };

  return {
    hasSpeechRec: Boolean(getSpeechRecognition()),
    listeningSpeech,
    liveConsent,
    liveState,
    startDictation,
    toggleLiveMode,
    updateLiveConsent,
    interruptLive: () => liveRef.current?.interrupt(),
  };
}
