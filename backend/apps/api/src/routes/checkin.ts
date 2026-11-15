import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { prisma } from '@connected-care/db';
import { requirePermission } from '../plugins/permissions.js';
import { checkInPatient } from '../services/queue.js';
import { generatePatientId } from '../lib/patient-id.js';
import { nameKeyFields } from '../lib/name-key.js';

/**
 * QR self-check-in.
 *
 * A doctor practising without an assistant prints a code for the chamber door;
 * the patient scans it, gives their details, and takes their own serial. That
 * removes the front desk from the critical path entirely.
 *
 * ── Threat model ────────────────────────────────────────────────────────────
 * These two public routes are unauthenticated and one of them WRITES, so they
 * are treated as hostile input:
 *
 *  1. Patient enumeration. A phone number must never reveal whether someone is
 *     a patient here, or their name. The response is the serial and nothing
 *     else — no "welcome back", no existing record echoed. The client cannot
 *     distinguish a match from a fresh registration.
 *  2. Queue spam. Rate limited per IP, and a patient already waiting in this
 *     chamber gets their existing serial back rather than a second entry.
 *  3. Consent. A token alone is not permission: checkInEnabled must be true,
 *     so a leaked or stale code on an old printout is inert until the doctor
 *     switches that chamber on.
 *  4. Rotation. The doctor can regenerate the token, which invalidates every
 *     printed copy immediately.
 *
 * What a successful attacker gets is a junk row in one queue that the doctor
 * can skip. No PHI is readable from either route.
 */

const CHECKIN_TOKEN_BYTES = 24; // 192 bits, url-safe

function newCheckInToken() {
  return randomBytes(CHECKIN_TOKEN_BYTES).toString('base64url');
}

const selfCheckInSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(20),
  age: z.coerce.number().int().min(0).max(130),
  sex: z.enum(['M', 'F']),
  blood: z.string().trim().max(4).optional(),
  complaint: z.string().trim().max(200).optional(),
});

export async function checkinRoutes(app: FastifyInstance) {
  // ── Public: what the QR code points at ────────────────────────────────────
  // Returns only what a poster on a wall already tells you: which chamber this
  // is and whose it is. Never any patient data.
  app.get('/public/checkin/:token', async (request, reply) => {
    const { token } = request.params as { token: string };
    const chamber = await prisma.chamber.findFirst({
      where: { checkInToken: token, checkInEnabled: true, active: true },
      include: {
        doctor: { include: { user: { select: { name: true } } } },
        organization: { select: { name: true } },
      },
    });
    // A disabled or rotated token is indistinguishable from one that never
    // existed, so a stale printout leaks nothing about the chamber.
    if (!chamber) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'This check-in code is not active.' } });
    }
    return {
      chamberName: chamber.name,
      city: chamber.city,
      doctorName: chamber.doctor?.user.name ?? null,
      organizationName: chamber.organization.name,
    };
  });

  // ── Public: take a serial ─────────────────────────────────────────────────
  app.post(
    '/public/checkin/:token',
    {
      config: {
        // Far tighter than the API-wide 200/min: this endpoint creates patient
        // records and queue rows without a session behind it.
        rateLimit: { max: 5, timeWindow: '10 minutes' },
      },
    },
    async (request, reply) => {
      const { token } = request.params as { token: string };
      const body = selfCheckInSchema.parse(request.body);

      const chamber = await prisma.chamber.findFirst({
        where: { checkInToken: token, checkInEnabled: true, active: true },
      });
      if (!chamber) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'This check-in code is not active.' } });
      }

      const phone = body.phone.replace(/\s/g, '');

      // Match an existing record silently. The caller is never told which of
      // these two branches ran — that is the anti-enumeration property.
      let patient = await prisma.patient.findFirst({
        where: { organizationId: chamber.organizationId, phone },
      });

      if (!patient) {
        patient = await prisma.patient.create({
          data: {
            id: await generatePatientId(),
            organizationId: chamber.organizationId,
            name: body.name,
            ...nameKeyFields(body.name),
            init: body.name.slice(0, 2).toUpperCase(),
            age: body.age,
            sex: body.sex,
            blood: body.blood || 'Unknown',
            phone,
          },
        });
      }

      // Already waiting? Hand back the serial they hold rather than issuing a
      // second one — double taps and refreshes must not stack the queue.
      //
      // The response deliberately does NOT say whether this was a repeat. Saying
      // so would turn the endpoint into an attendance oracle: anyone who can see
      // the door's QR could probe a phone number and learn that its owner is in
      // this doctor's queue right now, which in a medical setting is exactly the
      // kind of disclosure to avoid. The patient still sees their own serial,
      // which is all they need.
      const existing = await prisma.queueEntry.findFirst({
        where: { chamberId: chamber.id, patientId: patient.id, status: { in: ['waiting', 'arrived', 'in_progress'] } },
        orderBy: { createdAt: 'desc' },
      });
      if (existing) {
        const ahead = await prisma.queueEntry.count({
          where: { chamberId: chamber.id, status: 'waiting', createdAt: { lt: existing.createdAt } },
        });
        return { token: existing.token, ahead };
      }

      const result = await checkInPatient(chamber.organizationId, chamber.id, patient.id, {
        initialDiagnosis: body.complaint || undefined,
      });

      const ahead = Math.max(
        0,
        (await prisma.queueEntry.count({ where: { chamberId: chamber.id, status: 'waiting' } })) - 1,
      );

      await prisma.auditLog.create({
        data: {
          organizationId: chamber.organizationId,
          actorId: patient.id,
          actorName: patient.name,
          actorRole: 'patient',
          action: 'queue.self_check_in',
          target: chamber.id,
          detail: `${chamber.name} · token ${result.token}`,
        },
      });

      return { token: result.token, ahead };
    },
  );

  // ── Doctor: manage the code for a chamber ─────────────────────────────────
  app.get('/chambers/:id/checkin-code', { preHandler: requirePermission('checkin:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const chamber = await prisma.chamber.findFirst({
      where: { id, organizationId: request.user.orgId },
      select: { id: true, name: true, checkInToken: true, checkInEnabled: true },
    });
    if (!chamber) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });
    return {
      enabled: chamber.checkInEnabled,
      token: chamber.checkInEnabled ? chamber.checkInToken : null,
    };
  });

  /** Turn self-check-in on (minting a token if needed), rotate it, or turn it off. */
  app.post('/chambers/:id/checkin-code', { preHandler: requirePermission('checkin:administer') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = z.object({ enabled: z.boolean(), rotate: z.boolean().optional() }).parse(request.body);

    const chamber = await prisma.chamber.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!chamber) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Chamber not found' } });

    const needsToken = body.enabled && (body.rotate || !chamber.checkInToken);
    const nextToken = needsToken ? newCheckInToken() : chamber.checkInToken;

    const updated = await prisma.chamber.update({
      where: { id },
      data: { checkInEnabled: body.enabled, checkInToken: nextToken },
      select: { checkInToken: true, checkInEnabled: true },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: chamber.organizationId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Doctor',
        actorRole: request.user.role,
        action: body.enabled ? (needsToken ? 'chamber.checkin_rotated' : 'chamber.checkin_enabled') : 'chamber.checkin_disabled',
        target: id,
        detail: chamber.name,
      },
    });

    return {
      enabled: updated.checkInEnabled,
      token: updated.checkInEnabled ? updated.checkInToken : null,
    };
  });
}
