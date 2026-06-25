import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '@connected-care/db';
import { requireRole } from '../plugins/auth-guard.js';
import { notifyUser } from '../services/push.js';

/** Patient self-service health tools: vitals log, medication reminders, refill requests. */
export async function patientHealthRoutes(app: FastifyInstance) {
  async function patientId(userId: string): Promise<string | null> {
    const profile = await prisma.patientProfile.findUnique({
      where: { userId },
      select: { patientId: true },
    });
    return profile?.patientId ?? null;
  }

  // ---------------------------------------------------------------- Vitals
  app.get('/me/vitals', { preHandler: requireRole('patient') }, async (request, reply) => {
    const pid = await patientId(request.user.sub);
    if (!pid) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });
    const rows = await prisma.vitalReading.findMany({
      where: { patientId: pid },
      orderBy: { recordedAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => ({
      id: r.id,
      bp: r.bp,
      pulse: r.pulse,
      weight: r.weight,
      glucose: r.glucose,
      temp: r.temp,
      recordedAt: r.recordedAt.toISOString(),
      self: r.recordedBy === 'patient',
    }));
  });

  app.post('/me/vitals', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = z
      .object({
        bp: z.string().trim().regex(/^\d{2,3}\/\d{2,3}$/, 'Use systolic/diastolic e.g. 120/80').optional(),
        pulse: z.number().int().min(20).max(300).optional(),
        weight: z.number().min(1).max(500).optional(),
        glucose: z.number().min(0).max(60).optional(),
        temp: z.number().min(30).max(45).optional(),
        recordedAt: z.string().datetime().optional(),
      })
      .refine((v) => v.bp || v.pulse || v.weight || v.glucose || v.temp, 'Enter at least one reading')
      .parse(request.body);
    const pid = await patientId(request.user.sub);
    if (!pid) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });
    const row = await prisma.vitalReading.create({
      data: {
        patientId: pid,
        recordedBy: 'patient',
        bp: body.bp,
        pulse: body.pulse,
        weight: body.weight,
        glucose: body.glucose,
        temp: body.temp,
        recordedAt: body.recordedAt ? new Date(body.recordedAt) : undefined,
      },
    });
    // Early-warning: alert the patient's clinicians on a critical self-reading.
    const critical = criticalVital(body);
    if (critical) {
      void alertCliniciansOfVital(request.user.orgId, pid, critical).catch(() => undefined);
    }
    return reply.status(201).send({ id: row.id, recordedAt: row.recordedAt.toISOString(), critical: critical ?? undefined });
  });

  /** Returns a human label when a reading is in a clinically urgent band, else null. */
  function criticalVital(v: { bp?: string; pulse?: number; glucose?: number; temp?: number }): string | null {
    const alerts: string[] = [];
    if (v.bp) {
      const [sys, dia] = v.bp.split('/').map(Number);
      if (sys >= 160 || dia >= 100) alerts.push(`BP ${v.bp}`);
      else if (sys < 90 || dia < 60) alerts.push(`low BP ${v.bp}`);
    }
    if (v.pulse !== undefined && (v.pulse >= 120 || v.pulse <= 45)) alerts.push(`pulse ${v.pulse}`);
    if (v.glucose !== undefined && (v.glucose >= 11.1 || v.glucose <= 3.0)) alerts.push(`glucose ${v.glucose}`);
    if (v.temp !== undefined && v.temp >= 39) alerts.push(`temp ${v.temp}°C`);
    return alerts.length ? alerts.join(', ') : null;
  }

  /** Notify the patient's prescribing doctors (+ org admins) of a critical reading. */
  async function alertCliniciansOfVital(orgId: string, pid: string, label: string) {
    const patient = await prisma.patient.findUnique({ where: { id: pid }, select: { name: true } });
    const rxDoctorIds = await prisma.prescription.findMany({
      where: { patientId: pid },
      select: { doctorId: true },
      distinct: ['doctorId'],
      take: 10,
    });
    const docs = await prisma.doctorProfile.findMany({
      where: { id: { in: rxDoctorIds.map((r) => r.doctorId) } },
      select: { userId: true },
    });
    const admins = await prisma.user.findMany({
      where: { organizationId: orgId, role: 'admin', active: true },
      select: { id: true },
    });
    const userIds = new Set<string>([...docs.map((d) => d.userId), ...admins.map((a) => a.id)]);
    await Promise.all(
      [...userIds].map((uid) =>
        notifyUser(
          uid,
          'vital',
          'Critical patient reading',
          `${patient?.name ?? 'A patient'} self-reported ${label}`,
          `/app/patients/${pid}`,
        ).catch(() => undefined),
      ),
    );
  }

  // ------------------------------------------------------- Medication reminders
  app.get('/me/reminders', { preHandler: requireRole('patient') }, async (request, reply) => {
    const pid = await patientId(request.user.sub);
    if (!pid) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    const rows = await prisma.medicationReminder.findMany({
      where: { patientId: pid },
      orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
      include: { doses: { where: { takenAt: { gte: since } } } },
    });
    return rows.map((r) => ({
      id: r.id,
      medicineName: r.medicineName,
      dosage: r.dosage,
      times: r.times,
      active: r.active,
      startDate: r.startDate.toISOString(),
      endDate: r.endDate?.toISOString() ?? null,
      takenTodaySlots: r.doses.map((d) => d.scheduled).filter(Boolean),
    }));
  });

  app.post('/me/reminders', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = z
      .object({
        medicineName: z.string().trim().min(1).max(120),
        dosage: z.string().trim().max(80).optional(),
        times: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(8),
        endDate: z.string().datetime().optional(),
      })
      .parse(request.body);
    const pid = await patientId(request.user.sub);
    if (!pid) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });
    const row = await prisma.medicationReminder.create({
      data: {
        patientId: pid,
        medicineName: body.medicineName,
        dosage: body.dosage,
        times: body.times,
        endDate: body.endDate ? new Date(body.endDate) : undefined,
      },
    });
    return reply.status(201).send({ id: row.id });
  });

  app.patch('/me/reminders/:id', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z
      .object({
        active: z.boolean().optional(),
        times: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(8).optional(),
        dosage: z.string().trim().max(80).optional(),
      })
      .parse(request.body);
    const pid = await patientId(request.user.sub);
    const existing = await prisma.medicationReminder.findFirst({ where: { id, patientId: pid ?? '__none__' } });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Reminder not found' } });
    await prisma.medicationReminder.update({
      where: { id },
      data: {
        ...(body.active !== undefined && { active: body.active }),
        ...(body.times !== undefined && { times: body.times }),
        ...(body.dosage !== undefined && { dosage: body.dosage }),
      },
    });
    return { ok: true };
  });

  app.delete('/me/reminders/:id', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const pid = await patientId(request.user.sub);
    const existing = await prisma.medicationReminder.findFirst({ where: { id, patientId: pid ?? '__none__' } });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Reminder not found' } });
    await prisma.medicationReminder.delete({ where: { id } });
    return { ok: true };
  });

  /** Mark a dose taken (for today's adherence). */
  app.post('/me/reminders/:id/taken', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ scheduled: z.string().regex(/^\d{2}:\d{2}$/).optional() }).parse(request.body ?? {});
    const pid = await patientId(request.user.sub);
    const reminder = await prisma.medicationReminder.findFirst({ where: { id, patientId: pid ?? '__none__' } });
    if (!reminder) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Reminder not found' } });
    // Avoid duplicate logs for the same slot today.
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    const dup = await prisma.medicationDoseLog.findFirst({
      where: { reminderId: id, scheduled: body.scheduled ?? null, takenAt: { gte: since } },
    });
    if (dup) return { ok: true, already: true };
    await prisma.medicationDoseLog.create({ data: { reminderId: id, scheduled: body.scheduled } });
    return reply.status(201).send({ ok: true });
  });

  // ------------------------------------------------------------ Refill requests
  app.get('/me/refills', { preHandler: requireRole('patient') }, async (request, reply) => {
    const pid = await patientId(request.user.sub);
    if (!pid) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });
    const rows = await prisma.refillRequest.findMany({
      where: { patientId: pid },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => ({
      id: r.id,
      prescriptionId: r.prescriptionId,
      note: r.note,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
    }));
  });

  app.post('/me/refills', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = z
      .object({
        prescriptionId: z.string().optional(),
        note: z.string().trim().max(500).optional(),
      })
      .parse(request.body ?? {});
    const pid = await patientId(request.user.sub);
    if (!pid) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient profile not found' } });

    // Resolve the doctor from the referenced prescription (best effort) so staff can route it.
    let doctorId: string | undefined;
    if (body.prescriptionId) {
      const rx = await prisma.prescription.findFirst({
        where: { id: body.prescriptionId, patient: { organizationId: request.user.orgId } },
        select: { doctorId: true },
      });
      doctorId = rx?.doctorId;
    }
    const row = await prisma.refillRequest.create({
      data: {
        organizationId: request.user.orgId,
        patientId: pid,
        prescriptionId: body.prescriptionId,
        doctorId,
        note: body.note,
      },
    });
    // Notify the prescribing doctor if known.
    if (doctorId) {
      const doc = await prisma.doctorProfile.findUnique({ where: { id: doctorId }, select: { userId: true } });
      if (doc?.userId) {
        await notifyUser(
          doc.userId,
          'rx',
          'Refill requested',
          body.note ?? 'A patient requested a prescription refill',
          '/app/appointments',
        ).catch(() => undefined);
      }
    }
    return reply.status(201).send({ id: row.id, status: row.status });
  });
}
