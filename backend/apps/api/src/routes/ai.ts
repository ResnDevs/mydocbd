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

export async function aiRoutes(app: FastifyInstance) {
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
}
