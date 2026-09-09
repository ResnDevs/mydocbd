import { prisma, Prisma } from '@connected-care/db';
import { loadEnv } from '@connected-care/backend-shared';
import { describeLlm, isLlmConfigured } from './llm.js';

export interface PaymentIntegration {
  provider: 'sslcommerz';
  storeId: string;
  storePassword: string;
  sandbox: boolean;
}

export interface SmsIntegration {
  provider: 'demo' | 'ssl_wireless' | 'bulksms_bd';
  apiKey: string;
  senderId: string;
  apiUrl?: string;
}

export interface EmailIntegration {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
}

export interface StorageIntegration {
  provider: 'local' | 's3' | 'r2';
  bucket: string;
  region: string;
  accessKey?: string;
  secretKey?: string;
  endpoint?: string;
}

export interface PushIntegration {
  provider: 'demo' | 'fcm';
  serverKey?: string;
  serviceAccountJson?: string;
  firebaseApiKey?: string;
  firebaseAppId?: string;
  firebaseMessagingSenderId?: string;
  vapidPublicKey?: string;
  vapidPrivateKey?: string;
}

export interface AltPaymentIntegration {
  enabled: boolean;
  appKey?: string;
  appSecret?: string;
  sandbox?: boolean;
  /** Nagad Payment Gateway RSA public key (PEM) */
  pgPublicKey?: string;
  /** DBBL Rocket / PortWallet / SSL Ecommerce API base URL override */
  apiBaseUrl?: string;
}

/** Aggregator/wallet gateways that share the AltPaymentIntegration shape. */
export type AltPaymentProvider = 'bkash' | 'nagad' | 'rocket' | 'portwallet' | 'sslecommerce';

export interface AiIntegration {
  model: string;
}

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

export interface WebhookIntegration {
  url: string;
  events: WebhookEvent[];
  secret?: string;
  enabled?: boolean;
}

type OrgSettings = {
  appointmentReminders?: boolean;
  integrations?: {
    payment?: Partial<PaymentIntegration>;
    sms?: Partial<SmsIntegration>;
    email?: Partial<EmailIntegration>;
    storage?: Partial<StorageIntegration>;
    push?: Partial<PushIntegration>;
    ai?: Partial<AiIntegration>;
    webhooks?: WebhookIntegration[];
    bkash?: Partial<AltPaymentIntegration>;
    nagad?: Partial<AltPaymentIntegration>;
    rocket?: Partial<AltPaymentIntegration>;
    portwallet?: Partial<AltPaymentIntegration>;
    sslecommerce?: Partial<AltPaymentIntegration>;
  };
};

const DEFAULT_AI_MODEL = 'claude-3-5-haiku-20241022';

export async function getPlatformOrgId() {
  const env = loadEnv();
  const org = await prisma.organization.findFirst({ where: { slug: env.PLATFORM_ORG_SLUG } });
  return org?.id ?? null;
}

