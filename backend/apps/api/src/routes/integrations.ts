import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '@connected-care/db';
import { requirePermission } from '../plugins/permissions.js';
import {
  getIntegrationSettings,
  getPlatformOrgId,
  maskSecret,
  saveAiIntegration,
  saveWebhooksIntegration,
  saveAltPaymentIntegration,
  saveEmailIntegration,
  savePaymentIntegration,
  savePushIntegration,
  saveSmsIntegration,
  saveStorageIntegration,
} from '../services/integrations.js';
import { sendEmail } from '../services/email.js';
import { sendSms } from '../services/sms.js';
import { validateSslCommerzPayment } from '../services/sslcommerz.js';
import { loadEnv } from '@connected-care/backend-shared';
import { assertBackendIpAllowlist } from '../lib/ip-allowlist.js';
import { isPlatformAdminUser } from '../lib/platform-admin.js';
import { activateSubscription, markPaymentSuccess, sslCommerzPaymentMatches } from '../lib/payment-confirm.js';

/**
 * Every setting here is the platform's own: the merchant account all
 * subscription payments go to, the SMS gateway every login OTP goes through,
 * the mail server, the upload bucket. This guard admitted any `admin` -- a
 * clinic administrator, whose preset holds integration:administer -- so one
 * clinic could point every clinic's payments at its own merchant account and
 * every clinic's OTPs at its own SMS gateway. A clinic administrator is not
 * platform staff (docs/decisions/0003). Members of the platform organisation
 * are, and so is a platform administrator signed in from anywhere.
 */
async function platformOrgGuard(request: FastifyRequest) {
  if (await isPlatformAdminUser(request)) return;
  const env = loadEnv();
  const org = await prisma.organization.findUnique({ where: { id: request.user.orgId }, select: { slug: true } });
  if (org?.slug !== env.PLATFORM_ORG_SLUG) {
    throw Object.assign(new Error('Platform admin access required'), { statusCode: 403 });
  }
}

const paymentSchema = z.object({
  storeId: z.string().min(1),
  storePassword: z.string().min(1),
  sandbox: z.boolean().default(true),
});

const smsSchema = z.object({
  provider: z.enum(['demo', 'ssl_wireless', 'bulksms_bd']),
  apiKey: z.string().optional(),
  senderId: z.string().min(1),
  apiUrl: z.string().url().optional().or(z.literal('')),
});

const emailSchema = z.object({
  host: z.string().min(1),
  port: z.coerce.number().default(587),
  user: z.string().min(1),
  password: z.string().optional(),
  from: z.string().min(3),
});

/**
 * Who changed which of the platform's integrations, and when. Never the values:
 * they are credentials. Until the guard was fixed a clinic administrator could
 * save these, and nothing recorded that anyone had.
 */
async function auditIntegration(request: FastifyRequest, platformId: string, integration: string) {
  await prisma.auditLog.create({
    data: {
      organizationId: platformId,
      actorId: request.user.sub,
      actorName: request.user.name ?? 'Unknown',
      actorRole: request.user.role,
      action: `integration.${integration}.saved`,
      target: request.user.orgId,
    },
  });
}

