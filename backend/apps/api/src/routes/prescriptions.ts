import { randomBytes } from 'node:crypto';
import { prescriptionCreateSchema } from '@connected-care/backend-shared';
import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { requireAuth, requireRole, requireActiveSubscription } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { isPlatformAdminUser } from '../lib/platform-admin.js';
import { sendPrescriptionEmail } from '../services/email.js';
import { dispatchWebhook } from '../services/webhooks.js';
import { prescriptionShareUrl, sendPrescriptionSms } from '../services/sms.js';
import { getPatientQueueInitialDiagnosis } from '../services/queue.js';
import { readUpload, mimeFromName } from '../services/storage.js';
import { notifyUser } from '../services/push.js';
import { enqueuePharmacyOrder } from './pharmacy.js';
import { assertDrugsUsable, assertRefsInOrg } from '../lib/chamber-scope.js';

const prescriptionUpdateSchema = prescriptionCreateSchema.pick({ dx: true, advice: true, clinicalNote: true, lines: true });

function inferTimeOfDay(timing: string, dose: string): string {
  const t = timing.toLowerCase();
  if (t.includes('bedtime') || t.includes('night')) return 'evening';
  const parts = dose.split('+').map((p) => parseInt(p, 10) || 0);
  if (parts[1] > 0 && parts[0] === 0 && parts[2] === 0) return 'afternoon';
  if (parts[2] > 0 && parts[0] === 0 && parts[1] === 0) return 'evening';
  return 'morning';
}

function serializeRx(rx: {
  id: string;
  patientId: string;
  doctorId: string;
  dx: string | null;
  advice: unknown;
  clinicalNote?: string | null;
  status: string;
  shareToken: string | null;
  issuedAt: Date | null;
  createdAt: Date;
  lines: Array<{ name: string; generic: string | null; dose: string; timing: string; duration: string }>;
  patient?: { name: string; phone: string; age: number; sex: string; blood: string; allergies: unknown };
}) {
  return {
    id: rx.id,
    patientId: rx.patientId,
    doctorId: rx.doctorId,
    dx: rx.dx,
    advice: rx.advice,
    clinicalNote: rx.clinicalNote ?? null,
    status: rx.status,
    shareToken: rx.shareToken,
    shareUrl: rx.shareToken ? prescriptionShareUrl(rx.shareToken) : null,
    issuedAt: rx.issuedAt,
    createdAt: rx.createdAt,
    lines: rx.lines,
    patient: rx.patient,
  };
}

