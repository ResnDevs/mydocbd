import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';

/**
 * The reminder jobs touch the database, so they are stubbed here: these tests
 * are about who may trigger them and how a failure is reported, not about what
 * the jobs send.
 */
const appointmentJob = vi.fn();
const medicineJob = vi.fn();
const escalationJob = vi.fn();
const outboxJob = vi.fn();
vi.mock('../../apps/api/src/services/reminders.js', () => ({
  runAppointmentReminders: () => appointmentJob(),
  runMedicineReminders: () => medicineJob(),
}));
vi.mock('../../apps/api/src/services/escalations.js', () => ({
  runEscalationReminders: () => escalationJob(),
}));
vi.mock('../../apps/api/src/services/outbox.js', () => ({
  drainOutbox: (limit: number) => outboxJob(limit),
}));

const { cronRoutes } = await import('../../apps/api/src/routes/cron.js');

const URL = '/internal/cron/reminders';
let saved: string | undefined;

const build = async () => {
  const app = Fastify({ logger: false });
  await cronRoutes(app);
  await app.ready();
  return app;
};

beforeEach(() => {
  saved = process.env.CRON_SECRET;
  appointmentJob.mockReset().mockResolvedValue(undefined);
  medicineJob.mockReset().mockResolvedValue(undefined);
  escalationJob.mockReset().mockResolvedValue(undefined);
  outboxJob.mockReset().mockResolvedValue({ sent: 2, retrying: 1, parked: 0 });
});

afterEach(() => {
  if (saved === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = saved;
});

describe('with no CRON_SECRET configured', () => {
  it('is closed, and runs nothing', async () => {
    // Absence of a secret must never mean "open" -- the rule the setup
    // endpoints broke in production.
    delete process.env.CRON_SECRET;
    const app = await build();
    const res = await app.inject({ method: 'GET', url: URL, headers: { authorization: 'Bearer anything' } });
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('CRON_DISABLED');
    expect(appointmentJob).not.toHaveBeenCalled();
    expect(medicineJob).not.toHaveBeenCalled();
    await app.close();
  });
});

describe('with CRON_SECRET configured', () => {
  beforeEach(() => {
    process.env.CRON_SECRET = 'a-long-random-cron-secret';
  });

  const refusals: Array<[string, Record<string, string>]> = [
    ['no Authorization header', {}],
    ['the wrong secret', { authorization: 'Bearer a-long-random-cron-secreT' }],
    ['the right secret without the Bearer scheme', { authorization: 'a-long-random-cron-secret' }],
    ['a different scheme', { authorization: 'Basic a-long-random-cron-secret' }],
    ['an empty bearer token', { authorization: 'Bearer ' }],
  ];

  for (const [label, headers] of refusals) {
    it(`refuses ${label}, and runs nothing`, async () => {
      const app = await build();
      const res = await app.inject({ method: 'GET', url: URL, headers });
      expect(res.statusCode).toBe(403);
      expect(appointmentJob).not.toHaveBeenCalled();
      expect(medicineJob).not.toHaveBeenCalled();
      await app.close();
    });
  }

  it('runs both jobs for the right secret', async () => {
    const app = await build();
    const res = await app.inject({ method: 'GET', url: URL, headers: { authorization: 'Bearer a-long-random-cron-secret' } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, appointmentReminders: 'ok', medicineReminders: 'ok', escalationRepeats: 'ok', outbox: { sent: 2, retrying: 1, parked: 0 } });
    expect(escalationJob).toHaveBeenCalledTimes(1);
    expect(outboxJob).toHaveBeenCalledOnce();
    expect(appointmentJob).toHaveBeenCalledOnce();
    expect(medicineJob).toHaveBeenCalledOnce();
    await app.close();
  });

  it('still runs medicine reminders when appointment reminders fail, and says which failed', async () => {
    // A broken SMS provider must not also silence the other job.
    appointmentJob.mockRejectedValue(new Error('sms provider down'));
    const app = await build();
    const res = await app.inject({ method: 'GET', url: URL, headers: { authorization: 'Bearer a-long-random-cron-secret' } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(false);
    expect(body.appointmentReminders).toBe('failed: sms provider down');
    expect(body.medicineReminders).toBe('ok');
    expect(medicineJob).toHaveBeenCalledOnce();
    await app.close();
  });

  it('drains the outbox after the jobs that queue into it, and reports when draining fails', async () => {
    const order: string[] = [];
    appointmentJob.mockImplementation(async () => void order.push('appointments'));
    escalationJob.mockImplementation(async () => void order.push('escalations'));
    outboxJob.mockImplementation(async () => {
      order.push('outbox');
      throw new Error('database gone');
    });
    const app = await build();
    const res = await app.inject({ method: 'GET', url: URL, headers: { authorization: 'Bearer a-long-random-cron-secret' } });
    expect(order.at(-1)).toBe('outbox');
    expect(res.json()).toMatchObject({ ok: false, outbox: 'failed: database gone', escalationRepeats: 'ok' });
    await app.close();
  });
});
