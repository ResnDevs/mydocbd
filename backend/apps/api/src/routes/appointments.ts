import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  appointmentRequestSchema,
  staffAppointmentRequestSchema,
} from '@connected-care/backend-shared';
import { prisma } from '@connected-care/db';
import { requireAuth, requireRole, requireActiveSubscription } from '../plugins/auth-guard.js';
import { ownPatientNarrowing } from '../lib/record-access.js';
import { requirePermission } from '../plugins/permissions.js';
import { getTeleconsultRoom } from '../services/teleconsult.js';
import { notifyUser } from '../services/push.js';
import { dispatchWebhook } from '../services/webhooks.js';
import { parsePagination, paginatedResponse } from '../lib/pagination.js';
import { assertRefsInOrg } from '../lib/chamber-scope.js';
import { lockAppointmentTime } from '../lib/availability.js';

async function notifyClinicStaff(opts: { orgId: string; doctorId: string; title: string; body: string }) {
  const doctor = await prisma.doctorProfile.findUnique({ where: { id: opts.doctorId }, select: { userId: true } });
  const userIds = new Set<string>();
  if (doctor?.userId) userIds.add(doctor.userId);
  const admins = await prisma.user.findMany({
    where: { organizationId: opts.orgId, role: 'admin', active: true },
    select: { id: true },
  });
  for (const a of admins) userIds.add(a.id);
  await Promise.all([...userIds].map((userId) => notifyUser(userId, 'appt', opts.title, opts.body).catch(() => undefined)));
}

