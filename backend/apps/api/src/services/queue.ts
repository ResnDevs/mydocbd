import { prisma, QueueEntryStatus } from '@connected-care/db';
import { publishQueueUpdate } from '../lib/redis.js';

function mapStatus(s: QueueEntryStatus): 'waiting' | 'in-progress' | 'completed' | 'skipped' {
  if (s === 'in_progress') return 'in-progress';
  if (s === 'waiting' || s === 'arrived') return 'waiting';
  if (s === 'completed') return 'completed';
  return 'skipped';
}

/**
 * Compute the UTC [start, end) bounds for a calendar day (YYYY-MM-DD, or today)
 * in the clinic's IANA timezone (default Asia/Dhaka, UTC+06:00).
 * Never throws on an invalid/legacy timezone string — falls back to Asia/Dhaka.
 */
export function clinicDayBounds(timeZone = 'Asia/Dhaka', dateYmd?: string): { date: string; start: Date; end: Date } {
  let tz = (timeZone || 'Asia/Dhaka').trim() || 'Asia/Dhaka';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = 'Asia/Dhaka';
  }

  const partsOf = (d: Date) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
    return {
      year: get('year'),
      month: get('month'),
      day: get('day'),
      hour: get('hour') % 24,
      minute: get('minute'),
      second: get('second'),
    };
  };

  let ymd: string;
  if (dateYmd && /^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) {
    ymd = dateYmd;
  } else {
    const nowP = partsOf(new Date());
    ymd = `${String(nowP.year).padStart(4, '0')}-${String(nowP.month).padStart(2, '0')}-${String(nowP.day).padStart(2, '0')}`;
  }

  // Determine the timezone offset at local noon on that date.
  const probe = new Date(`${ymd}T12:00:00Z`);
  const p = partsOf(probe);
  const localAsUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offsetMs = localAsUtcMs - probe.getTime();

  const startMs = Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)), 0, 0, 0) - offsetMs;
  return { date: ymd, start: new Date(startMs), end: new Date(startMs + 86_400_000) };
}

async function chamberTimezone(chamberId: string): Promise<string> {
  const chamber = await prisma.chamber.findUnique({
    where: { id: chamberId },
    select: { organization: { select: { timezone: true } } },
  });
  return chamber?.organization?.timezone || 'Asia/Dhaka';
}

export async function getQueuePayload(chamberId: string, timeZoneOverride?: string) {
  if (!chamberId?.trim()) {
    return { paused: false, nextTokenNumber: 1, current: null, waiting: [] };
  }

  // Keep queries sequential and minimal so serverless connection_limit=1 never stalls.
  const state = await prisma.queueState.findUnique({ where: { chamberId } });
  const tz = timeZoneOverride ?? (await chamberTimezone(chamberId));
  const { start, end } = clinicDayBounds(tz);

  // Single query for all of today's entries gives us waiting list, current entry,
  // and daily serial count without extra round trips or heavy Patient JSON blobs.
  const todayEntries = await prisma.queueEntry.findMany({
    where: {
      chamberId,
      createdAt: { gte: start, lt: end },
    },
    include: { patient: { select: { id: true, name: true } } },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });

  const current = state?.currentEntryId
    ? (todayEntries.find((e) => e.id === state.currentEntryId) ?? null)
    : null;

  return {
    paused: state?.paused ?? false,
    nextTokenNumber: todayEntries.length + 1,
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
    waiting: todayEntries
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

export async function getDailyQueueRegister(chamberId: string, dateYmd?: string) {
  const tz = await chamberTimezone(chamberId);
  const { date, start, end } = clinicDayBounds(tz, dateYmd);
  const rows = await prisma.queueEntry.findMany({
    where: { chamberId, createdAt: { gte: start, lt: end } },
    include: { patient: { select: { id: true, name: true, phone: true } } },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });

  const entries = rows.map((e, idx) => ({
    id: e.id,
    serial: idx + 1,
    token: e.token,
    patientId: e.patientId,
    name: e.patient.name,
    phone: e.patient.phone,
    meta: e.meta,
    initialDiagnosis: e.initialDiagnosis,
    status: mapStatus(e.status),
    checkedInAt: e.createdAt.toISOString(),
  }));

  return {
    date,
    total: entries.length,
    waiting: entries.filter((e) => e.status === 'waiting').length,
    inProgress: entries.filter((e) => e.status === 'in-progress').length,
    completed: entries.filter((e) => e.status === 'completed').length,
    skipped: entries.filter((e) => e.status === 'skipped').length,
    entries,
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
  const [state, patient, tz] = await Promise.all([
    prisma.queueState.findUnique({ where: { chamberId } }),
    prisma.patient.findFirst({ where: { id: patientId, organizationId: orgId } }),
    chamberTimezone(chamberId),
  ]);
  if (!state) throw Object.assign(new Error('Queue not found'), { statusCode: 404 });
  if (!patient) throw Object.assign(new Error('Patient not found'), { statusCode: 404 });

  const { start, end } = clinicDayBounds(tz);

  // Lock the chamber's QueueState row so two concurrent check-ins never take
  // the same daily serial. Every day starts fresh from serial 1 (A-1, A-2, ...),
  // while all previous days' QueueEntry rows stay recorded in the database.
  const token = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "QueueState" WHERE "chamberId" = ${chamberId} FOR UPDATE`;
    const todayCount = await tx.queueEntry.count({
      where: { chamberId, createdAt: { gte: start, lt: end } },
    });
    const serial = todayCount + 1;
    const nextToken = `A-${serial}`;
    await tx.queueEntry.create({
      data: {
        chamberId,
        patientId,
        token: nextToken,
        sortOrder: serial,
        meta: `${patient.age}${patient.sex} · ${patient.blood}`,
        status: 'waiting',
        vitals: vitals ?? undefined,
        initialDiagnosis: initialDiagnosis ?? undefined,
      },
    });
    await tx.queueState.update({
      where: { chamberId },
      data: { nextTokenNumber: serial + 1 },
    });
    return nextToken;
  });

  await broadcastQueue(chamberId);
  return { token };
}

export async function callNext(chamberId: string) {
  const [state, tz] = await Promise.all([
    prisma.queueState.findUnique({ where: { chamberId } }),
    chamberTimezone(chamberId),
  ]);
  if (!state) throw Object.assign(new Error('Queue not found'), { statusCode: 404 });

  const { start, end } = clinicDayBounds(tz);
  const next = await prisma.queueEntry.findFirst({
    where: { chamberId, status: 'waiting', createdAt: { gte: start, lt: end } },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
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
