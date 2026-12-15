export interface MicSession {
  stream: MediaStream;
  audioCtx: AudioContext;
  analyser: AnalyserNode;
  getRms: () => number;
  getWaveform: (target: Uint8Array<ArrayBuffer>) => void;
  stopAndExtract: () => { samples: Float32Array; sampleRate: number };
  cancel: () => void;
}

export function mapMicError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Microphone permission was declined. You can allow mic access in your browser settings whenever you feel ready.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No microphone was found on this device. Connect a mic or try the sample data to explore Aarohi.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Your microphone appears busy in another app. Close other audio apps and try again.';
    }
  }
  return 'Could not start microphone capture on this browser. Please check permissions and try again.';
}

export async function startMicCapture(): Promise<MicSession> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Microphone capture is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: false,
      channelCount: 1,
    },
    video: false,
  });

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.7;

  // Capture raw mono PCM frames into pre-allocated chunks; discarded right after feature extraction.
  const processor = audioCtx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  const timeDomain = new Float32Array(analyser.fftSize);
  let active = true;

  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    if (!active) return;
    const channel = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(channel));
  };

  // Connect through a silent gain node so ScriptProcessor runs without echoing mic to speakers.
  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0;

  source.connect(analyser);
  analyser.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(audioCtx.destination);

  const cleanup = () => {
    active = false;
    try {
      processor.disconnect();
      analyser.disconnect();
      source.disconnect();
      silentGain.disconnect();
    } catch {
      // Ignore already-disconnected nodes
    }
    stream.getTracks().forEach((track) => track.stop());
    if (audioCtx.state !== 'closed') {
      void audioCtx.close().catch(() => {});
    }
  };

  return {
    stream,
    audioCtx,
    analyser,
    getRms: () => {
      analyser.getFloatTimeDomainData(timeDomain);
      let sum = 0;
      for (let i = 0; i < timeDomain.length; i++) {
        const v = timeDomain[i];
        sum += v * v;
      }
      return Math.sqrt(sum / timeDomain.length);
    },
    getWaveform: (target: Uint8Array<ArrayBuffer>) => {
      analyser.getByteTimeDomainData(target);
    },
    stopAndExtract: () => {
      const sampleRate = audioCtx.sampleRate;
      cleanup();
      let totalLength = 0;
      for (const c of chunks) totalLength += c.length;
      const samples = new Float32Array(totalLength);
      let offset = 0;
      for (const c of chunks) {
        samples.set(c, offset);
        offset += c.length;
      }
      chunks.length = 0;
      return { samples, sampleRate };
    },
    cancel: () => {
      cleanup();
      chunks.length = 0;
    },
  };
}
