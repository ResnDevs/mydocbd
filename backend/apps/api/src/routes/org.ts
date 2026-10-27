import { buildPasswordFields } from '../services/auth.js';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { prisma, Prisma, UserRole } from '@connected-care/db';
import { requirePermission } from '../plugins/permissions.js';
import { getOrgSubscriptionState } from '../lib/subscription.js';
import { saveUpload } from '../services/storage.js';
import { notifyUser } from '../services/push.js';

const createOrgDoctorSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(20),
  // Only required when creating a brand-new doctor; ignored when attaching an existing one.
  password: z.string().min(6).max(72).optional(),
  email: z.string().email().optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  specialty: z.string().trim().min(2).max(80),
  bmdc: z.string().trim().max(40).optional(),
  // A doctor must have at least one chamber on creation.
  chamber: z.object({
    name: z.string().trim().min(2).max(120),
    city: z.string().trim().min(2).max(80),
    address: z.string().trim().min(2).max(200),
    schedule: z.string().trim().min(2).max(120),
  }),
});

async function orgBill(orgId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { id: true, name: true, kind: true, seatLimit: true, pricePerSeatBdt: true },
  });
  if (!org) throw Object.assign(new Error('Organization not found'), { statusCode: 404 });
  // A doctor belongs to the org via a chamber; a billable seat = a distinct doctor
  // with at least one ACTIVE chamber here. Works for both home-org doctors and
  // doctors whose primary account lives in another org (shared via a chamber).
  const activeRows = await prisma.chamber.findMany({
    where: { organizationId: orgId, active: true, doctorId: { not: null } },
    select: { doctorId: true },
    distinct: ['doctorId'],
  });
  const activeDoctors = activeRows.length;
  const sub = await getOrgSubscriptionState(orgId);
  return {
    org,
    activeDoctors,
    pricePerSeatBdt: org.pricePerSeatBdt,
    monthlyTotalBdt: activeDoctors * org.pricePerSeatBdt,
    seatLimit: org.seatLimit,
    seatsLeft: Math.max(0, org.seatLimit - activeDoctors),
    subscription: sub,
  };
}