export async function prescriptionRoutes(app: FastifyInstance) {
  app.get('/rx/:token', async (request, reply) => {
    const { token } = request.params as { token: string };
    const rx = await prisma.prescription.findFirst({
      where: { shareToken: token, status: 'issued' },
      include: {
        lines: true,
        patient: { select: { name: true, phone: true, age: true, sex: true, blood: true, allergies: true } },
      },
    });
    if (!rx) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Prescription not found' } });

    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: rx.doctorId },
      include: { user: { select: { name: true, id: true, organizationId: true } } },
    });

    // Public Rx pages are unauthenticated, so /avatars (auth-only) can't be used.
    // Point at a public, token-scoped signature route instead.
    let signatureUrl: string | null = null;
    if (doctor?.user) {
      const org = await prisma.organization.findUnique({
        where: { id: doctor.user.organizationId },
        select: { settings: true },
      });
      const settings = (org?.settings ?? {}) as Record<string, unknown>;
      const key = settings[`signature:doctor:${doctor.user.id}`] as string | undefined;
      if (key) signatureUrl = `/api/v1/rx/${encodeURIComponent(token)}/signature`;
    }

    return {
      ...serializeRx(rx),
      doctor: {
        name: doctor?.user.name ?? 'Doctor',
        spec: doctor?.spec ?? '',
        bmdc: doctor?.bmdc ?? '',
        signatureUrl,
      },
    };
  });

  /** Public signature image for an issued prescription — scoped by the share token,
   *  so the unauthenticated /rx page can render the doctor's signature. */
  app.get('/rx/:token/signature', async (request, reply) => {
    const { token } = request.params as { token: string };
    const rx = await prisma.prescription.findFirst({
      where: { shareToken: token, status: 'issued' },
      select: { doctorId: true },
    });
    if (!rx) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Not found' } });
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: rx.doctorId },
      select: { user: { select: { id: true, organizationId: true } } },
    });
    if (!doctor?.user) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Not found' } });
    const org = await prisma.organization.findUnique({
      where: { id: doctor.user.organizationId },
      select: { settings: true },
    });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const key = settings[`signature:doctor:${doctor.user.id}`] as string | undefined;
    if (!key) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No signature' } });
    const buffer = await readUpload(key);
    return reply.header('Content-Type', mimeFromName(key)).header('Cache-Control', 'private, max-age=300').send(buffer);
  });

  app.post('/prescriptions', { preHandler: requirePermission('prescription:create') }, async (request, reply) => {
    const body = prescriptionCreateSchema.parse(request.body);
    // The patient is checked below; the chamber the prescription is issued from
    // was written straight from the body.
    await assertRefsInOrg(request.user.orgId, { chamberId: body.chamberId });
    await assertDrugsUsable(request.user.orgId, (body.lines ?? []).map((l) => l.drugId));

    const patient = await prisma.patient.findFirst({
      where: { id: body.patientId, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Doctor profile required' } });

    const rx = await prisma.prescription.create({
      data: {
        patientId: body.patientId,
        doctorId: doctor.id,
        chamberId: body.chamberId,
        dx: body.dx,
        advice: body.advice ?? [],
        clinicalNote: body.clinicalNote?.trim() || null,
        lines: {
          create: (body.lines ?? []).map((l) => ({
            name: l.name,
            generic: l.generic,
            dose: l.dose,
            timing: l.timing,
            duration: l.duration,
            drugId: l.drugId,
          })),
        },
      },
      include: { lines: true, patient: { select: { name: true, phone: true, age: true, sex: true, blood: true, allergies: true } } },
    });

    return reply.status(201).send(serializeRx(rx));
  });

  app.put('/prescriptions/:id', { preHandler: requirePermission('prescription:update') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    // Was a type cast: a line without a name, or advice that was not a list,
    // reached Prisma and came back as a 500.
    const body = prescriptionUpdateSchema.parse(request.body ?? {});

    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Doctor profile required' } });

    const existing = await prisma.prescription.findFirst({
      where: { id, status: 'draft', doctorId: doctor.id, patient: { organizationId: request.user.orgId } },
      include: { lines: true },
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Draft not found' } });
    await assertDrugsUsable(request.user.orgId, (body.lines ?? []).map((l) => l.drugId));

    // One transaction: the old lines went in a statement of their own, so a
    // failure writing the new ones left a draft with no medicines on it. The
    // draft is claimed again inside it, so an edit cannot land on a
    // prescription issued since the read above.
    const rx = await prisma.$transaction(async (tx) => {
      const still = await tx.prescription.updateMany({ where: { id, status: 'draft' }, data: { updatedAt: new Date() } });
      if (still.count !== 1) return null;
      if (body.lines) await tx.prescriptionLine.deleteMany({ where: { prescriptionId: id } });
      return tx.prescription.update({
      where: { id },
      data: {
        ...(body.dx !== undefined && { dx: body.dx }),
        ...(body.advice !== undefined && { advice: body.advice }),
        ...(body.clinicalNote !== undefined && { clinicalNote: body.clinicalNote.trim() || null }),
        ...(body.lines && {
          lines: {
            create: body.lines.map((l) => ({
              name: l.name,
              generic: l.generic,
              dose: l.dose,
              timing: l.timing,
              duration: l.duration,
              drugId: l.drugId,
            })),
          },
        }),
      },
      include: { lines: true, patient: { select: { name: true, phone: true, age: true, sex: true, blood: true, allergies: true } } },
      });
    });
    if (!rx) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Draft not found' } });

    return serializeRx(rx);
  });

  app.post('/prescriptions/:id/issue', { preHandler: [requirePermission('prescription:issue'), requireActiveSubscription] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { clinicalNote, advice: bodyAdvice, dx: bodyDx } = prescriptionUpdateSchema
      .omit({ lines: true })
      .parse(request.body ?? {});
    const shareToken = randomBytes(16).toString('hex');

    const issuingDoctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!issuingDoctor) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Doctor profile required' } });

    const existing = await prisma.prescription.findFirst({
      where: { id, doctorId: issuingDoctor.id, patient: { organizationId: request.user.orgId } },
      include: {
        lines: true,
        patient: true,
      },
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Prescription not found' } });
    const refuse = (status: string) =>
      status === 'issued'
        ? reply.status(409).send({ error: { code: 'ALREADY_ISSUED', message: 'This prescription was already issued' } })
        : reply.status(409).send({ error: { code: 'NOT_A_DRAFT', message: `This prescription is ${status}; only a draft can be issued` } });
    if (existing.status !== 'draft') return refuse(existing.status);

    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: existing.doctorId },
      include: { user: { select: { name: true } } },
    });

    const now = new Date();
    const shareUrl = prescriptionShareUrl(shareToken);

    const issueData: {
      status: 'issued';
      shareToken: string;
      issuedAt: Date;
      advice?: string[];
      dx?: string;
      clinicalNote?: string | null;
    } = {
      status: 'issued',
      shareToken,
      issuedAt: now,
    };
    if (bodyAdvice !== undefined) issueData.advice = bodyAdvice;
    if (bodyDx !== undefined) issueData.dx = bodyDx;
    if (clinicalNote !== undefined) issueData.clinicalNote = clinicalNote.trim() || null;

    // The claim, not the read above, decides. Only a draft was ever meant to
    // be issued, and the check used to be a separate statement that refused
    // nothing but 'issued': a voided prescription could be sent to the patient,
    // and two issues at once both went through, the second replacing the link
    // the first had already sent by SMS.
    const claimed = await prisma.prescription.updateMany({ where: { id, status: 'draft' }, data: issueData });
    if (claimed.count !== 1) {
      const now = await prisma.prescription.findUnique({ where: { id }, select: { status: true } });
      return refuse(now?.status ?? 'issued');
    }
    const rx = await prisma.prescription.findUniqueOrThrow({
      where: { id },
      include: {
        lines: true,
        patient: { select: { name: true, phone: true, age: true, sex: true, blood: true, allergies: true } },
      },
    });

    const advice = (bodyAdvice ?? (existing.advice as string[])) ?? [];
    const dxForHistory = bodyDx ?? existing.dx;
    const noteForHistory = clinicalNote?.trim() || rx.clinicalNote || null;
    const medSummary = existing.lines.map((l) => l.name).join(', ');

    await prisma.historyEvent.create({
      data: {
        patientId: existing.patientId,
        type: 'Prescription',
        cat: 'rx',
        eventDate: now,
        doc: doctor?.user.name ?? 'Doctor',
        summary: medSummary || 'Prescription issued',
        payload: {
          prescriptionId: id,
          shareToken,
          shareUrl,
          dx: dxForHistory,
          advice,
          clinicalNote: noteForHistory,
          lines: existing.lines,
          icon: 'rx',
          color: ['#E7F0FD', '#2563A8'],
        },
      },
    });

    if (noteForHistory) {
      await prisma.historyEvent.create({
        data: {
          patientId: existing.patientId,
          type: 'Clinical note',
          cat: 'note',
          eventDate: now,
          doc: doctor?.user.name ?? 'Doctor',
          summary: noteForHistory,
          payload: { prescriptionId: id, clinicalNote: noteForHistory },
        },
      });
    }

    const patientUser = await prisma.patientProfile.findUnique({
      where: { patientId: existing.patientId },
      include: { user: true },
    });

    if (patientUser) {
      await prisma.notification.create({
        data: {
          userId: patientUser.userId,
          cat: 'rx',
          text: `New prescription from ${doctor?.user.name ?? 'your doctor'}`,
          meta: existing.dx ?? medSummary,
          href: `/rx/${shareToken}`,
          unread: true,
        },
      });

      for (const line of existing.lines) {
        await prisma.medicineDose.create({
          data: {
            patientId: existing.patientId,
            name: line.name,
            generic: line.generic,
            timeOfDay: inferTimeOfDay(line.timing, line.dose),
            whenText: line.timing,
          },
        });
      }
    }

    let smsSent = false;
    try {
      await sendPrescriptionSms(existing.patient.phone, shareUrl, existing.patient.name);
      smsSent = true;
      await prisma.prescription.update({ where: { id }, data: { smsSentAt: new Date() } });
    } catch {
      /* issue stands; doctor can resend SMS */
    }

    const patientEmail = patientUser?.user.email;
    if (patientEmail) {
      await sendPrescriptionEmail(patientEmail, shareUrl, existing.patient.name, doctor?.user.name).catch(() => undefined);
    }

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Doctor',
        actorRole: 'doctor',
        action: 'prescription.issued',
        target: existing.patientId,
        detail: `${smsSent ? 'SMS sent' : 'SMS failed'} to ${existing.patient.phone}${patientEmail ? ` · email ${patientEmail}` : ''} · ${shareUrl}`,
      },
    });

    void dispatchWebhook(request.user.orgId, 'prescription.issued', {
      prescriptionId: id,
      patientId: existing.patientId,
      shareUrl,
      doctorName: doctor?.user.name,
    });

    void enqueuePharmacyOrder({
      organizationId: request.user.orgId,
      patientId: existing.patientId,
      prescriptionId: id,
    });

    return {
      ...serializeRx(rx),
      sms: { sent: smsSent, phone: existing.patient.phone, shareUrl },
      email: patientEmail ? { sent: true, to: patientEmail } : { sent: false },
      portal: { registered: !!patientUser },
    };
  });

  app.post('/prescriptions/:id/void', { preHandler: requirePermission('prescription:void') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const platformAdmin = await isPlatformAdminUser(request);
    const isAdmin = request.user.role === 'admin';
    const doctor = isAdmin
      ? null
      : await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!isAdmin && !doctor) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Doctor profile required' } });
    }
    const existing = await prisma.prescription.findFirst({
      where: {
        id,
        ...(platformAdmin ? {} : { patient: { organizationId: request.user.orgId } }),
        ...(doctor ? { doctorId: doctor.id } : {}),
      },
      include: { patient: { select: { organizationId: true } } },
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Prescription not found' } });
    if (existing.status === 'voided') return { ok: true, status: 'voided' };
    const rx = await prisma.prescription.update({
      where: { id },
      data: { status: 'voided', shareToken: null },
    });
    await prisma.auditLog.create({
      data: {
        organizationId: existing.patient.organizationId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Staff',
        actorRole: request.user.role,
        action: 'prescription.voided',
        target: id,
        detail: existing.patientId,
      },
    });
    return { ok: true, status: rx.status };
  });

  app.post('/prescriptions/:id/resend-sms', { preHandler: requirePermission('prescription:resend') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const platformAdmin = await isPlatformAdminUser(request);
    const existing = await prisma.prescription.findFirst({
      where: {
        id,
        status: 'issued',
        ...(platformAdmin ? {} : { patient: { organizationId: request.user.orgId } }),
      },
      include: { patient: true },
    });
    if (!existing?.shareToken) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Issued prescription with share link not found' } });
    }
    const shareUrl = prescriptionShareUrl(existing.shareToken);
    await sendPrescriptionSms(existing.patient.phone, shareUrl, existing.patient.name);
    await prisma.prescription.update({ where: { id }, data: { smsSentAt: new Date() } });
    return { ok: true, shareUrl, phone: existing.patient.phone };
  });

  app.get('/patients/:patientId/prescriptions/draft', { preHandler: requirePermission('prescription:read') }, async (request, reply) => {
    const { patientId } = request.params as { patientId: string };
    const patient = await prisma.patient.findFirst({
      where: { id: patientId, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Doctor profile required' } });

    const queueInitialDiagnosis = await getPatientQueueInitialDiagnosis(
      request.user.orgId,
      patientId,
      request.user.sub,
    );

    const rx = await prisma.prescription.findFirst({
      where: { patientId, doctorId: doctor.id, status: 'draft' },
      orderBy: { updatedAt: 'desc' },
      include: { lines: true },
    });

    // The doctor's own last issued prescription for this patient. The chamber
    // runs at one to four minutes per patient, so composing an Rx from an empty
    // form loses to a paper pad every time. This lets the client offer a
    // one-tap repeat instead. It is deliberately NOT auto-applied — the doctor
    // stays the issuing authority and must choose it.
    const lastIssued = await prisma.prescription.findFirst({
      where: { patientId, doctorId: doctor.id, status: 'issued' },
      orderBy: { issuedAt: 'desc' },
      include: { lines: true },
    });

    return {
      draft: rx ? serializeRx(rx) : null,
      queueInitialDiagnosis,
      lastIssued: lastIssued ? serializeRx(lastIssued) : null,
    };
  });

  app.get('/prescriptions/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const rx = await prisma.prescription.findFirst({
      where: {
        id,
        patient: { organizationId: request.user.orgId },
      },
      include: { lines: true, patient: { select: { name: true, phone: true, age: true, sex: true, blood: true, allergies: true } } },
    });
    if (!rx) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Prescription not found' } });
    return serializeRx(rx);
  });

  // ---------------------------------------------------- Refill requests (clinic side)
  app.get('/refills', { preHandler: requirePermission('refill:read') }, async (request) => {
    const rows = await prisma.refillRequest.findMany({
      where: { organizationId: request.user.orgId, status: 'pending' },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { patient: { select: { id: true, name: true, phone: true, init: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      patientName: r.patient.name,
      patientPhone: r.patient.phone,
      initials: r.patient.init,
      prescriptionId: r.prescriptionId,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
    }));
  });

  /** Approve a refill: clone the referenced prescription into a fresh draft the doctor
   *  can review and issue, mark the request approved, and notify the patient. */
  app.post('/refills/:id/approve', { preHandler: requirePermission('refill:approve') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const refill = await prisma.refillRequest.findFirst({
      where: { id, organizationId: request.user.orgId, status: 'pending' },
    });
    if (!refill) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Refill request not found' } });

    let draftId: string | null = null;
    if (refill.prescriptionId) {
      const source = await prisma.prescription.findFirst({
        where: { id: refill.prescriptionId, patient: { organizationId: request.user.orgId } },
        include: { lines: true },
      });
      if (source) {
        const draft = await prisma.prescription.create({
          data: {
            patientId: source.patientId,
            doctorId: source.doctorId,
            chamberId: source.chamberId,
            dx: source.dx,
            advice: source.advice ?? [],
            clinicalNote: source.clinicalNote,
            status: 'draft',
            lines: {
              create: source.lines.map((l) => ({
                name: l.name,
                generic: l.generic,
                dose: l.dose,
                timing: l.timing,
                duration: l.duration,
                drugId: l.drugId,
              })),
            },
          },
        });
        draftId = draft.id;
      }
    }

    await prisma.refillRequest.update({ where: { id }, data: { status: 'approved', resolvedAt: new Date() } });

    const profile = await prisma.patientProfile.findUnique({ where: { patientId: refill.patientId }, select: { userId: true } });
    if (profile?.userId) {
      await notifyUser(profile.userId, 'rx', 'Refill approved', 'Your prescription refill was approved.').catch(() => undefined);
    }
    // SMS the patient that the refill is approved (uses the refill_approved template).
    const patient = await prisma.patient.findUnique({ where: { id: refill.patientId }, select: { name: true, phone: true } });
    if (patient?.phone) {
      const { renderSmsTemplate } = await import('../services/sms-templates.js');
      const { sendSms, prescriptionShareUrl: shareUrl } = await import('../services/sms.js');
      const url = draftId ? shareUrl(draftId) : (process.env.PUBLIC_WEB_URL ?? '');
      const message = await renderSmsTemplate('refill_approved', { name: patient.name, url });
      await sendSms(patient.phone, message).catch(() => undefined);
    }
    return { ok: true, draftPrescriptionId: draftId };
  });

  app.post('/refills/:id/decline', { preHandler: requirePermission('refill:approve') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const refill = await prisma.refillRequest.findFirst({
      where: { id, organizationId: request.user.orgId, status: 'pending' },
    });
    if (!refill) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Refill request not found' } });
    await prisma.refillRequest.update({ where: { id }, data: { status: 'declined', resolvedAt: new Date() } });
    const profile = await prisma.patientProfile.findUnique({ where: { patientId: refill.patientId }, select: { userId: true } });
    if (profile?.userId) {
      await notifyUser(profile.userId, 'rx', 'Refill declined', 'Please book a visit for a new prescription.').catch(() => undefined);
    }
    return { ok: true };
  });
}
