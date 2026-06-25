import { prisma } from '@connected-care/db';

export type WebhookEvent =
  | 'prescription.issued'
  | 'appointment.confirmed'
  | 'payment.success'
  | 'patient.registered'
  | 'blood.request.created'
  | 'blood.contact.created';

export const WEBHOOK_EVENTS: WebhookEvent[] = [
  'prescription.issued',
  'appointment.confirmed',
  'payment.success',
  'patient.registered',
  'blood.request.created',
  'blood.contact.created',
];

type WebhookConfig = {
  url: string;
  events: WebhookEvent[];
  secret?: string;
  enabled?: boolean;
};

type OrgSettings = {
  integrations?: {
    webhooks?: WebhookConfig[];
  };
};

export async function dispatchWebhook(orgId: string, event: WebhookEvent, payload: Record<string, unknown>) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  const hooks = settings.integrations?.webhooks ?? [];
  const targets = hooks.filter((h) => h.enabled !== false && h.url && h.events.includes(event));
  if (!targets.length) return;

  await Promise.all(
    targets.map(async (hook) => {
      const body = JSON.stringify({ event, orgId, at: new Date().toISOString(), data: payload });
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'ConnectedCare-Webhooks/1.0',
        'X-CC-Event': event,
      };
      if (hook.secret) {
        const { createHmac } = await import('node:crypto');
        headers['X-CC-Signature'] = createHmac('sha256', hook.secret).update(body).digest('hex');
      }
      try {
        const res = await fetch(hook.url, { method: 'POST', headers, body, signal: AbortSignal.timeout(8000) });
        if (!res.ok) {
          console.warn(`[Webhook] ${event} → ${hook.url} failed: ${res.status}`);
        }
      } catch (e) {
        console.warn(`[Webhook] ${event} → ${hook.url} error:`, e instanceof Error ? e.message : e);
      }
    }),
  );
}
