import { Router } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { INTERVIEW_REPORT_SYSTEM_PROMPT } from './src/lib/interviewPrompts.ts';
import { GEMINI_MODEL } from './src/lib/prompts.ts';

async function retryTransient<T>(fn: () => Promise<T>): Promise<T> {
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

export function createInterviewReportRouter(ai: GoogleGenAI | null): Router {
  const router = Router();

  router.post('/api/gemini/interview-report', async (req, res) => {
    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Missing interview report payload' });
      return;
    }
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key unavailable' });
      return;
    }

    try {
      const response = await retryTransient(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: INTERVIEW_REPORT_SYSTEM_PROMPT,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                summary: { type: Type.STRING },
                overallTier: {
                  type: Type.STRING,
                  enum: ['Steady', 'Watch', 'Talk', 'Urgent', 'FirstLook'],
                },
                confidence: {
                  type: Type.STRING,
                  enum: ['low', 'medium', 'high'],
                },
                confidenceReason: { type: Type.STRING },
                voiceFindings: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      signal: { type: Type.STRING },
                      direction: { type: Type.STRING, enum: ['up', 'down', 'steady'] },
                      plainMeaning: { type: Type.STRING },
                    },
                    required: ['signal', 'direction', 'plainMeaning'],
                  },
                },
                conversationFindings: {
                  type: Type.OBJECT,
                  properties: {
                    themes: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          theme: { type: Type.STRING },
                          mentions: { type: Type.NUMBER },
                          note: { type: Type.STRING },
                        },
                        required: ['theme', 'mentions', 'note'],
                      },
                    },
                    mood: { type: Type.STRING, enum: ['lighter', 'mixed', 'heavier'] },
                    energy: { type: Type.STRING },
                    sleep: { type: Type.STRING },
                    stress: { type: Type.STRING },
                    socialContact: { type: Type.STRING },
                  },
                  required: ['themes', 'mood', 'energy', 'sleep', 'stress', 'socialContact'],
                },
                agreement: {
                  type: Type.STRING,
                  enum: ['voice and words agree', 'differ', 'not enough information'],
                },
                agreementNote: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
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
                followUpQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                whenToTalkToSomeone: { type: Type.STRING },
                questionsToAskAClinician: { type: Type.ARRAY, items: { type: Type.STRING } },
                disclaimer: { type: Type.STRING },
              },
              required: [
                'headline',
                'summary',
                'overallTier',
                'confidence',
                'confidenceReason',
                'voiceFindings',
                'conversationFindings',
                'agreement',
                'agreementNote',
                'strengths',
                'whatToTry',
                'followUpQuestions',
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
      res.status(502).json({ error: err instanceof Error ? err.message : 'Interview report failed' });
    }
  });

  router.post('/api/gemini/assistant-tools', async (req, res) => {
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
      const response = await retryTransient(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction:
              'You are Aarohi, a calm voice-wellbeing assistant. Never diagnose or use words depression, anxiety, or disorder. Call getLatestInterviewReport when asked about the latest interview report or summary, or startGuidedCheckIn when the user wants to begin a guided interview.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [
              {
                functionDeclarations: [
                  {
                    name: 'getLatestInterviewReport',
                    description: 'Retrieve the user latest saved guided check-in interview report summary.',
                    parameters: { type: Type.OBJECT, properties: {} },
                  },
                  {
                    name: 'startGuidedCheckIn',
                    description: 'Start or restart the 6-question guided check-in interview.',
                    parameters: { type: Type.OBJECT, properties: {} },
                  },
                ],
              },
            ],
          },
        }),
      );
      const calls = (response.functionCalls ?? []).map((fc) => ({
        name: fc.name ?? '',
        args: fc.args ?? {},
      }));
      res.json({ reply: response.text ?? '', toolCalls: calls });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Assistant failed' });
    }
  });

  return router;
}
