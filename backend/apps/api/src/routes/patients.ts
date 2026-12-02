import type { FastifyInstance } from 'fastify';
import { patientCreateSchema, vitalsReadingSchema } from '@connected-care/backend-shared';
import { z } from 'zod';
import { prisma, Prisma } from '@connected-care/db';
import { requireAuth, requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { generatePatientId } from '../lib/patient-id.js';
import {
  buildDiagnosisProblems,
  parseStringArray,
  serializeDoctorHistoryEvent,
  serializePatientPrescription,
} from '../lib/patient-medical.js';
import { assertOwnPatientOrStaff, ownPatientNarrowing } from '../lib/record-access.js';
import { parsePagination, paginatedResponse } from '../lib/pagination.js';
import { isPlatformAdminUser, patientWhereById } from '../lib/platform-admin.js';
import { mimeFromName, readUpload, saveUpload } from '../services/storage.js';
import { changeOrgSettings } from '../lib/org-settings.js';
import { nameKeyFields } from '../lib/name-key.js';
import { likelyMatches } from '../lib/patient-match.js';

const patientPatchSchema = z.object({
  name: z.string().min(1).optional(),
  nameBn: z.string().optional(),
  age: z.number().int().min(1).max(120).optional(),
  sex: z.string().optional(),
  blood: z.string().optional(),
  phone: z.string().optional(),
  conditions: z.array(z.string()).optional(),
  allergies: z.array(z.string()).optional(),
  vitals: z.record(z.unknown()).optional(),
});

/**
 * Partly migrated, deliberately.
 *
 * The routes with a role tier that excludes patients now gate on permissions.
 * The rest do not, and should not be converted mechanically:
 *
 *   - Routes on bare requireAuth authorize inside the handler by scoping to the
 *     caller — a patient reads their own record, staff read their org's. A
 *     permission guard here would lock patients out of their own data, because
 *     the vocabulary has no way to say "mine".
 *   - POST /patients/:id/avatar and /reports admit 'patient' alongside staff for
 *     the same reason, and need self-scoped authority that does not exist yet.
 *
 * Adding `patient:read` to the patient preset is the tempting fix and the wrong
 * one: it would make every such route facility-wide for every patient. The
 * billing migration shipped that bug and the per-role HTTP check caught it.
 */
export async function patientRoutes(app: FastifyInstance) {
  app.get('/patients', { preHandler: requireAuth }, async (request) => {
    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string });
    const where = { organizationId: request.user.orgId };
    const [patients, total] = await Promise.all([
      prisma.patient.findMany({
        where,
        orderBy: { name: 'asc' },
        take: limit,
        skip: offset,
      }),
      prisma.patient.count({ where }),
    ]);
    const items = patients.map((p) => ({
      id: p.id,
      name: p.name,
      nameBn: p.nameBn,
      init: p.init,
      age: p.age,
      sex: p.sex,
      blood: p.blood,
      phone: p.phone,
    }));
    return paginatedResponse(items, total, limit, offset);
  });

  app.get('/patients/search', { preHandler: requireAuth }, async (request) => {
    const { q = '', limit: limitStr } = request.query as { q?: string; limit?: string };
    const query = q.trim();
    const take = Math.min(Math.max(Number(limitStr) || 50, 1), 100);
    const where = {
      organizationId: request.user.orgId,
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: 'insensitive' as const } },
              { id: { contains: query, mode: 'insensitive' as const } },
              { phone: { contains: query.replace(/\s/g, '') } },
            ],
          }
        : {}),
    };
    const patients = await prisma.patient.findMany({
      where,
      orderBy: { name: 'asc' },
      take,
    });
    return patients.map((p) => ({
      id: p.id,
      name: p.name,
      nameBn: p.nameBn,
      init: p.init,
      age: p.age,
      sex: p.sex,
      blood: p.blood,
      phone: p.phone,
    }));
  });

  app.get('/patients/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const p = await prisma.patient.findFirst({
      where: await patientWhereById(request, id),
    });
    if (!p) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });
    return {
      id: p.id,
      name: p.name,
      nameBn: p.nameBn,
      init: p.init,
      age: p.age,
      sex: p.sex,
      blood: p.blood,
      phone: p.phone,
      conditions: p.conditions,
      allergies: p.allergies,
      vitals: p.vitals,
      organizationId: p.organizationId,
    };
  });

  app.get('/patients/:id/family', { preHandler: requirePermission('patient:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const patient = await prisma.patient.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const members = settings[`family:patient:${id}`];
    return Array.isArray(members) ? members : [];
  });

  app.post('/patients', { preHandler: requirePermission('patient:create') }, async (request, reply) => {
    const body = patientCreateSchema.parse(request.body);
    const id = await generatePatientId();
    const patient = await prisma.patient.create({
      data: {
        id,
        organizationId: request.user.orgId,
        name: body.name,
        ...nameKeyFields(body.name),
        nameBn: body.nameBn,
        init: body.name.charAt(0),
        age: body.age,
        sex: body.sex,
        blood: body.blood,
        phone: body.phone,
      },
    });
    // Told, not refused: other clients create patients too, and the desk asks
    // GET /patients/similar before it gets here.
    const possibleDuplicates = (await likelyMatches(request.user.orgId, { name: body.name, phone: body.phone, sex: body.sex, age: body.age }, 6)).filter((m) => m.id !== patient.id).slice(0, 5);
    return reply.status(201).send({ ...patient, possibleDuplicates });
  });

  app.patch('/patients/:id', { preHandler: requirePermission('patient:update') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = patientPatchSchema.parse(request.body);
    const existing = await prisma.patient.findFirst({
      where: await patientWhereById(request, id),
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });
    const patient = await prisma.patient.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name, ...nameKeyFields(body.name) }),
        ...(body.nameBn !== undefined && { nameBn: body.nameBn }),
        ...(body.age !== undefined && { age: body.age }),
        ...(body.sex !== undefined && { sex: body.sex }),
        ...(body.blood !== undefined && { blood: body.blood }),
        ...(body.phone !== undefined && { phone: body.phone }),
        ...(body.conditions !== undefined && { conditions: body.conditions as Prisma.InputJsonValue }),
        ...(body.allergies !== undefined && { allergies: body.allergies as Prisma.InputJsonValue }),
        ...(body.vitals !== undefined && { vitals: body.vitals as Prisma.InputJsonValue }),
      },
    });
    return patient;
  });

  /** Recent patient-self-reported readings in a clinically urgent band — for the
   *  clinician dashboard "Critical readings" triage card. */
  app.get('/vitals/alerts', { preHandler: requirePermission('vitals:read') }, async (request) => {
    try {
      const since = new Date(Date.now() - 7 * 86400000);
      const rows = await prisma.vitalReading.findMany({
        where: { recordedBy: 'patient', recordedAt: { gte: since }, patient: { organizationId: request.user.orgId } },
        orderBy: { recordedAt: 'desc' },
        take: 40,
        include: { patient: { select: { id: true, name: true, init: true } } },
      });
      const critical = (r: { bp: string | null; pulse: number | null; glucose: number | null; temp: number | null }) => {
        const a: string[] = [];
        if (r.bp) {
          const [sys, dia] = r.bp.split('/').map(Number);
          if (sys >= 160 || dia >= 100) a.push(`BP ${r.bp}`);
          else if (sys < 90 || dia < 60) a.push(`low BP ${r.bp}`);
        }
        if (r.pulse != null && (r.pulse >= 120 || r.pulse <= 45)) a.push(`pulse ${r.pulse}`);
        if (r.glucose != null && (r.glucose >= 11.1 || r.glucose <= 3.0)) a.push(`glucose ${r.glucose}`);
        if (r.temp != null && r.temp >= 39) a.push(`temp ${r.temp}°C`);
        return a.length ? a.join(', ') : null;
      };
      const seen = new Set<string>();
      const out: { patientId: string; name: string; init: string; label: string; at: string }[] = [];
      for (const r of rows) {
        const label = critical(r);
        if (!label || seen.has(r.patient.id)) continue; // one (latest) per patient
        seen.add(r.patient.id);
        out.push({ patientId: r.patient.id, name: r.patient.name, init: r.patient.init, label, at: r.recordedAt.toISOString() });
        if (out.length >= 5) break;
      }
      return out;
    } catch {
      // Soft-fail when Supabase session pool is exhausted — keep dashboard usable.
      return [];
    }
  });

  app.get('/patients/:id/vitals/history', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const p = await prisma.patient.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!p) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const tableRows = await prisma.vitalReading.findMany({
      where: { patientId: id },
      orderBy: { recordedAt: 'desc' },
      take: 50,
    });

    if (tableRows.length > 0) {
      const latest = tableRows[0]!;
      const current = {
        bp: latest.bp ?? undefined,
        pulse: latest.pulse ?? undefined,
        weight: latest.weight ?? undefined,
        glucose: latest.glucose ?? undefined,
        temp: latest.temp ?? undefined,
      };
      const history = tableRows.map((r) => ({
        at: r.recordedAt.toISOString(),
        recordedBy: r.recordedBy,
        bp: r.bp,
        pulse: r.pulse,
        weight: r.weight,
        glucose: r.glucose,
        temp: r.temp,
      }));
      return { current, history };
    }

    const vitals = (p.vitals as Record<string, unknown>) ?? {};
    const history = (vitals.history as Array<Record<string, unknown>>) ?? [];
    const { history: _h, ...current } = vitals;
    return { current, history };
  });

  app.post('/patients/:id/vitals', { preHandler: requirePermission('vitals:create') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = vitalsReadingSchema.parse(request.body);
    const p = await prisma.patient.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!p) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const prev = (p.vitals as Record<string, unknown>) ?? {};
    const history = (prev.history as Array<Record<string, unknown>>) ?? [];
    const entry = {
      at: new Date().toISOString(),
      recordedBy: request.user.name,
      ...body,
    };
    const next = {
      ...prev,
      ...(body.bp !== undefined && { bp: body.bp }),
      ...(body.pulse !== undefined && { pulse: body.pulse }),
      ...(body.weight !== undefined && { weight: body.weight }),
      ...(body.glucose !== undefined && { glucose: body.glucose }),
      ...(body.temp !== undefined && { temp: body.temp }),
      history: [entry, ...history].slice(0, 50),
    };

    await prisma.$transaction([
      prisma.patient.update({ where: { id }, data: { vitals: next as Prisma.InputJsonValue } }),
      prisma.vitalReading.create({
        data: {
          patientId: id,
          recordedBy: request.user.name,
          bp: body.bp,
          pulse: body.pulse,
          weight: body.weight,
          glucose: body.glucose,
          temp: body.temp,
        },
      }),
    ]);
    await prisma.historyEvent.create({
      data: {
        patientId: id,
        type: 'Vitals',
        cat: 'vitals',
        eventDate: new Date(),
        doc: request.user.name,
        summary: [body.bp && `BP ${body.bp}`, body.pulse && `Pulse ${body.pulse}`, body.glucose && `Glucose ${body.glucose}`]
          .filter(Boolean)
          .join(' · ') || 'Vitals recorded',
        payload: entry,
      },
    });
    return { ok: true, vitals: next };
  });

  app.post('/patients/:id/avatar', { preHandler: requireRole('doctor', 'assistant', 'admin', 'patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    // Organisation scope alone let a patient replace any patient's avatar.
    await assertOwnPatientOrStaff(request, id);
    const p = await prisma.patient.findFirst({ where: { id, organizationId: request.user.orgId } });
    if (!p) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const data = await request.file();
    if (!data) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Image required' } });
    const buffer = await data.toBuffer();
    const storageKey = await saveUpload(buffer, data.filename);
    await changeOrgSettings(request.user.orgId, async (settings) => {
      settings[`avatar:patient:${id}`] = storageKey;
    });
    return { ok: true, avatarUrl: `/api/v1/avatars/${encodeURIComponent(storageKey)}` };
  });

  app.delete('/patients/:id', { preHandler: requirePermission('patient:delete') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.patient.findFirst({
      where: await patientWhereById(request, id),
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });
    await prisma.patient.delete({ where: { id } });
    await prisma.auditLog.create({
      data: {
        organizationId: existing.organizationId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Admin',
        actorRole: request.user.role,
        action: 'patient.deleted',
        target: id,
        detail: existing.name,
      },
    });
    return { ok: true };
  });

  /** GDPR-style erasure: delete portal login, all medical records, and org settings keys. */
  app.post('/patients/:id/purge', { preHandler: requirePermission('patient:purge') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { confirm } = (request.body ?? {}) as { confirm?: string };
    const existing = await prisma.patient.findFirst({
      where: await patientWhereById(request, id),
    });
    if (!existing) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });
    if (confirm !== existing.id) {
      return reply.status(400).send({ error: { code: 'CONFIRM_REQUIRED', message: 'Send { confirm: patientId } to purge' } });
    }

    const profile = await prisma.patientProfile.findUnique({ where: { patientId: id } });
    if (profile) {
      await prisma.user.delete({ where: { id: profile.userId } });
    }
    const stillExists = await prisma.patient.findFirst({ where: { id } });
    if (stillExists) {
      await prisma.patient.delete({ where: { id } });
    }

    await changeOrgSettings(existing.organizationId, async (settings) => {
      delete settings[`avatar:patient:${id}`];
      delete settings[`family:patient:${id}`];
      if (profile) delete settings[`pushTokens:${profile.userId}`];
    });

    await prisma.auditLog.create({
      data: {
        organizationId: existing.organizationId,
        actorId: request.user.sub,
        actorName: request.user.name ?? 'Admin',
        actorRole: request.user.role,
        action: 'patient.purged',
        target: id,
        detail: `GDPR purge: ${existing.name}`,
      },
    });
    return { ok: true, purged: id };
  });

  app.get('/patients/:id/reports', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (request.user.role === 'patient') {
      const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
      if (profile?.patientId !== id) {
        return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Forbidden' } });
      }
    }
    const patient = await prisma.patient.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });
    const reports = await prisma.reportUpload.findMany({
      where: { patientId: id },
      orderBy: { createdAt: 'desc' },
    });
    return reports.map((r) => ({
      id: r.id,
      type: r.type,
      labSource: r.labSource,
      createdAt: r.createdAt.toISOString(),
      url: `/api/v1/reports/${r.id}/file`,
    }));
  });

  app.post('/patients/:id/reports', { preHandler: requireRole('assistant', 'doctor', 'admin', 'patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertOwnPatientOrStaff(request, id);
    const patient = await prisma.patient.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const data = await request.file();
    if (!data) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'File required' } });
    const buffer = await data.toBuffer();
    const storageKey = await saveUpload(buffer, data.filename);
    const fields = data.fields as Record<string, { value?: string } | undefined>;
    const type = (fields.type as { value?: string })?.value ?? 'report';
    const labSource = (fields.labSource as { value?: string })?.value;

    const report = await prisma.reportUpload.create({
      data: {
        patientId: id,
        uploadedById: request.user.sub,
        type,
        labSource,
        storageKey,
      },
    });

    await prisma.historyEvent.create({
      data: {
        patientId: id,
        type: 'Report',
        cat: 'report',
        eventDate: new Date(),
        doc: request.user.name,
        summary: `${type}${labSource ? ` · ${labSource}` : ''}`,
        payload: {
          reportId: report.id,
          type,
          labSource,
          reportUrl: `/api/v1/reports/${report.id}/file`,
        },
      },
    });

    const patientProfile = await prisma.patientProfile.findUnique({ where: { patientId: id } });
    if (patientProfile) {
      await prisma.notification.create({
        data: {
          userId: patientProfile.userId,
          cat: 'report',
          text: request.user.role === 'patient' ? 'Report uploaded to your record' : 'New report added to your record',
          meta: `${type}${labSource ? ` · ${labSource}` : ''}`,
          unread: true,
        },
      });
    }

    return reply.status(201).send({
      id: report.id,
      type: report.type,
      labSource: report.labSource,
      url: `/api/v1/reports/${report.id}/file`,
      createdAt: report.createdAt.toISOString(),
    });
  });

  app.get('/reports/:id/file', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const report = await prisma.reportUpload.findUnique({
      where: { id },
      include: { patient: { select: { organizationId: true } } },
    });
    if (!report) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Report not found' } });
    }
    const platformAdmin = await isPlatformAdminUser(request);
    if (!platformAdmin && report.patient.organizationId !== request.user.orgId) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Report not found' } });
    }
    // A patient reads their own reports only: the clinic check alone let one
    // patient fetch another's by id.
    const own = await ownPatientNarrowing(request);
    if (own && report.patientId !== own) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Report not found' } });
    }
    const buffer = await readUpload(report.storageKey);
    return reply.header('Content-Type', mimeFromName(report.storageKey)).send(buffer);
  });

  /**
   * Avatars, logos and signatures, by storage key. Every such key is written
   * into its clinic's settings when uploaded, so a key is served only to that
   * clinic (or the platform): this route once served any upload to anyone
   * signed in, a report or a film included, from any clinic.
   */
  app.get('/avatars/:key', { preHandler: requireAuth }, async (request, reply) => {
    const { key } = request.params as { key: string };
    const decoded = decodeURIComponent(key);
    if (!(await isPlatformAdminUser(request))) {
      const org = await prisma.organization.findUnique({ where: { id: request.user.orgId }, select: { settings: true } });
      const referenced = Object.values((org?.settings ?? {}) as Record<string, unknown>).some((v) => v === decoded);
      if (!referenced) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Image not found' } });
    }
    const buffer = await readUpload(decoded);
    return reply.header('Content-Type', mimeFromName(decoded)).send(buffer);
  });

  app.get('/patients/:id/conditions', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (request.user.role === 'patient') {
      const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
      if (profile?.patientId !== id) {
        return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Forbidden' } });
      }
    }
    const patient = await prisma.patient.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const issuedRx = await prisma.prescription.findMany({
      where: { patientId: id, status: 'issued' },
      select: { id: true, dx: true, issuedAt: true },
      orderBy: { issuedAt: 'desc' },
    });

    return {
      conditions: parseStringArray(patient.conditions),
      chronicConditions: parseStringArray(patient.conditions),
      allergies: parseStringArray(patient.allergies),
      problems: buildDiagnosisProblems(issuedRx),
    };
  });

  app.get('/patients/:id/prescriptions', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (request.user.role === 'patient') {
      const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
      if (profile?.patientId !== id) {
        return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Forbidden' } });
      }
    }
    const patient = await prisma.patient.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const { limit, offset } = parsePagination(request.query as { page?: string; limit?: string; offset?: string });
    const where = { patientId: id, status: 'issued' as const };
    const [prescriptions, total] = await Promise.all([
      prisma.prescription.findMany({
        where,
        include: { lines: true },
        orderBy: { issuedAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.prescription.count({ where }),
    ]);

    const doctorIds = [...new Set(prescriptions.map((rx) => rx.doctorId))];
    const [doctors, org] = await Promise.all([
      doctorIds.length
        ? prisma.doctorProfile.findMany({
            where: { id: { in: doctorIds } },
            include: { user: { select: { id: true, name: true } } },
          })
        : Promise.resolve([]),
      doctorIds.length
        ? prisma.organization.findUnique({ where: { id: request.user.orgId }, select: { settings: true } })
        : Promise.resolve(null),
    ]);
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const doctorById = new Map(
      doctors.map((d) => {
        const sigKey = settings[`signature:doctor:${d.user.id}`] as string | undefined;
        return [
          d.id,
          {
            name: d.user.name,
            spec: d.spec,
            bmdc: d.bmdc,
            signatureUrl: sigKey ? `/api/v1/avatars/${encodeURIComponent(sigKey)}` : null,
          },
        ];
      }),
    );

    const items = prescriptions.map((rx) =>
      serializePatientPrescription(rx, doctorById.get(rx.doctorId) ?? null),
    );
    return paginatedResponse(items, total, limit, offset);
  });

  app.get('/patients/:id/history', { preHandler: requirePermission('encounter:read') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const patient = await prisma.patient.findFirst({
      where: { id, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const events = await prisma.historyEvent.findMany({
      where: { patientId: id },
      orderBy: { eventDate: 'desc' },
    });

    return events.map(serializeDoctorHistoryEvent);
  });
}
