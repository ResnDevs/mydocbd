import type { Prisma } from '@connected-care/db';
import { prisma } from '@connected-care/db';
import { getIntegrationSettings, getPlatformOrgId } from './integrations.js';
import { parseServiceAccountJson, sendFcmV1, type FcmServiceAccount } from '../lib/fcm-v1.js';
import { changeOrgSettings } from '../lib/org-settings.js';

export type WebPushSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

type PushDevice = {
  token: string;
  platform: string;
  subscription?: WebPushSubscription;
  at?: string;
};

async function getPushSettings() {
  const platformId = await getPlatformOrgId();
  if (!platformId) return null;
  const settings = await getIntegrationSettings(platformId);
  return settings.push;
}

async function getPushServerKey() {
  const push = await getPushSettings();
  if (push?.provider !== 'fcm' || !push.configured) return null;
  const platformId = await getPlatformOrgId();
  if (!platformId) return null;
  const org = await prisma.organization.findUnique({ where: { id: platformId } });
  const raw = (org?.settings ?? {}) as { integrations?: { push?: { serverKey?: string; serviceAccountJson?: string } } };
  if (raw.integrations?.push?.serviceAccountJson) return null;
  return raw.integrations?.push?.serverKey ?? null;
}

async function getFcmServiceAccount(): Promise<FcmServiceAccount | null> {
  const push = await getPushSettings();
  if (push?.provider !== 'fcm') return null;
  const platformId = await getPlatformOrgId();
  if (!platformId) return null;
  const org = await prisma.organization.findUnique({ where: { id: platformId } });
  const raw = (org?.settings ?? {}) as { integrations?: { push?: { serviceAccountJson?: string } } };
  const json = raw.integrations?.push?.serviceAccountJson;
  if (!json) return null;
  return parseServiceAccountJson(json);
}

async function getVapidKeys() {
  const push = await getPushSettings();
  if (!push?.vapidPublicKey) return null;
  const platformId = await getPlatformOrgId();
  if (!platformId) return null;
  const org = await prisma.organization.findUnique({ where: { id: platformId } });
  const raw = (org?.settings ?? {}) as { integrations?: { push?: { vapidPublicKey?: string; vapidPrivateKey?: string } } };
  const pub = raw.integrations?.push?.vapidPublicKey;
  const priv = raw.integrations?.push?.vapidPrivateKey;
  if (!pub || !priv) return null;
  return { publicKey: pub, privateKey: priv };
}

function mapDbToken(row: { token: string; platform: string; subscription: unknown; updatedAt: Date }): PushDevice {
  return {
    token: row.token,
    platform: row.platform,
    subscription: row.subscription as WebPushSubscription | undefined,
    at: row.updatedAt.toISOString(),
  };
}

async function getLegacyPushTokens(userId: string, orgId: string): Promise<PushDevice[]> {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  const settings = (org?.settings ?? {}) as Record<string, unknown>;
  return (settings[`pushTokens:${userId}`] as PushDevice[] | undefined) ?? [];
}

export async function getUserPushTokens(userId: string): Promise<PushDevice[]> {
  const rows = await prisma.pushToken.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 8 });
  if (rows.length > 0) return rows.map(mapDbToken);

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return [];
  return getLegacyPushTokens(userId, user.organizationId);
}

export async function saveUserPushToken(
  userId: string,
  orgId: string,
  token: string,
  platform: string,
  subscription?: WebPushSubscription,
) {
  await prisma.pushToken.upsert({
    where: { userId_token: { userId, token } },
    create: {
      userId,
      orgId,
      token,
      platform,
      subscription: subscription as Prisma.InputJsonValue | undefined,
    },
    update: {
      platform,
      subscription: subscription as Prisma.InputJsonValue | undefined,
      updatedAt: new Date(),
    },
  });

  await changeOrgSettings(orgId, async (settings) => {
    const key = `pushTokens:${userId}`;
    const list = (settings[key] as PushDevice[]) ?? [];
    const entry: PushDevice = { token, platform, at: new Date().toISOString() };
    if (subscription) entry.subscription = subscription;
    settings[key] = [entry, ...list.filter((d) => d.token !== token)].slice(0, 8);
  });
}

