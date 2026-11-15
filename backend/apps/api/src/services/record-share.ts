import crypto from 'node:crypto';
import { prisma } from '@connected-care/db';
import { getPlatformOrgId } from './integrations.js';
import { generatePatientId } from '../lib/patient-id.js';
import { nameKeyFields } from '../lib/name-key.js';

export async function isCrossClinicSharingEnabled() {
  const platformId = await getPlatformOrgId();
  if (!platformId) return true;
  const org = await prisma.organization.findUnique({ where: { id: platformId } });
  const flags = (org?.featureFlags ?? {}) as Record<string, boolean>;
  return flags.crossClinicSharing !== false;
}

/**
 * A share code is the whole of the authorization to read another clinic's
 * patient snapshot -- name, phone, conditions, allergies, history and
 * prescriptions -- so it has to be unguessable by anyone allowed to look codes
 * up, which is every doctor on the platform.
 *
 * It was six characters from this 32-letter alphabet: about 1e9 codes, 30 bits,
 * within reach of a patient enumeration across a few IP addresses. Ten
 * characters is about 1e15, 50 bits. Codes already issued in the old format stay
 * valid until they expire.
 */
function generateShareCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 10; i++) code += chars[crypto.randomInt(chars.length)];
  return `CC-${code.slice(0, 5)}-${code.slice(5)}`;
}

export async function buildPatientRecordSnapshot(patientId: string, orgId: string) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: orgId },
    include: { organization: true },
  });
  if (!patient) return null;

  const [history, prescriptions] = await Promise.all([
    prisma.historyEvent.findMany({
      where: { patientId },
      orderBy: { eventDate: 'desc' },
      take: 40,
    }),
    prisma.prescription.findMany({
      where: { patientId, status: 'issued' },
      orderBy: { issuedAt: 'desc' },
      take: 15,
      include: { lines: true },
    }),
  ]);

  return {
    sourceOrgId: orgId,
    sourceOrgName: patient.organization.name,
    sourcePatientId: patient.id,
    patient: {
      id: patient.id,
      name: patient.name,
      age: patient.age,
      sex: patient.sex,
      blood: patient.blood,
      phone: patient.phone,
      conditions: patient.conditions,
      allergies: patient.allergies,
    },
    history: history.map((e) => ({
      type: e.type,
      cat: e.cat,
      eventDate: e.eventDate.toISOString(),
      doc: e.doc,
      summary: e.summary,
    })),
    prescriptions: prescriptions.map((rx) => ({
      id: rx.id,
      dx: rx.dx,
      issuedAt: rx.issuedAt?.toISOString() ?? null,
      lines: rx.lines.map((l) => ({ name: l.name, dose: l.dose, timing: l.timing, duration: l.duration })),
    })),
  };
}

export async function createPatientRecordShare(opts: {
  patientId: string;
  orgId: string;
  userId: string;
  userName: string;
  userRole: string;
  daysValid?: number;
}) {
  if (!(await isCrossClinicSharingEnabled())) {
    throw Object.assign(new Error('Cross-clinic sharing is disabled'), { statusCode: 403 });
  }
  const patient = await prisma.patient.findFirst({
    where: { id: opts.patientId, organizationId: opts.orgId },
  });
  if (!patient) throw Object.assign(new Error('Patient not found'), { statusCode: 404 });

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + (opts.daysValid ?? 7));

  let shareCode = generateShareCode();
  for (let i = 0; i < 5; i++) {
    const exists = await prisma.patientRecordShare.findUnique({ where: { shareCode } });
    if (!exists) break;
    shareCode = generateShareCode();
  }

  const row = await prisma.patientRecordShare.create({
    data: {
      sourceOrgId: opts.orgId,
      sourcePatientId: opts.patientId,
      shareCode,
      expiresAt,
      createdById: opts.userId,
      createdByName: opts.userName,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: opts.orgId,
      actorId: opts.userId,
      actorName: opts.userName,
      actorRole: opts.userRole,
      action: 'record_share.created',
      target: opts.patientId,
      detail: shareCode,
    },
  });

  return row;
}

