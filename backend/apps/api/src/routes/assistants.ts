import crypto from 'crypto';
import type { FastifyInstance } from 'fastify';
import { assistantContextSchema, inviteAssistantSchema } from '@connected-care/backend-shared';
import { prisma, Prisma } from '@connected-care/db';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';

export async function assistantRoutes(app: FastifyInstance) {
  app.get('/chambers', { preHandler: requireAuth }, async (request) => {
    // A doctor only manages their OWN chambers — never other doctors' in the same org.
    // Admins / assistants / owners see the whole org.
    let doctorScope: { doctorId: string } | undefined;
    if (request.user.role === 'doctor') {
      const profile = await prisma.doctorProfile.findUnique({
        where: { userId: request.user.sub },
        select: { id: true },
      });
      doctorScope = { doctorId: profile?.id ?? '__none__' };
    }
    const chambers = await prisma.chamber.findMany({
      where: { organizationId: request.user.orgId, ...doctorScope },
      include: { organization: { select: { name: true, kind: true, settings: true } } },
    });
    const avatarUrl = (key?: string) => (key ? `/api/v1/avatars/${encodeURIComponent(key)}` : null);
    return chambers.map((c) => {
      const settings = (c.organization.settings ?? {}) as Record<string, unknown>;
      const chamberLogoKey = settings[`logo:chamber:${c.id}`] as string | undefined;
      const orgLogoKey = settings['logo:org'] as string | undefined;
      return {
        id: c.id,
        name: c.name,
        city: c.city,
        address: c.address,
        schedule: c.schedule,
        doctorId: c.doctorId,
        logoUrl: avatarUrl(chamberLogoKey),
        // Identity of the chamber's owning org — the Rx letterhead uses the ORG
        // name+logo for clinic (kind='org') chambers, else the chamber's own.
        orgName: c.organization.name,
        orgKind: c.organization.kind,
        orgLogoUrl: avatarUrl(orgLogoKey),
      };
    });
  });

  app.get('/assistants/links', { preHandler: requireRole('assistant') }, async (request) => {
    const profile = await prisma.assistantProfile.findUnique({
      where: { userId: request.user.sub },
    });
    if (!profile) return [];

    const links = await prisma.doctorAssistantLink.findMany({
      where: { assistantId: profile.id, status: 'active' },
      include: {
        doctor: {
          include: { user: true, chambers: true },
        },
      },
    });

    return links.map((l) => {
      const chamberIds = (l.chamberIds as string[]) ?? [];
      return {
        doctor: {
          id: l.doctorId,
          name: l.doctor.user.name,
          init: l.doctor.init,
          spec: l.doctor.spec,
          grad: l.doctor.grad,
        },
        chambers: l.doctor.chambers
          .filter((c) => chamberIds.length === 0 || chamberIds.includes(c.id))
          .map((c) => ({ id: c.id, name: c.name, city: c.city })),
        link: { perms: l.perms as string[], status: l.status },
      };
    });
  });

  app.get('/assistants/context', { preHandler: requireRole('assistant') }, async (request, reply) => {
    const profile = await prisma.assistantProfile.findUnique({
      where: { userId: request.user.sub },
      include: { context: true },
    });
    if (!profile?.context) {
      return reply.status(404).send({ error: { code: 'NO_CONTEXT', message: 'No active context' } });
    }
    const link = await prisma.doctorAssistantLink.findFirst({
      where: { assistantId: profile.id, doctorId: profile.context.doctorId, status: 'active' },
    });
    return {
      assistantId: profile.id,
      doctorId: profile.context.doctorId,
      chamberId: profile.context.chamberId,
      permissions: (link?.perms as string[]) ?? [],
    };
  });

  app.get('/assistants/prefs', { preHandler: requireRole('assistant', 'admin') }, async (request) => {
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const userPrefs = settings[`assistant:${request.user.sub}`] as { printToken?: boolean; smsReminders?: boolean } | undefined;
    return {
      printToken: userPrefs?.printToken ?? true,
      smsReminders: settings.appointmentReminders !== false,
    };
  });

  app.put('/assistants/prefs', { preHandler: requireRole('assistant', 'admin') }, async (request) => {
    const body = request.body as { printToken?: boolean; smsReminders?: boolean };
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
    settings[`assistant:${request.user.sub}`] = {
      printToken: body.printToken ?? true,
      smsReminders: body.smsReminders ?? true,
    };
    if (body.smsReminders !== undefined) settings.appointmentReminders = body.smsReminders;
    await prisma.organization.update({
      where: { id: request.user.orgId },
      data: { settings: settings as Prisma.InputJsonValue },
    });
    return { ok: true };
  });

  app.put('/assistants/context', { preHandler: requireRole('assistant') }, async (request) => {
    const body = assistantContextSchema.parse(request.body);
    const profile = await prisma.assistantProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) throw Object.assign(new Error('Assistant profile not found'), { statusCode: 404 });

    const ctx = await prisma.assistantContext.upsert({
      where: { assistantId: profile.id },
      create: { assistantId: profile.id, doctorId: body.doctorId, chamberId: body.chamberId },
      update: { doctorId: body.doctorId, chamberId: body.chamberId },
    });
    return ctx;
  });

  app.get('/assistants', { preHandler: requireRole('doctor', 'admin') }, async (request) => {
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor && request.user.role !== 'admin') return [];

    const links = await prisma.doctorAssistantLink.findMany({
      where: doctor ? { doctorId: doctor.id } : { doctor: { user: { organizationId: request.user.orgId } } },
      include: { assistant: { include: { user: true } } },
    });

    return links.map((l) => ({
      assistantId: l.assistantId,
      name: l.assistant.user.name,
      email: l.assistant.user.email,
      chamberIds: l.chamberIds,
      perms: l.perms,
      status: l.status,
    }));
  });

  app.post('/assistants/invites', { preHandler: requireRole('doctor', 'admin') }, async (request) => {
    const body = inviteAssistantSchema.parse(request.body);
    let doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor && request.user.role === 'admin') {
      doctor = await prisma.doctorProfile.findFirst({ where: { user: { organizationId: request.user.orgId } } });
    }
    if (!doctor) throw Object.assign(new Error('Doctor profile not found'), { statusCode: 404 });

    const token = `inv_${crypto.randomBytes(16).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 7 * 86400000);
    const invite = await prisma.assistantInvite.create({
      data: {
        token,
        organizationId: request.user.orgId,
        doctorId: doctor.id,
        phone: body.phone,
        name: body.name,
        chamberIds: body.chamberIds,
        perms: body.perms,
        expiresAt,
      },
    });

    const env = (await import('@connected-care/backend-shared')).loadEnv();
    const inviteUrl = `${env.PUBLIC_WEB_URL.replace(/\/$/, '')}/register?invite=${token}`;

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: 'doctor',
        action: 'assistant.invite',
        target: invite.id,
        detail: `${body.name} · ${inviteUrl}`,
      },
    });

    return { status: 'pending', inviteToken: token, inviteUrl, expiresAt: expiresAt.toISOString() };
  });

  app.post('/assistants/:id/revoke', { preHandler: requireRole('doctor') }, async (request) => {
    const { id } = request.params as { id: string };
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) throw Object.assign(new Error('Doctor profile not found'), { statusCode: 404 });

    await prisma.doctorAssistantLink.updateMany({
      where: { doctorId: doctor.id, assistantId: id },
      data: { status: 'revoked' },
    });
    return { ok: true };
  });

  app.get('/audit', { preHandler: requireRole('admin', 'doctor') }, async (request) => {
    const { limit = '100', action, from, to } = request.query as {
      limit?: string;
      action?: string;
      from?: string;
      to?: string;
    };
    const logs = await prisma.auditLog.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(action ? { action: { contains: action } } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit) || 100, 500),
    });
    return logs.map((l) => ({
      id: l.id,
      at: l.createdAt.toISOString(),
      actorId: l.actorId,
      actorName: l.actorName,
      actorRole: l.actorRole,
      action: l.action,
      target: l.target,
      detail: l.detail,
    }));
  });

  app.get('/audit/export.csv', { preHandler: requireRole('admin', 'doctor') }, async (request, reply) => {
    const { action, from, to } = request.query as { action?: string; from?: string; to?: string };
    const logs = await prisma.auditLog.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(action ? { action: { contains: action } } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 2000,
    });
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      'at,actor,role,action,detail',
      ...logs.map((l) =>
        [l.createdAt.toISOString(), l.actorName, l.actorRole, l.action, l.detail ?? '']
          .map((c) => esc(String(c)))
          .join(','),
      ),
    ];
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="audit-log.csv"');
    return rows.join('\n');
  });
}
