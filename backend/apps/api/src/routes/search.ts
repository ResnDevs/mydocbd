import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { prisma } from '@connected-care/db';
import { requireAuth } from '../plugins/auth-guard.js';
import { rankDrugs } from '../services/drug-search.js';

function catalogScope(orgId: string): Prisma.DrugWhereInput {
  return { OR: [{ organizationId: orgId }, { organizationId: null }] };
}

export async function searchRoutes(app: FastifyInstance) {
  app.get('/search', { preHandler: requireAuth }, async (request) => {
    const q = String((request.query as { q?: string }).q ?? '').trim();
    if (q.length < 2) {
      return { patients: [], appointments: [], prescriptions: [], drugs: [], messages: [] };
    }

    const orgId = request.user.orgId;
    const [patients, appointments, prescriptions, drugRows, messageRows] = await Promise.all([
      prisma.patient.findMany({
        where: {
          organizationId: orgId,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { phone: { contains: q } },
            { id: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, name: true, phone: true, age: true, sex: true },
        take: 8,
      }),
      prisma.appointment.findMany({
        where: {
          patient: { organizationId: orgId },
          OR: [
            { patient: { name: { contains: q, mode: 'insensitive' } } },
            { patient: { phone: { contains: q } } },
            { meta: { contains: q, mode: 'insensitive' } },
          ],
        },
        include: { patient: { select: { name: true } }, chamber: { select: { name: true } } },
        orderBy: { slotAt: 'desc' },
        take: 8,
      }),
      prisma.prescription.findMany({
        where: {
          patient: { organizationId: orgId },
          OR: [
            { dx: { contains: q, mode: 'insensitive' } },
            { patient: { name: { contains: q, mode: 'insensitive' } } },
            { id: { contains: q, mode: 'insensitive' } },
          ],
        },
        include: { patient: { select: { id: true, name: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 8,
      }),
      prisma.drug.findMany({
        where: {
          ...catalogScope(orgId),
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { generic: { contains: q, mode: 'insensitive' } },
            { manufacturer: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 40,
      }),
      prisma.directMessage.findMany({
        where: {
          organizationId: orgId,
          body: { contains: q, mode: 'insensitive' },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: { patient: { select: { id: true, name: true } } },
      }),
    ]);

    const drugs = rankDrugs(drugRows, q, 8);
    const seenMsg = new Set<string>();
    const messages = [];
    for (const m of messageRows) {
      if (seenMsg.has(m.patientId)) continue;
      seenMsg.add(m.patientId);
      messages.push(m);
      if (messages.length >= 8) break;
    }

    return {
      patients: patients.map((p) => ({
        type: 'patient' as const,
        id: p.id,
        label: p.name,
        meta: `${p.id} · ${p.phone} · ${p.age}${p.sex}`,
      })),
      appointments: appointments.map((a) => ({
        type: 'appointment' as const,
        id: a.id,
        label: a.patient.name,
        meta: `${a.chamber.name} · ${a.slotAt.toISOString()} · ${a.status}`,
      })),
      prescriptions: prescriptions.map((r) => ({
        type: 'prescription' as const,
        id: r.id,
        patientId: r.patientId,
        label: r.patient.name,
        meta: `${r.dx ?? 'Prescription'} · ${r.status}`,
      })),
      drugs: drugs.map((d) => ({
        type: 'drug' as const,
        id: d.id,
        label: d.name,
        meta: `${d.generic} · ${d.strength} · ${d.form}`,
      })),
      messages: messages.map((m) => ({
        type: 'message' as const,
        id: m.patientId,
        patientId: m.patientId,
        label: m.patient.name,
        meta: m.body.slice(0, 80),
      })),
    };
  });
}
