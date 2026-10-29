import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '@connected-care/db';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { computeAvailability, isTimeBookable, lockAppointmentTime } from '../lib/availability.js';
import { notifyUser } from '../services/push.js';
import { dispatchWebhook } from '../services/webhooks.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';

const hhmm = z.string().regex(/^\d{2}:\d{2}$/);

/** Resolve the doctorProfile id a request acts for: the doctor themselves, or the
 *  doctor an assistant is linked to via their context. */
async function actingDoctorId(userId: string, role: string): Promise<string | null> {
  if (role === 'doctor') {
    const p = await prisma.doctorProfile.findUnique({ where: { userId }, select: { id: true } });
    return p?.id ?? null;
  }
  if (role === 'assistant') {
    const a = await prisma.assistantProfile.findUnique({ where: { userId }, include: { context: true } });
    return a?.context?.doctorId ?? null;
  }
  return null;
}

export async function availabilityRoutes(app: FastifyInstance) {
  // ---- Doctor/assistant: recurring weekly windows ----
  app.get('/me/availability', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const doctorId = await actingDoctorId(request.user.sub, request.user.role);
    if (!doctorId) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No doctor context' } });
    const { chamberId } = request.query as { chamberId?: string };
    const rows = await prisma.doctorAvailability.findMany({
      where: { doctorId, ...(chamberId ? { chamberId } : {}) },
      orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      chamberId: r.chamberId,
      weekday: r.weekday,
      startTime: r.startTime,
      endTime: r.endTime,
      slotMinutes: r.slotMinutes,
      active: r.active,
    }));
  });

  /** Replace all recurring windows for a chamber in one call. */
  app.put('/me/availability', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const body = z
      .object({
        chamberId: z.string(),
        windows: z
          .array(z.object({ weekday: z.number().int().min(0).max(6), startTime: hhmm, endTime: hhmm, slotMinutes: z.number().int().min(5).max(120).default(20) }))
          .max(50),
      })
      .parse(request.body);
    const doctorId = await actingDoctorId(request.user.sub, request.user.role);
    if (!doctorId) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No doctor context' } });
    const chamber = await prisma.chamber.findFirst({ where: { id: body.chamberId, organizationId: request.user.orgId } });
    if (!chamber) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });

    await prisma.$transaction([
      prisma.doctorAvailability.deleteMany({ where: { doctorId, chamberId: body.chamberId } }),
      ...body.windows.map((w) =>
        prisma.doctorAvailability.create({
          data: {
            organizationId: request.user.orgId,
            doctorId,
            chamberId: body.chamberId,
            weekday: w.weekday,
            startTime: w.startTime,
            endTime: w.endTime,
            slotMinutes: w.slotMinutes,
          },
        }),
      ),
    ]);
    return reply.status(200).send({ ok: true, count: body.windows.length });
  });

  // ---- Doctor/assistant: per-date overrides (leave / holiday / special) ----
  app.get('/me/day-overrides', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const doctorId = await actingDoctorId(request.user.sub, request.user.role);
    if (!doctorId) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No doctor context' } });
    const { from, to } = request.query as { from?: string; to?: string };
    const fromD = from ? new Date(from) : new Date();
    const toD = to ? new Date(to) : new Date(Date.now() + 60 * 86400000);
    const rows = await prisma.doctorDayOverride.findMany({
      where: { doctorId, date: { gte: fromD, lte: toD } },
      orderBy: { date: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      date: r.date.toISOString().slice(0, 10),
      status: r.status,
      note: r.note,
      startTime: r.startTime,
      endTime: r.endTime,
    }));
  });

  app.put('/me/day-overrides', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const body = z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        status: z.enum(['unavailable', 'on_leave', 'emergency_leave', 'holiday', 'special']),
        note: z.string().trim().max(200).optional(),
        startTime: hhmm.optional(),
        endTime: hhmm.optional(),
        slotMinutes: z.number().int().min(5).max(120).optional(),
      })
      .parse(request.body);
    const doctorId = await actingDoctorId(request.user.sub, request.user.role);
    if (!doctorId) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No doctor context' } });

    const date = new Date(`${body.date}T00:00:00.000Z`);
    const row = await prisma.doctorDayOverride.upsert({
      where: { doctorId_date: { doctorId, date } },
      create: {
        organizationId: request.user.orgId,
        doctorId,
        date,
        status: body.status,
        note: body.note,
        startTime: body.startTime,
        endTime: body.endTime,
        slotMinutes: body.slotMinutes,
      },
      update: { status: body.status, note: body.note, startTime: body.startTime, endTime: body.endTime, slotMinutes: body.slotMinutes },
    });
    return reply.status(200).send({ id: row.id });
  });

  app.delete('/me/day-overrides/:id', { preHandler: requirePermission('availability:manage') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const doctorId = await actingDoctorId(request.user.sub, request.user.role);
    const existing = await prisma.doctorDayOverride.findFirst({ where: { id, doctorId: doctorId ?? '__none__' } });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Override not found' } });
    await prisma.doctorDayOverride.delete({ where: { id } });
    return { ok: true };
  });

  // ---- Anyone signed in (incl. patient): computed availability for a doctor ----
  app.get('/doctors/:doctorId/availability', { preHandler: requireAuth }, async (request, reply) => {
    const { doctorId } = request.params as { doctorId: string };
    const { chamberId, from, to } = request.query as { chamberId?: string; from?: string; to?: string };
    // Scope to caller's org.
    const doc = await prisma.doctorProfile.findFirst({ where: { id: doctorId, user: { organizationId: request.user.orgId } } });
    if (!doc) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found' } });
    const fromD = from ? new Date(from) : new Date();
    const toD = to ? new Date(to) : new Date(Date.now() + 27 * 86400000);
    const days = await computeAvailability({ doctorId, chamberId, from: fromD, to: toD });
    // Patients only need the booking-relevant view: drop booked slot internals into counts.
    return days;
  });

  // ---- Patient: book a computed (virtual) time slot ----
  app.post('/me/appointments/book-time', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = z
      .object({
        doctorId: z.string(),
        chamberId: z.string(),
        startsAt: z.string().datetime(),
        reason: z.string().trim().max(500).optional(),
        initialDiagnosis: z.string().trim().max(500).optional(),
        forFamilyName: z.string().trim().max(80).optional(),
        forFamilyRelation: z.string().trim().max(40).optional(),
      })
      .parse(request.body);
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });

    const chamber = await prisma.chamber.findFirst({ where: { id: body.chamberId, organizationId: request.user.orgId } });
    if (!chamber) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });
    await assertRefsInOrg(request.user.orgId, { doctorId: body.doctorId });

    const startsAt = new Date(body.startsAt);
    if (!(await isTimeBookable({ doctorId: body.doctorId, chamberId: body.chamberId, startsAt }))) {
      return reply.status(409).send({ error: { code: 'SLOT_TAKEN', message: 'That time is no longer available' } });
    }

    // Materialise the slot as booked and create the appointment, with the
    // clash check inside the same lock: checked outside it, every patient
    // booking this time at once saw it free.
    const appointment = await prisma.$transaction(async (tx) => {
      await lockAppointmentTime(tx, body.doctorId, body.chamberId, startsAt);
      const clash = await tx.appointmentSlot.findFirst({
        where: { doctorId: body.doctorId, chamberId: body.chamberId, startsAt, booked: true },
      });
      if (clash) return null;
      await tx.appointmentSlot.create({
        data: {
          organizationId: request.user.orgId,
          doctorId: body.doctorId,
          chamberId: body.chamberId,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 20 * 60000),
          booked: true,
        },
      });
      return tx.appointment.create({
        data: {
          patientId: profile.patientId,
          doctorId: body.doctorId,
          chamberId: body.chamberId,
          slotAt: startsAt,
          status: 'confirmed',
          meta: chamber.name,
          initialDiagnosis: body.initialDiagnosis,
          forFamilyName: body.forFamilyName,
          forFamilyRelation: body.forFamilyRelation,
        },
      });
    });
    if (!appointment) return reply.status(409).send({ error: { code: 'SLOT_TAKEN', message: 'That time was just booked' } });

    await prisma.notification.create({
      data: {
        userId: request.user.sub,
        cat: 'appt',
        text: 'Appointment confirmed',
        meta: `${chamber.name} · ${startsAt.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
        unread: true,
      },
    });
    const doc = await prisma.doctorProfile.findUnique({ where: { id: body.doctorId }, select: { userId: true } });
    if (doc?.userId) {
      const title = body.forFamilyName ? `Booked for ${body.forFamilyName}` : 'New appointment booked';
      await notifyUser(doc.userId, 'appt', title, `${chamber.name} · ${startsAt.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`).catch(() => undefined);
    }
    void dispatchWebhook(request.user.orgId, 'appointment.confirmed', {
      patientId: profile.patientId,
      doctorId: body.doctorId,
      chamberId: body.chamberId,
      slotAt: startsAt.toISOString(),
    });

    return reply.status(201).send({ id: appointment.id, slotAt: startsAt.toISOString(), chamberName: chamber.name, status: 'confirmed' });
  });
}