export async function appointmentRoutes(app: FastifyInstance) {
  app.get('/appointments', { preHandler: requireAuth }, async (request) => {
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string });
    const where = { patient: { organizationId: request.user.orgId } };
    const [appts, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        include: { patient: true, chamber: true },
        orderBy: { slotAt: 'asc' },
        take: limit,
        skip: offset,
      }),
      prisma.appointment.count({ where }),
    ]);
    const items = appts.map((a) => ({
      id: a.id,
      patientId: a.patientId,
      time: a.slotAt.toISOString(),
      name: a.forFamilyName
        ? `${a.patient.name} → ${a.forFamilyName}${a.forFamilyRelation ? ` (${a.forFamilyRelation})` : ''}`
        : a.patient.name,
      meta: a.initialDiagnosis ?? a.meta ?? a.chamber.name,
      initialDiagnosis: a.initialDiagnosis,
      forFamilyName: a.forFamilyName,
      forFamilyRelation: a.forFamilyRelation,
      type: a.type === 'in_person' ? 'in-person' : 'video',
      status: a.status,
    }));
    return paginatedResponse(items, total, limit, offset);
  });

  app.get('/appointments/requests', { preHandler: requirePermission('appointment:read') }, async (request) => {
    const reqs = await prisma.appointmentRequest.findMany({
      where: { patient: { organizationId: request.user.orgId }, status: 'pending' },
      include: { patient: true },
      orderBy: { createdAt: 'desc' },
    });
    return reqs.map((r) => ({
      id: r.id,
      name: r.forFamilyName
        ? `${r.patient.name} → ${r.forFamilyName}${r.forFamilyRelation ? ` (${r.forFamilyRelation})` : ''}`
        : r.patient.name,
      ageMeta: `${r.patient.age}${r.patient.sex}`,
      source: r.source,
      reason: r.reason,
      initialDiagnosis: r.initialDiagnosis,
      forFamilyName: r.forFamilyName,
      forFamilyRelation: r.forFamilyRelation,
      slot: r.preferredSlot?.toISOString(),
      initials: r.patient.init,
      avatarColors: ['#8CB9F3', '#252B60'],
    }));
  });

  app.post('/appointments/requests', { preHandler: requirePermission('appointment:create') }, async (request, reply) => {
    const body = staffAppointmentRequestSchema.parse(request.body);
    const patient = await prisma.patient.findFirst({
      where: { id: body.patientId, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });
    await assertRefsInOrg(request.user.orgId, { doctorId: body.doctorId, chamberId: body.chamberId });

    const req = await prisma.appointmentRequest.create({
      data: {
        patientId: body.patientId,
        doctorId: body.doctorId,
        chamberId: body.chamberId,
        reason: body.reason,
        initialDiagnosis: body.initialDiagnosis,
        preferredSlot: body.preferredSlot ? new Date(body.preferredSlot) : undefined,
        status: 'pending',
        source: body.source ?? (request.user.role === 'assistant' ? 'desk' : 'staff'),
      },
    });
    return { id: req.id, status: 'pending' };
  });

  app.post('/appointments/requests/:id/approve', { preHandler: requirePermission('appointment:update') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const req = await prisma.appointmentRequest.findFirst({
      where: { id, patient: { organizationId: request.user.orgId } },
      include: { patient: true },
    });
    if (!req) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Request not found' } });

    const chamber = await prisma.chamber.findFirst({
      where: { id: req.chamberId ?? undefined, organizationId: request.user.orgId },
    }) ?? await prisma.chamber.findFirst({ where: { organizationId: request.user.orgId } });
    if (!chamber) return reply.status(400).send({ error: { code: 'NO_CHAMBER', message: 'No chamber configured' } });

    const slotAt = req.preferredSlot ?? new Date();
    const chamberId = req.chamberId ?? chamber.id;
    // Approving was not a claim on anything. The request was approved again
    // however often it was clicked -- one appointment per click -- and a slot
    // at that time was marked booked whether or not someone already held it,
    // so two requests approved together shared it. The request and the slot
    // are now each claimed, under the lock booking takes for the same time.
    // Refusals throw: returning from the transaction would commit the claims
    // already made in it.
    const refuse = (message: string) => Object.assign(new Error(message), { statusCode: 409 });
    await prisma.$transaction(async (tx) => {
      await lockAppointmentTime(tx, req.doctorId, chamberId, slotAt);
      const claimed = await tx.appointmentRequest.updateMany({ where: { id, status: 'pending' }, data: { status: 'confirmed' } });
      if (claimed.count === 0) throw refuse('This request has already been handled');
      const slot = await tx.appointmentSlot.findFirst({
        where: { organizationId: request.user.orgId, doctorId: req.doctorId, chamberId, startsAt: slotAt },
      });
      if (slot) {
        const taken = await tx.appointmentSlot.updateMany({ where: { id: slot.id, booked: false }, data: { booked: true } });
        if (taken.count === 0) throw refuse('That slot has already been booked');
      }
      await tx.appointment.create({
        data: {
          patientId: req.patientId,
          doctorId: req.doctorId,
          chamberId,
          slotAt,
          status: 'confirmed',
          meta: chamber.name,
          initialDiagnosis: req.initialDiagnosis,
          forFamilyName: req.forFamilyName,
          forFamilyRelation: req.forFamilyRelation,
        },
      });
    });

    const patientProfile = await prisma.patientProfile.findUnique({ where: { patientId: req.patientId } });
    if (patientProfile) {
      await prisma.notification.create({
        data: {
          userId: patientProfile.userId,
          cat: 'appt',
          text: 'Appointment confirmed',
          meta: `${chamber.name} · ${slotAt.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
          unread: true,
        },
      });
    }
    void dispatchWebhook(request.user.orgId, 'appointment.confirmed', {
      patientId: req.patientId,
      doctorId: req.doctorId,
      chamberId: req.chamberId ?? chamber.id,
      slotAt: slotAt.toISOString(),
    });
    if (req.patient.phone) {
      const { renderSmsTemplate } = await import('../services/sms-templates.js');
      const { deliver } = await import('../services/outbox.js');
      const time = slotAt.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const message = await renderSmsTemplate('appointment_confirmed', { name: req.patient.name, chamber: chamber.name, time });
      await deliver({ organizationId: request.user.orgId, eventKey: `appt-booked:${id}`, channel: 'sms', recipient: req.patient.phone, body: message });
    }
    return { ok: true };
  });

  app.post('/appointments/requests/:id/decline', { preHandler: requirePermission('appointment:update') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const req = await prisma.appointmentRequest.findFirst({
      where: { id, patient: { organizationId: request.user.orgId } },
    });
    if (!req) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Request not found' } });
    await prisma.appointmentRequest.update({ where: { id }, data: { status: 'declined' } });
    return { ok: true };
  });

  app.post('/appointments/:id/cancel', { preHandler: requirePermission('appointment:cancel') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const appt = await prisma.appointment.findFirst({
      where: { id, patient: { organizationId: request.user.orgId }, status: { not: 'cancelled' } },
      include: { patient: true, chamber: true },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Appointment not found' } });

    await prisma.appointment.update({ where: { id }, data: { status: 'cancelled' } });
    const slotLabel = appt.slotAt.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

    const patientProfile = await prisma.patientProfile.findUnique({ where: { patientId: appt.patientId } });
    if (patientProfile) {
      await prisma.notification.create({
        data: {
          userId: patientProfile.userId,
          cat: 'appt',
          text: 'Appointment cancelled by clinic',
          meta: `${appt.chamber.name} · ${slotLabel}`,
          unread: true,
        },
      });
      await notifyUser(patientProfile.userId, 'appt', 'Appointment cancelled', `${appt.chamber.name} · ${slotLabel}`);
    }

    // Notify the oldest waitlisted patient that a slot may open.
    const waiting = await prisma.appointmentRequest.findFirst({
      where: {
        doctorId: appt.doctorId,
        status: 'pending',
        source: 'waitlist',
        ...(appt.chamberId ? { OR: [{ chamberId: appt.chamberId }, { chamberId: null }] } : {}),
      },
      orderBy: { createdAt: 'asc' },
      include: { patient: { include: { patientProfile: true } } },
    });
    const waitUserId = waiting?.patient.patientProfile?.userId;
    if (waitUserId) {
      await prisma.notification.create({
        data: {
          userId: waitUserId,
          cat: 'appt',
          text: 'A slot may have opened — book now',
          meta: `${appt.chamber.name} · check availability`,
          unread: true,
        },
      });
      await notifyUser(waitUserId, 'appt', 'Waitlist update', `${appt.chamber.name} may have an opening — open the app to book.`).catch(() => undefined);
    }
    return { ok: true };
  });

  app.post('/appointments/:id/complete', { preHandler: requirePermission('appointment:update') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const appt = await prisma.appointment.findFirst({
      where: { id, patient: { organizationId: request.user.orgId }, status: { in: ['confirmed', 'pending'] } },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Appointment not found' } });
    await prisma.appointment.update({ where: { id }, data: { status: 'completed' } });
    return { ok: true, status: 'completed' };
  });

  app.post('/appointments/:id/no-show', { preHandler: requirePermission('appointment:update') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const appt = await prisma.appointment.findFirst({
      where: { id, patient: { organizationId: request.user.orgId }, status: { in: ['confirmed', 'pending'] } },
      include: { patient: { select: { id: true, name: true } }, chamber: { select: { name: true } } },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Appointment not found' } });
    await prisma.appointment.update({ where: { id }, data: { status: 'no_show' } });
    await prisma.historyEvent.create({
      data: {
        patientId: appt.patientId,
        type: 'Appointment',
        cat: 'appt',
        eventDate: new Date(),
        doc: request.user.name ?? 'Staff',
        summary: `No-show · ${appt.chamber.name}`,
        payload: { appointmentId: id, status: 'no_show' },
      },
    }).catch(() => undefined);
    return { ok: true, status: 'no_show' };
  });

  app.post('/appointments/:id/reschedule', { preHandler: requirePermission('appointment:update') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        slotAt: z.string().datetime(),
        reason: z.string().max(500).optional(),
      })
      .parse(request.body);

    const appt = await prisma.appointment.findFirst({
      where: { id, patient: { organizationId: request.user.orgId }, status: { in: ['confirmed', 'pending'] } },
      include: { patient: true, chamber: true },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Appointment not found' } });

    const newSlot = new Date(body.slotAt);
    await prisma.appointment.update({
      where: { id },
      data: { slotAt: newSlot, status: 'confirmed' },
    });

    const slotLabel = newSlot.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const patientProfile = await prisma.patientProfile.findUnique({ where: { patientId: appt.patientId } });
    if (patientProfile) {
      await prisma.notification.create({
        data: {
          userId: patientProfile.userId,
          cat: 'appt',
          text: 'Appointment rescheduled',
          meta: `${appt.chamber.name} · ${slotLabel}`,
          unread: true,
        },
      });
      await notifyUser(patientProfile.userId, 'appt', 'Appointment rescheduled', `${appt.chamber.name} · ${slotLabel}`);
    }
    return { ok: true, slotAt: newSlot.toISOString() };
  });

  app.get('/appointments/:id/teleconsult', { preHandler: requireRole('doctor', 'patient', 'assistant') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    // Organisation scope alone let a patient open any appointment in the
    // clinic -- another patient's name, chamber and video join URL included.
    const own = await ownPatientNarrowing(request);
    const appt = await prisma.appointment.findFirst({
      where: {
        id,
        patient: { organizationId: request.user.orgId },
        ...(own ? { patientId: own } : {}),
      },
      include: { patient: true, chamber: true },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Appointment not found' } });
    const room = await getTeleconsultRoom(appt.id, request.user.orgId);
    return {
      appointmentId: appt.id,
      roomName: room.roomName,
      joinUrl: room.joinUrl,
      provider: room.provider,
      patientName: appt.patient.name,
      chamber: appt.chamber.name,
      slotAt: appt.slotAt.toISOString(),
      type: appt.type,
    };
  });

  app.post('/me/appointments/:id/cancel', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });

    const appt = await prisma.appointment.findFirst({
      where: { id, patientId: profile.patientId, status: { not: 'cancelled' } },
      include: { chamber: true },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Appointment not found' } });

    await prisma.appointment.update({ where: { id }, data: { status: 'cancelled' } });
    const slotLabel = appt.slotAt.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    await prisma.notification.create({
      data: {
        userId: request.user.sub,
        cat: 'appt',
        text: 'Appointment cancelled',
        meta: `${appt.chamber.name} · ${slotLabel}`,
        unread: true,
      },
    });
    await notifyClinicStaff({
      orgId: request.user.orgId,
      doctorId: appt.doctorId,
      title: 'Patient cancelled appointment',
      body: `${appt.chamber.name} · ${slotLabel}`,
    });
    return { ok: true };
  });

  app.post('/me/appointments/:id/reschedule', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        preferredSlot: z.string().datetime().optional(),
        reason: z.string().max(500).optional(),
      })
      .parse(request.body ?? {});

    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });

    const appt = await prisma.appointment.findFirst({
      where: { id, patientId: profile.patientId, status: { in: ['confirmed', 'pending'] } },
      include: { chamber: true },
    });
    if (!appt) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Appointment not found' } });

    const preferredSlot = body.preferredSlot
      ? new Date(body.preferredSlot)
      : (() => {
          const d = new Date(appt.slotAt);
          d.setDate(d.getDate() + 7);
          return d;
        })();

    const req = await prisma.appointmentRequest.create({
      data: {
        patientId: profile.patientId,
        doctorId: appt.doctorId,
        chamberId: appt.chamberId,
        reason: body.reason ?? `Reschedule from ${appt.slotAt.toISOString()}`,
        initialDiagnosis: appt.initialDiagnosis,
        preferredSlot,
        status: 'pending',
        source: 'reschedule',
      },
    });

    await prisma.appointment.update({ where: { id }, data: { status: 'cancelled' } });
    const newLabel = preferredSlot.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    await prisma.notification.create({
      data: {
        userId: request.user.sub,
        cat: 'appt',
        text: 'Reschedule request sent',
        meta: `Preferred ${newLabel} · ${appt.chamber.name}`,
        unread: true,
      },
    });
    await notifyClinicStaff({
      orgId: request.user.orgId,
      doctorId: appt.doctorId,
      title: 'Patient requested reschedule',
      body: `Preferred ${newLabel} · ${body.reason ?? appt.chamber.name}`,
    });

    return { ok: true, requestId: req.id, preferredSlot: preferredSlot.toISOString() };
  });

  app.get('/appointment-slots', { preHandler: requireAuth }, async (request) => {
    const { doctorId, chamberId, from, to } = request.query as {
      doctorId?: string;
      chamberId?: string;
      from?: string;
      to?: string;
    };
    const fromDate = from ? new Date(from) : new Date();
    const toDate = to ? new Date(to) : new Date(Date.now() + 14 * 86400000);
    const slots = await prisma.appointmentSlot.findMany({
      where: {
        organizationId: request.user.orgId,
        booked: false,
        startsAt: { gte: fromDate, lte: toDate },
        ...(doctorId ? { doctorId } : {}),
        ...(chamberId ? { chamberId } : {}),
      },
      orderBy: { startsAt: 'asc' },
      take: 100,
      include: { chamber: { select: { name: true } } },
    });
    return slots.map((s) => ({
      id: s.id,
      doctorId: s.doctorId,
      chamberId: s.chamberId,
      chamberName: s.chamber.name,
      startsAt: s.startsAt.toISOString(),
      endsAt: s.endsAt.toISOString(),
    }));
  });

  app.post('/appointment-slots', { preHandler: [requirePermission('slot:administer'), requireActiveSubscription] }, async (request, reply) => {
    const body = z
      .object({
        doctorId: z.string(),
        chamberId: z.string(),
        slots: z.array(z.object({ startsAt: z.string(), endsAt: z.string() })).min(1).max(50),
      })
      .parse(request.body);

    const doctor = await prisma.doctorProfile.findFirst({
      where: { id: body.doctorId, user: { organizationId: request.user.orgId } },
    });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor not found' } });

    const chamber = await prisma.chamber.findFirst({
      where: { id: body.chamberId, organizationId: request.user.orgId },
    });
    if (!chamber) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });

    const created = await prisma.$transaction(
      body.slots.map((slot) =>
        prisma.appointmentSlot.create({
          data: {
            organizationId: request.user.orgId,
            doctorId: body.doctorId,
            chamberId: body.chamberId,
            startsAt: new Date(slot.startsAt),
            endsAt: new Date(slot.endsAt),
          },
        }),
      ),
    );
    return reply.status(201).send({ count: created.length, ids: created.map((s) => s.id) });
  });

  app.delete('/appointment-slots/:id', { preHandler: requirePermission('slot:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const slot = await prisma.appointmentSlot.findFirst({
      where: { id, organizationId: request.user.orgId, booked: false },
    });
    if (!slot) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Slot not found or already booked' } });
    await prisma.appointmentSlot.delete({ where: { id } });
    return { ok: true };
  });

  app.post('/me/appointments/request', { preHandler: requireRole('patient') }, async (request) => {
    const body = appointmentRequestSchema.parse(request.body);
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) throw Object.assign(new Error('Patient profile not found'), { statusCode: 404 });

    const req = await prisma.appointmentRequest.create({
      data: {
        patientId: profile.patientId,
        doctorId: body.doctorId,
        chamberId: body.chamberId,
        reason: body.reason,
        initialDiagnosis: body.initialDiagnosis,
        preferredSlot: body.preferredSlot ? new Date(body.preferredSlot) : undefined,
        status: 'pending',
        source: body.source?.trim() || 'app',
        forFamilyName: body.forFamilyName,
        forFamilyRelation: body.forFamilyRelation,
      },
    });
    return { id: req.id, status: 'pending', source: body.source?.trim() || 'app' };
  });

  /** Patient books a specific published slot → instantly confirmed (no staff approval).
   *  Race-safe: the slot is claimed with a conditional updateMany before the appointment
   *  is created, so two patients cannot book the same slot. */
  app.post('/me/appointments/book-slot', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = z
      .object({
        slotId: z.string().min(1),
        reason: z.string().trim().max(500).optional(),
        initialDiagnosis: z.string().trim().max(500).optional(),
        forFamilyName: z.string().trim().max(80).optional(),
        forFamilyRelation: z.string().trim().max(40).optional(),
      })
      .parse(request.body);

    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });

    const slot = await prisma.appointmentSlot.findFirst({
      where: { id: body.slotId, organizationId: request.user.orgId, booked: false },
      include: { chamber: { select: { name: true } } },
    });
    if (!slot) return reply.status(409).send({ error: { code: 'SLOT_TAKEN', message: 'This slot is no longer available' } });

    // Claim the slot atomically; only the first booker flips booked false→true.
    const claim = await prisma.appointmentSlot.updateMany({
      where: { id: slot.id, booked: false },
      data: { booked: true },
    });
    if (claim.count === 0) {
      return reply.status(409).send({ error: { code: 'SLOT_TAKEN', message: 'This slot was just booked by someone else' } });
    }

    const appointment = await prisma.appointment.create({
      data: {
        patientId: profile.patientId,
        doctorId: slot.doctorId,
        chamberId: slot.chamberId,
        slotAt: slot.startsAt,
        status: 'confirmed',
        meta: slot.chamber.name,
        initialDiagnosis: body.initialDiagnosis,
        forFamilyName: body.forFamilyName,
        forFamilyRelation: body.forFamilyRelation,
      },
    });

    await prisma.notification.create({
      data: {
        userId: request.user.sub,
        cat: 'appt',
        text: 'Appointment confirmed',
        meta: `${slot.chamber.name} · ${slot.startsAt.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
        unread: true,
      },
    });
    const who = body.forFamilyName ? `for ${body.forFamilyName}` : 'New appointment booked';
    await notifyClinicStaff({
      orgId: request.user.orgId,
      doctorId: slot.doctorId,
      title: who,
      body: `${slot.chamber.name} · ${slot.startsAt.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`,
    });
    void dispatchWebhook(request.user.orgId, 'appointment.confirmed', {
      patientId: profile.patientId,
      doctorId: slot.doctorId,
      chamberId: slot.chamberId,
      slotAt: slot.startsAt.toISOString(),
    });

    return reply.status(201).send({
      id: appointment.id,
      slotAt: slot.startsAt.toISOString(),
      chamberName: slot.chamber.name,
      status: 'confirmed',
    });
  });
}
