import { prisma } from '@connected-care/db';
import { getPlatformOrgId } from './integrations.js';

/** Catalogue of transactional SMS templates. `{{var}}` placeholders are filled at send
 *  time. Defaults below ship ready-to-use; the backend console can override each body
 *  (stored on the platform org's settings under `sms:templates`). */
export const SMS_TEMPLATES = {
  account_created: {
    label: 'Account created',
    vars: ['name', 'role', 'url'],
    default: 'Connected Care: Hi {{name}}, your {{role}} account is ready. Sign in: {{url}}',
  },
  otp_verification: {
    label: 'OTP verification',
    vars: ['otp'],
    default: 'Connected Care: Your verification code is {{otp}}. It expires in 5 minutes. Do not share it.',
  },
  prescription_issued: {
    label: 'Prescription issued',
    vars: ['name', 'doctor', 'url'],
    default: 'Connected Care: Prescription for {{name}} issued by {{doctor}}. View: {{url}}',
  },
  appointment_confirmed: {
    label: 'Appointment confirmed',
    vars: ['name', 'chamber', 'time'],
    default: 'Connected Care: {{name}}, your appointment at {{chamber}} is confirmed for {{time}}.',
  },
  appointment_reminder: {
    label: 'Appointment reminder',
    vars: ['name', 'chamber', 'time'],
    default: 'Connected Care: Reminder — {{name}}, you have an appointment at {{chamber}} on {{time}}.',
  },
  refill_approved: {
    label: 'Refill approved',
    vars: ['name', 'url'],
    default: 'Connected Care: {{name}}, your prescription refill is approved. View: {{url}}',
  },
} as const;

export type SmsTemplateKey = keyof typeof SMS_TEMPLATES;

function interpolate(body: string, vars: Record<string, string | number | undefined>): string {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => String(vars[k] ?? '').trim());
}

/** Custom template bodies stored on the platform org, keyed by template key. */
async function loadCustomTemplates(): Promise<Record<string, string>> {
  const platformId = await getPlatformOrgId();
  if (!platformId) return {};
  const org = await prisma.organization.findUnique({ where: { id: platformId }, select: { settings: true } });
  const settings = (org?.settings ?? {}) as Record<string, unknown>;
  return (settings['sms:templates'] as Record<string, string> | undefined) ?? {};
}

/** Resolve a template body (custom override or default) and fill its placeholders. */
export async function renderSmsTemplate(
  key: SmsTemplateKey,
  vars: Record<string, string | number | undefined>,
): Promise<string> {
  const custom = await loadCustomTemplates();
  const body = custom[key]?.trim() || SMS_TEMPLATES[key].default;
  return interpolate(body, vars);
}

/** Backend console: list every template with its current (custom-or-default) body. */
export async function listSmsTemplates() {
  const custom = await loadCustomTemplates();
  return (Object.keys(SMS_TEMPLATES) as SmsTemplateKey[]).map((key) => ({
    key,
    label: SMS_TEMPLATES[key].label,
    vars: SMS_TEMPLATES[key].vars,
    default: SMS_TEMPLATES[key].default,
    body: custom[key]?.trim() || SMS_TEMPLATES[key].default,
    customized: !!custom[key]?.trim(),
  }));
}

/** Save/clear a custom template body. Empty body reverts to the default. */
export async function saveSmsTemplate(key: SmsTemplateKey, body: string) {
  const platformId = await getPlatformOrgId();
  if (!platformId) throw Object.assign(new Error('Platform org not configured'), { statusCode: 400 });
  const org = await prisma.organization.findUnique({ where: { id: platformId }, select: { settings: true } });
  const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
  const templates = { ...((settings['sms:templates'] as Record<string, string> | undefined) ?? {}) };
  if (body.trim()) templates[key] = body.trim();
  else delete templates[key];
  settings['sms:templates'] = templates;
  await prisma.organization.update({ where: { id: platformId }, data: { settings: settings as object } });
}
