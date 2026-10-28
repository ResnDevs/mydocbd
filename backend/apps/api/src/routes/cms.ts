import type { FastifyInstance } from 'fastify';
import { cmsRevertSchema, contentQuerySchema, contentUpdateSchema, featureFlagsSchema, settingsUpdateSchema, themeUpdateSchema } from '@connected-care/backend-shared';
import { prisma, type Prisma } from '@connected-care/db';
import { resolveContent, resolveTheme } from '../services/cms.js';
import { requirePermission } from '../plugins/permissions.js';
import { editableSettings, mergeEditableSettings } from '../lib/org-settings.js';

export async function cmsRoutes(app: FastifyInstance) {
  app.get('/content', async (request) => {
    const q = contentQuerySchema.parse(request.query);
    const keys = q.keys?.split(',').filter(Boolean);
    const entries = await resolveContent(q.locale, undefined, q.namespace, keys);
    return { entries };
  });

  app.get('/theme', async (request) => {
    const { orgSlug } = request.query as { orgSlug?: string };
    let orgId: string | undefined;
    if (orgSlug) {
      const org = await prisma.organization.findUnique({ where: { slug: orgSlug } });
      orgId = org?.id;
    }
    return resolveTheme(orgId);
  });

  app.get('/admin/content', { preHandler: requirePermission('content:read') }, async (request) => {
    const q = contentQuerySchema.parse(request.query);
    const entries = await resolveContent(q.locale, request.user.orgId, q.namespace);
    return { entries };
  });

  app.put('/admin/content/:key', { preHandler: requirePermission('content:administer') }, async (request) => {
    const { key } = request.params as { key: string };
    const body = contentUpdateSchema.parse(request.body);
    const existing = await prisma.contentEntry.findUnique({
      where: {
        organizationId_locale_key: {
          organizationId: request.user.orgId,
          locale: body.locale,
          key,
        },
      },
    });
    if (existing) {
      const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
      const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
      const histKey = `cmsHistory:${body.locale}:${key}`;
      const revisions = (settings[histKey] as Array<{ version: number; value: string; savedAt: string }>) ?? [];
      revisions.unshift({ version: existing.version, value: existing.value, savedAt: new Date().toISOString() });
      settings[histKey] = revisions.slice(0, 20);
      await prisma.organization.update({
        where: { id: request.user.orgId },
        data: { settings: settings as Prisma.InputJsonValue },
      });
    }
    const entry = await prisma.contentEntry.upsert({
      where: {
        organizationId_locale_key: {
          organizationId: request.user.orgId,
          locale: body.locale,
          key,
        },
      },
      create: {
        organizationId: request.user.orgId,
        locale: body.locale,
        key,
        value: body.value,
        type: body.type ?? 'text',
      },
      update: { value: body.value, type: body.type ?? 'text', version: { increment: 1 } },
    });
    return { entry };
  });

  app.get('/admin/content/:key/history', { preHandler: requirePermission('content:read') }, async (request) => {
    const { key } = request.params as { key: string };
    const { locale = 'en' } = request.query as { locale?: string };
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const histKey = `cmsHistory:${locale}:${key}`;
    const revisions = (settings[histKey] as Array<{ version: number; value: string; savedAt: string }>) ?? [];
    const current = await prisma.contentEntry.findUnique({
      where: {
        organizationId_locale_key: { organizationId: request.user.orgId, locale, key },
      },
    });
    return { currentVersion: current?.version ?? 0, revisions };
  });

  app.post('/admin/content/:key/revert', { preHandler: requirePermission('content:administer') }, async (request) => {
    const { key } = request.params as { key: string };
    const { locale, version } = cmsRevertSchema.parse(request.body);
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const histKey = `cmsHistory:${locale}:${key}`;
    const revisions = (settings[histKey] as Array<{ version: number; value: string; savedAt: string }>) ?? [];
    const target = revisions.find((r) => r.version === version);
    if (!target) throw Object.assign(new Error('Revision not found'), { statusCode: 404 });
    const entry = await prisma.contentEntry.upsert({
      where: {
        organizationId_locale_key: { organizationId: request.user.orgId, locale, key },
      },
      create: { organizationId: request.user.orgId, locale, key, value: target.value },
      update: { value: target.value, version: { increment: 1 } },
    });
    return { entry };
  });

  app.get('/admin/settings', { preHandler: requirePermission('org:read') }, async (request) => {
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId }, select: { settings: true } });
    return { settings: editableSettings(org?.settings) };
  });

  app.put('/admin/settings', { preHandler: requirePermission('org:administer') }, async (request) => {
    const body = settingsUpdateSchema.parse(request.body);
    const current = await prisma.organization.findUnique({ where: { id: request.user.orgId }, select: { settings: true } });
    const org = await prisma.organization.update({
      where: { id: request.user.orgId },
      data: { settings: mergeEditableSettings(current?.settings, body.settings) as Prisma.InputJsonValue },
    });
    return { settings: editableSettings(org.settings) };
  });

  app.get('/admin/theme', { preHandler: requirePermission('org:read') }, async (request) => {
    return resolveTheme(request.user.orgId);
  });

  app.put('/admin/theme', { preHandler: requirePermission('org:administer') }, async (request) => {
    const body = themeUpdateSchema.parse(request.body);
    const org = await prisma.organization.update({
      where: { id: request.user.orgId },
      data: { themeTokens: body.tokens as Prisma.InputJsonValue },
    });
    return org.themeTokens;
  });

  app.get('/admin/feature-flags', { preHandler: requirePermission('org:read') }, async (request) => {
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    return { flags: org?.featureFlags ?? {} };
  });

  app.put('/admin/feature-flags', { preHandler: requirePermission('org:administer') }, async (request) => {
    const { flags } = featureFlagsSchema.parse(request.body);
    const org = await prisma.organization.update({
      where: { id: request.user.orgId },
      data: { featureFlags: flags as Prisma.InputJsonValue },
    });
    return { flags: org.featureFlags };
  });
}
