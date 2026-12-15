import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';
import {
  EXTRACTION_SYSTEM_PROMPT,
  GEMINI_LIVE_MODEL,
  GEMINI_MODEL,
  INTERVIEW_SYSTEM_PROMPT,
  NARRATOR_SYSTEM_PROMPT,
  REPORT_SYSTEM_PROMPT,
} from './src/lib/prompts.ts';
import { createInterviewReportRouter } from './serverReportRoutes.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getLiveClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ai = getAiClient();
const liveAi = getLiveClient();

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) {
      await new Promise((r) => setTimeout(r, 650));
      return await fn();
    }
    throw err;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  app.use(createInterviewReportRouter(ai));

  app.post('/api/gemini/narrate', async (req, res) => {
    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Missing prompt' });
      return;
    }
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key unavailable' });
      return;
    }
    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: NARRATOR_SYSTEM_PROMPT,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      );
      res.json({ text: response.text ?? '' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Narrate failed' });
    }
  });

  app.post('/api/gemini/interview', async (req, res) => {
    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Missing prompt' });
      return;
    }
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key unavailable' });
      return;
    }
    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: INTERVIEW_SYSTEM_PROMPT,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      );
      res.json({ reply: response.text ?? '' });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Interview failed' });
    }
  });

  app.post('/api/gemini/extract', async (req, res) => {
    const text = String(req.body?.text ?? '').trim();
    if (!text) {
      res.status(400).json({ error: 'Missing text' });
      return;
    }
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key unavailable' });
      return;
    }
    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: `Check-in answer: "${text}"`,
          config: {
            systemInstruction: EXTRACTION_SYSTEM_PROMPT,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                themes: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                valence: { type: Type.NUMBER },
                safetyFlag: { type: Type.BOOLEAN },
              },
              required: ['themes', 'valence', 'safetyFlag'],
            },
          },
        }),
      );
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Extraction failed' });
    }
  });

  app.post('/api/gemini/report', async (req, res) => {
    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Missing report payload' });
      return;
    }
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key unavailable' });
      return;
    }
    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: REPORT_SYSTEM_PROMPT,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                summary: { type: Type.STRING },
                tier: {
                  type: Type.STRING,
                  enum: ['Steady', 'Watch', 'Talk', 'Urgent', 'FirstLook'],
                },
                confidence: {
                  type: Type.STRING,
                  enum: ['low', 'medium', 'high'],
                },
                confidenceReason: { type: Type.STRING },
                whatChanged: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      signal: { type: Type.STRING },
                      direction: {
                        type: Type.STRING,
                        enum: ['up', 'down', 'steady'],
                      },
                      plainMeaning: { type: Type.STRING },
                    },
                    required: ['signal', 'direction', 'plainMeaning'],
                  },
                },
                measurements: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.STRING },
                      vsUsual: { type: Type.STRING },
                    },
                    required: ['label', 'value', 'vsUsual'],
                  },
                },
                possibleContext: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                whatToTry: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      why: { type: Type.STRING },
                      minutes: { type: Type.NUMBER },
                    },
                    required: ['title', 'why', 'minutes'],
                  },
                },
                whenToTalkToSomeone: { type: Type.STRING },
                questionsToAskAClinician: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                disclaimer: { type: Type.STRING },
              },
              required: [
                'headline',
                'summary',
                'tier',
                'confidence',
                'confidenceReason',
                'whatChanged',
                'measurements',
                'possibleContext',
                'whatToTry',
                'whenToTalkToSomeone',
                'questionsToAskAClinician',
                'disclaimer',
              ],
            },
          },
        }),
      );
      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Report failed' });
    }
  });

  const server = http.createServer(app);

  // Optional Gemini Live API WebSocket bridge (/live)
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    if (request.url?.startsWith('/live')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', async (clientWs) => {
    if (!liveAi) {
      clientWs.send(JSON.stringify({ error: 'Live mode unavailable' }));
      clientWs.close();
      return;
    }

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      session = await liveAi.live.connect({
        model: GEMINI_LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } },
          },
          systemInstruction: INTERVIEW_SYSTEM_PROMPT,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text }),
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text }),
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
          onerror: () => {
            clientWs.send(JSON.stringify({ error: 'Live session interrupted' }));
          },
        },
      });
      clientWs.send(JSON.stringify({ ready: true }));
    } catch {
      clientWs.send(JSON.stringify({ error: 'Could not connect live session' }));
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; interrupt?: boolean };
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
        if (msg.interrupt) {
          session.sendRealtimeInput({ text: ' ' });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Ignore
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Aarohi server listening on http://localhost:${PORT}`);
  });
}

startServer();