export async function getIntegrationSettings(orgId: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  const env = loadEnv();
  const payment = settings.integrations?.payment;
  const sms = settings.integrations?.sms;
  const email = settings.integrations?.email;

  return {
    payment: {
      provider: 'sslcommerz' as const,
      storeId: payment?.storeId ?? env.SSLCOMMERZ_STORE_ID ?? '',
      storePassword: payment?.storePassword ?? env.SSLCOMMERZ_STORE_PASSWORD ?? '',
      sandbox: payment?.sandbox ?? env.SSLCOMMERZ_SANDBOX !== 'false',
      configured: Boolean(
        (payment?.storeId ?? env.SSLCOMMERZ_STORE_ID) && (payment?.storePassword ?? env.SSLCOMMERZ_STORE_PASSWORD),
      ),
    },
    sms: {
      provider: sms?.provider ?? 'demo',
      apiKey: sms?.apiKey ?? '',
      senderId: sms?.senderId ?? 'MyDocBD',
      apiUrl: sms?.apiUrl ?? '',
      configured: sms?.provider !== 'demo' && Boolean(sms?.apiKey),
    },
    email: {
      host: email?.host ?? env.SMTP_HOST ?? '',
      port: email?.port ?? env.SMTP_PORT ?? 587,
      user: email?.user ?? env.SMTP_USER ?? '',
      password: email?.password ?? env.SMTP_PASSWORD ?? '',
      from: email?.from ?? env.EMAIL_FROM ?? 'MyDocBD <noreply@mydocbd.resndevs.com>',
      configured: Boolean((email?.host ?? env.SMTP_HOST) && (email?.user ?? env.SMTP_USER)),
    },
    storage: {
      provider: settings.integrations?.storage?.provider ?? 'local',
      bucket: settings.integrations?.storage?.bucket ?? '',
      region: settings.integrations?.storage?.region ?? '',
      endpoint: settings.integrations?.storage?.endpoint ?? '',
      accessKeyMasked: maskSecret(settings.integrations?.storage?.accessKey ?? ''),
      configured: (settings.integrations?.storage?.provider ?? 'local') === 'local' || Boolean(settings.integrations?.storage?.bucket),
    },
    push: {
      provider: settings.integrations?.push?.provider ?? 'demo',
      serverKeyMasked: maskSecret(settings.integrations?.push?.serverKey ?? ''),
      vapidPublicKey: settings.integrations?.push?.vapidPublicKey ?? '',
      firebaseApiKey: settings.integrations?.push?.firebaseApiKey ?? '',
      firebaseAppId: settings.integrations?.push?.firebaseAppId ?? '',
      firebaseMessagingSenderId: settings.integrations?.push?.firebaseMessagingSenderId ?? '',
      serviceAccountConfigured: Boolean(settings.integrations?.push?.serviceAccountJson),
      configured:
        (settings.integrations?.push?.provider === 'fcm' &&
          (Boolean(settings.integrations?.push?.serverKey) || Boolean(settings.integrations?.push?.serviceAccountJson))) ||
        Boolean(settings.integrations?.push?.vapidPublicKey && settings.integrations?.push?.vapidPrivateKey),
    },
    bkash: {
      enabled: settings.integrations?.bkash?.enabled ?? false,
      sandbox: settings.integrations?.bkash?.sandbox ?? true,
      appKeyMasked: maskSecret(settings.integrations?.bkash?.appKey ?? ''),
      configured: Boolean(settings.integrations?.bkash?.appKey && settings.integrations?.bkash?.appSecret),
    },
    nagad: {
      enabled: settings.integrations?.nagad?.enabled ?? false,
      sandbox: settings.integrations?.nagad?.sandbox ?? true,
      appKeyMasked: maskSecret(settings.integrations?.nagad?.appKey ?? ''),
      configured: Boolean(settings.integrations?.nagad?.appKey && settings.integrations?.nagad?.appSecret),
    },
    rocket: {
      enabled: settings.integrations?.rocket?.enabled ?? false,
      sandbox: settings.integrations?.rocket?.sandbox ?? true,
      appKeyMasked: maskSecret(settings.integrations?.rocket?.appKey ?? ''),
      configured: Boolean(settings.integrations?.rocket?.appKey && settings.integrations?.rocket?.appSecret),
    },
    portwallet: {
      enabled: settings.integrations?.portwallet?.enabled ?? false,
      sandbox: settings.integrations?.portwallet?.sandbox ?? true,
      appKeyMasked: maskSecret(settings.integrations?.portwallet?.appKey ?? ''),
      configured: Boolean(settings.integrations?.portwallet?.appKey && settings.integrations?.portwallet?.appSecret),
    },
    sslecommerce: {
      enabled: settings.integrations?.sslecommerce?.enabled ?? false,
      sandbox: settings.integrations?.sslecommerce?.sandbox ?? true,
      appKeyMasked: maskSecret(settings.integrations?.sslecommerce?.appKey ?? ''),
      configured: Boolean(settings.integrations?.sslecommerce?.appKey && settings.integrations?.sslecommerce?.appSecret),
    },
    ai: {
      model: settings.integrations?.ai?.model ?? env.LLM_MODEL ?? env.ANTHROPIC_MODEL ?? DEFAULT_AI_MODEL,
      configured: isLlmConfigured(),
      // Surfaced so an operator can see WHERE inference runs. Under Bangladesh's
      // PDPA 2026 that is a compliance fact, not a detail.
      ...(describeLlm() ?? { provider: 'none', endpoint: '—', selfHosted: false }),
    },
    webhooks: (settings.integrations?.webhooks ?? []).map((w) => ({
      url: w.url,
      events: w.events ?? [],
      enabled: w.enabled !== false,
      secretMasked: maskSecret(w.secret ?? ''),
    })),
  };
}

export async function getAiModel(orgId?: string | null) {
  if (orgId) {
    const settings = await getIntegrationSettings(orgId);
    return settings.ai.model;
  }
  const env = loadEnv();
  return env.LLM_MODEL ?? env.ANTHROPIC_MODEL ?? DEFAULT_AI_MODEL;
}

async function mergeOrgSettings(orgId: string, patch: Partial<OrgSettings>) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const current = (org?.settings as OrgSettings) ?? {};
  const next = {
    ...current,
    ...patch,
    integrations: { ...current.integrations, ...patch.integrations },
  };
  await prisma.organization.update({
    where: { id: orgId },
    data: { settings: next as unknown as Prisma.InputJsonValue },
  });
  return getIntegrationSettings(orgId);
}

export async function savePaymentIntegration(orgId: string, data: PaymentIntegration) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  await mergeOrgSettings(orgId, { integrations: { ...settings.integrations, payment: data } });
  return getIntegrationSettings(orgId);
}

export async function saveSmsIntegration(orgId: string, data: SmsIntegration) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  await mergeOrgSettings(orgId, { integrations: { ...settings.integrations, sms: data } });
  return getIntegrationSettings(orgId);
}

