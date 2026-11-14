import { prisma } from '@connected-care/db';
import { notifyUser } from './push.js';
import { deliver } from './outbox.js';
import { smsCalloutOn } from '../lib/org-settings.js';

/**
 * How long an escalation may go unanswered before it is sent again. A high
 * NEWS2 band asks for an emergency response, a medium one for urgent review
 * within the hour, so the high band repeats sooner.
 */
export const REPEAT_AFTER_MINUTES: Record<string, number> = { high: 15, medium: 60 };
/** After this many repeats the alert stays on the board but stops paging. */
export const MAX_REMINDERS = 8;

/**
 * The SMS call-out for a high escalation, where the clinic has turned it on:
 * to each person told, through the outbox, keyed by alert, repeat and person
 * so a repeat is texted once however often the job runs. Ward and bed only --
 * a text sits on a phone's lock screen, so it never names the patient.
 */
export async function calloutEscalation(a: { organizationId: string; alertId: string; repeat: number; risk: string; news2: number; ward: string; bed: string; userIds: string[] }) {
  if (a.risk !== 'high' || a.userIds.length === 0) return 0;
  const org = await prisma.organization.findUnique({ where: { id: a.organizationId }, select: { settings: true } });
  if (!smsCalloutOn(org?.settings)) return 0;
  const people = await prisma.user.findMany({ where: { id: { in: a.userIds }, organizationId: a.organizationId, active: true }, select: { id: true, phone: true } });
  const body = `MyDocBD ${a.repeat ? `REPEAT ${a.repeat}: ` : ''}NEWS2 ${a.news2} (high) on ${a.ward}, bed ${a.bed}. Please respond; open the critical-care board.`;
  const messages = people
    .filter((p) => p.phone)
    .map((p) => ({ organizationId: a.organizationId, eventKey: `escalation:${a.alertId}:${a.repeat}:${p.id}`, channel: 'sms' as const, recipient: p.phone!, body }));
  await deliver(messages);
  return messages.length;
}

/**
 * Repeat every unanswered escalation whose interval has passed, to the people
 * told the first time and whoever is on call for the ward now -- the shift may
 * have changed since the alert was raised.
 *
 * Each repeat is claimed with a conditional update on reminderCount before
 * anything is sent, so a scheduler that fires twice, or two runs that overlap,
 * send each repeat once.
 */
export async function runEscalationReminders(now = new Date()): Promise<{ repeated: number }> {
  const oldest = new Date(now.getTime() - Math.min(...Object.values(REPEAT_AFTER_MINUTES)) * 60_000);
  const candidates = await prisma.escalationAlert.findMany({
    where: {
      acknowledgedAt: null,
      reminderCount: { lt: MAX_REMINDERS },
      createdAt: { lte: oldest },
      // A discharged or transferred-out patient's alert is no longer anyone's to answer.
      admission: { status: 'admitted' },
    },
    select: {
      id: true,
      organizationId: true,
      news2: true,
      risk: true,
      createdAt: true,
      remindedAt: true,
      reminderCount: true,
      notifiedUserIds: true,
      admission: { select: { id: true, wardId: true, patient: { select: { name: true } }, ward: { select: { name: true } }, bed: { select: { label: true } } } },
    },
    take: 200,
  });

  let repeated = 0;
  for (const a of candidates) {
    const minutes = REPEAT_AFTER_MINUTES[a.risk] ?? REPEAT_AFTER_MINUTES.medium;
    const last = a.remindedAt ?? a.createdAt;
    if (now.getTime() - last.getTime() < minutes * 60_000) continue;

    const claimed = await prisma.escalationAlert.updateMany({
      where: { id: a.id, acknowledgedAt: null, reminderCount: a.reminderCount },
      data: { reminderCount: { increment: 1 }, remindedAt: now },
    });
    if (claimed.count !== 1) continue;

    const onCall = await prisma.wardOnCall.findMany({
      where: { organizationId: a.organizationId, wardId: a.admission.wardId, startsAt: { lte: now }, endsAt: { gt: now } },
      select: { userId: true },
    });
    const recipients = [...new Set([...a.notifiedUserIds, ...onCall.map((c) => c.userId)])];
    const waited = Math.round((now.getTime() - a.createdAt.getTime()) / 60_000);
    for (const userId of recipients) {
      await notifyUser(
        userId,
        'ward',
        `UNANSWERED for ${waited} min: NEWS2 ${a.news2} (${a.risk}) for ${a.admission.patient.name}, ${a.admission.ward.name} bed ${a.admission.bed.label}`,
        JSON.stringify({ admissionId: a.admission.id, alertId: a.id, repeat: a.reminderCount + 1 }),
        '/app/critical-care',
      );
    }
    await calloutEscalation({ organizationId: a.organizationId, alertId: a.id, repeat: a.reminderCount + 1, risk: a.risk, news2: a.news2, ward: a.admission.ward.name, bed: a.admission.bed.label, userIds: recipients });
    repeated += 1;
  }
  return { repeated };
}
