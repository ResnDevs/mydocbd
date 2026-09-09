import type { FastifyInstance } from 'fastify';
import { loadEnv } from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import { resolveContent } from '../services/cms.js';
import { getAiModel } from '../services/integrations.js';
import { requireRole, requireActiveSubscription } from '../plugins/auth-guard.js';

async function anthropicReply(
  message: string,
  system: string,
  model: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
): Promise<string | null> {
  const env = loadEnv();
  if (!env.ANTHROPIC_API_KEY) return null;
  const messages = [...history.slice(-8), { role: 'user' as const, content: message }];
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 600,
      system,
      messages,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { content?: Array<{ text?: string }> };
  return data.content?.[0]?.text ?? null;
}

/**
 * Transcribe audio through a self-hosted, Whisper-compatible endpoint.
 *
 * The browser's Web Speech API is the zero-infrastructure option, but in Chrome
 * it ships the audio to Google — clinical audio leaving the country. Operators
 * who cannot accept that run their own speech model (faster-whisper, whisper.cpp
 * and vLLM all expose the OpenAI `/v1/audio/transcriptions` shape) and set
 * SPEECH_TO_TEXT_URL. Nothing here is Anthropic- or OpenAI-specific; it is the
 * wire format that is shared.
 *
 * Bengali matters here: Whisper large-v3 handles Bangla, and code-switched
 * Bangla-English is what a Bangladeshi chamber actually sounds like, so the
 * language hint is optional rather than forced.
 */
async function transcribeAudio(
  audio: Buffer,
  filename: string,
  language?: string,
): Promise<{ text: string; provider: string } | null> {
  const env = loadEnv() as unknown as Record<string, string | undefined>;
  const url = env.SPEECH_TO_TEXT_URL;
  if (!url) return null;

  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)]), filename);
  form.append('model', env.SPEECH_TO_TEXT_MODEL ?? 'whisper-1');
  if (language) form.append('language', language);

  const headers: Record<string, string> = {};
  if (env.SPEECH_TO_TEXT_KEY) headers.Authorization = `Bearer ${env.SPEECH_TO_TEXT_KEY}`;

  const res = await fetch(url, { method: 'POST', headers, body: form });
  if (!res.ok) return null;
  const data = (await res.json()) as { text?: string };
  if (!data.text) return null;
  return { text: data.text, provider: env.SPEECH_TO_TEXT_MODEL ?? 'whisper' };
}

