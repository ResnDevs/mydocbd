import nodemailer from 'nodemailer';
import { loadEnv } from '@connected-care/backend-shared';
import { getIntegrationSettings, getPlatformOrgId } from './integrations.js';

export async function sendEmail(to: string, subject: string, text: string, html?: string) {
  const env = loadEnv();
  const platformId = await getPlatformOrgId();
  const integrations = platformId ? await getIntegrationSettings(platformId) : null;
  const emailConfig = integrations?.email;

  if (!emailConfig?.configured) {
    const smtpHost = env.SMTP_HOST;
    if (!smtpHost) {
      console.log(`[Email demo] To ${to}: ${subject}\n${text}`);
      return { ok: true, to, subject, channel: 'email', demo: true };
    }
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } : undefined,
    });
    await transporter.sendMail({
      from: env.EMAIL_FROM ?? env.SMTP_USER ?? 'noreply@connectedcare.bd',
      to,
      subject,
      text,
      html: html ?? text.replace(/\n/g, '<br>'),
    });
    return { ok: true, to, subject, channel: 'email', demo: false };
  }

  const transporter = nodemailer.createTransport({
    host: emailConfig.host,
    port: emailConfig.port,
    secure: emailConfig.port === 465,
    auth: { user: emailConfig.user, pass: emailConfig.password },
  });
  await transporter.sendMail({
    from: emailConfig.from,
    to,
    subject,
    text,
    html: html ?? text.replace(/\n/g, '<br>'),
  });
  return { ok: true, to, subject, channel: 'email', provider: 'smtp' };
}

export async function sendWelcomeEmail(to: string, name: string, role: 'doctor' | 'patient') {
  const portal =
    role === 'doctor'
      ? 'Sign in at your clinic dashboard to complete chamber setup and invite staff.'
      : 'Open the patient app to view prescriptions, book appointments, and message your clinic.';
  return sendEmail(
    to,
    'Welcome to Connected Care',
    `Hello ${name},\n\nYour ${role} account is ready.\n\n${portal}\n\n— Connected Care`,
  );
}

export async function sendPrescriptionEmail(to: string, shareUrl: string, patientName: string, doctorName?: string) {
  return sendEmail(
    to,
    'Your prescription is ready',
    `Dear ${patientName},\n\nYour prescription from ${doctorName ?? 'your doctor'} is ready.\n\nView and download: ${shareUrl}\n\n— Connected Care`,
    `<p>Dear ${patientName},</p><p>Your prescription from <strong>${doctorName ?? 'your doctor'}</strong> is ready.</p><p><a href="${shareUrl}">View prescription</a></p><p>— Connected Care</p>`,
  );
}
