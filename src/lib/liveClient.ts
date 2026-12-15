function pcmFloatToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function playPcm24k(
  ctx: AudioContext,
  base64: string,
  nextStartRef: { current: number },
  sourcesRef: { current: Set<AudioBufferSourceNode> },
) {
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

  const buffer = ctx.createBuffer(1, float32.length, 24000);
  buffer.copyToChannel(float32, 0);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);

  const startAt = Math.max(ctx.currentTime + 0.02, nextStartRef.current);
  src.start(startAt);
  nextStartRef.current = startAt + buffer.duration;
  sourcesRef.current.add(src);
  src.onended = () => sourcesRef.current.delete(src);
}

export interface LiveSessionHandle {
  interrupt: () => void;
  close: () => void;
}

export function isLiveSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof WebSocket !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export async function connectLiveInterviewer(callbacks: {
  onReady: () => void;
  onUserTranscript: (text: string) => void;
  onModelTranscript: (text: string) => void;
  onFallback: (reason: string) => void;
}): Promise<LiveSessionHandle> {
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${window.location.host}/live`);

  const inCtx = new AudioContext({ sampleRate: 16000 });
  const outCtx = new AudioContext({ sampleRate: 24000 });
  const nextStartRef = { current: outCtx.currentTime };
  const sourcesRef = { current: new Set<AudioBufferSourceNode>() };

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  const source = inCtx.createMediaStreamSource(stream);
  const proc = inCtx.createScriptProcessor(4096, 1, 1);
  const silent = inCtx.createGain();
  silent.gain.value = 0;

  source.connect(proc);
  proc.connect(silent);
  silent.connect(inCtx.destination);

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    sourcesRef.current.forEach((s) => {
      try {
        s.stop();
      } catch {
        // Ignore
      }
    });
    sourcesRef.current.clear();
    try {
      proc.disconnect();
      source.disconnect();
      silent.disconnect();
    } catch {
      // Ignore
    }
    stream.getTracks().forEach((t) => t.stop());
    void inCtx.close().catch(() => {});
    void outCtx.close().catch(() => {});
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close();
    }
  };

  proc.onaudioprocess = (e) => {
    if (closed || ws.readyState !== WebSocket.OPEN) return;
    const pcm = pcmFloatToBase64(e.inputBuffer.getChannelData(0));
    ws.send(JSON.stringify({ audio: pcm }));
  };

  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(String(ev.data)) as {
        ready?: boolean;
        error?: string;
        audio?: string;
        inputTranscript?: string;
        outputTranscript?: string;
        interrupted?: boolean;
      };
      if (msg.ready) callbacks.onReady();
      if (msg.error) {
        cleanup();
        callbacks.onFallback(msg.error);
      }
      if (msg.inputTranscript) callbacks.onUserTranscript(msg.inputTranscript);
      if (msg.outputTranscript) callbacks.onModelTranscript(msg.outputTranscript);
      if (msg.audio) playPcm24k(outCtx, msg.audio, nextStartRef, sourcesRef);
      if (msg.interrupted) {
        sourcesRef.current.forEach((s) => {
          try {
            s.stop();
          } catch {
            // Ignore
          }
        });
        sourcesRef.current.clear();
        nextStartRef.current = outCtx.currentTime;
      }
    } catch {
      // Ignore parse glitches
    }
  };

  ws.onerror = () => {
    cleanup();
    callbacks.onFallback('Live voice unavailable — switched back to text.');
  };

  return {
    interrupt: () => {
      sourcesRef.current.forEach((s) => {
        try {
          s.stop();
        } catch {
          // Ignore
        }
      });
      sourcesRef.current.clear();
      nextStartRef.current = outCtx.currentTime;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ interrupt: true }));
      }
    },
    close: cleanup,
  };
}
