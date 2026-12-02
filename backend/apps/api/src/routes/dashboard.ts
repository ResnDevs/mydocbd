import type { FastifyInstance } from 'fastify';
import { doctorProfileSchema, doctorSettingsSchema } from '@connected-care/backend-shared';
import { prisma, Prisma } from '@connected-care/db';
import { requireRole } from '../plugins/auth-guard.js';
import { requirePermission } from '../plugins/permissions.js';
import { isPlatformAdminUser } from '../lib/platform-admin.js';
import { clinicDayBounds, getQueuePayload } from '../services/queue.js';
import { deliver } from '../services/outbox.js';
import { recordBloodDonationForDonor, syncBloodDonorFromUser } from '../services/blood-support.js';
import { saveUpload } from '../services/storage.js';
import { changeOrgSettings } from '../lib/org-settings.js';

function formatTimeAgo(date: Date): string {
  const mins = Math.floor((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

/**
 * Mostly identity-scoped, deliberately. /doctor/profile, /doctor/settings,
 * /doctor/follow-ups and /doctor/analytics all resolve the caller's own
 * doctorProfile from request.user.sub, and /dashboard/<role> *is* the portal —
 * a permission cannot express "my own dashboard". Only /admin/staff reads
 * org-wide data, so only that one is gated on a permission.
 */
export async function dashboardRoutes(app: FastifyInstance) {
  const defaultNotifications = { queueSound: true, newReports: true, followUpReminders: true };

  async function getDoctorPrefs(orgId: string, userId: string) {
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const prefs = settings[`doctor:${userId}`] as { notifications?: typeof defaultNotifications } | undefined;
    return prefs?.notifications ?? defaultNotifications;
  }

  async function setDoctorPrefs(orgId: string, userId: string, notifications: typeof defaultNotifications) {
    await changeOrgSettings(orgId, async (settings) => {
      settings[`doctor:${userId}`] = { notifications };
    });
  }

  app.get('/doctor/profile', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: request.user.sub },
      include: { user: true, chambers: true },
    });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    const org = await prisma.organization.findUnique({ where: { id: request.user.orgId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const avatarKey = settings[`avatar:doctor:${request.user.sub}`] as string | undefined;
    const signatureKey = settings[`signature:doctor:${request.user.sub}`] as string | undefined;
    const orgLogoKey = settings['logo:org'] as string | undefined;
    return {
      id: doctor.id,
      name: doctor.user.name,
      email: doctor.user.email,
      spec: doctor.spec,
      bmdc: doctor.bmdc,
      init: doctor.init,
      grad: doctor.grad,
      chambers: doctor.chambers.map((c) => c.name).join(', ') || '—',
      consultationFeeBdt: doctor.consultationFeeBdt,
      consultationHours: doctor.consultationHours,
      blood: doctor.blood,
      district: doctor.district,
      area: doctor.area,
      isBloodDonor: doctor.isBloodDonor,
      lastDonationAt: doctor.lastDonationAt?.toISOString() ?? null,
      donationCount: doctor.donationCount,
      avatarUrl: avatarKey ? `/api/v1/avatars/${encodeURIComponent(avatarKey)}` : null,
      signatureUrl: signatureKey ? `/api/v1/avatars/${encodeURIComponent(signatureKey)}` : null,
      // Clinic identity for the prescription letterhead — only meaningful for org (clinic) doctors.
      organizationName: org?.name ?? null,
      organizationKind: org?.kind ?? null,
      organizationLogoUrl: orgLogoKey ? `/api/v1/avatars/${encodeURIComponent(orgLogoKey)}` : null,
    };
  });

  app.post('/doctor/profile/signature', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const data = await request.file();
    if (!data) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Signature image required' } });
    const buffer = await data.toBuffer();
    const storageKey = await saveUpload(buffer, data.filename);
    await changeOrgSettings(request.user.orgId, async (settings) => {
      settings[`signature:doctor:${request.user.sub}`] = storageKey;
    });
    return { ok: true, signatureUrl: `/api/v1/avatars/${encodeURIComponent(storageKey)}` };
  });

  app.post('/doctor/profile/avatar', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const data = await request.file();
    if (!data) return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Image required' } });
    const buffer = await data.toBuffer();
    const storageKey = await saveUpload(buffer, data.filename);
    await changeOrgSettings(request.user.orgId, async (settings) => {
      settings[`avatar:doctor:${request.user.sub}`] = storageKey;
    });
    return { ok: true, avatarUrl: `/api/v1/avatars/${encodeURIComponent(storageKey)}` };
  });

  app.patch('/doctor/profile', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const body = doctorProfileSchema.parse(request.body);
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    await prisma.$transaction([
      prisma.user.update({ where: { id: doctor.userId }, data: { name: body.name } }),
      prisma.doctorProfile.update({
        where: { id: doctor.id },
        data: {
          spec: body.spec,
          bmdc: body.bmdc,
          consultationFeeBdt: body.consultationFeeBdt ?? null,
          consultationHours: body.consultationHours ?? undefined,
          ...(body.blood !== undefined && { blood: body.blood }),
          ...(body.district !== undefined && { district: body.district }),
          ...(body.area !== undefined && { area: body.area }),
          ...(body.isBloodDonor !== undefined && { isBloodDonor: body.isBloodDonor }),
          ...(body.lastDonationAt !== undefined && {
            lastDonationAt: body.lastDonationAt ? new Date(body.lastDonationAt) : null,
          }),
        },
      }),
    ]);
    const updated = await prisma.doctorProfile.findUnique({
      where: { id: doctor.id },
      include: { user: true },
    });
    if (updated) {
      await syncBloodDonorFromUser({
        name: updated.user.name,
        mobile: updated.user.phone,
        bloodGroup: updated.blood ?? body.blood ?? 'O+',
        district: updated.district,
        area: updated.area,
        isBloodDonor: updated.isBloodDonor,
        lastDonationAt: updated.lastDonationAt,
        donationCount: updated.donationCount,
      }).catch(() => undefined);
    }
    return { ok: true, name: body.name, spec: body.spec, bmdc: body.bmdc };
  });

  app.post('/doctor/blood-donation', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: request.user.sub },
      include: { user: true },
    });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    if (!doctor.isBloodDonor || !doctor.blood) {
      return reply.status(400).send({ error: { code: 'BAD_REQUEST', message: 'Register as a blood donor first' } });
    }
    const now = new Date();
    const updated = await prisma.doctorProfile.update({
      where: { id: doctor.id },
      data: { lastDonationAt: now, donationCount: { increment: 1 } },
    });
    await syncBloodDonorFromUser({
      name: doctor.user.name,
      mobile: doctor.user.phone,
      bloodGroup: doctor.blood,
      district: doctor.district,
      area: doctor.area,
      isBloodDonor: true,
      lastDonationAt: now,
      donationCount: updated.donationCount,
    }).catch(() => undefined);
    await recordBloodDonationForDonor(doctor.user.phone).catch(() => undefined);
    return {
      ok: true,
      lastDonationAt: updated.lastDonationAt?.toISOString(),
      donationCount: updated.donationCount,
    };
  });

  app.get('/doctor/settings', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    const assistantCount = await prisma.doctorAssistantLink.count({
      where: { doctorId: doctor.id, status: 'active' },
    });
    const notifications = await getDoctorPrefs(request.user.orgId, request.user.sub);
    return {
      worksWithoutAssistant: doctor.worksWithoutAssistant,
      hasActiveAssistants: assistantCount > 0,
      notifications,
    };
  });

  app.put('/doctor/settings', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const body = doctorSettingsSchema.parse(request.body);
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });
    await prisma.doctorProfile.update({
      where: { id: doctor.id },
      data: { worksWithoutAssistant: body.worksWithoutAssistant },
    });
    if (body.notifications) {
      await setDoctorPrefs(request.user.orgId, request.user.sub, body.notifications);
    }
    return { ok: true, worksWithoutAssistant: body.worksWithoutAssistant, notifications: body.notifications };
  });

  app.get('/doctor/follow-ups', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);

    const prescriptions = await prisma.prescription.findMany({
      where: {
        doctorId: doctor.id,
        status: 'issued',
        issuedAt: { lt: cutoff },
      },
      include: { patient: true },
      orderBy: { issuedAt: 'desc' },
    });

    const seen = new Set<string>();
    const items = [];
    for (const rx of prescriptions) {
      if (seen.has(rx.patientId)) continue;
      seen.add(rx.patientId);
      const daysSince = Math.floor((Date.now() - (rx.issuedAt?.getTime() ?? Date.now())) / 86400000);
      items.push({
        id: rx.patientId,
        name: rx.patient.name,
        init: rx.patient.init,
        phone: rx.patient.phone,
        lastVisit: rx.issuedAt?.toISOString(),
        daysOverdue: Math.max(0, daysSince - 30),
        lastDiagnosis: rx.dx ?? 'Follow-up visit',
      });
    }
    return items;
  });

  app.post('/doctor/follow-ups/:patientId/remind', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const { patientId } = request.params as { patientId: string };
    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: request.user.sub },
      include: { user: true },
    });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });

    const patient = await prisma.patient.findFirst({
      where: { id: patientId, organizationId: request.user.orgId },
    });
    if (!patient) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Patient not found' } });

    const message = `Reminder from ${doctor.user.name}: Please schedule your follow-up visit at the clinic. — Connected Care`;
    // Each reminder the doctor sends is its own message; a failure is retried.
    const key = `follow-up:${patientId}:${Date.now()}`;
    const r = await deliver({ organizationId: request.user.orgId, eventKey: key, channel: 'sms', recipient: patient.phone, body: message });

    await prisma.auditLog.create({
      data: {
        organizationId: request.user.orgId,
        actorId: request.user.sub,
        actorName: request.user.name,
        actorRole: 'doctor',
        action: 'followup.remind',
        target: patientId,
        detail: message,
      },
    });

    return { ok: true, sent: r[key] === 'sent', queued: r[key] === 'pending' };
  });

  app.get('/doctor/analytics', { preHandler: requireRole('doctor') }, async (request, reply) => {
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: request.user.sub } });
    if (!doctor) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } });

    const weeks: Array<{
      label: string;
      patients: number;
      prescriptions: number;
      revenueBdt: number;
      noShows: number;
      visits: number;
    }> = [];
    const chamberIds = (
      await prisma.chamber.findMany({ where: { doctorId: doctor.id }, select: { id: true } })
    ).map((c) => c.id);

    for (let i = 5; i >= 0; i--) {
      const start = new Date();
      start.setDate(start.getDate() - i * 7);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 7);

      const [rxCount, patientIds, weekAppts] = await Promise.all([
        prisma.prescription.count({
          where: { doctorId: doctor.id, issuedAt: { gte: start, lt: end }, status: 'issued' },
        }),
        prisma.prescription.findMany({
          where: { doctorId: doctor.id, issuedAt: { gte: start, lt: end } },
          select: { patientId: true },
          distinct: ['patientId'],
        }),
        chamberIds.length
          ? prisma.appointment.findMany({
              where: { chamberId: { in: chamberIds }, slotAt: { gte: start, lt: end } },
              select: { status: true, meta: true, patientId: true },
            })
          : Promise.resolve([] as Array<{ status: string; meta: string | null; patientId: string }>),
      ]);

      let revenueBdt = 0;
      let noShows = 0;
      for (const a of weekAppts) {
        if (a.status === 'no_show') noShows += 1;
        if (!a.meta) continue;
        try {
          const inv = JSON.parse(a.meta) as { amountBdt?: number; paid?: boolean };
          if (inv.paid && typeof inv.amountBdt === 'number') revenueBdt += inv.amountBdt;
        } catch {
          /* chamber name string — ignore */
        }
      }

      weeks.push({
        label: start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        patients: patientIds.length,
        prescriptions: rxCount,
        revenueBdt,
        noShows,
        visits: weekAppts.length,
      });
    }

    const diagnoses = await prisma.prescription.groupBy({
      by: ['dx'],
      where: { doctorId: doctor.id, dx: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 5,
    });

    const since = new Date();
    since.setDate(since.getDate() - 42);
    const recentAppts = chamberIds.length
      ? await prisma.appointment.findMany({
          where: { chamberId: { in: chamberIds }, slotAt: { gte: since } },
          select: { slotAt: true, patientId: true, status: true },
        })
      : [];

    const hourBuckets = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
    const firstSeen = new Map<string, number>();
    for (const a of recentAppts) {
      hourBuckets[a.slotAt.getHours()].count += 1;
      const t = a.slotAt.getTime();
      const prev = firstSeen.get(a.patientId);
      if (prev === undefined || t < prev) firstSeen.set(a.patientId, t);
    }
    let returning = 0;
    let neu = 0;
    const cutoff = since.getTime();
    for (const a of recentAppts) {
      const first = firstSeen.get(a.patientId) ?? a.slotAt.getTime();
      if (first < cutoff) returning += 1;
      else if (first === a.slotAt.getTime()) neu += 1;
    }

    const totalVisits = recentAppts.length || 1;
    const noShowCount = recentAppts.filter((a) => a.status === 'no_show').length;

    return {
      weeklyVolume: weeks,
      topDiagnoses: diagnoses.map((d) => ({
        label: d.dx ?? 'Unknown',
        count: d._count.id,
      })),
      peakHours: hourBuckets.filter((h) => h.hour >= 8 && h.hour <= 21),
      outcomes: {
        noShowRate: Math.round((noShowCount / totalVisits) * 100),
        noShows: noShowCount,
        newVisits: neu,
        returningVisits: returning,
        revenue6wBdt: weeks.reduce((s, w) => s + w.revenueBdt, 0),
      },
    };
  });

  app.get('/dashboard/doctor', { preHandler: requireRole('doctor') }, async (request) => {
    const orgId = request.user.orgId;
    const userId = request.user.sub;

    // Keep this endpoint strictly sequential: serverless Prisma uses connection_limit=1
    // for Supabase's session pool, so parallel queries only queue behind each other.
    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    const chamber = await prisma.chamber.findFirst({
      where: { organizationId: orgId, doctor: { userId } },
      select: { id: true, organization: { select: { timezone: true } } },
    });

    const tz = chamber?.organization?.timezone || 'Asia/Dhaka';
    const { start: startOfDay, end: endOfDay } = clinicDayBounds(tz);

    let queue: { waiting: Awaited<ReturnType<typeof getQueuePayload>>['waiting']; current: Awaited<ReturnType<typeof getQueuePayload>>['current'] } = {
      waiting: [],
      current: null,
    };
    if (chamber) {
      try {
        queue = await getQueuePayload(chamber.id, tz);
      } catch (err) {
        request.log.error(err, 'dashboard/doctor: getQueuePayload failed');
      }
    }

    const patientCount = await prisma.patient.count({ where: { organizationId: orgId } });
    const pendingAppts = await prisma.appointmentRequest.count({
      where: { patient: { organizationId: orgId }, status: 'pending' },
    });
    const todayRx = doctor
      ? await prisma.prescription.count({
          where: { doctorId: doctor.id, createdAt: { gte: startOfDay, lt: endOfDay } },
        })
      : 0;
    const todayAppts = doctor
      ? await prisma.appointment.findMany({
          where: {
            doctorId: doctor.id,
            slotAt: { gte: startOfDay, lt: endOfDay },
            status: { in: ['confirmed', 'pending'] },
          },
          include: { patient: { select: { id: true, name: true } } },
          orderBy: { slotAt: 'asc' },
          take: 6,
        })
      : [];
    const refillRows = await prisma.refillRequest.findMany({
      where: { organizationId: orgId, status: 'pending' },
      include: { patient: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
      take: 4,
    });
    const unreadNotifications = await prisma.notification.count({ where: { userId, unread: true } });

    let subscription: {
      active: boolean;
      status: string;
      planName: string | null;
      renewsAt: string | null;
      note: string | null;
      source: 'doctor' | 'clinic';
    } = {
      active: true,
      status: 'trialing',
      planName: null,
      renewsAt: null,
      note: null,
      source: 'doctor',
    };
    try {
      const { getDoctorEffectiveState } = await import('../lib/subscription.js');
      subscription = await getDoctorEffectiveState(userId, orgId);
    } catch {
      /* keep trial defaults if billing lookup fails */
    }

    let vitalAlerts: Array<{ patientId: string; name: string; init: string; label: string; at: string }> = [];
    try {
      const vitalRows = await prisma.vitalReading.findMany({
        where: {
          recordedBy: 'patient',
          recordedAt: { gte: new Date(Date.now() - 7 * 86400000) },
          patient: { organizationId: orgId },
        },
        orderBy: { recordedAt: 'desc' },
        take: 40,
        include: { patient: { select: { id: true, name: true, init: true } } },
      });
      const criticalLabel = (r: { bp: string | null; pulse: number | null; glucose: number | null; temp: number | null }) => {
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
      const seenPatients = new Set<string>();
      for (const r of vitalRows) {
        const label = criticalLabel(r);
        if (!label || seenPatients.has(r.patient.id)) continue;
        seenPatients.add(r.patient.id);
        vitalAlerts.push({
          patientId: r.patient.id,
          name: r.patient.name,
          init: r.patient.init,
          label,
          at: r.recordedAt.toISOString(),
        });
        if (vitalAlerts.length >= 5) break;
      }
    } catch {
      vitalAlerts = [];
    }

    return {
      kpis: [
        { value: queue.waiting.length, label: 'Waiting', iconBg: 'rgba(140,185,243,.16)', iconColor: '#8CB9F3' },
        { value: todayAppts.length, label: 'Today’s appts', iconBg: 'rgba(166,204,193,.18)', iconColor: '#A6CCC1' },
        { value: pendingAppts, label: 'Pending requests', iconBg: 'rgba(237,215,104,.18)', iconColor: '#EDD768' },
        { value: todayRx, label: 'Rx today', iconBg: 'rgba(230,195,204,.2)', iconColor: '#E6C3CC' },
      ],
      stats: {
        patients: patientCount,
        unreadMessages: unreadNotifications,
        refillCount: refillRows.length,
        vitalAlertCount: vitalAlerts.length,
      },
      queuePreview: queue.waiting.slice(0, 5).map((e) => ({
        token: e.token,
        name: e.name,
        meta: e.meta,
        status: e.status,
        patientId: e.patientId,
        initialDiagnosis: e.initialDiagnosis,
      })),
      current: queue.current,
      todayAppointments: todayAppts.map((a) => ({
        id: a.id,
        time: a.slotAt.toISOString(),
        name: a.patient.name,
        patientId: a.patient.id,
        status: a.status,
        type: a.type,
      })),
      refills: refillRows.map((r) => ({
        id: r.id,
        patientId: r.patientId,
        patientName: r.patient.name,
        patientPhone: r.patient.phone,
        initials: r.patient.name.slice(0, 1).toUpperCase(),
        prescriptionId: r.prescriptionId,
        note: r.note,
        createdAt: r.createdAt.toISOString(),
      })),
      vitalAlerts,
      subscription,
    };
  });

  app.get('/dashboard/assistant', { preHandler: requireRole('assistant') }, async (request) => {
    const profile = await prisma.assistantProfile.findUnique({
      where: { userId: request.user.sub },
      include: { context: true },
    });
    const chamberId = profile?.context?.chamberId;
    const orgId = request.user.orgId;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);
    const emptyQueue = {
      waiting: [] as Awaited<ReturnType<typeof getQueuePayload>>['waiting'],
      current: null as Awaited<ReturnType<typeof getQueuePayload>>['current'],
    };

    const [queue, arrivedToday, pendingAppts, todaySchedule] = await Promise.all([
      chamberId ? getQueuePayload(chamberId) : Promise.resolve(emptyQueue),
      chamberId
        ? prisma.queueEntry.count({
            where: { chamberId, createdAt: { gte: startOfDay, lte: endOfDay } },
          })
        : Promise.resolve(0),
      prisma.appointmentRequest.count({
        where: { patient: { organizationId: orgId }, status: 'pending' },
      }),
      prisma.appointment.findMany({
        where: {
          ...(chamberId ? { chamberId } : { chamber: { organizationId: orgId } }),
          slotAt: { gte: startOfDay, lte: endOfDay },
          status: { in: ['confirmed', 'pending'] },
        },
        include: { patient: { select: { name: true } } },
        orderBy: { slotAt: 'asc' },
        take: 8,
      }),
    ]);

    return {
      kpis: [
        { value: queue.waiting.length, label: 'In queue', iconBg: 'rgba(166,204,193,.18)', iconColor: '#A6CCC1' },
        { value: arrivedToday, label: 'Checked in today', iconBg: 'rgba(140,185,243,.16)', iconColor: '#8CB9F3' },
        { value: pendingAppts, label: 'Pending requests', iconBg: 'rgba(237,215,104,.18)', iconColor: '#EDD768' },
        { value: queue.current ? 1 : 0, label: 'With doctor', iconBg: 'rgba(230,195,204,.2)', iconColor: '#E6C3CC' },
      ],
      schedule: todaySchedule.map((a) => ({
        time: a.slotAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        name: a.patient.name,
        meta: a.type,
        status: a.status,
      })),
      tasks: [
        { id: 'queue', title: 'Manage live queue', meta: `${queue.waiting.length} waiting`, href: '/desk/queue', actionLabel: 'Open', iconBg: 'rgba(166,204,193,.18)', iconColor: '#A6CCC1' },
        { id: 'register', title: 'Register walk-in', meta: 'New patient check-in', href: '/desk/register', actionLabel: 'Register', iconBg: 'rgba(140,185,243,.16)', iconColor: '#8CB9F3' },
        { id: 'appts', title: 'Appointment requests', meta: `${pendingAppts} pending`, href: '/desk/appointments', actionLabel: 'Review', iconBg: 'rgba(237,215,104,.18)', iconColor: '#EDD768' },
      ],
    };
  });

  app.get('/dashboard/admin', { preHandler: requireRole('admin') }, async (request) => {
    // Only platform staff aggregate across organisations. The clinic
    // administrator sees its own, which is what the "future org-scoped admin"
    // this comment used to describe always should have been: `admin` is a
    // tenant role, so counting every patient on the platform for them was a
    // cross-tenant disclosure. `undefined` ⇒ no org filter (whole platform).
    const platform = await isPlatformAdminUser(request);
    const orgEq = platform ? undefined : request.user.orgId;
    const patientWhere = orgEq ? { organizationId: orgEq } : {};
    const doctorWhere = orgEq ? { user: { organizationId: orgEq } } : {};
    const rxWhere = orgEq ? { patient: { organizationId: orgEq } } : {};

    const patients = await prisma.patient.count({ where: patientWhere });
    const doctors = await prisma.doctorProfile.count({ where: doctorWhere });
    const prescriptions = await prisma.prescription.count({ where: rxWhere });
    const chambers = await prisma.chamber.findMany({
      where: orgEq ? { organizationId: orgEq } : {},
      take: 24,
    });
    // Two queries for the whole chart instead of two per chamber.
    //
    // Twenty-four chambers meant up to forty-eight round trips to draw one bar
    // chart. Fetch every linked doctor once, keyed by chamber, then count all
    // their prescriptions in a single grouped query.
    const chamberIds = chambers.map((c) => c.id);
    const linkedDoctors = chamberIds.length
      ? await prisma.doctorProfile.findMany({
          where: {
            ...doctorWhere,
            OR: [
              { id: { in: chambers.map((c) => c.doctorId).filter((id): id is string => Boolean(id)) } },
              { chambers: { some: { id: { in: chamberIds } } } },
            ],
          },
          select: { id: true, chambers: { select: { id: true } } },
        })
      : [];

    // A doctor reaches a chamber either by owning it or by being linked to it.
    const doctorsByChamber = new Map<string, string[]>();
    for (const c of chambers) {
      const ids = linkedDoctors
        .filter((d) => d.id === c.doctorId || d.chambers.some((dc) => dc.id === c.id))
        .map((d) => d.id);
      doctorsByChamber.set(c.id, ids);
    }

    // One groupBy serves both this chart and the top-doctor table below, so the
    // whole dashboard counts prescriptions per doctor exactly once.
    const rxCounts = await prisma.prescription.groupBy({
      by: ['doctorId'],
      where: rxWhere,
      _count: { id: true },
    });
    const rxByDoctor = new Map(rxCounts.map((r) => [r.doctorId, r._count.id]));

    const revenueByBranch = chambers.map((c) => ({
      branch: c.name,
      rxCount: (doctorsByChamber.get(c.id) ?? []).reduce((sum, id) => sum + (rxByDoctor.get(id) ?? 0), 0),
    }));
    const maxRevenue = Math.max(...revenueByBranch.map((b) => b.rxCount), 1);
    const doctorRows = await prisma.doctorProfile.findMany({
      where: doctorWhere,
      include: { user: true, chambers: true },
      take: 8,
    });
    const topDoctors = doctorRows
      .map((d) => ({ d, count: rxByDoctor.get(d.id) ?? 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const recentLogs = await prisma.auditLog.findMany({
      where: orgEq ? { organizationId: orgEq } : {},
      orderBy: { createdAt: 'desc' },
      take: 8,
    });

    return {
      title: platform ? 'Platform overview' : 'Organization overview',
      subtitle: new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      kpis: [
        { value: patients, label: 'Patients', trend: undefined, trendUp: true, iconBg: 'rgba(140,185,243,.16)', iconColor: '#8CB9F3' },
        { value: prescriptions, label: 'Prescriptions', trend: undefined, trendUp: true, iconBg: 'rgba(166,204,193,.18)', iconColor: '#A6CCC1' },
        { value: doctors, label: 'Doctors', trend: undefined, trendUp: true, iconBg: 'rgba(237,215,104,.18)', iconColor: '#EDD768' },
        { value: chambers.length, label: 'Branches', trend: undefined, trendUp: true, iconBg: 'rgba(230,195,204,.2)', iconColor: '#E6C3CC' },
      ],
      revenueByBranch: revenueByBranch.map((b, i) => ({
        branch: b.branch,
        amount: `${b.rxCount} Rx`,
        widthPercent: Math.round((b.rxCount / maxRevenue) * 100),
        color: ['#8CB9F3', '#A6CCC1', '#EDD768', '#E6C3CC'][i % 4],
      })),
      topDoctors: topDoctors.map(({ d, count }) => ({
        name: d.user.name,
        initials: d.init,
        specialty: d.spec,
        branch: d.chambers[0]?.name ?? '—',
        patientCount: count,
        avatarGradient: d.grad,
      })),
      recentActivity: recentLogs.map((l) => ({
        actor: l.actorName,
        action: l.action.replace('.', ' '),
        timeAgo: formatTimeAgo(l.createdAt),
        iconBg: 'var(--tint-blue)',
        iconColor: '#2563A8',
      })),
    };
  });

  app.get('/dashboard/admin/analytics', { preHandler: requireRole('admin') }, async (request) => {
    const orgId = request.user.orgId;
    const weeks: Array<{ label: string; patients: number; prescriptions: number }> = [];
    const now = new Date();
    for (let i = 3; i >= 0; i--) {
      const start = new Date(now);
      start.setDate(start.getDate() - i * 7);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      const [rxCount, patientIds] = await Promise.all([
        prisma.prescription.count({
          where: { patient: { organizationId: orgId }, issuedAt: { gte: start, lt: end }, status: 'issued' },
        }),
        prisma.prescription.findMany({
          where: { patient: { organizationId: orgId }, issuedAt: { gte: start, lt: end } },
          select: { patientId: true },
          distinct: ['patientId'],
        }),
      ]);
      weeks.push({
        label: start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        patients: patientIds.length,
        prescriptions: rxCount,
      });
    }
    return { weeklyVolume: weeks };
  });

  app.get('/admin/staff', { preHandler: requirePermission('user:read') }, async (request) => {
    const now = new Date();
    const [users, orgChambers] = await Promise.all([
      prisma.user.findMany({
        where: { organizationId: request.user.orgId, role: { in: ['doctor', 'assistant', 'admin', 'lab_tech'] } },
        include: {
          doctorProfile: { include: { chambers: { take: 1, orderBy: { name: 'asc' } } } },
          assistantProfile: { include: { context: true } },
          accessRoles: {
            where: {
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
              role: { active: true },
            },
            include: { role: { select: { name: true, slug: true } } },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.chamber.findMany({
        where: { organizationId: request.user.orgId },
        select: { id: true, name: true },
      }),
    ]);
    const chamberNameById = Object.fromEntries(orgChambers.map((c) => [c.id, c.name]));
    return users.map((u) => {
      const branch =
        u.doctorProfile?.chambers[0]?.name ??
        (u.assistantProfile?.context?.chamberId
          ? (chamberNameById[u.assistantProfile.context.chamberId] ?? '—')
          : '—');
      const grantedRoles = u.accessRoles
        .filter((g) => !g.role.slug?.startsWith('legacy_'))
        .map((g) => g.role.name);
      return {
        id: u.id,
        name: u.name,
        phone: u.phone,
        email: u.email,
        role: u.role,
        grantedRoles,
        branch,
        lastActive: formatTimeAgo(u.updatedAt),
        active: u.active,
        avatarColors: ['#8CB9F3', '#252B60'],
      };
    });
  });
}