export async function aiRoutes(app: FastifyInstance) {
  /**
   * Dictate a chief complaint. Returns the transcript only — turning it into a
   * prescription stays with POST /ai/scribe, so the doctor sees and can correct
   * the words before anything clinical is derived from them.
   */
  app.post(
    '/ai/scribe/audio',
    {
      preHandler: [requireRole('doctor'), requireActiveSubscription],
      config: { rateLimit: { max: 30, timeWindow: '5 minutes' } },
    },
    async (request, reply) => {
      const file = await (request as unknown as { file: () => Promise<{ filename: string; toBuffer: () => Promise<Buffer> } | undefined> }).file();
      if (!file) {
        return reply.status(400).send({ error: { code: 'NO_AUDIO', message: 'No audio uploaded.' } });
      }
      const buffer = await file.toBuffer();
      const language = (request.query as { language?: string }).language;

      const result = await transcribeAudio(buffer, file.filename || 'audio.webm', language);
      if (!result) {
        return reply.status(503).send({
          error: {
            code: 'STT_UNAVAILABLE',
            message:
              'Server-side dictation is not configured. Set SPEECH_TO_TEXT_URL to a self-hosted Whisper-compatible endpoint, or use in-browser dictation.',
          },
        });
      }
      return { text: result.text, provider: result.provider };
    },
  );

  app.post('/ai/chat', { preHandler: [requireRole('patient', 'doctor'), requireActiveSubscription] }, async (request) => {
    const body = z
      .object({
        message: z.string().min(1),
        locale: z.string().optional(),
        patientId: z.string().optional(),
        history: z
          .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() }))
          .optional(),
      })
      .parse(request.body);

    const { message, locale = 'en', patientId, history = [] } = body;
    const content = await resolveContent(locale, request.user.orgId, 'patient.chat');
    const fallback = content['patient.chat.fallback'] ?? 'Please confirm with your doctor.';

    let context = '';
    if (request.user.role === 'doctor' && patientId) {
      const patient = await prisma.patient.findFirst({
        where: { id: patientId, organizationId: request.user.orgId },
      });
      if (patient) {
        const rx = await prisma.prescription.findMany({
          where: { patientId, status: 'issued' },
          include: { lines: true },
          orderBy: { issuedAt: 'desc' },
          take: 3,
        });
        context = `Patient: ${patient.name}, ${patient.age}y ${patient.sex}, blood ${patient.blood}. Conditions: ${JSON.stringify(patient.conditions)}. Allergies: ${JSON.stringify(patient.allergies)}. Recent Rx: ${rx.map((r) => `${r.dx ?? 'Rx'}: ${r.lines.map((l) => l.name).join(', ')}`).join('; ')}`;
      }
    }

    const system = `You are a clinical assistant for Connected Care (Bangladesh). Answer concisely. Never invent lab values. ${context ? `Context: ${context}` : 'No patient selected.'}`;
    const model = await getAiModel(request.user.orgId);
    const ai = await anthropicReply(message, system, model, history);
    if (ai) {
      return { reply: ai, source: `Claude (${model})`, disclaimer: content['patient.chat.disclaimer'] };
    }

    const lower = message.toLowerCase();
    let reply = fallback;
    if (lower.includes('medicine') || lower.includes('ওষুধ')) {
      reply = content['patient.chat.qa.a1'] ?? fallback;
    } else if (lower.includes('follow') || lower.includes('appointment')) {
      reply = content['patient.chat.qa.a2'] ?? fallback;
    } else if (lower.includes('advise') || lower.includes('doctor') || lower.includes('summar')) {
      reply = context ? `${context}\n\n${content['patient.chat.qa.a3'] ?? fallback}` : (content['patient.chat.qa.a3'] ?? fallback);
    } else if (content['patient.chat.qa.q1']) {
      reply = content['patient.chat.qa.a1'] ?? fallback;
    }

    return {
      reply,
      source: content['patient.chat.fromRecords'] ?? 'From clinic records',
      disclaimer: content['patient.chat.disclaimer'],
    };
  });

  app.post('/ai/scribe', { preHandler: [requireRole('doctor'), requireActiveSubscription] }, async (request) => {
    const body = z
      .object({
        patientId: z.string().optional(),
        chiefComplaint: z.string().min(1).max(2000),
        notes: z.string().max(4000).optional(),
      })
      .parse(request.body);

    let context = '';
    if (body.patientId) {
      const patient = await prisma.patient.findFirst({
        where: { id: body.patientId, organizationId: request.user.orgId },
      });
      if (patient) {
        const rx = await prisma.prescription.findMany({
          where: { patientId: body.patientId, status: 'issued' },
          include: { lines: true },
          orderBy: { issuedAt: 'desc' },
          take: 2,
        });
        context = `Patient: ${patient.name}, ${patient.age}y ${patient.sex}, blood ${patient.blood}. Conditions: ${JSON.stringify(patient.conditions)}. Allergies: ${JSON.stringify(patient.allergies)}. Recent Rx: ${rx.map((r) => `${r.dx ?? 'Rx'}: ${r.lines.map((l) => l.name).join(', ')}`).join('; ')}`;
      }
    }

    const system = `You are a clinical documentation scribe for a Bangladesh outpatient clinic. Return ONLY valid JSON (no markdown) with this shape:
{"dx":"short diagnosis","meds":[{"name":"brand or common BD name","generic":"generic","dose":"e.g. 1+0+1","timing":"after food","duration":"5 days"}],"advice":["short advice lines"],"clinicalNote":"2-4 sentence SOAP-style note"}
Use common Bangladesh formulations when suggesting medicines. Respect allergies. Never invent lab values. Max 5 meds. ${context ? `Context: ${context}` : ''}`;

    const prompt = `Chief complaint: ${body.chiefComplaint}${body.notes ? `\nExtra notes: ${body.notes}` : ''}\nDraft a prescription outline.`;
    const model = await getAiModel(request.user.orgId);
    const ai = await anthropicReply(prompt, system, model, []);

    const fallback = {
      dx: body.chiefComplaint.slice(0, 80),
      meds: [] as Array<{ name: string; generic: string; dose: string; timing: string; duration: string }>,
      advice: ['Rest', 'Return if symptoms worsen'],
      clinicalNote: `CC: ${body.chiefComplaint}${body.notes ? `\nNotes: ${body.notes}` : ''}\nPlan: clinical review; confirm diagnosis before issuing Rx.`,
    };

    if (!ai) {
      return { ...fallback, source: 'Template (no AI key)', disclaimer: 'Doctor must review before issuing.' };
    }

    try {
      const cleaned = ai.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as typeof fallback;
      return {
        dx: typeof parsed.dx === 'string' ? parsed.dx : fallback.dx,
        meds: Array.isArray(parsed.meds)
          ? parsed.meds
              .filter((m) => m && typeof m.name === 'string')
              .slice(0, 5)
              .map((m) => ({
                name: String(m.name),
                generic: String(m.generic ?? ''),
                dose: String(m.dose ?? '1+0+1'),
                timing: String(m.timing ?? 'after food'),
                duration: String(m.duration ?? '5 days'),
              }))
          : [],
        advice: Array.isArray(parsed.advice) ? parsed.advice.filter((a) => typeof a === 'string').slice(0, 8) : fallback.advice,
        clinicalNote: typeof parsed.clinicalNote === 'string' ? parsed.clinicalNote : fallback.clinicalNote,
        source: `Claude (${model})`,
        disclaimer: 'AI draft only — review allergies, doses, and diagnosis before issuing.',
      };
    } catch {
      return {
        ...fallback,
        clinicalNote: ai.slice(0, 1500),
        source: `Claude (${model})`,
        disclaimer: 'AI draft only — review before issuing.',
      };
    }
  });
}
