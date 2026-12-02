import crypto from 'crypto';
import { buildPasswordFields } from '../services/auth.js';
import { z } from 'zod';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma, UserRole } from '@connected-care/db';
import { adminCreateDoctorSchema, adminCreateStaffSchema, adminInviteAssistantSchema, chamberCreateSchema,
  chamberPatchSchema, drugCreateSchema, loadEnv } from '@connected-care/backend-shared';
import { effectivePermissions, effectivePermissionsFor, requirePermission } from '../plugins/permissions.js';
import { parsePagination, paginatedResponse } from '../lib/pagination.js';
import { createAndSendAssistantInvite } from '../services/assistant-invite.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';
import { branchForCreate, branchWhere } from '../lib/branch-scope.js';
import { editableSettings } from '../lib/org-settings.js';

const userPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
  active: z.boolean().optional(),
});

/**
 * An account's email is how it is recovered: /auth/forgot-password mails a
 * reset link to it. Rewriting someone's email is therefore signing in as
 * them, and user:administer let a clinic administrator do that to anyone in
 * the clinic: the owner, or a doctor, issuing prescriptions under that
 * doctor's name and BMDC registration. An administrator may still create a
 * doctor account of their own; what this refuses is becoming an existing
 * person. The test is the one role delegation uses (docs/decisions/0010):
 * the caller must already hold everything the account holds.
 *
 * The owner's account, and a platform account, are not an administrator's to
 * change at all; switching them off locked the owner out of their own clinic.
 */
async function assertMayEdit(request: FastifyRequest, target: { id: string; role: string }, opts: { contact: boolean }) {
  if ((target.role === 'org_owner' || target.role === 'backend_admin') && request.user.role !== target.role) {
    throw Object.assign(new Error("An owner's or platform account cannot be changed by an administrator"), { statusCode: 403 });
  }
  if (!opts.contact) return;
  const mine = (await effectivePermissions(request)).permissions;
  const theirs = (await effectivePermissionsFor({ sub: target.id, role: target.role })).permissions;
  const beyond = [...theirs].filter((k) => !mine.has(k));
  if (beyond.length) {
    throw Object.assign(
      new Error(`You cannot change the email of an account that holds permissions you do not: ${beyond.join(', ')}`),
      { statusCode: 403 },
    );
  }
}

