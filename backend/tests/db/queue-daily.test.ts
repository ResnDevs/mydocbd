import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { queueRoutes } from '../../apps/api/src/routes/queue.js';
import { clinicDayBounds } from '../../apps/api/src/services/queue.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Daily queue serials: every doctor's chamber starts from serial 1 (A-1) each
 * day in the clinic's timezone, while previous days' check-ins stay recorded
 * and queryable through GET /queue/daily.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId = '';
let chamberId = '';
let patientA = '';
let patientB = '';
let token = '';
const stamp = `${Date.now()}`;

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  await app.register(async (api) => queueRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `qday-${stamp}`, name: 'Daily Queue Clinic', timezone: 'Asia/Dhaka' } })).id;
  const doctorUser = await prisma.user.create({ data: { organizationId: orgId, phone: `0171${stamp.slice(-7)}`, role: 'doctor', name: 'Dr Daily' } });
  const doctor = await prisma.doctorProfile.create({ data: { userId: doctorUser.id, spec: 'Medicine', init: 'DD', grad: 'none' } });
  chamberId = (await prisma.chamber.create({ data: { organizationId: orgId, doctorId: doctor.id, name: 'Chamber 1', city: 'Dhaka', address: 'Road 1', schedule: 'Daily' } })).id;
  await prisma.queueState.create({ data: { chamberId, nextTokenNumber: 42, paused: false } });

  patientA = (await prisma.patient.create({ data: { id: `P-QD1-${stamp}`, organizationId: orgId, name: 'Patient One', init: 'P', age: 30, sex: 'M', blood: 'O+', phone: `0181${stamp.slice(-7)}` } })).id;
  patientB = (await prisma.patient.create({ data: { id: `P-QD2-${stamp}`, organizationId: orgId, name: 'Patient Two', init: 'P', age: 28, sex: 'F', blood: 'A+', phone: `0182${stamp.slice(-7)}` } })).id;
  token = app.jwt.sign({ sub: doctorUser.id, orgId, role: 'doctor', name: 'Dr Daily' });
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

describe('daily queue serial reset and everyday patient register', () => {
  it('starts from serial 1 (A-1) every day even when yesterday had entries, and preserves yesterday in /queue/daily', async () => {
    const today = clinicDayBounds('Asia/Dhaka');
    const yesterdayDate = new Date(today.start.getTime() - 12 * 3_600_000);
    const yesterdayYmd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(yesterdayDate);

    // Plant two entries from yesterday
    await prisma.queueEntry.createMany({
      data: [
        { chamberId, patientId: patientA, token: 'A-1', sortOrder: 1, meta: '30M · O+', status: 'completed', createdAt: yesterdayDate },
        { chamberId, patientId: patientB, token: 'A-2', sortOrder: 2, meta: '28F · A+', status: 'waiting', createdAt: new Date(yesterdayDate.getTime() + 60_000) },
      ],
    });

    // Today's live queue must NOT include yesterday's stale waiting entry
    const liveBefore = await app.inject({ method: 'GET', url: `/api/v1/queue/state?chamberId=${chamberId}`, headers: { authorization: `Bearer ${token}` } });
    expect(liveBefore.statusCode).toBe(200);
    expect(liveBefore.json().waiting).toHaveLength(0);
    expect(liveBefore.json().nextTokenNumber).toBe(1);

    // First check-in today starts at A-1 (not A-42 or A-3)
    const first = await app.inject({ method: 'POST', url: '/api/v1/queue/check-in', headers: { authorization: `Bearer ${token}` }, payload: { chamberId, patientId: patientA } });
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().token).toBe('A-1');

    // Second check-in today gets A-2
    const second = await app.inject({ method: 'POST', url: '/api/v1/queue/check-in', headers: { authorization: `Bearer ${token}` }, payload: { chamberId, patientId: patientB } });
    expect(second.statusCode, second.body).toBe(200);
    expect(second.json().token).toBe('A-2');

    // Today's daily register has 2 entries (serial 1 and 2)
    const todayReg = await app.inject({ method: 'GET', url: `/api/v1/queue/daily?chamberId=${chamberId}&date=${today.date}`, headers: { authorization: `Bearer ${token}` } });
    expect(todayReg.statusCode, todayReg.body).toBe(200);
    expect(todayReg.json()).toMatchObject({ date: today.date, total: 2, waiting: 2 });
    expect(todayReg.json().entries.map((e: { serial: number; token: string }) => [e.serial, e.token])).toEqual([[1, 'A-1'], [2, 'A-2']]);

    // Yesterday's daily register still preserves both records
    const yestReg = await app.inject({ method: 'GET', url: `/api/v1/queue/daily?chamberId=${chamberId}&date=${yesterdayYmd}`, headers: { authorization: `Bearer ${token}` } });
    expect(yestReg.statusCode, yestReg.body).toBe(200);
    expect(yestReg.json()).toMatchObject({ date: yesterdayYmd, total: 2, completed: 1, waiting: 1 });
  });
});
