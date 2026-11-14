import { loadEnv } from '@connected-care/backend-shared';
import { getIntegrationSettings, getPlatformOrgId } from './integrations.js';
import { sendEmail } from './email.js';

function isEmail(target: string) {
  return target.includes('@');
}

function normalizePhone(phone: string) {
  return phone.replace(/\s/g, '').replace(/^\+?88/, '');
}

async function sendSslWireless(apiUrl: string, apiKey: string, senderId: string, number: string, message: string) {
  const url = apiUrl || 'https://smsplus.sslwireless.com/api/v3/send-sms';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_token: apiKey, sid: senderId, msisdn: `88${number}`, sms: message, csms_id: Date.now().toString() }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw Object.assign(new Error(`SSL Wireless SMS failed: ${res.status} ${text}`), { statusCode: 502 });
  }
  return res.json().catch(() => ({}));
}

async function sendBulkSmsBd(apiKey: string, senderId: string, number: string, message: string) {
  const res = await fetch('https://bulksmsbd.net/api/smsapi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: apiKey, senderid: senderId, number: `88${number}`, message }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw Object.assign(new Error(`BulkSMS BD failed: ${res.status} ${text}`), { statusCode: 502 });
  }
  return res.json().catch(() => ({}));
}

/** Send SMS or email. Uses platform integration settings; falls back to demo log. */
export async function sendSms(target: string, message: string) {
  const normalized = isEmail(target) ? target.trim() : normalizePhone(target);

  if (isEmail(target)) {
    return sendEmail(normalized, 'Connected Care', message);
  }

  const platformId = await getPlatformOrgId();
  const integrations = platformId ? await getIntegrationSettings(platformId) : null;
  const smsConfig = integrations?.sms;

  if (!smsConfig || smsConfig.provider === 'demo') {
    console.log(`[SMS demo] To +88${normalized}: ${message}`);
    return { ok: true, target: normalized, message, channel: 'sms', demo: true };
  }

  if (smsConfig.provider === 'ssl_wireless') {
    await sendSslWireless(smsConfig.apiUrl ?? '', smsConfig.apiKey, smsConfig.senderId, normalized, message);
  } else if (smsConfig.provider === 'bulksms_bd') {
    await sendBulkSmsBd(smsConfig.apiKey, smsConfig.senderId, normalized, message);
  }

  return { ok: true, target: normalized, message, channel: 'sms', provider: smsConfig.provider };
}

/** The prescription SMS's text, for the outbox. */
export async function prescriptionSmsText(shareUrl: string, patientName: string, doctorName?: string) {
  const { renderSmsTemplate } = await import('./sms-templates.js');
  return renderSmsTemplate('prescription_issued', { name: patientName, doctor: doctorName ?? 'your doctor', url: shareUrl });
}

export async function sendPrescriptionSms(phone: string, shareUrl: string, patientName: string, doctorName?: string) {
  return sendSms(normalizePhone(phone), await prescriptionSmsText(shareUrl, patientName, doctorName));
}

export function prescriptionShareUrl(shareToken: string): string {
  const base = process.env.PUBLIC_WEB_URL ?? 'http://localhost:5173';
  return `${base.replace(/\/$/, '')}/rx/${shareToken}`;
}