export async function integrationRoutes(app: FastifyInstance) {
  // One guard for all 16 endpoints in this file, POST /billing/verify among
  // them. The IP allowlist and the platform-org check stay: a permission says
  // who may configure integrations, not from where.
  const guard = { preHandler: [requirePermission('integration:administer'), assertBackendIpAllowlist, platformOrgGuard] };

  app.get('/integrations', guard, async (request) => {
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    const settings = await getIntegrationSettings(platformId);
    return {
      payment: {
        provider: settings.payment.provider,
        storeId: settings.payment.storeId,
        storeIdMasked: maskSecret(settings.payment.storeId),
        storePasswordMasked: maskSecret(settings.payment.storePassword),
        sandbox: settings.payment.sandbox,
        configured: settings.payment.configured,
      },
      sms: {
        provider: settings.sms.provider,
        senderId: settings.sms.senderId,
        apiUrl: settings.sms.apiUrl,
        apiKeyMasked: maskSecret(settings.sms.apiKey),
        configured: settings.sms.configured,
      },
      email: {
        host: settings.email.host,
        port: settings.email.port,
        user: settings.email.user,
        from: settings.email.from,
        passwordMasked: maskSecret(settings.email.password),
        configured: settings.email.configured,
      },
      storage: settings.storage,
      push: settings.push,
      bkash: settings.bkash,
      nagad: settings.nagad,
      rocket: settings.rocket,
      portwallet: settings.portwallet,
      sslecommerce: settings.sslecommerce,
      ai: settings.ai,
      webhooks: settings.webhooks,
    };
  });

  app.put('/integrations/webhooks', guard, async (request) => {
    const body = z
      .object({
        webhooks: z.array(
          z.object({
            url: z.string().url(),
            events: z.array(
              z.enum([
                'prescription.issued',
                'appointment.confirmed',
                'payment.success',
                'patient.registered',
                'blood.request.created',
                'blood.contact.created',
              ] as const),
            ),
            secret: z.string().optional(),
            enabled: z.boolean().optional(),
          }),
        ),
      })
      .parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveWebhooksIntegration(platformId, body.webhooks);
    await auditIntegration(request, platformId, 'webhooks');
    return { ok: true, message: 'Webhooks saved' };
  });

  app.put('/integrations/ai', guard, async (request) => {
    const body = z.object({ model: z.string().min(3).max(120) }).parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAiIntegration(platformId, { model: body.model });
    await auditIntegration(request, platformId, 'ai');
    return { ok: true, message: 'AI model saved', model: body.model };
  });

  app.put('/integrations/payment', guard, async (request) => {
    const body = paymentSchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await savePaymentIntegration(platformId, {
      provider: 'sslcommerz',
      storeId: body.storeId,
      storePassword: body.storePassword,
      sandbox: body.sandbox,
    });
    await auditIntegration(request, platformId, 'payment');
    return { ok: true, message: 'SSL Commerz credentials saved' };
  });

  app.put('/integrations/sms', guard, async (request) => {
    const body = smsSchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveSmsIntegration(platformId, {
      provider: body.provider,
      apiKey: body.apiKey ?? '',
      senderId: body.senderId,
      apiUrl: body.apiUrl || undefined,
    });
    await auditIntegration(request, platformId, 'sms');
    return { ok: true, message: 'SMS gateway settings saved' };
  });

  app.put('/integrations/email', guard, async (request) => {
    const body = emailSchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    const current = await getIntegrationSettings(platformId);
    const password = body.password && body.password !== 'unchanged' ? body.password : current.email.password;
    if (!password) throw Object.assign(new Error('SMTP password required'), { statusCode: 400 });
    await saveEmailIntegration(platformId, { ...body, password });
    await auditIntegration(request, platformId, 'email');
    return { ok: true, message: 'Email gateway settings saved' };
  });

  app.post('/integrations/email/test', guard, async (request) => {
    const { email } = request.body as { email?: string };
    if (!email) throw Object.assign(new Error('Email required'), { statusCode: 400 });
    const result = await sendEmail(email, 'Connected Care test email', 'Your email gateway is configured correctly.');
    return result;
  });

  const storageSchema = z.object({
    provider: z.enum(['local', 's3', 'r2']),
    bucket: z.string().optional(),
    region: z.string().optional(),
    endpoint: z.string().optional(),
    accessKey: z.string().optional(),
    secretKey: z.string().optional(),
  });

  const pushSchema = z.object({
    provider: z.enum(['demo', 'fcm']),
    serverKey: z.string().optional(),
    serviceAccountJson: z.string().optional(),
    firebaseApiKey: z.string().optional(),
    firebaseAppId: z.string().optional(),
    firebaseMessagingSenderId: z.string().optional(),
    vapidPublicKey: z.string().optional(),
    vapidPrivateKey: z.string().optional(),
  });

  const altPaySchema = z.object({
    enabled: z.boolean(),
    appKey: z.string().optional(),
    appSecret: z.string().optional(),
    sandbox: z.boolean().default(true),
    apiBaseUrl: z.string().optional(),
    pgPublicKey: z.string().optional(),
  });

  app.put('/integrations/storage', guard, async (request) => {
    const body = storageSchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveStorageIntegration(platformId, {
      provider: body.provider,
      bucket: body.bucket ?? '',
      region: body.region ?? '',
      endpoint: body.endpoint,
      accessKey: body.accessKey,
      secretKey: body.secretKey,
    });
    await auditIntegration(request, platformId, 'storage');
    return { ok: true, message: 'Storage settings saved' };
  });

  app.put('/integrations/push', guard, async (request) => {
    const body = pushSchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await savePushIntegration(platformId, body);
    await auditIntegration(request, platformId, 'push');
    return { ok: true, message: 'Push notification settings saved' };
  });

  app.put('/integrations/bkash', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'bkash', body);
    await auditIntegration(request, platformId, 'bkash');
    return { ok: true, message: 'bKash settings saved' };
  });

  app.put('/integrations/nagad', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'nagad', body);
    await auditIntegration(request, platformId, 'nagad');
    return { ok: true, message: 'Nagad settings saved' };
  });

  app.put('/integrations/rocket', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'rocket', body);
    await auditIntegration(request, platformId, 'rocket');
    return { ok: true, message: 'Rocket settings saved' };
  });

  app.put('/integrations/portwallet', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'portwallet', body);
    await auditIntegration(request, platformId, 'portwallet');
    return { ok: true, message: 'PortWallet settings saved' };
  });

  app.put('/integrations/sslecommerce', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'sslecommerce', body);
    await auditIntegration(request, platformId, 'sslecommerce');
    return { ok: true, message: 'SSL Ecommerce settings saved' };
  });

  app.post('/integrations/push/test', guard, async (request) => {
    const { userId, deviceToken, platform } = request.body as {
      userId?: string;
      deviceToken?: string;
      platform?: string;
    };
    const { sendPushNotification, saveUserPushToken } = await import('../services/push.js');
    if (deviceToken && platform) {
      await saveUserPushToken(
        userId ?? request.user.sub,
        request.user.orgId,
        deviceToken,
        platform,
      );
    }
    const sent = await sendPushNotification(
      userId ?? request.user.sub,
      'Connected Care test',
      'Push gateway is configured.',
    );
    return {
      ok: true,
      sent,
      message: sent
        ? 'Push sent'
        : deviceToken
          ? 'Token saved — delivery may require FCM/VAPID configuration'
          : 'Register a device token for live delivery',
    };
  });

  app.post('/integrations/sms/test', guard, async (request) => {
    const { phone, email } = request.body as { phone?: string; email?: string };
    const target = phone ?? email;
    if (!target) throw Object.assign(new Error('Phone or email required'), { statusCode: 400 });
    const result = await sendSms(target, 'Connected Care test message — SMS gateway is working.');
    return result;
  });

  app.post('/billing/verify', guard, async (request) => {
    const { tranId, valId } = z
      .object({ tranId: z.string().trim().min(1).optional(), valId: z.string().trim().min(1).optional() })
      .parse(request.body ?? {});
    if (!tranId && !valId) throw Object.assign(new Error('tranId or valId required'), { statusCode: 400 });

    const payment = tranId ? await prisma.payment.findUnique({ where: { tranId } }) : null;
    if (!payment && tranId) {
      return { found: false, tranId, message: 'No local payment record for this transaction ID' };
    }

    const gateway = valId ? await validateSslCommerzPayment(valId) : null;
    const gatewayStatus = gateway?.status;
    const gatewaySaysPaid = gatewayStatus === 'VALID' || gatewayStatus === 'VALIDATED';
    // Bound to this payment as the IPN is: VALID alone says only that some
    // transaction was paid, so a val_id from another invoice used to mark this
    // one paid. A repeat verification no longer restarts the month.
    const success = payment ? sslCommerzPaymentMatches(gateway, payment) : gatewaySaysPaid;

    if (payment && success) {
      const claimed = await markPaymentSuccess(payment.id, {
        valId: valId ?? payment.valId ?? undefined,
        gatewayPayload: (gateway ?? payment.gatewayPayload) as import('@connected-care/db').Prisma.InputJsonValue,
      });
      if (claimed) await activateSubscription(payment);
    }

    return {
      found: !!payment,
      tranId: payment?.tranId ?? tranId,
      localStatus: payment?.status,
      gateway,
      verified: success,
      message: success
        ? 'Payment verified and subscription updated'
        : payment && gatewaySaysPaid
          ? 'SSL Commerz validated a different transaction or amount'
          : 'Verification did not confirm payment',
    };
  });
}
