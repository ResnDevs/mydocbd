import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { getIntegrationSettings, getPlatformOrgId } from '../services/integrations.js';
import { parseServiceAccountJson } from '../lib/fcm-v1.js';

export async function pushRoutes(app: FastifyInstance) {
  app.get('/push/config', async () => {
    const platformId = await getPlatformOrgId();
    if (!platformId) {
      return { enabled: false, vapidPublicKey: null, fcm: false, native: null };
    }
    const settings = await getIntegrationSettings(platformId);
    const org = await prisma.organization.findUnique({ where: { id: platformId } });
    const pushRaw = ((org?.settings ?? {}) as {
      integrations?: { push?: { serviceAccountJson?: string; firebaseApiKey?: string; firebaseAppId?: string; firebaseMessagingSenderId?: string } };
    }).integrations?.push;
    const account = pushRaw?.serviceAccountJson ? parseServiceAccountJson(pushRaw.serviceAccountJson) : null;
    const hasVapid = Boolean(settings.push.vapidPublicKey);
    const hasFcm = settings.push.provider === 'fcm' && settings.push.configured;
    const native =
      account && pushRaw?.firebaseApiKey && pushRaw.firebaseAppId && pushRaw.firebaseMessagingSenderId
        ? {
            apiKey: pushRaw.firebaseApiKey,
            projectId: account.project_id,
            appId: pushRaw.firebaseAppId,
            messagingSenderId: pushRaw.firebaseMessagingSenderId,
          }
        : null;
    return {
      enabled: hasVapid || hasFcm,
      vapidPublicKey: settings.push.vapidPublicKey || null,
      fcm: hasFcm,
      native,
    };
  });
}
