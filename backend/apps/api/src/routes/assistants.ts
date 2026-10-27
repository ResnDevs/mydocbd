import type { FastifyInstance } from 'fastify';
import { assistantBloodDonorSchema, assistantContextSchema, inviteAssistantSchema } from '@connected-care/backend-shared';
import { prisma, Prisma } from '@connected-care/db';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';
import { requirePermission, hasPermission } from '../plugins/permissions.js';
import { recordBloodDonationForDonor, syncBloodDonorFromUser } from '../services/blood-support.js';
import { createAndSendAssistantInvite } from '../services/assistant-invite.js';
import { parsePagination } from '../lib/pagination.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';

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
    await assertRefsInOrg(request.user.orgId, { doctorId: body.doctorId, chamberId: body.chamberId });

    const ctx = await prisma.assistantContext.upsert({
      where: { assistantId: profile.id },
      create: { assistantId: profile.id, doctorId: body.doctorId, chamberId: body.chamberId },
      update: { doctorId: body.doctorId, chamberId: body.chamberId },
    });
    return ctx;
  });

  app.get('/assistants/profile', { preHandler: requireRole('assistant') }, async (request, reply) => {
    const profile = await prisma.assistantProfile.findUnique({
      where: { userId: request.user.sub },
      include: { user: true },
    });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Assistant profile not found' } });
    return {
      id: profile.id,
      name: profile.user.name,
      phone: profile.user.phone,
      blood: profile.blood,
      district: profile.district,
      area: profile.area,
      isBloodDonor: profile.isBloodDonor,
      lastDonationAt: profile.lastDonationAt?.toISOString() ?? null,
      donationCount: profile.donationCount,
    };
  });

  app.patch('/assistants/profile', { preHandler: requireRole('assistant') }, async (request, reply) => {
    const body = assistantBloodDonorSchema.parse(request.body);
    const profile = await prisma.assistantProfile.findUnique({
      where: { userId: request.user.sub },
      include: { user: true },
    });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Assistant profile not found' } });
    const updated = await prisma.assistantProfile.update({
      where: { id: profile.id },
      data: {
        ...(body.blood !== undefined && { blood: body.blood }),
        ...(body.district !== undefined && { district: body.district }),
        ...(body.area !== undefined && { area: body.area }),
        ...(body.isBloodDonor !== undefined && { isBloodDonor: body.isBloodDonor }),
        ...(body.lastDonationAt !== undefined && {
          lastDonationAt: body.lastDonationAt ? new Date(body.lastDonationAt) : null,
        }),
      },
    });
    if (body.blood !== undefined || body.isBloodDonor !== undefined) {
      await syncBloodDonorFromUser({
        name: profile.user.name,
        mobile: profile.user.phone,
        bloodGroup: updated.blood ?? body.blood ?? 'O+',
        district: updated.district,
        area: updated.area,
        isBloodDonor: updated.isBloodDonor,
        lastDonationAt: updated.lastDonationAt,
        donationCount: updated.donationCount,
      }).catch(() => undefined);
    }
    return {
      ok: true,
      blood: updated.blood,
      district: updated.district,
      area: updated.area,
      isBloodDonor: updated.isBloodDonor,
      lastDonationAt: updated.lastDonationAt?.toISOString() ?? null,
      donationCount: updated.donationCount,
    };
  });

  app.post('/assistant/blood-donation', { preHandler: requireRole('assistant') }, async (request, reply) => {
    const profile = await prisma.assistantProfile.findUnique({
      where: { userId: request.user.sub },
      include: { user: true },
    });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Assistant profile not found' } });
    if (!profile.isBloodDonor || !profile.blood) {
      return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Register as a blood donor first' } });
    }
    const now = new Date();
    const updated = await prisma.assistantProfile.update({
      where: { id: profile.id },
      data: { lastDonationAt: now, donationCount: { increment: 1 } },
    });
    await syncBloodDonorFromUser({
      name: profile.user.name,
      mobile: profile.user.phone,
      bloodGroup: profile.blood,
      district: profile.district,
      area: profile.area,
      isBloodDonor: true,
      lastDonationAt: now,
      donationCount: updated.donationCount,
    }).catch(() => undefined);
    await recordBloodDonationForDonor(profile.user.phone).catch(() => undefined);
    return {
      ok: true,
      lastDonationAt: updated.lastDonationAt?.toISOString(),
      donationCount: updated.donationCount,
    };
  });

  app.get('/assistants', { preHandler: requirePermission('assistant:read') }, async (request) => {
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    // Without a profile of their own, the caller is asking for every link in
    // the organisation, which is a wider read than assistant:read grants.
    // The old `role !== 'admin'` test stood in for exactly that; say it in
    // permissions so a granted practice manager is not stuck with an empty
    // list the guard already let them past.
    if (!doctor && !(await hasPermission(request, 'user:read'))) return [];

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

  app.post('/assistants/invites', { preHandler: requirePermission('assistant:administer') }, async (request) => {
    const body = inviteAssistantSchema.parse(request.body);
    let doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    // Same reasoning as the list: inviting on behalf of a doctor who is not
    // the caller is organisation-wide staff administration.
    if (!doctor && (await hasPermission(request, 'user:administer'))) {
      doctor = await prisma.doctorProfile.findFirst({ where: { user: { organizationId: request.user.orgId } } });
    }
    if (!doctor) throw Object.assign(new Error('Doctor profile not found'), { statusCode: 404 });

    return createAndSendAssistantInvite({
      organizationId: request.user.orgId,
      doctorId: doctor.id,
      actorId: request.user.sub,
      actorName: request.user.name,
      actorRole: request.user.role,
      name: body.name,
      phone: body.phone,
      email: body.email,
      chamberIds: body.chamberIds,
      perms: body.perms,
    });
  });

  // Still bounded by the caller's own DoctorProfile: an administrator holding
  // assistant:administer reaches the handler and gets a 404, because revoking
  // another clinician's assistant is not implemented. See docs/feature-status.
  app.post('/assistants/:id/revoke', { preHandler: requirePermission('assistant:administer') }, async (request) => {
    const { id } = request.params as { id: string };
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) throw Object.assign(new Error('Doctor profile not found'), { statusCode: 404 });

    await prisma.doctorAssistantLink.updateMany({
      where: { doctorId: doctor.id, assistantId: id },
      data: { status: 'revoked' },
    });
    return { ok: true };
  });

  // Shared with the web Backend Admin console as a bare array -- do NOT wrap
  // this in a paginated object. page/offset are optional and backward-compatible.
  app.get('/audit', { preHandler: requirePermission('audit:read') }, async (request) => {
    const { action, from, to } = request.query as { action?: string; from?: string; to?: string };
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string }, 100);
    const where = {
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
    };
    const logs = await prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, skip: offset });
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

  // Both: reading the trail in the console and extracting it are separate
  // decisions, and the extract leaves the system.
  app.get('/audit/export.csv', { preHandler: requirePermission('audit:read', 'audit:export') }, async (request, reply) => {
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
