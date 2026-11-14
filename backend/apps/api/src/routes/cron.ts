import type { FastifyInstance } from 'fastify';
import { runAppointmentReminders, runMedicineReminders } from '../services/reminders.js';
import { runEscalationReminders } from '../services/escalations.js';
import { drainOutbox } from '../services/outbox.js';
import { keysMatch } from './setup.js';

/** A handful per hour is plenty for a scheduler; more is someone guessing. */
const CRON_RATE_LIMIT = { rateLimit: { max: 10, timeWindow: '1 hour' } };

/**
 * Scheduled work, driven from outside the process.
 *
 * Appointment reminders (23-25 hours ahead) and medicine reminders (per
 * time-of-day slot) were written for a 30-minute in-process loop. index.ts
 * deliberately skips that loop on Vercel, where no process outlives a request,
 * and nothing replaced it: no cron was ever configured, so in production these
 * reminders have never been sent.
 *
 * This endpoint is the replacement. It is not wired to a schedule here, on
 * purpose. The Vercel team is on the Hobby plan, which permits only daily cron
 * jobs and fails the *deployment* if vercel.json asks for more often; a daily
 * run would also miss most appointment reminders and fire one medicine slot in
 * three. So the schedule is an operator's decision -- see
 * docs/backup-and-recovery.md, "Scheduled jobs" -- and this endpoint works with
 * any scheduler that can send a bearer token.
 *
 * Authorization is CRON_SECRET, compared in constant time. Unset means the
 * endpoint is closed, the same rule as the setup endpoints: absence of a secret
 * must never mean "open". Vercel Cron sends `Authorization: Bearer
 * $CRON_SECRET` itself when the variable is set.
 *
 * The notification outbox is drained last, after the jobs that queue into
 * it: anything that failed when first tried, and was due, is tried again.
 *
 * Every job is idempotent -- appointment reminders record reminderSentAt,
 * medicine reminders check for an existing notification, escalation repeats
 * claim each repeat by its count -- so a scheduler that fires twice sends
 * nothing twice.
 */
export async function cronRoutes(app: FastifyInstance) {
  app.get('/internal/cron/reminders', { config: CRON_RATE_LIMIT }, async (request, reply) => {
    const secret = process.env.CRON_SECRET;
    if (!secret) {
      return reply.status(503).send({
        error: { code: 'CRON_DISABLED', message: 'Scheduled jobs are disabled because CRON_SECRET is not configured.' },
      });
    }
    const header = request.headers.authorization;
    const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token || !keysMatch(token, secret)) {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Invalid cron credentials' } });
    }

    const started = Date.now();
    // Run both even if one fails, and report each, so a broken SMS provider does
    // not also silence medicine reminders.
    // In turn, not together: the pool holds one connection, and each job
    // queues into the outbox that is drained last.
    const settle = async <T>(job: () => Promise<T>): Promise<PromiseSettledResult<T>> => {
      try {
        return { status: 'fulfilled', value: await job() };
      } catch (reason) {
        return { status: 'rejected', reason };
      }
    };
    const appointments = await settle(runAppointmentReminders);
    const medicines = await settle(runMedicineReminders);
    const escalations = await settle(runEscalationReminders);
    const outbox = await settle(() => drainOutbox(200));
    const outcome = (r: PromiseSettledResult<unknown>) =>
      r.status === 'fulfilled' ? 'ok' : `failed: ${(r.reason as Error)?.message ?? 'unknown error'}`;
    for (const [name, r] of [['appointment reminders', appointments], ['medicine reminders', medicines], ['escalation repeats', escalations], ['outbox', outbox]] as const) {
      if (r.status === 'rejected') request.log.error(r.reason, `${name} job failed`);
    }
    return {
      ok: appointments.status === 'fulfilled' && medicines.status === 'fulfilled' && escalations.status === 'fulfilled' && outbox.status === 'fulfilled',
      appointmentReminders: outcome(appointments),
      medicineReminders: outcome(medicines),
      escalationRepeats: outcome(escalations),
      outbox: outbox.status === 'fulfilled' ? outbox.value : outcome(outbox),
      durationMs: Date.now() - started,
    };
  });
}
