import { prisma, type Prisma } from '@connected-care/db';
import { deliverPush } from './push.js';
import { sendSms } from './sms.js';
import { sendEmail } from './email.js';

/**
 * The notification outbox: every push, SMS and email that tells someone
 * something is a row here before it is sent, so one that fails is tried again
 * instead of lost.
 *
 *   enqueue      writes the row in the caller's client (inside its transaction
 *                when there is one); an event key already queued is ignored, so
 *                a job that runs twice sends once
 *   flushOutbox  tries the rows just queued, at once, so a message still goes
 *                during the request as it did before
 *   drainOutbox  tries every row that is due; the scheduled job calls it
 *
 * A row is claimed in a short transaction (FOR UPDATE SKIP LOCKED, a lease
 * written to nextAttemptAt) and sent outside it: the pool holds one
 * connection, and an SMS gateway must never be called while a transaction
 * holds it. The result is written back only if the row is still on the
 * attempt it was claimed at, so two drains never both settle one row.
 *
 * After a failure it waits 1, 5, 30 minutes, then 2 hours; the fifth failure
 * parks it for someone to look at. OTPs and provider tests do not come here:
 * a code that arrives half an hour late is worse than none, and a test exists
 * to report the provider's answer.
 */

export type Channel = 'push' | 'sms' | 'email';
export type OutboxMessage = {
  organizationId: string | null;
  eventKey: string;
  channel: Channel;
  /** A user id for push; a phone number or email address otherwise. */
  recipient: string;
  subject?: string | null;
  body: string;
};
type Row = { id: string; channel: string; recipient: string; subject: string | null; body: string; attempts: number };

export const BACKOFF_MINUTES = [1, 5, 30, 120];
export const MAX_ATTEMPTS = BACKOFF_MINUTES.length + 1;
/** How long a claimed row is left alone while it is being sent. */
const LEASE_MS = 2 * 60_000;

/**
 * How each channel is sent. Each resolves with what it found ("sent", or "no
 * device" for a push to someone with none) and throws when delivery failed.
 * Replaceable, so the tests can make a provider fail.
 */
export const senders: Record<Channel, (recipient: string, subject: string | null, body: string) => Promise<string>> = {
  push: (userId, subject, body) => deliverPush(userId, subject ?? body, subject ? body : ''),
  sms: async (to, _subject, body) => {
    const r = await sendSms(to, body);
    return 'demo' in r && r.demo ? 'demo' : 'sent';
  },
  email: async (to, subject, body) => {
    await sendEmail(to, subject ?? 'MyDocBD', body);
    return 'sent';
  },
};

export async function enqueue(db: Prisma.TransactionClient, messages: OutboxMessage | OutboxMessage[]): Promise<string[]> {
  const list = (Array.isArray(messages) ? messages : [messages]).filter((m) => m.recipient && m.body);
  if (list.length) {
    await db.notificationOutbox.createMany({
      data: list.map((m) => ({ organizationId: m.organizationId, eventKey: m.eventKey, channel: m.channel, recipient: m.recipient, subject: m.subject ?? null, body: m.body })),
      skipDuplicates: true,
    });
  }
  return list.map((m) => m.eventKey);
}

/**
 * A row never tried is due at once, whatever nextAttemptAt says: the column
 * keeps milliseconds and rounds, so a row written a moment ago can read as a
 * fraction of a millisecond in the future, and a flush right after the write
 * left the message for a scheduled job that may never come.
 */
async function claim(limit: number, keys?: string[]): Promise<Row[]> {
  return prisma.$transaction(async (tx) => {
    const due = keys
      ? await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "NotificationOutbox"
          WHERE "status" = 'pending' AND ("attempts" = 0 OR "nextAttemptAt" <= (now() AT TIME ZONE 'UTC')) AND "eventKey" = ANY(${keys}::text[])
          ORDER BY "nextAttemptAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED`
      : await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "NotificationOutbox"
          WHERE "status" = 'pending' AND ("attempts" = 0 OR "nextAttemptAt" <= (now() AT TIME ZONE 'UTC'))
          ORDER BY "nextAttemptAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED`;
    if (due.length === 0) return [];
    const ids = due.map((d) => d.id);
    const lease = new Date(Date.now() + LEASE_MS);
    return tx.$queryRaw<Row[]>`
      UPDATE "NotificationOutbox" SET "attempts" = "attempts" + 1, "nextAttemptAt" = (${lease}::timestamptz AT TIME ZONE 'UTC')
      WHERE "id" = ANY(${ids}::text[])
      RETURNING "id", "channel", "recipient", "subject", "body", "attempts"`;
  });
}

async function send(row: Row): Promise<'sent' | 'pending' | 'parked'> {
  try {
    const outcome = await senders[row.channel as Channel](row.recipient, row.subject, row.body);
    await prisma.notificationOutbox.updateMany({
      where: { id: row.id, status: 'pending', attempts: row.attempts },
      data: { status: 'sent', sentAt: new Date(), outcome, lastError: null },
    });
    return 'sent';
  } catch (err) {
    const message = (err instanceof Error ? err.message : String(err)).slice(0, 500) || 'failed';
    const park = row.attempts >= MAX_ATTEMPTS;
    await prisma.notificationOutbox.updateMany({
      where: { id: row.id, status: 'pending', attempts: row.attempts },
      data: park
        ? { status: 'parked', lastError: message }
        : { lastError: message, nextAttemptAt: new Date(Date.now() + BACKOFF_MINUTES[row.attempts - 1]! * 60_000) },
    });
    return park ? 'parked' : 'pending';
  }
}

/** Try these just-queued messages now. Never throws: a failure stays queued. */
export async function flushOutbox(keys: string[]): Promise<Record<string, 'sent' | 'pending' | 'parked'>> {
  const result: Record<string, 'sent' | 'pending' | 'parked'> = {};
  if (keys.length === 0) return result;
  try {
    const rows = await claim(keys.length, keys);
    const byId = await prisma.notificationOutbox.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: { id: true, eventKey: true } });
    const keyOf = new Map(byId.map((r) => [r.id, r.eventKey]));
    for (const row of rows) result[keyOf.get(row.id)!] = await send(row);
  } catch (err) {
    console.error('[outbox] flush failed', err);
  }
  for (const k of keys) result[k] ??= 'pending';
  return result;
}

/** Queue and try at once: what most callers want. */
export async function deliver(messages: OutboxMessage | OutboxMessage[]) {
  return flushOutbox(await enqueue(prisma, messages));
}

/** Everything due, a batch at a time, for the scheduled job. */
export async function drainOutbox(limit = 100): Promise<{ sent: number; retrying: number; parked: number }> {
  const tally = { sent: 0, retrying: 0, parked: 0 };
  let left = limit;
  while (left > 0) {
    const rows = await claim(Math.min(left, 25));
    if (rows.length === 0) break;
    left -= rows.length;
    for (const row of rows) {
      const r = await send(row);
      if (r === 'sent') tally.sent += 1;
      else if (r === 'parked') tally.parked += 1;
      else tally.retrying += 1;
    }
  }
  return tally;
}