export async function saveEmailIntegration(orgId: string, data: EmailIntegration) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  await mergeOrgSettings(orgId, { integrations: { ...settings.integrations, email: data } });
  return getIntegrationSettings(orgId);
}

export async function saveStorageIntegration(orgId: string, data: StorageIntegration) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  const prev = settings.integrations?.storage;
  await mergeOrgSettings(orgId, {
    integrations: {
      ...settings.integrations,
      storage: {
        ...data,
        accessKey: data.accessKey && data.accessKey !== 'unchanged' ? data.accessKey : prev?.accessKey,
        secretKey: data.secretKey && data.secretKey !== 'unchanged' ? data.secretKey : prev?.secretKey,
      },
    },
  });
  return getIntegrationSettings(orgId);
}

export async function saveWebhooksIntegration(orgId: string, webhooks: WebhookIntegration[]) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  const prev = settings.integrations?.webhooks ?? [];
  const merged = webhooks.map((w, i) => ({
    ...w,
    secret: w.secret && w.secret !== 'unchanged' ? w.secret : prev[i]?.secret,
  }));
  await mergeOrgSettings(orgId, { integrations: { ...settings.integrations, webhooks: merged } });
  return getIntegrationSettings(orgId);
}

export async function saveAiIntegration(orgId: string, data: AiIntegration) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  await mergeOrgSettings(orgId, { integrations: { ...settings.integrations, ai: data } });
  return getIntegrationSettings(orgId);
}

export async function savePushIntegration(orgId: string, data: PushIntegration) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  const prev = settings.integrations?.push;
  await mergeOrgSettings(orgId, {
    integrations: {
      ...settings.integrations,
      push: {
        ...data,
        serverKey: data.serverKey && data.serverKey !== 'unchanged' ? data.serverKey : prev?.serverKey,
        serviceAccountJson:
          data.serviceAccountJson && data.serviceAccountJson !== 'unchanged' ? data.serviceAccountJson : prev?.serviceAccountJson,
        vapidPrivateKey: data.vapidPrivateKey && data.vapidPrivateKey !== 'unchanged' ? data.vapidPrivateKey : prev?.vapidPrivateKey,
      },
    },
  });
  return getIntegrationSettings(orgId);
}

export async function saveAltPaymentIntegration(orgId: string, provider: AltPaymentProvider, data: AltPaymentIntegration) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  const prev = settings.integrations?.[provider];
  await mergeOrgSettings(orgId, {
    integrations: {
      ...settings.integrations,
      [provider]: {
        ...data,
        appKey: data.appKey && data.appKey !== 'unchanged' ? data.appKey : prev?.appKey,
        appSecret: data.appSecret && data.appSecret !== 'unchanged' ? data.appSecret : prev?.appSecret,
        pgPublicKey: data.pgPublicKey && data.pgPublicKey !== 'unchanged' ? data.pgPublicKey : prev?.pgPublicKey,
        apiBaseUrl: data.apiBaseUrl && data.apiBaseUrl !== 'unchanged' ? data.apiBaseUrl : prev?.apiBaseUrl,
      },
    },
  });
  return getIntegrationSettings(orgId);
}

export async function setAppointmentReminders(orgId: string, enabled: boolean) {
  await mergeOrgSettings(orgId, { appointmentReminders: enabled });
}

export async function getStorageCredentials() {
  const platformId = await getPlatformOrgId();
  if (!platformId) return { provider: 'local' as const, bucket: '', region: '', endpoint: '', accessKey: '', secretKey: '' };
  const org = await prisma.organization.findUnique({ where: { id: platformId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  const st = settings.integrations?.storage;
  return {
    provider: (st?.provider ?? 'local') as StorageIntegration['provider'],
    bucket: st?.bucket ?? '',
    region: st?.region ?? '',
    endpoint: st?.endpoint ?? '',
    accessKey: st?.accessKey ?? '',
    secretKey: st?.secretKey ?? '',
  };
}

export async function getAltPaymentCredentials(provider: AltPaymentProvider) {
  const platformId = await getPlatformOrgId();
  if (!platformId) return null;
  const org = await prisma.organization.findUnique({ where: { id: platformId } });
  const settings = (org?.settings as OrgSettings) ?? {};
  const cfg = settings.integrations?.[provider];
  if (!cfg?.appKey || !cfg?.appSecret) return null;
  return {
    appKey: cfg.appKey,
    appSecret: cfg.appSecret,
    sandbox: cfg.sandbox ?? true,
    enabled: cfg.enabled ?? false,
    pgPublicKey: cfg.pgPublicKey,
    apiBaseUrl: cfg.apiBaseUrl,
  };
}

export function maskSecret(value: string) {
  if (!value) return '';
  if (value.length <= 4) return '••••';
  return '••••' + value.slice(-4);
}
