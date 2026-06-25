import { prisma, QueueEntryStatus } from '@connected-care/db';
import { publishQueueUpdate } from '../lib/redis.js';

function mapStatus(s: QueueEntryStatus): 'waiting' | 'in-progress' | 'completed' | 'skipped' {
  if (s === 'in_progress') return 'in-progress';
  if (s === 'waiting' || s === 'arrived') return 'waiting';
  if (s === 'completed') return 'completed';
  return 'skipped';
}

export async function getQueuePayload(chamberId: string) {
  if (!chamberId?.trim()) {
    return { paused: false, nextTokenNumber: 1, current: null, waiting: [] };
  }

  const state = await prisma.queueState.findUnique({ where: { chamberId } });
  const entries = await prisma.queueEntry.findMany({
    where: { chamberId, status: { in: ['waiting', 'in_progress', 'arrived'] } },
    include: { patient: true },
    orderBy: [{ status: 'asc' }, { sortOrder: 'asc' }],
  });

  const current = state?.currentEntryId
    ? await prisma.queueEntry.findUnique({
        where: { id: state.currentEntryId },
        include: { patient: true },
      })
    : null;

  return {
    paused: state?.paused ?? false,
    nextTokenNumber: state?.nextTokenNumber ?? 1,
    current: current
      ? {
          id: current.id,
          patientId: current.patientId,
          token: current.token,
          name: current.patient.name,
          meta: current.meta,
          initialDiagnosis: current.initialDiagnosis,
          status: mapStatus(current.status),
          tint: current.tint,
          textColor: current.textColor,
        }
      : null,
    waiting: entries
      .filter((e) => e.status === 'waiting' || e.status === 'arrived')
      .map((e) => ({
        id: e.id,
        patientId: e.patientId,
        token: e.token,
        name: e.patient.name,
        meta: e.meta,
        initialDiagnosis: e.initialDiagnosis,
        status: mapStatus(e.status),
        tint: e.tint,
        textColor: e.textColor,
      })),
  };
}

export async function broadcastQueue(chamberId: string) {
  const payload = await getQueuePayload(chamberId);
  await publishQueueUpdate(chamberId, { type: 'queue.updated', payload });
  return payload;
}

export async function checkInPatient(
  orgId: string,
  chamberId: string,
  patientId: string,
  options?: { vitals?: object; initialDiagnosis?: string },
) {
  const vitals = options?.vitals;
  const initialDiagnosis = options?.initialDiagnosis;
  const state = await prisma.queueState.findUnique({ where: { chamberId } });
  if (!state) throw Object.assign(new Error('Queue not found'), { statusCode: 404 });

  const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId: orgId } });
  if (!patient) throw Object.assign(new Error('Patient not found'), { statusCode: 404 });

  const token = `A-${state.nextTokenNumber}`;
  await prisma.$transaction([
    prisma.queueEntry.create({
      data: {
        chamberId,
        patientId,
        token,
        meta: `${patient.age}${patient.sex} · ${patient.blood}`,
        status: 'waiting',
        vitals: vitals ?? undefined,
        initialDiagnosis: initialDiagnosis ?? undefined,
      },
    }),
    prisma.queueState.update({
      where: { chamberId },
      data: { nextTokenNumber: state.nextTokenNumber + 1 },
    }),
  ]);

  await broadcastQueue(chamberId);
  return { token };
}

export async function callNext(chamberId: string) {
  const state = await prisma.queueState.findUnique({ where: { chamberId } });
  if (!state) throw Object.assign(new Error('Queue not found'), { statusCode: 404 });

  const next = await prisma.queueEntry.findFirst({
    where: { chamberId, status: 'waiting' },
    orderBy: { sortOrder: 'asc' },
    include: { patient: true },
  });
  if (!next) return null;

  if (state.currentEntryId) {
    await prisma.queueEntry.update({
      where: { id: state.currentEntryId },
      data: { status: 'completed' },
    });
  }

  await prisma.queueEntry.update({ where: { id: next.id }, data: { status: 'in_progress' } });
  await prisma.queueState.update({ where: { chamberId }, data: { currentEntryId: next.id } });

  await broadcastQueue(chamberId);
  return next;
}

export async function completeCurrent(chamberId: string) {
  const state = await prisma.queueState.findUnique({ where: { chamberId } });
  if (!state?.currentEntryId) return;

  await prisma.queueEntry.update({
    where: { id: state.currentEntryId },
    data: { status: 'completed' },
  });
  await prisma.queueState.update({ where: { chamberId }, data: { currentEntryId: null } });
  await broadcastQueue(chamberId);
}

/** Active queue intake diagnosis for a patient (assistant desk → doctor Rx prefill). */
export async function getPatientQueueInitialDiagnosis(
  orgId: string,
  patientId: string,
  doctorUserId?: string,
) {
  const chamberIds: string[] = [];
  if (doctorUserId) {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: doctorUserId },
      include: { chambers: { select: { id: true } } },
    });
    chamberIds.push(...(doctor?.chambers.map((c) => c.id) ?? []));
  }
  if (chamberIds.length === 0) {
    const orgChambers = await prisma.chamber.findMany({
      where: { organizationId: orgId },
      select: { id: true },
    });
    chamberIds.push(...orgChambers.map((c) => c.id));
  }
  if (chamberIds.length === 0) return null;

  const entry = await prisma.queueEntry.findFirst({
    where: {
      patientId,
      chamberId: { in: chamberIds },
      status: { in: ['waiting', 'arrived', 'in_progress'] },
      initialDiagnosis: { not: null },
    },
    orderBy: { createdAt: 'desc' },
  });
  return entry?.initialDiagnosis?.trim() || null;
}

export async function updateQueueDiagnosis(orgId: string, entryId: string, initialDiagnosis: string) {
  const entry = await prisma.queueEntry.findFirst({
    where: { id: entryId, patient: { organizationId: orgId } },
  });
  if (!entry) throw Object.assign(new Error('Queue entry not found'), { statusCode: 404 });

  await prisma.queueEntry.update({
    where: { id: entryId },
    data: { initialDiagnosis },
  });
  await broadcastQueue(entry.chamberId);
  return { ok: true };
}

export async function skipCurrent(chamberId: string) {
  const state = await prisma.queueState.findUnique({ where: { chamberId } });
  if (!state?.currentEntryId) return;

  await prisma.queueEntry.update({
    where: { id: state.currentEntryId },
    data: { status: 'skipped' },
  });
  await prisma.queueState.update({ where: { chamberId }, data: { currentEntryId: null } });
  await broadcastQueue(chamberId);
}