async function sendFcm(serverKey: string, deviceToken: string, title: string, body: string) {
  const res = await fetch('https://fcm.googleapis.com/fcm/send', {
    method: 'POST',
    headers: {
      Authorization: `key=${serverKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      to: deviceToken,
      notification: { title, body },
    }),
  });
  return res.ok;
}

async function sendWebPush(sub: WebPushSubscription, title: string, body: string) {
  const vapid = await getVapidKeys();
  if (!vapid) return false;
  const webpush = await import('web-push');
  webpush.setVapidDetails('mailto:noreply@connectedcare.local', vapid.publicKey, vapid.privateKey);
  await webpush.sendNotification(sub as import('web-push').PushSubscription, JSON.stringify({ title, body }));
  return true;
}

export async function sendPushNotification(userId: string, title: string, body: string) {
  const devices = await getUserPushTokens(userId);
  if (devices.length === 0) return false;

  const serverKey = await getPushServerKey();
  const serviceAccount = await getFcmServiceAccount();
  let sent = false;

  for (const d of devices) {
    try {
      if (d.platform === 'web-push' && d.subscription) {
        sent = (await sendWebPush(d.subscription, title, body)) || sent;
      } else if (serviceAccount && (d.platform === 'android' || d.platform === 'ios')) {
        await sendFcmV1(serviceAccount, d.token, title, body);
        sent = true;
      } else if (serverKey) {
        sent = (await sendFcm(serverKey, d.token, title, body)) || sent;
      }
    } catch (err) {
      console.error('[push] delivery failed', err);
    }
  }
  return sent;
}

/**
 * A push to every device of one user, for the outbox: "sent", "no device" when
 * there is nowhere to send it, and an error when there were devices and none
 * took it -- which the outbox retries. (sendPushNotification, kept for the
 * provider test, swallows failures and only says whether anything went.)
 */
export async function deliverPush(userId: string, title: string, body: string): Promise<string> {
  const devices = await getUserPushTokens(userId);
  if (devices.length === 0) return 'no device';
  const serverKey = await getPushServerKey();
  const serviceAccount = await getFcmServiceAccount();
  const errors: string[] = [];
  let sent = 0;
  for (const d of devices) {
    try {
      if (d.platform === 'web-push' && d.subscription) {
        if (await sendWebPush(d.subscription, title, body)) sent += 1;
        else errors.push('web push is not configured');
      } else if (serviceAccount && (d.platform === 'android' || d.platform === 'ios')) {
        await sendFcmV1(serviceAccount, d.token, title, body);
        sent += 1;
      } else if (serverKey) {
        if (await sendFcm(serverKey, d.token, title, body)) sent += 1;
        else errors.push('FCM refused the message');
      } else {
        errors.push(`no push provider for ${d.platform}`);
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'delivery failed');
    }
  }
  if (sent > 0) return `sent to ${sent} of ${devices.length}`;
  // Devices, but no provider configured at all: nothing a retry can change.
  if (errors.every((e) => e.startsWith('no push provider') || e === 'web push is not configured')) return 'no provider';
  throw new Error(errors.join('; ').slice(0, 500));
}

/**
 * The in-app notification, written now, and its push through the outbox: tried
 * at once and retried by the scheduled job if it fails, instead of lost.
 */
export async function notifyUser(userId: string, cat: string, text: string, meta?: string, href?: string) {
  const n = await prisma.notification.create({
    data: { userId, cat, text, meta: meta ?? null, unread: true, ...(href ? { href } : {}) },
  });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { organizationId: true } });
  const { deliver } = await import('./outbox.js');
  await deliver({ organizationId: user?.organizationId ?? null, eventKey: `push:notification:${n.id}`, channel: 'push', recipient: userId, subject: text, body: meta || text });
}
