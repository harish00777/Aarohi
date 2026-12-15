import { useCallback, useEffect, useRef, useState } from 'react';
import { mapMicError, startMicCapture, type MicSession } from '../lib/audio';
import { extractVoiceFeatures } from '../lib/features';
import type { ContextFlags, VoiceFeatures } from '../lib/types';

export type RecorderStatus =
  | 'idle'
  | 'consent'
  | 'recording'
  | 'processing'
  | 'rejected'
  | 'error'
  | 'done';

const RECORD_DURATION_SEC = 30;

export function useRecorder(
  onValidRecording: (features: VoiceFeatures, context: ContextFlags) => void,
) {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [liveRms, setLiveRms] = useState<number>(0);
  const [message, setMessage] = useState<string>('');
  const [lastFeatures, setLastFeatures] = useState<VoiceFeatures | null>(null);

  const sessionRef = useRef<MicSession | null>(null);
  const contextRef = useRef<ContextFlags>({
    poorSleep: false,
    coldOrThroat: false,
    noisyRoom: false,
  });
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const startTimeRef = useRef<number>(0);
  const onValidRef = useRef(onValidRecording);
  onValidRef.current = onValidRecording;

  const stopLoops = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const drawWaveform = useCallback(() => {
    const session = sessionRef.current;
    const canvas = waveformCanvasRef.current;
    if (!session) return;

    const rms = session.getRms();
    setLiveRms(Math.min(1, rms * 5.5));

    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const buf = new Uint8Array(session.analyser.fftSize);
        session.getWaveform(buf);

        ctx.clearRect(0, 0, w, h);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#581B32';
        ctx.beginPath();

        const slice = w / buf.length;
        for (let i = 0; i < buf.length; i++) {
          const v = buf[i] / 128.0;
          const y = (v * h) / 2;
          if (i === 0) ctx.moveTo(0, y);
          else ctx.lineTo(i * slice, y);
        }
        ctx.stroke();
      }
    }

    rafRef.current = window.requestAnimationFrame(drawWaveform);
  }, []);

  const finishRecording = useCallback(() => {
    stopLoops();
    const session = sessionRef.current;
    sessionRef.current = null;
    setLiveRms(0);

    if (!session) return;
    setStatus('processing');

    const { samples, sampleRate } = session.stopAndExtract();
    const outcome = extractVoiceFeatures(samples, sampleRate);
    // Explicitly wipe raw audio samples from memory right after feature extraction
    samples.fill(0);

    setLastFeatures(outcome.features);

    if (!outcome.valid) {
      setStatus('rejected');
      setMessage(
        outcome.rejectionReason ??
          'We needed a little more clear speech to measure your voice. Please try again.',
      );
      return;
    }

    setStatus('done');
    setMessage('Check-in measured. Audio discarded immediately after extraction.');
    onValidRef.current(outcome.features, contextRef.current);
  }, [stopLoops]);

  const openConsent = useCallback(() => {
    setMessage('');
    setStatus('consent');
  }, []);

  const cancelConsent = useCallback(() => {
    setStatus('idle');
  }, []);

  const startAfterConsent = useCallback(
    async (context: ContextFlags) => {
      contextRef.current = context;
      setMessage('');
      setElapsedSec(0);

      try {
        const session = await startMicCapture();
        sessionRef.current = session;
        startTimeRef.current = performance.now();
        setStatus('recording');

        timerRef.current = window.setInterval(() => {
          const sec = (performance.now() - startTimeRef.current) / 1000;
          if (sec >= RECORD_DURATION_SEC) {
            setElapsedSec(RECORD_DURATION_SEC);
            finishRecording();
          } else {
            setElapsedSec(sec);
          }
        }, 100);

        rafRef.current = window.requestAnimationFrame(drawWaveform);
      } catch (err) {
        setStatus('error');
        setMessage(mapMicError(err));
      }
    },
    [drawWaveform, finishRecording],
  );

  const stopEarly = useCallback(() => {
    if (status === 'recording') {
      finishRecording();
    }
  }, [finishRecording, status]);

  useEffect(() => {
    return () => {
      stopLoops();
      sessionRef.current?.cancel();
      sessionRef.current = null;
    };
  }, [stopLoops]);

  return {
    status,
    elapsedSec,
    remainingSec: Math.max(0, Math.ceil(RECORD_DURATION_SEC - elapsedSec)),
    progress: Math.min(1, elapsedSec / RECORD_DURATION_SEC),
    liveRms,
    message,
    lastFeatures,
    waveformCanvasRef,
    openConsent,
    cancelConsent,
    startAfterConsent,
    stopEarly,
  };
}
