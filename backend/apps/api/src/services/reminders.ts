import { prisma } from '@connected-care/db';
import { sendSms } from './sms.js';
import { sendEmail } from './email.js';
import { notifyUser } from './push.js';

type ApptMeta = { reminderSentAt?: string };

export async function runAppointmentReminders() {
  const now = Date.now();
  const windowStart = new Date(now + 23 * 60 * 60 * 1000);
  const windowEnd = new Date(now + 25 * 60 * 60 * 1000);

  const appts = await prisma.appointment.findMany({
    where: {
      slotAt: { gte: windowStart, lte: windowEnd },
      status: { in: ['confirmed', 'pending'] },
    },
    include: { patient: true, chamber: true },
  });

  for (const appt of appts) {
    let meta: ApptMeta = {};
    try {
      meta = JSON.parse(appt.meta ?? '{}') as ApptMeta;
    } catch {
      /* ignore */
    }
    if (meta.reminderSentAt) continue;

    const org = await prisma.organization.findUnique({ where: { id: appt.patient.organizationId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    if (settings.appointmentReminders === false) continue;

    const profile = await prisma.patientProfile.findFirst({
      where: { patientId: appt.patientId },
      include: { user: true },
    });
    const prefs = profile
      ? ((settings[`patientPrefs:${profile.userId}`] as Record<string, boolean>) ?? {})
      : {};

    const when = appt.slotAt.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const message = `Appointment reminder: ${appt.chamber.name} on ${when}. — Connected Care`;

    if (prefs.smsAppointments !== false) {
      await sendSms(appt.patient.phone, message).catch(() => undefined);
    }
    if (profile?.user.email && prefs.emailAlerts === true) {
      await sendEmail(profile.user.email, 'Appointment reminder', message).catch(() => undefined);
    }

    meta.reminderSentAt = new Date().toISOString();
    await prisma.appointment.update({
      where: { id: appt.id },
      data: { meta: JSON.stringify(meta) },
    });
  }
}

function currentDoseSlot() {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'noon';
  return 'night';
}

export async function runMedicineReminders() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const slot = currentDoseSlot();

  const doses = await prisma.medicineDose.findMany({
    where: {
      timeOfDay: slot,
      doseDate: { gte: today },
      OR: [{ takenAt: null }, { takenAt: { lt: today } }],
    },
    include: { patient: true },
  });

  for (const dose of doses) {
    const org = await prisma.organization.findUnique({ where: { id: dose.patient.organizationId } });
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    const profile = await prisma.patientProfile.findUnique({ where: { patientId: dose.patientId } });
    const prefs = profile
      ? ((settings[`patientPrefs:${profile.userId}`] as Record<string, boolean>) ?? {})
      : {};
    if (prefs.smsReminders === false) continue;
    const already = profile
      ? await prisma.notification.findFirst({
          where: {
            userId: profile.userId,
            cat: 'medicine',
            createdAt: { gte: today },
            meta: { contains: dose.name },
          },
        })
      : null;
    if (already) continue;

    const message = `Medicine reminder: take ${dose.name} (${dose.whenText}). — Connected Care`;
    await sendSms(dose.patient.phone, message).catch(() => undefined);

    if (profile) {
      await notifyUser(profile.userId, 'medicine', 'Medicine reminder', `${dose.name} · ${dose.whenText}`);
    }
  }
}
