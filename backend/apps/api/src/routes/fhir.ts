import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '@connected-care/db';
import { requirePermission } from '../plugins/permissions.js';
import {
  admissionEncounter,
  appointmentEncounter,
  capabilityStatement,
  imagingReport,
  labObservation,
  labReport,
  medicationRequests,
  operationOutcome,
  patient as patientResource,
  searchset,
  vitalReadingObservations,
  wardObservations,
} from '../lib/fhir-map.js';

/**
 * Read-only FHIR R4, for an outside system holding `interop:read`.
 *
 * Every answer is limited to the caller's clinic. A patient id from another
 * clinic is "not found", exactly as an unknown one. Only what has been signed
 * off leaves: released lab reports (current version), signed imaging reports,
 * issued prescriptions. Drafts and unverified results are never served.
 *
 * Searches other than Patient require `patient`: there is no clinic-wide dump
 * of every observation.
 */

const GUARD = { preHandler: requirePermission('interop:read') };
const LIMIT = 200;

function send(reply: FastifyReply, status: number, body: unknown) {
  return reply.status(status).header('content-type', 'application/fhir+json; charset=utf-8').send(body);
}

const baseOf = (request: FastifyRequest) => `${request.protocol}://${request.hostname}/api/v1/fhir/r4`;

/** `Patient/P-123` or `P-123`. */
const patientParam = (request: FastifyRequest) => {
  const v = (request.query as Record<string, unknown>).patient ?? (request.query as Record<string, unknown>).subject;
  return typeof v === 'string' && v.trim() ? v.trim().replace(/^Patient\//, '') : null;
};

/** The patient, if this clinic's; otherwise nothing, whatever the reason. */
async function ownPatient(orgId: string, id: string) {
  return prisma.patient.findFirst({ where: { id, organizationId: orgId } });
}

export async function fhirRoutes(app: FastifyInstance) {
  app.get('/fhir/r4/metadata', async (request, reply) => send(reply, 200, capabilityStatement(baseOf(request))));

  app.get('/fhir/r4/Patient/:id', GUARD, async (request, reply) => {
    const { id } = request.params as { id: string };
    const p = await ownPatient(request.user.orgId, id);
    if (!p) return send(reply, 404, operationOutcome('not-found', `Patient/${id} is not known`));
    return send(reply, 200, patientResource(p));
  });

  app.get('/fhir/r4/Patient', GUARD, async (request, reply) => {
    const q = request.query as Record<string, string | undefined>;
    const identifier = q.identifier?.split('|').pop()?.trim();
    const name = q.name?.trim();
    const phone = (q.telecom ?? q.phone)?.split('|').pop()?.trim();
    const count = Math.min(Number(q._count) || 50, LIMIT);
    const rows = await prisma.patient.findMany({
      where: {
        organizationId: request.user.orgId,
        ...(identifier && { id: identifier }),
        ...(name && { OR: [{ name: { contains: name, mode: 'insensitive' as const } }, { nameBn: { contains: name } }] }),
        ...(phone && { phone }),
      },
      orderBy: { createdAt: 'desc' },
      take: count,
    });
    return send(reply, 200, searchset(baseOf(request), rows.map(patientResource)));
  });

  /** The patient the search names, this clinic's, or the answer to send instead. */
  async function subject(request: FastifyRequest, reply: FastifyReply) {
    const id = patientParam(request);
    if (!id) {
      send(reply, 400, operationOutcome('required', 'Search by patient: ?patient=Patient/<id>'));
      return null;
    }
    const p = await ownPatient(request.user.orgId, id);
    if (!p) {
      // An empty bundle, not a 404: a search that matches nothing is not an error,
      // and it must look the same for another clinic's patient as for no patient.
      send(reply, 200, searchset(baseOf(request), []));
      return null;
    }
    return p;
  }

  app.get('/fhir/r4/Encounter', GUARD, async (request, reply) => {
    const p = await subject(request, reply);
    if (!p) return reply;
    const orgId = request.user.orgId;
    const [appts, stays] = await Promise.all([
      prisma.appointment.findMany({ where: { patientId: p.id, chamber: { organizationId: orgId } }, orderBy: { slotAt: 'desc' }, take: LIMIT }),
      prisma.admission.findMany({ where: { organizationId: orgId, patientId: p.id }, include: { ward: { select: { name: true } } }, orderBy: { admittedAt: 'desc' }, take: LIMIT }),
    ]);
    return send(reply, 200, searchset(baseOf(request), [...stays.map(admissionEncounter), ...appts.map(appointmentEncounter)]));
  });

  app.get('/fhir/r4/Observation', GUARD, async (request, reply) => {
    const p = await subject(request, reply);
    if (!p) return reply;
    const orgId = request.user.orgId;
    const category = (request.query as Record<string, string | undefined>).category?.split('|').pop();
    const wantVitals = !category || category === 'vital-signs';
    const wantLab = !category || category === 'laboratory';
    const [readings, wardSets, lab] = await Promise.all([
      wantVitals || wantLab ? prisma.vitalReading.findMany({ where: { patientId: p.id }, orderBy: { recordedAt: 'desc' }, take: LIMIT }) : [],
      wantVitals ? prisma.observation.findMany({ where: { organizationId: orgId, patientId: p.id }, orderBy: { recordedAt: 'desc' }, take: LIMIT }) : [],
      wantLab
        ? prisma.labResult.findMany({
            where: { supersededAt: null, order: { organizationId: orgId, patientId: p.id, deliveredAt: { not: null } } },
            include: { test: { select: { code: true } } },
            orderBy: { verifiedAt: 'desc' },
            take: LIMIT,
          })
        : [],
    ]);
    const clinicSystem = `https://mydocbd.resndevs.com/fhir/clinic/${orgId}/lab-test`;
    const resources = [
      ...readings.flatMap(vitalReadingObservations),
      ...wardSets.flatMap(wardObservations),
      ...lab.map((r) => labObservation(r, p.id, clinicSystem)),
    ].filter((o) => !category || (o.category as Array<{ coding: Array<{ code: string }> }>)[0].coding[0].code === category);
    return send(reply, 200, searchset(baseOf(request), resources));
  });

  app.get('/fhir/r4/DiagnosticReport', GUARD, async (request, reply) => {
    const p = await subject(request, reply);
    if (!p) return reply;
    const orgId = request.user.orgId;
    const [labs, imaging] = await Promise.all([
      prisma.labOrder.findMany({
        where: { organizationId: orgId, patientId: p.id, deliveredAt: { not: null } },
        include: { results: { where: { supersededAt: null }, select: { id: true } } },
        orderBy: { deliveredAt: 'desc' },
        take: LIMIT,
      }),
      prisma.imagingOrder.findMany({ where: { organizationId: orgId, patientId: p.id, signedAt: { not: null } }, orderBy: { signedAt: 'desc' }, take: LIMIT }),
    ]);
    return send(reply, 200, searchset(baseOf(request), [...labs.map((o) => labReport({ ...o, resultIds: o.results.map((r) => r.id) })), ...imaging.map(imagingReport)]));
  });

  app.get('/fhir/r4/MedicationRequest', GUARD, async (request, reply) => {
    const p = await subject(request, reply);
    if (!p) return reply;
    // Prescription has no clinic of its own: it is this clinic's because the patient is.
    const rows = await prisma.prescription.findMany({
      where: { patientId: p.id, status: 'issued', patient: { organizationId: request.user.orgId } },
      include: { lines: true },
      orderBy: { issuedAt: 'desc' },
      take: LIMIT,
    });
    return send(reply, 200, searchset(baseOf(request), rows.flatMap(medicationRequests)));
  });
}