export async function lookupRecordShareByCode(
  code: string,
  viewer?: { userId: string; userName: string; userRole: string; orgId: string; action: 'looked_up' | 'imported' },
) {
  if (!(await isCrossClinicSharingEnabled())) {
    throw Object.assign(new Error('Cross-clinic sharing is disabled'), { statusCode: 403 });
  }
  const normalized = code.trim().toUpperCase();
  const share = await prisma.patientRecordShare.findFirst({
    where: { shareCode: normalized, revokedAt: null, expiresAt: { gt: new Date() } },
  });
  if (!share) throw Object.assign(new Error('Share code invalid or expired'), { statusCode: 404 });

  const snapshot = await buildPatientRecordSnapshot(share.sourcePatientId, share.sourceOrgId);
  if (!snapshot) throw Object.assign(new Error('Source patient no longer available'), { statusCode: 404 });

  // Written to the *source* clinic's trail: it is that clinic's patient being
  // read by someone outside it, and until now it had no way to know. The
  // importing clinic records its own `record_share.imported` separately.
  if (viewer) {
    const viewerOrg = await prisma.organization.findUnique({ where: { id: viewer.orgId }, select: { name: true } });
    await prisma.auditLog.create({
      data: {
        organizationId: share.sourceOrgId,
        actorId: viewer.userId,
        actorName: viewer.userName,
        actorRole: viewer.userRole,
        action: `record_share.${viewer.action}_externally`,
        target: share.sourcePatientId,
        detail: `${share.shareCode} by ${viewer.userName} at ${viewerOrg?.name ?? 'another facility'}`,
      },
    });
  }

  return { share, snapshot };
}

export async function importSharedRecord(opts: {
  code: string;
  targetOrgId: string;
  userId: string;
  userName: string;
  userRole: string;
}) {
  const { share, snapshot } = await lookupRecordShareByCode(opts.code, {
    userId: opts.userId,
    userName: opts.userName,
    userRole: opts.userRole,
    orgId: opts.targetOrgId,
    action: 'imported',
  });
  if (share.sourceOrgId === opts.targetOrgId) {
    throw Object.assign(new Error('Cannot import from the same clinic'), { statusCode: 400 });
  }

  const doctor = await prisma.user.findUnique({ where: { id: opts.userId } });
  let created = false;
  let patient = await prisma.patient.findFirst({
    where: { organizationId: opts.targetOrgId, phone: snapshot.patient.phone },
  });

  if (!patient) {
    created = true;
    const id = await generatePatientId();
    patient = await prisma.patient.create({
      data: {
        id,
        organizationId: opts.targetOrgId,
        name: snapshot.patient.name,
        ...nameKeyFields(snapshot.patient.name),
        init: snapshot.patient.name.charAt(0) || '?',
        age: snapshot.patient.age,
        sex: snapshot.patient.sex,
        blood: snapshot.patient.blood,
        phone: snapshot.patient.phone,
        conditions: snapshot.patient.conditions as import('@connected-care/db').Prisma.InputJsonValue,
        allergies: snapshot.patient.allergies as import('@connected-care/db').Prisma.InputJsonValue,
      },
    });
  }

  const summary = `Imported ${snapshot.history.length} history events and ${snapshot.prescriptions.length} prescriptions from ${snapshot.sourceOrgName}`;
  await prisma.historyEvent.create({
    data: {
      patientId: patient.id,
      type: 'import',
      cat: 'clinical',
      eventDate: new Date(),
      doc: doctor?.name ?? opts.userName,
      summary,
      payload: {
        shareCode: share.shareCode,
        sourceOrgId: snapshot.sourceOrgId,
        sourceOrgName: snapshot.sourceOrgName,
        sourcePatientId: snapshot.sourcePatientId,
        importedHistory: snapshot.history.slice(0, 20),
        importedPrescriptions: snapshot.prescriptions.slice(0, 10),
      },
    },
  });

  await prisma.patientRecordShare.update({
    where: { id: share.id },
    data: {
      accessedAt: new Date(),
      accessedByOrgId: opts.targetOrgId,
      accessedByName: opts.userName,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: opts.targetOrgId,
      actorId: opts.userId,
      actorName: opts.userName,
      actorRole: doctor?.role ?? 'doctor',
      action: 'record_share.imported',
      target: patient.id,
      detail: share.shareCode,
    },
  });

  return { patientId: patient.id, created, snapshot };
}

export async function revokePatientRecordShare(
  patientId: string,
  orgId: string,
  shareId: string,
  actor: { userId: string; userName: string; userRole: string },
) {
  const share = await prisma.patientRecordShare.findFirst({
    where: { id: shareId, sourcePatientId: patientId, sourceOrgId: orgId, revokedAt: null },
  });
  if (!share) throw Object.assign(new Error('Share not found'), { statusCode: 404 });
  await prisma.patientRecordShare.update({ where: { id: shareId }, data: { revokedAt: new Date() } });

  // Issuing a share was audited and revoking one was not, which left the trail
  // showing codes that appear to still be live.
  await prisma.auditLog.create({
    data: {
      organizationId: orgId,
      actorId: actor.userId,
      actorName: actor.userName,
      actorRole: actor.userRole,
      action: 'record_share.revoked',
      target: patientId,
      detail: share.shareCode,
    },
  });
  return { ok: true };
}