/** Organization-owner portal. Scoped strictly to the caller's own organization. */
export async function orgRoutes(app: FastifyInstance) {
  app.get('/org/overview', { preHandler: requirePermission('org:read') }, async (request) => {
    const bill = await orgBill(request.user.orgId);
    const doctors = await prisma.user.count({ where: { organizationId: request.user.orgId, role: UserRole.doctor } });
    const patients = await prisma.patient.count({ where: { organizationId: request.user.orgId } });
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId }, select: { settings: true } });
    const logoKey = ((org?.settings ?? {}) as Record<string, unknown>)['logo:org'] as string | undefined;
    return {
      ...bill,
      totalDoctors: doctors,
      totalPatients: patients,
      logoUrl: logoKey ? `/api/v1/avatars/${encodeURIComponent(logoKey)}` : null,
    };
  });

  app.get('/org/activity', { preHandler: requirePermission('report:read') }, async (request) => {
    const orgId = request.user.orgId;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);
    const monthStart = new Date(startOfDay.getFullYear(), startOfDay.getMonth(), 1);

    const todayAppts = await prisma.appointment.count({
      where: { patient: { organizationId: orgId }, slotAt: { gte: startOfDay, lte: endOfDay } },
    });
    const pendingRequests = await prisma.appointmentRequest.count({
      where: { patient: { organizationId: orgId }, status: 'pending' },
    });
    const waitlist = await prisma.appointmentRequest.count({
      where: { patient: { organizationId: orgId }, status: 'pending', source: 'waitlist' },
    });
    const rxThisMonth = await prisma.prescription.count({
      where: {
        patient: { organizationId: orgId },
        status: 'issued',
        issuedAt: { gte: monthStart },
      },
    });
    const completedToday = await prisma.appointment.count({
      where: {
        patient: { organizationId: orgId },
        status: 'completed',
        slotAt: { gte: startOfDay, lte: endOfDay },
      },
    });
    const cancelledToday = await prisma.appointment.count({
      where: {
        patient: { organizationId: orgId },
        status: 'cancelled',
        slotAt: { gte: startOfDay, lte: endOfDay },
      },
    });

    const doctorRows = await prisma.chamber.findMany({
      where: { organizationId: orgId, doctorId: { not: null } },
      select: {
        doctorId: true,
        name: true,
        doctor: { select: { id: true, spec: true, user: { select: { name: true, active: true } } } },
      },
      distinct: ['doctorId'],
      take: 40,
    });

    // Two grouped queries for the whole table, not two per doctor.
    //
    // This loop used to await twice per row, in sequence: a forty-doctor
    // organisation made eighty serial round trips to render one page. Grouping
    // makes it two regardless of size, and a doctor with no appointments simply
    // misses from the map rather than needing a query to discover a zero.
    const doctorIds = doctorRows.map((r) => r.doctorId).filter((id): id is string => Boolean(id));

    const [visitRows, rxRows] = await Promise.all([
      doctorIds.length
        ? prisma.appointment.groupBy({
            by: ['doctorId'],
            where: { doctorId: { in: doctorIds }, patient: { organizationId: orgId } },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      doctorIds.length
        ? prisma.prescription.groupBy({
            by: ['doctorId'],
            where: { doctorId: { in: doctorIds }, status: 'issued', issuedAt: { gte: monthStart } },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const visitsByDoctor = new Map(visitRows.map((r) => [r.doctorId, r._count._all]));
    const rxByDoctor = new Map(rxRows.map((r) => [r.doctorId, r._count._all]));

    const doctors = [];
    for (const row of doctorRows) {
      if (!row.doctorId || !row.doctor) continue;
      doctors.push({
        id: row.doctorId,
        name: row.doctor.user.name,
        spec: row.doctor.spec,
        active: row.doctor.user.active,
        chamber: row.name,
        visits: visitsByDoctor.get(row.doctorId) ?? 0,
        prescriptionsThisMonth: rxByDoctor.get(row.doctorId) ?? 0,
      });
    }

    return {
      todayAppts,
      pendingRequests,
      waitlist,
      rxThisMonth,
      completedToday,
      cancelledToday,
      doctors,
    };
  });

  app.post('/org/announcements', { preHandler: requirePermission('org:administer') }, async (request, reply) => {
    const body = z
      .object({
        title: z.string().trim().min(2).max(120),
        message: z.string().trim().min(2).max(1000),
        audience: z.enum(['all', 'doctor', 'assistant', 'patient', 'admin']).default('all'),
      })
      .parse(request.body);

    const where =
      body.audience === 'all'
        ? { organizationId: request.user.orgId, active: true }
        : { organizationId: request.user.orgId, active: true, role: body.audience as UserRole };

    const users = await prisma.user.findMany({ where, select: { id: true }, take: 2000 });
    let sent = 0;
    for (const u of users) {
      await prisma.notification.create({
        data: {
          userId: u.id,
          cat: 'announcement',
          text: body.title,
          meta: body.message,
          unread: true,
        },
      });
      await notifyUser(u.id, 'announcement', body.title, body.message).catch(() => undefined);
      sent += 1;
    }
    return reply.send({ ok: true, sent });
  });

  // Organization logo — shown on prescriptions issued by its doctors.
  app.post('/org/logo', { preHandler: requirePermission('org:administer') }, async (request, reply) => {
    const data = await request.file();
    if (!data) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Logo image required' } });
    const storageKey = await saveUpload(await data.toBuffer(), data.filename);
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
    settings['logo:org'] = storageKey;
    await prisma.organization.update({ where: { id: request.user.orgId }, data: { settings: settings as Prisma.InputJsonValue } });
    return { ok: true, logoUrl: `/api/v1/avatars/${encodeURIComponent(storageKey)}` };
  });

  app.get('/org/billing', { preHandler: requirePermission('ledger:read') }, async (request) => {
    return orgBill(request.user.orgId);
  });

  app.get('/org/doctors', { preHandler: requirePermission('user:read') }, async (request) => {
    const orgId = request.user.orgId;
    // Membership is by chamber: every doctor who runs a chamber in this org, including
    // doctors whose primary account lives elsewhere (added as an extra chamber).
    const chambers = await prisma.chamber.findMany({
      where: { organizationId: orgId, doctorId: { not: null } },
      include: { doctor: { include: { user: true } } },
      orderBy: { name: 'asc' },
    });
    const byDoctor = new Map<
      string,
      {
        id: string;
        userId: string;
        name: string;
        phone: string;
        email: string | null;
        spec: string;
        homeOrgId: string;
        external: boolean;
        active: boolean;
        chambers: { id: string; name: string; city: string; active: boolean }[];
      }
    >();
    for (const c of chambers) {
      if (!c.doctor) continue;
      const u = c.doctor.user;
      const key = c.doctor.id;
      let row = byDoctor.get(key);
      if (!row) {
        row = {
          id: c.doctor.id,
          userId: u.id,
          name: u.name,
          phone: u.phone,
          email: u.email,
          spec: c.doctor.spec,
          homeOrgId: u.organizationId,
          external: u.organizationId !== orgId,
          active: false,
          chambers: [],
        };
        byDoctor.set(key, row);
      }
      row.chambers.push({ id: c.id, name: c.name, city: c.city, active: c.active });
      if (c.active) row.active = true;
    }
    return [...byDoctor.values()];
  });

  app.post('/org/doctors', { preHandler: requirePermission('user:administer') }, async (request, reply) => {
    const body = createOrgDoctorSchema.parse(request.body);
    const bill = await orgBill(request.user.orgId);
    if (bill.activeDoctors >= bill.seatLimit) {
      return reply
        .status(409)
        .send({ error: { code: 'SEAT_LIMIT', message: `Doctor limit reached (${bill.seatLimit}). Contact the platform to raise it.` } });
    }
    const orgId = request.user.orgId;
    const chamberData = {
      organizationId: orgId,
      name: body.chamber.name,
      city: body.chamber.city,
      address: body.chamber.address,
      schedule: body.chamber.schedule,
    };

    // Phone may already belong to a registered doctor (their own practice or another
    // clinic). In that case we attach a NEW chamber to their EXISTING account instead
    // of creating a duplicate — one login, chambers across orgs.
    const existingDoctor = await prisma.user.findFirst({
      where: { phone: body.phone, role: UserRole.doctor, doctorProfile: { isNot: null } },
      include: { doctorProfile: { include: { chambers: true } } },
      orderBy: { createdAt: 'asc' },
    });

    if (existingDoctor?.doctorProfile) {
      const profile = existingDoctor.doctorProfile;
      const alreadyHere = profile.chambers.find((c) => c.organizationId === orgId);
      if (alreadyHere) {
        return reply
          .status(409)
          .send({ error: { code: 'DUPLICATE', message: 'This doctor already has a chamber in your organization' } });
      }
      const chamber = await prisma.chamber.create({ data: { ...chamberData, doctorId: profile.id } });
      await prisma.auditLog.create({
        data: {
          organizationId: orgId,
          actorId: request.user.sub,
          actorName: request.user.name,
          actorRole: 'org_owner',
          action: 'org.doctor.attach',
          target: profile.id,
          detail: `${existingDoctor.name} (${body.phone}) → ${chamber.name}`,
        },
      });
      return reply.status(201).send({
        id: profile.id,
        userId: existingDoctor.id,
        name: existingDoctor.name,
        phone: existingDoctor.phone,
        spec: profile.spec,
        merged: true,
        external: existingDoctor.organizationId !== orgId,
        chambers: [{ id: chamber.id, name: chamber.name }],
      });
    }

    if (!body.password) {
      return reply
        .status(400)
        .send({ error: { code: 'PASSWORD_REQUIRED', message: 'Set a password for the new doctor account' } });
    }

    const init = body.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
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
            chambers: {
              create: {
                organizationId: request.user.orgId,
                name: body.chamber.name,
                city: body.chamber.city,
                address: body.chamber.address,
                schedule: body.chamber.schedule,
              },
            },
          },
        },
      },
      include: { doctorProfile: { include: { chambers: true } } },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: 'org_owner',
        action: 'org.doctor.create',
        target: user.doctorProfile!.id,
        detail: body.name,
      },
    });

    return reply.status(201).send({
      id: user.doctorProfile!.id,
      userId: user.id,
      name: user.name,
      phone: user.phone,
      spec: user.doctorProfile!.spec,
      chambers: user.doctorProfile!.chambers.map((c) => ({ id: c.id, name: c.name })),
    });
  });

  // Suspend / reactivate a doctor's seat in THIS org — flips their chambers here on/off.
  // Soft: keeps history, frees a billed seat, and never disables the doctor's global
  // account (they may practise in another org).
  app.patch('/org/doctors/:id/active', { preHandler: requirePermission('user:administer') }, async (request, reply) => {
    const orgId = request.user.orgId;
    const { id } = request.params as { id: string };
    const active = Boolean((request.body as { active?: boolean }).active);
    const profile = await prisma.doctorProfile.findFirst({
      where: { id, chambers: { some: { organizationId: orgId } } },
      include: { user: true },
    });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found in your organization' } });

    if (active) {
      // Reactivating consumes a seat — make sure one is free first.
      const bill = await orgBill(orgId);
      const hasActiveHere = await prisma.chamber.count({ where: { organizationId: orgId, doctorId: id, active: true } });
      if (!hasActiveHere && bill.activeDoctors >= bill.seatLimit) {
        return reply
          .status(409)
          .send({ error: { code: 'SEAT_LIMIT', message: `Doctor limit reached (${bill.seatLimit}).` } });
      }
    }

    await prisma.chamber.updateMany({ where: { organizationId: orgId, doctorId: id }, data: { active } });
    await prisma.auditLog.create({
      data: {
        organizationId: orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: 'org_owner',
        action: active ? 'org.doctor.activate' : 'org.doctor.deactivate',
        target: id,
        detail: profile.user.name,
      },
    });
    return { ok: true, active };
  });
}
