import type { FastifyInstance } from 'fastify';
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

async function platformOrgGuard(request: { user: { orgId: string; role: string } }) {
  const env = loadEnv();
  const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
  if (
    org?.slug !== env.PLATFORM_ORG_SLUG &&
    request.user.role !== 'admin' &&
    request.user.role !== 'backend_admin'
  ) {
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
    return { ok: true, message: 'Webhooks saved' };
  });

  app.put('/integrations/ai', guard, async (request) => {
    const body = z.object({ model: z.string().min(3).max(120) }).parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAiIntegration(platformId, { model: body.model });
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
    return { ok: true, message: 'SMS gateway settings saved' };
  });

  app.put('/integrations/email', guard, async (request) => {
    const body = emailSchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    const current = await getIntegrationSettings(platformId);
    const password = body.password && body.password !== 'unchanged' ? body.password : current.email.password;
    if (!password) throw Object.assign(new Error('SMTP password required'), { statusCode: 400 });
    await saveEmailIntegration(platformId, { ...body, password });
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
    return { ok: true, message: 'Storage settings saved' };
  });

  app.put('/integrations/push', guard, async (request) => {
    const body = pushSchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await savePushIntegration(platformId, body);
    return { ok: true, message: 'Push notification settings saved' };
  });

  app.put('/integrations/bkash', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'bkash', body);
    return { ok: true, message: 'bKash settings saved' };
  });

  app.put('/integrations/nagad', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'nagad', body);
    return { ok: true, message: 'Nagad settings saved' };
  });

  app.put('/integrations/rocket', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'rocket', body);
    return { ok: true, message: 'Rocket settings saved' };
  });

  app.put('/integrations/portwallet', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'portwallet', body);
    return { ok: true, message: 'PortWallet settings saved' };
  });

  app.put('/integrations/sslecommerce', guard, async (request) => {
    const body = altPaySchema.parse(request.body);
    const platformId = (await getPlatformOrgId()) ?? request.user.orgId;
    await saveAltPaymentIntegration(platformId, 'sslecommerce', body);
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
    const { tranId, valId } = request.body as { tranId?: string; valId?: string };
    if (!tranId && !valId) throw Object.assign(new Error('tranId or valId required'), { statusCode: 400 });

    let payment = tranId ? await prisma.payment.findUnique({ where: { tranId } }) : null;
    if (!payment && tranId) {
      return { found: false, tranId, message: 'No local payment record for this transaction ID' };
    }

    let gateway: Record<string, unknown> | null = null;
    if (valId) {
      gateway = await validateSslCommerzPayment(valId);
    }

    const gatewayStatus = (gateway as { status?: string })?.status;
    const success = gatewayStatus === 'VALID' || gatewayStatus === 'VALIDATED';

    if (payment && success) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: 'success',
          valId: valId ?? payment.valId,
          paidAt: new Date(),
          gatewayPayload: (gateway ?? payment.gatewayPayload) as import('@connected-care/db').Prisma.InputJsonValue,
        },
      });
      if (payment.planId) {
        const renews = new Date();
        renews.setMonth(renews.getMonth() + 1);
        await prisma.organizationSubscription.upsert({
          where: { organizationId: payment.organizationId },
          create: {
            organizationId: payment.organizationId,
            planId: payment.planId,
            status: 'active',
            renewsAt: renews,
          },
          update: { status: 'active', renewsAt: renews },
        });
      }
    }

    return {
      found: !!payment,
      tranId: payment?.tranId ?? tranId,
      localStatus: payment?.status,
      gateway,
      verified: success,
      message: success ? 'Payment verified and subscription updated' : 'Verification did not confirm payment',
    };
  });
}
