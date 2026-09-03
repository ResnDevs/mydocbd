import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@connected-care/db';
import { prisma } from '@connected-care/db';
import { z } from 'zod';
import {
  buildDiagnosisProblems,
  parseStringArray,
  serializePatientHistoryEvent,
  serializePatientPrescription,
} from '../lib/patient-medical.js';
import { requireRole } from '../plugins/auth-guard.js';
import { saveUpload } from '../services/storage.js';
import { saveUserPushToken } from '../services/push.js';
import { getTeleconsultRoom } from '../services/teleconsult.js';
import { patientBloodDonorSchema } from '@connected-care/backend-shared';
import { recordBloodDonationForDonor, syncBloodDonorFromUser } from '../services/blood-support.js';

const patientNotificationPrefsSchema = z.object({
  smsAppointments: z.boolean().optional(),
  smsPrescriptions: z.boolean().optional(),
  smsReminders: z.boolean().optional(),
  emailAlerts: z.boolean().optional(),
});

function formatAlertTime(iso: string) {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  if (diff < 3600_000) return `${Math.max(1, Math.floor(diff / 60_000))}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3600_000)}h`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const ALERT_COLORS: Record<string, [string, string]> = {
  rx: ['#E7F0FD', '#2563A8'],
  appt: ['#E8F2EE', '#3F7A68'],
  report: ['#FAEEF1', '#8a3556'],
  followup: ['#FBF6DC', '#8A7515'],
  vitals: ['#ECEEF6', '#252B60'],
};

export async function meRoutes(app: FastifyInstance) {
  app.get('/me', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: request.user.sub },
      include: { patient: true },
    });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });
    const p = profile.patient;
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const avatarKey = settings[`avatar:patient:${p.id}`] as string | undefined;
    return {
      id: p.id,
      name: p.name,
      nameBn: p.nameBn,
      init: p.init,
      age: p.age,
      sex: p.sex,
      blood: p.blood,
      phone: p.phone,
      district: p.district,
      area: p.area,
      isBloodDonor: p.isBloodDonor,
      lastDonationAt: p.lastDonationAt?.toISOString() ?? null,
      donationCount: p.donationCount,
      conditions: p.conditions,
      allergies: p.allergies,
      vitals: p.vitals,
      avatarUrl: avatarKey ? `/api/v1/avatars/${encodeURIComponent(avatarKey)}` : null,
    };
  });

  app.post('/me/avatar', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });

    const data = await request.file();
    if (!data) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Image required' } });
    const buffer = await data.toBuffer();
    const storageKey = await saveUpload(buffer, data.filename);
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
    settings[`avatar:patient:${profile.patientId}`] = storageKey;
    await prisma.organization.update({
      where: { id: request.user.orgId },
      data: { settings: settings as Prisma.InputJsonValue },
    });
    return { ok: true, avatarUrl: `/api/v1/avatars/${encodeURIComponent(storageKey)}` };
  });

  app.patch('/me/blood-donor', { preHandler: requireRole('patient') }, async (request, reply) => {
    const body = patientBloodDonorSchema.parse(request.body);
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: request.user.sub },
      include: { patient: true, user: true },
    });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });
    const updated = await prisma.patient.update({
      where: { id: profile.patientId },
      data: {
        ...(body.district !== undefined && { district: body.district }),
        ...(body.area !== undefined && { area: body.area }),
        ...(body.isBloodDonor !== undefined && { isBloodDonor: body.isBloodDonor }),
        ...(body.lastDonationAt !== undefined && {
          lastDonationAt: body.lastDonationAt ? new Date(body.lastDonationAt) : null,
        }),
      },
    });
    await syncBloodDonorFromUser({
      name: updated.name,
      mobile: updated.phone,
      bloodGroup: updated.blood,
      district: updated.district,
      area: updated.area,
      isBloodDonor: updated.isBloodDonor,
      lastDonationAt: updated.lastDonationAt,
      donationCount: updated.donationCount,
    }).catch(() => undefined);
    return {
      ok: true,
      district: updated.district,
      area: updated.area,
      isBloodDonor: updated.isBloodDonor,
      lastDonationAt: updated.lastDonationAt?.toISOString() ?? null,
      donationCount: updated.donationCount,
    };
  });

  app.post('/patient/blood-donation', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: request.user.sub },
      include: { patient: true },
    });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });
    const p = profile.patient;
    if (!p.isBloodDonor) {
      return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Register as a blood donor first' } });
    }
    const now = new Date();
    const updated = await prisma.patient.update({
      where: { id: p.id },
      data: { lastDonationAt: now, donationCount: { increment: 1 } },
    });
    await syncBloodDonorFromUser({
      name: updated.name,
      mobile: updated.phone,
      bloodGroup: updated.blood,
      district: updated.district,
      area: updated.area,
      isBloodDonor: true,
      lastDonationAt: now,
      donationCount: updated.donationCount,
    }).catch(() => undefined);
    await recordBloodDonationForDonor(updated.phone).catch(() => undefined);
    return {
      ok: true,
      lastDonationAt: updated.lastDonationAt?.toISOString(),
      donationCount: updated.donationCount,
    };
  });

  app.get('/me/notification-prefs', { preHandler: requireRole('patient') }, async (request) => {
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const prefs = (settings[`patientPrefs:${request.user.sub}`] as Record<string, boolean>) ?? {};
    return {
      smsAppointments: prefs.smsAppointments ?? true,
      smsPrescriptions: prefs.smsPrescriptions ?? true,
      smsReminders: prefs.smsReminders ?? true,
      emailAlerts: prefs.emailAlerts ?? false,
    };
  });

  app.put('/me/notification-prefs', { preHandler: requireRole('patient') }, async (request) => {
    const body = patientNotificationPrefsSchema.parse(request.body);
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
    const prev = (settings[`patientPrefs:${request.user.sub}`] as Record<string, boolean>) ?? {};
    settings[`patientPrefs:${request.user.sub}`] = { ...prev, ...body };
    await prisma.organization.update({
      where: { id: request.user.orgId },
      data: { settings: settings as Prisma.InputJsonValue },
    });
    return settings[`patientPrefs:${request.user.sub}`];
  });

  app.get('/me/care-plan', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: request.user.sub },
      include: { patient: true },
    });
    if (!profile) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });
    }

    const patientId = profile.patientId;
    const p = profile.patient;

    const recentRx = await prisma.prescription.findMany({
      where: { patientId, status: 'issued' },
      orderBy: { issuedAt: 'desc' },
      take: 5,
      include: {
        lines: true,
        patient: false,
      },
    });

    const latest = recentRx[0] ?? null;
    let doctorName: string | null = null;
    if (latest?.doctorId) {
      const doc = await prisma.doctorProfile.findUnique({
        where: { id: latest.doctorId },
        include: { user: { select: { name: true } } },
      });
      doctorName = doc?.user.name ?? null;
    }

    const adviceFromRx = (rx: { advice: unknown }) => {
      const raw = rx.advice;
      return Array.isArray(raw) ? (raw as string[]).filter((a) => typeof a === 'string' && a.trim()) : [];
    };

    const rulesSet = new Set<string>();
    for (const rx of recentRx) {
      for (const a of adviceFromRx(rx)) rulesSet.add(a.trim());
    }
    const rulesToFollow = [...rulesSet];
    const lifestyleAdvice = latest ? adviceFromRx(latest) : [];

    const doses = await prisma.medicineDose.findMany({
      where: { patientId },
    });

    const names = [...new Set(doses.map((d) => d.name))];
    const catalog = names.length
      ? await prisma.drug.findMany({
          where: {
            organizationId: null,
            OR: names.map((n) => ({ name: { equals: n, mode: 'insensitive' as const } })),
          },
        })
      : [];
    const byName = new Map(catalog.map((c) => [c.name.toLowerCase(), c]));

    type ScheduleMed = {
      id: string;
      name: string;
      generic?: string | null;
      strength?: string | null;
      when: string;
      taken: boolean;
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const toMed = (d: (typeof doses)[0]): ScheduleMed => {
      const info = byName.get(d.name.toLowerCase());
      return {
        id: d.id,
        name: d.name,
        generic: d.generic ?? info?.generic,
        strength: info?.strength,
        when: d.whenText,
        taken: !!d.takenAt && d.takenAt >= today,
      };
    };

    const schedule = {
      morning: doses.filter((d) => d.timeOfDay === 'morning').map(toMed),
      afternoon: doses.filter((d) => d.timeOfDay === 'noon').map(toMed),
      evening: doses.filter((d) => d.timeOfDay === 'night').map(toMed),
    };

    return {
      diagnosis: latest?.dx ?? null,
      clinicalNote: latest?.clinicalNote ?? null,
      doctorName,
      issuedAt: latest?.issuedAt?.toISOString() ?? null,
      shareToken: latest?.shareToken ?? null,
      rulesToFollow,
      lifestyleAdvice,
      conditions: p.conditions ?? [],
      allergies: p.allergies ?? [],
      schedule,
    };
  });

  app.get('/me/medicines', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return [];

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const doses = await prisma.medicineDose.findMany({
      where: { patientId: profile.patientId },
    });

    const names = [...new Set(doses.map((d) => d.name))];
    const catalog = names.length
      ? await prisma.drug.findMany({
          where: {
            organizationId: null,
            OR: names.map((n) => ({ name: { equals: n, mode: 'insensitive' as const } })),
          },
        })
      : [];
    const byName = new Map(catalog.map((c) => [c.name.toLowerCase(), c]));

    return doses.map((d) => {
      const info = byName.get(d.name.toLowerCase());
      return {
        id: d.id,
        name: d.name,
        generic: d.generic ?? info?.generic,
        strength: info?.strength,
        form: info?.form,
        manufacturer: info?.manufacturer,
        priceBdt: info?.priceBdt,
        drugClass: info?.drugClass,
        timeOfDay: d.timeOfDay,
        when: d.whenText,
        taken: !!d.takenAt && d.takenAt >= today,
      };
    });
  });

  app.post('/me/medicines/:doseId/taken', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { doseId } = request.params as { doseId: string };
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });

    const dose = await prisma.medicineDose.findFirst({
      where: { id: doseId, patientId: profile.patientId },
    });
    if (!dose) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Dose not found' } });

    await prisma.medicineDose.update({ where: { id: doseId }, data: { takenAt: new Date() } });
    return { ok: true };
  });

  app.get('/me/history', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return [];

    const events = await prisma.historyEvent.findMany({
      where: { patientId: profile.patientId },
      orderBy: { eventDate: 'desc' },
    });

    return events.map(serializePatientHistoryEvent);
  });

  app.get('/me/conditions', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: request.user.sub },
      include: { patient: true },
    });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });

    const p = profile.patient;
    const issuedRx = await prisma.prescription.findMany({
      where: { patientId: p.id, status: 'issued' },
      select: { id: true, dx: true, issuedAt: true },
      orderBy: { issuedAt: 'desc' },
    });

    return {
      conditions: parseStringArray(p.conditions),
      chronicConditions: parseStringArray(p.conditions),
      allergies: parseStringArray(p.allergies),
      problems: buildDiagnosisProblems(issuedRx),
    };
  });

  app.get('/me/prescriptions', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return [];

    const prescriptions = await prisma.prescription.findMany({
      where: { patientId: profile.patientId, status: 'issued' },
      include: { lines: true },
      orderBy: { issuedAt: 'desc' },
    });

    const doctorIds = [...new Set(prescriptions.map((rx) => rx.doctorId))];
    const doctors = doctorIds.length
      ? await prisma.doctorProfile.findMany({
          where: { id: { in: doctorIds } },
          include: { user: { select: { name: true } } },
        })
      : [];
    const doctorById = new Map(doctors.map((d) => [d.id, d.user.name]));

    return prescriptions.map((rx) =>
      serializePatientPrescription(rx, doctorById.get(rx.doctorId) ?? null),
    );
  });

  app.get('/me/prescriptions/:id', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });

    const rx = await prisma.prescription.findFirst({
      where: {
        id,
        patientId: profile.patientId,
        status: 'issued',
        patient: { organizationId: request.user.orgId },
      },
      include: { lines: true },
    });
    if (!rx) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Prescription not found' } });

    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: rx.doctorId },
      include: { user: { select: { name: true } } },
    });

    return serializePatientPrescription(rx, doctor?.user.name ?? null);
  });

  app.get('/me/alerts', { preHandler: requireRole('patient') }, async (request) => {
    const notifications = await prisma.notification.findMany({
      where: { userId: request.user.sub, unread: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return notifications.map((n) => ({
      id: n.id,
      ic: n.cat === 'rx' ? 'pill' : n.cat === 'appt' ? 'appt' : n.cat === 'report' ? 'report' : 'bell',
      title: n.text,
      detail: n.meta ?? '',
      time: formatAlertTime(n.createdAt.toISOString()),
      color: ALERT_COLORS[n.cat] ?? ['#E7F0FD', '#2563A8'],
      href: n.href,
    }));
  });

  app.get('/me/doctors', { preHandler: requireRole('patient') }, async (request) => {
    const doctors = await prisma.doctorProfile.findMany({
      where: { user: { organizationId: request.user.orgId, active: true } },
      include: { user: true, chambers: true },
    });
    return doctors.map((d) => ({
      id: d.id,
      name: d.user.name,
      init: d.init,
      spec: d.spec,
      chamber: d.chambers[0]?.name ?? '',
      chamberId: d.chambers[0]?.id,
      fee: d.consultationFeeBdt ? `৳${d.consultationFeeBdt}` : '৳500',
      worksWithoutAssistant: d.worksWithoutAssistant,
    }));
  });

  app.post('/me/push-token', { preHandler: requireRole('patient', 'doctor', 'assistant', 'admin') }, async (request) => {
    const body = z
      .object({
        token: z.string().min(8),
        platform: z.enum(['web', 'android', 'ios', 'web-push']).default('web'),
        subscription: z
          .object({
            endpoint: z.string().url(),
            keys: z.object({ p256dh: z.string(), auth: z.string() }),
          })
          .optional(),
      })
      .parse(request.body);
    await saveUserPushToken(
      request.user.sub,
      request.user.orgId,
      body.token,
      body.platform,
      body.subscription,
    );
    return { ok: true };
  });

  app.get('/me/problems', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: request.user.sub },
      include: { patient: true },
    });
    if (!profile) return [];

    type ProblemRow = {
      id: string;
      diagnosis: string;
      source: 'condition' | 'prescription' | 'visit';
      date: string | null;
      doctorName: string | null;
      active: boolean;
    };

    const problems: ProblemRow[] = [];
    const seen = new Set<string>();

    const conditions = Array.isArray(profile.patient.conditions) ? profile.patient.conditions : [];
    for (const c of conditions) {
      if (typeof c !== 'string' || !c.trim()) continue;
      const key = c.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      problems.push({
        id: `cond_${key.replace(/\s+/g, '_')}`,
        diagnosis: c.trim(),
        source: 'condition',
        date: null,
        doctorName: null,
        active: true,
      });
    }

    const prescriptions = await prisma.prescription.findMany({
      where: { patientId: profile.patientId, status: 'issued', dx: { not: null } },
      orderBy: { issuedAt: 'desc' },
    });
    const rxDoctorIds = [...new Set(prescriptions.map((p) => p.doctorId))];
    const rxDoctors = rxDoctorIds.length
      ? await prisma.doctorProfile.findMany({
          where: { id: { in: rxDoctorIds } },
          include: { user: { select: { name: true } } },
        })
      : [];
    const rxDoctorNames = new Map(rxDoctors.map((d) => [d.id, d.user.name]));

    for (const rx of prescriptions) {
      const dx = rx.dx?.trim();
      if (!dx) continue;
      const key = dx.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      problems.push({
        id: `rx_${rx.id}`,
        diagnosis: dx,
        source: 'prescription',
        date: rx.issuedAt?.toISOString() ?? null,
        doctorName: rxDoctorNames.get(rx.doctorId) ?? null,
        active: false,
      });
    }

    const appointments = await prisma.appointment.findMany({
      where: { patientId: profile.patientId, initialDiagnosis: { not: null } },
      orderBy: { slotAt: 'desc' },
      take: 30,
    });
    for (const appt of appointments) {
      const dx = appt.initialDiagnosis?.trim();
      if (!dx) continue;
      const key = dx.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      problems.push({
        id: `appt_${appt.id}`,
        diagnosis: dx,
        source: 'visit',
        date: appt.slotAt.toISOString(),
        doctorName: null,
        active: false,
      });
    }

    return problems;
  });

  app.get('/me/reports', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return [];
    const reports = await prisma.reportUpload.findMany({
      where: { patientId: profile.patientId },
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

  app.get('/me/appointments', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return [];

    const appts = await prisma.appointment.findMany({
      where: { patientId: profile.patientId, status: 'confirmed' },
      include: { chamber: true },
      orderBy: { slotAt: 'asc' },
    });

    return Promise.all(
      appts.map(async (a) => {
        const isVideo = a.type === 'video';
        const room = isVideo ? await getTeleconsultRoom(a.id, request.user.orgId) : null;
        return {
          id: a.id,
          slotAt: a.slotAt.toISOString(),
          chamber: a.chamber.name,
          status: a.status,
          type: isVideo ? 'video' : 'in-person',
          initialDiagnosis: a.initialDiagnosis,
          forFamilyName: a.forFamilyName,
          forFamilyRelation: a.forFamilyRelation,
          joinUrl: room?.joinUrl ?? null,
          teleconsultProvider: room?.provider ?? null,
        };
      }),
    );
  });

  const familyMemberSchema = z.object({
    name: z.string().min(2).max(80),
    relation: z.string().min(2).max(40),
    age: z.coerce.number().int().min(0).max(120).optional(),
    phone: z.string().min(6).max(20).optional(),
    isEmergency: z.boolean().optional(),
  });

  async function getFamilyKey(patientId: string) {
    return `family:patient:${patientId}`;
  }

  app.get('/me/family', { preHandler: requireRole('patient') }, async (request) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return [];
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const members = settings[await getFamilyKey(profile.patientId)];
    return Array.isArray(members) ? members : [];
  });

  app.post('/me/family', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });
    const body = familyMemberSchema.parse(request.body);
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
    const key = await getFamilyKey(profile.patientId);
    const existing = Array.isArray(settings[key]) ? (settings[key] as Array<Record<string, unknown>>) : [];
    const member = { id: `fam_${Date.now()}`, ...body };
    settings[key] = [...existing, member];
    await prisma.organization.update({
      where: { id: request.user.orgId },
      data: { settings: settings as Prisma.InputJsonValue },
    });
    return member;
  });

  app.get('/me/queue', { preHandler: requireRole('patient') }, async (request, reply) => {
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });

    const entry = await prisma.queueEntry.findFirst({
      where: {
        patientId: profile.patientId,
        status: { in: ['waiting', 'arrived', 'in_progress'] },
        chamber: { organizationId: request.user.orgId },
      },
      include: { chamber: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!entry) return { inQueue: false };

    const waiting = await prisma.queueEntry.findMany({
      where: {
        chamberId: entry.chamberId,
        status: { in: ['waiting', 'arrived'] },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, patientId: true, status: true },
    });

    const position =
      entry.status === 'in_progress'
        ? 0
        : waiting.findIndex((w) => w.id === entry.id) + 1;
    const avgMinutes = 15;
    const etaMinutes = entry.status === 'in_progress' ? 0 : Math.max(1, position * avgMinutes);

    return {
      inQueue: true,
      token: entry.token,
      status: entry.status === 'in_progress' ? 'with_doctor' : 'waiting',
      chamber: entry.chamber.name,
      position: entry.status === 'in_progress' ? 0 : position,
      ahead: entry.status === 'in_progress' ? 0 : Math.max(0, position - 1),
      etaMinutes,
      etaLabel:
        entry.status === 'in_progress'
          ? 'You are with the doctor now'
          : `About ${etaMinutes} min · ~${position} in line`,
    };
  });

  app.delete('/me/family/:id', { preHandler: requireRole('patient') }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const profile = await prisma.patientProfile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Profile not found' } });
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
    const key = await getFamilyKey(profile.patientId);
    const existing = Array.isArray(settings[key]) ? (settings[key] as Array<{ id: string }>) : [];
    const next = existing.filter((m) => m.id !== id);
    if (next.length === existing.length) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Family member not found' } });
    }
    settings[key] = next;
    await prisma.organization.update({
      where: { id: request.user.orgId },
      data: { settings: settings as Prisma.InputJsonValue },
    });
    return { ok: true };
  });
}