export async function adminMgmtRoutes(app: FastifyInstance) {
  app.get('/admin/organization', { preHandler: requirePermission('org:read') }, async (request) => {
    const org = await prisma.organization.findUnique({
      where: { id: request.user.orgId },
      include: { subscription: true, _count: { select: { users: true, patients: true, chambers: true } } },
    });
    if (!org) throw Object.assign(new Error('Organization not found'), { statusCode: 404 });
    return {
      id: org.id,
      slug: org.slug,
      name: org.name,
      supportPhone: org.supportPhone,
      timezone: org.timezone,
      settings: editableSettings(org.settings),
      themeTokens: org.themeTokens,
      featureFlags: org.featureFlags,
      counts: org._count,
      subscription: org.subscription,
    };
  });

  app.patch('/admin/organization', { preHandler: requirePermission('org:administer') }, async (request) => {
    const body = z
      .object({
        name: z.string().trim().min(1).max(160).optional(),
        supportPhone: z.string().trim().max(40).optional(),
        timezone: z.string().trim().min(1).max(64).optional(),
      })
      .parse(request.body ?? {});
    const org = await prisma.organization.update({
      where: { id: request.user.orgId },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.supportPhone !== undefined && { supportPhone: body.supportPhone }),
        ...(body.timezone !== undefined && { timezone: body.timezone }),
      },
    });
    // Returned the whole row, settings included -- see lib/org-settings.ts.
    return { id: org.id, slug: org.slug, name: org.name, supportPhone: org.supportPhone, timezone: org.timezone };
  });

  app.post('/admin/doctors', { preHandler: requirePermission('user:administer') }, async (request, reply) => {
    const body = adminCreateDoctorSchema.parse(request.body);
    const existing = await prisma.user.findFirst({
      where: { organizationId: request.user.orgId, phone: body.phone, role: UserRole.doctor },
    });
    if (existing) {
      return reply.status(409).send({ error: { code: 'DUPLICATE', message: 'A doctor with this phone already exists in your clinic' } });
    }

    const init = body.name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const pwd = await buildPasswordFields(body.password);

    const user = await prisma.user.create({
      data: {
        organizationId: request.user.orgId,
        phone: body.phone,
        ...pwd,
        role: UserRole.doctor,
        name: body.name,
        email: body.email,
        doctorProfile: {
          create: {
            spec: body.specialty,
            bmdc: body.bmdc,
            init,
            grad: 'linear-gradient(135deg, #8CB9F3, #252B60)',
          },
        },
      },
      include: { doctorProfile: true },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: 'admin',
        action: 'doctor.create',
        target: user.doctorProfile!.id,
        detail: body.name,
      },
    });

    return reply.status(201).send({
      id: user.doctorProfile!.id,
      userId: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      spec: user.doctorProfile!.spec,
    });
  });

  app.post('/admin/staff', { preHandler: requirePermission('user:administer') }, async (request, reply) => {
    const body = adminCreateStaffSchema.parse(request.body);

    let presetRole: { id: string; slug: string | null; name: string; baseRole: UserRole | null; permissions: Array<{ permission: { key: string } }> } | null = null;
    if (body.presetSlug) {
      const { permissions: callerPerms } = await effectivePermissions(request);
      if (!callerPerms.has('role:administer')) {
        return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'role:administer is required to assign a role preset' } });
      }
      presetRole = await prisma.accessRole.findFirst({
        where: { slug: body.presetSlug, preset: true, active: true },
        include: { permissions: { select: { permission: { select: { key: true } } } } },
      });
      if (!presetRole || presetRole.slug?.startsWith('legacy_')) {
        return reply.status(400).send({ error: { code: 'BAD_ROLE', message: 'Unknown or non-assignable role preset' } });
      }
      const hasPlatform = presetRole.permissions.some((p) => p.permission.key.startsWith('platform:'));
      if (hasPlatform && !callerPerms.has('platform:administer')) {
        return reply.status(403).send({ error: { code: 'NOT_DELEGABLE', message: 'Platform permissions cannot be conferred by a facility' } });
      }
    }

    const portalRole: UserRole =
      presetRole?.baseRole && ['admin', 'assistant', 'lab_tech'].includes(presetRole.baseRole)
        ? presetRole.baseRole
        : (body.role as UserRole);

    const existing = await prisma.user.findFirst({
      where: { organizationId: request.user.orgId, phone: body.phone, role: portalRole },
    });
    if (existing) {
      return reply.status(409).send({ error: { code: 'DUPLICATE', message: `A ${portalRole} account with this phone already exists` } });
    }

    const init = body.name
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'ST';
    const pwd = await buildPasswordFields(body.password);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          organizationId: request.user.orgId,
          phone: body.phone,
          ...pwd,
          role: portalRole,
          name: body.name,
          email: body.email,
          ...(portalRole === UserRole.assistant
            ? {
                assistantProfile: {
                  create: {
                    init,
                    grad: 'linear-gradient(135deg, #A6CCC1, #3F7A68)',
                  },
                },
              }
            : {}),
        },
      });
      if (presetRole) {
        await tx.userAccessRole.create({
          data: {
            userId: created.id,
            roleId: presetRole.id,
            grantedById: request.user.sub,
            reason: 'Assigned on hospital staff creation',
          },
        });
      }
      return created;
    });

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: request.user.role,
        action: 'staff.create',
        target: user.id,
        detail: presetRole ? `${body.name} · ${presetRole.name} (${portalRole})` : `${body.name} · ${portalRole}`,
      },
    });

    return reply.status(201).send({
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      presetSlug: presetRole?.slug ?? null,
      presetName: presetRole?.name ?? null,
    });
  });

  app.post('/admin/staff/invites', { preHandler: requirePermission('user:administer') }, async (request, reply) => {
    const body = adminInviteAssistantSchema.parse(request.body);
    const doctor = await prisma.doctorProfile.findFirst({
      where: { id: body.doctorId, user: { organizationId: request.user.orgId } },
    });
    if (!doctor) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found in your organization' } });
    }

    return reply.status(201).send(
      await createAndSendAssistantInvite({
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
      }),
    );
  });

  app.patch('/admin/doctors/:id', { preHandler: requirePermission('user:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as { name?: string; spec?: string; bmdc?: string; active?: boolean };
    const doctor = await prisma.doctorProfile.findFirst({
      where: { id, user: { organizationId: request.user.orgId } },
      include: { user: true },
    });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found' } });

    if (body.name !== undefined || body.active !== undefined) {
      await prisma.user.update({
        where: { id: doctor.userId },
        data: {
          ...(body.name !== undefined && { name: body.name }),
          ...(body.active !== undefined && { active: body.active }),
        },
      });
    }
    const updated = await prisma.doctorProfile.update({
      where: { id },
      data: {
        ...(body.spec !== undefined && { spec: body.spec }),
        ...(body.bmdc !== undefined && { bmdc: body.bmdc }),
      },
      include: { user: { select: { id: true, name: true, phone: true, email: true, active: true } } },
    });
    return {
      id: updated.id,
      name: updated.user.name,
      phone: updated.user.phone,
      email: updated.user.email,
      active: updated.user.active,
      spec: updated.spec,
      bmdc: updated.bmdc,
    };
  });

  app.delete('/admin/doctors/:id', { preHandler: requirePermission('user:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const doctor = await prisma.doctorProfile.findFirst({
      where: { id, user: { organizationId: request.user.orgId } },
    });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found' } });
    await prisma.user.update({ where: { id: doctor.userId }, data: { active: false } });
    return reply.status(204).send();
  });

  app.get('/admin/doctors', { preHandler: requirePermission('user:read') }, async (request) => {
    const doctors = await prisma.doctorProfile.findMany({
      where: { user: { organizationId: request.user.orgId } },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true, active: true } },
        chambers: { select: { id: true, name: true, city: true } },
        subscription: { include: { plan: { select: { name: true } } } },
        _count: { select: { assistantLinks: true } },
      },
    });
    const ACTIVE = new Set(['active', 'trialing']);
    return doctors.map((d) => ({
      id: d.id,
      userId: d.userId,
      name: d.user.name,
      phone: d.user.phone,
      email: d.user.email,
      active: d.user.active,
      spec: d.spec,
      bmdc: d.bmdc,
      chambers: d.chambers,
      assistantCount: d._count.assistantLinks,
      subscription: {
        // No row yet → trialing (new doctors start active until admin sets billing).
        status: d.subscription?.status ?? 'trialing',
        active: ACTIVE.has(d.subscription?.status ?? 'trialing'),
        planId: d.subscription?.planId ?? null,
        planName: d.subscription?.plan?.name ?? null,
        renewsAt: d.subscription?.renewsAt?.toISOString() ?? null,
        note: d.subscription?.note ?? null,
      },
    }));
  });

  app.patch('/admin/doctors/:id/subscription', { preHandler: requirePermission('org:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        status: z.enum(['active', 'trialing', 'past_due', 'cancelled']),
        planId: z.string().nullable().optional(),
        renewsAt: z.string().nullable().optional(),
        note: z.string().max(500).nullable().optional(),
      })
      .parse(request.body);

    const doctor = await prisma.doctorProfile.findFirst({
      where: { id, user: { organizationId: request.user.orgId } },
      include: { user: { select: { name: true } } },
    });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found' } });

    if (body.planId) {
      const plan = await prisma.subscriptionPlan.findUnique({ where: { id: body.planId } });
      if (!plan) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Plan not found' } });
    }

    const renews = body.renewsAt !== undefined ? (body.renewsAt ? new Date(body.renewsAt) : null) : undefined;
    const sub = await prisma.doctorSubscription.upsert({
      where: { doctorId: id },
      create: {
        doctorId: id,
        status: body.status,
        planId: body.planId ?? null,
        renewsAt: renews ?? null,
        note: body.note ?? null,
        updatedById: request.user.sub,
      },
      update: {
        status: body.status,
        ...(body.planId !== undefined && { planId: body.planId }),
        ...(renews !== undefined && { renewsAt: renews }),
        ...(body.note !== undefined && { note: body.note }),
        updatedById: request.user.sub,
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: 'admin',
        action: 'doctor.subscription.update',
        target: id,
        detail: `${doctor.user.name} → ${body.status}${body.note ? ` (${body.note})` : ''}`,
      },
    }).catch(() => undefined);

    return { ok: true, status: sub.status };
  });

  app.get('/admin/prescriptions', { preHandler: requirePermission('prescription:read') }, async (request) => {
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string });
    const where = { patient: { organizationId: request.user.orgId } };
    const [rx, total] = await Promise.all([
      prisma.prescription.findMany({
        where,
        include: {
          patient: { select: { id: true, name: true } },
          lines: true,
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.prescription.count({ where }),
    ]);
    const items = rx.map((p) => ({
      id: p.id,
      patientId: p.patientId,
      patientName: p.patient.name,
      doctorId: p.doctorId,
      dx: p.dx,
      status: p.status,
      issuedAt: p.issuedAt,
      createdAt: p.createdAt,
      lineCount: p.lines.length,
      lines: p.lines,
    }));
    return paginatedResponse(items, total, limit, offset);
  });

  app.patch('/admin/users/:id', { preHandler: requirePermission('user:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = userPatchSchema.parse(request.body);
    const user = await prisma.user.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    if (user.id !== request.user.sub) await assertMayEdit(request, user, { contact: body.email !== undefined });
    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.email !== undefined && { email: body.email }),
        ...(body.active !== undefined && { active: body.active }),
      },
    });
    return { id: updated.id, name: updated.name, email: updated.email, role: updated.role, active: updated.active };
  });

  app.get('/admin/chambers', { preHandler: requirePermission('chamber:read') }, async (request) => {
    const chambers = await prisma.chamber.findMany({
      where: { organizationId: request.user.orgId, ...(await branchWhere(request)) },
      include: { doctor: { include: { user: { select: { name: true } } } } },
      orderBy: { name: 'asc' },
    });
    return chambers.map((c) => ({
      id: c.id,
      name: c.name,
      city: c.city,
      address: c.address,
      schedule: c.schedule,
      doctorId: c.doctorId,
      doctorName: c.doctor?.user.name ?? null,
    }));
  });

  app.post('/admin/chambers', { preHandler: requirePermission('chamber:administer') }, async (request, reply) => {
    const body = chamberCreateSchema.parse(request.body);
    await assertRefsInOrg(request.user.orgId, { doctorId: body.doctorId });
    const chamber = await prisma.chamber.create({
      data: {
        organizationId: request.user.orgId,
        branchId: await branchForCreate(request, (request.body as { branchId?: string } | null)?.branchId),
        name: body.name,
        city: body.city,
        address: body.address,
        schedule: body.schedule,
        doctorId: body.doctorId,
      },
    });
    await prisma.queueState.create({ data: { chamberId: chamber.id } });
    return reply.status(201).send(chamber);
  });

  app.patch('/admin/chambers/:id', { preHandler: requirePermission('chamber:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    // Was an unchecked `request.body as {...}` cast: a numeric or object doctorId
    // reached the database layer, and nothing confirmed the doctor's tenant.
    const body = chamberPatchSchema.parse(request.body);
    const existing = await prisma.chamber.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });
    // The chamber was checked; the doctor it is being assigned to was not.
    await assertRefsInOrg(request.user.orgId, { doctorId: body.doctorId });
    const chamber = await prisma.chamber.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.city !== undefined && { city: body.city }),
        ...(body.address !== undefined && { address: body.address }),
        ...(body.schedule !== undefined && { schedule: body.schedule }),
        ...(body.doctorId !== undefined && { doctorId: body.doctorId }),
      },
    });
    return chamber;
  });

  app.delete('/admin/chambers/:id', { preHandler: requirePermission('chamber:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.chamber.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });
    await prisma.chamber.delete({ where: { id } });
    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Admin',
        actorRole: 'admin',
        action: 'chamber.deleted',
        target: id,
        detail: existing.name,
      },
    });
    return { ok: true };
  });

  app.get('/admin/export/patients.csv', { preHandler: requirePermission('patient:export') }, async (request, reply) => {
    const patients = await prisma.patient.findMany({
      where: { organizationId: request.user.orgId },
      orderBy: { name: 'asc' },
    });
    const header = 'id,name,phone,age,sex,blood\n';
    const rows = patients.map((p) => `${p.id},"${p.name.replace(/"/g, '""')}",${p.phone},${p.age},${p.sex},${p.blood}`).join('\n');
    return reply.header('Content-Type', 'text/csv').header('Content-Disposition', 'attachment; filename=patients.csv').send(header + rows);
  });

  app.get('/admin/export/prescriptions.csv', { preHandler: requirePermission('report:export') }, async (request, reply) => {
    const rx = await prisma.prescription.findMany({
      where: { patient: { organizationId: request.user.orgId } },
      include: { patient: { select: { name: true } }, lines: true },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });
    const header = 'id,patient,status,dx,lineCount,issuedAt\n';
    const rows = rx
      .map((r) => `${r.id},"${r.patient.name.replace(/"/g, '""')}",${r.status},"${(r.dx ?? '').replace(/"/g, '""')}",${r.lines.length},${r.issuedAt?.toISOString() ?? ''}`)
      .join('\n');
    return reply.header('Content-Type', 'text/csv').header('Content-Disposition', 'attachment; filename=prescriptions.csv').send(header + rows);
  });

  app.post('/admin/drugs', { preHandler: requirePermission('medicine:administer') }, async (request, reply) => {
    const body = drugCreateSchema.parse(request.body);
    const drug = await prisma.drug.create({
      data: {
        organizationId: request.user.orgId,
        name: body.name,
        generic: body.generic,
        strength: body.strength,
        form: body.form,
        manufacturer: body.manufacturer,
        priceBdt: body.priceBdt,
      },
    });
    return reply.status(201).send(drug);
  });

  app.patch('/admin/drugs/:id', { preHandler: requirePermission('medicine:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    // This was `request.body as Partial<{...}>` -- a type annotation, checked by
    // nothing at runtime -- and the whole body went to prisma.drug.update below.
    // A clinic administrator could send organizationId: null to publish a
    // private drug into every clinic's catalogue, or another clinic's id to plant
    // one in theirs. The schema declares no organizationId, and zod drops keys
    // it does not declare.
    const body = drugCreateSchema.partial().parse(request.body);
    const existing = await prisma.drug.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Org drug not found or read-only global entry' } });
    const drug = await prisma.drug.update({ where: { id }, data: body });
    return drug;
  });

  app.delete('/admin/drugs/:id', { preHandler: requirePermission('medicine:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.drug.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Org drug not found or read-only global entry' } });
    await prisma.drug.delete({ where: { id } });
    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: request.user.role,
        action: 'drug.deleted',
        target: id,
        detail: existing.name,
      },
    });
    return { ok: true };
  });

  app.get('/admin/api-map', { preHandler: requirePermission('org:read') }, async () => ({
    groups: [
      {
        name: 'Auth & security',
        endpoints: [
          'POST /auth/login',
          'POST /auth/2fa/complete',
          'GET /auth/2fa/status',
          'POST /auth/otp/verify',
          'GET /auth/me',
        ],
      },
      {
        name: 'Clinical',
        endpoints: [
          'GET /patients',
          'GET /patients/search',
          'GET /patients/:id/vitals/history',
          'POST /patients/:id/vitals',
          'GET /patients/:id/messages',
          'POST /patients/:id/messages',
          'GET /prescriptions',
          'POST /prescriptions/:id/issue',
          'POST /prescriptions/:id/void',
          'GET /clinical-docs/referrals',
        ],
      },
      {
        name: 'Queue & appointments',
        endpoints: [
          'GET /queue/state',
          'POST /queue/check-in',
          'GET /appointments',
          'GET /appointment-slots',
          'POST /appointments/:id/cancel',
          'POST /appointments/:id/reschedule',
          'GET /appointments/:id/teleconsult',
        ],
      },
      {
        name: 'Patient app (/me)',
        endpoints: [
          'GET /me',
          'GET /me/queue',
          'GET /me/appointments',
          'POST /me/appointments/request',
          'GET /me/messages',
          'GET /me/record-shares',
        ],
      },
      {
        name: 'Platform & integrations',
        endpoints: [
          'GET /integrations',
          'PUT /integrations/webhooks',
          'PUT /integrations/ai',
          'GET /platform/organizations',
          'GET /platform/patients',
          'GET /platform/prescriptions',
          'GET /platform/reports',
          'GET /platform/export/patients.csv',
          'GET /platform/export/prescriptions.csv',
          'GET /platform/messages',
          'POST /platform/notifications/broadcast',
          'POST /platform/drugs/import',
          'PATCH /platform/drugs/:id',
          'GET /search',
          'GET /patients/:id/family',
        ],
      },
      {
        name: 'Messaging & AI',
        endpoints: ['GET /messages/inbox', 'POST /ai/chat', 'GET /record-shares/lookup', 'POST /record-shares/import'],
      },
      {
        name: 'Billing',
        endpoints: [
          'GET /billing/payments',
          'GET /billing/payments/:id/receipt',
          'GET /platform/payments/:id/receipt',
          'GET /desk/billing/:appointmentId/receipt',
        ],
      },
    ],
  }));
}
