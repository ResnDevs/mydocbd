import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { platformRoutes } from '../../apps/api/src/routes/platform.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Deleting an organisation cascades to its beds, wards and chambers, and
 * admissions, bed transfers and appointments point at those with RESTRICT
 * keys -- right for deleting one bed or chamber, whose history they protect,
 * but checked row by row in the middle of the cascade. Any clinic that had ever
 * admitted a patient, moved one between beds or booked an appointment could
 * not be deleted, and the platform console answered 500.
 * Journal lines, keyed to their accounts, are the same trap.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let operatorToken: string;
let platformOrgId: string;
const stamp = `${Date.now()}`;
const created: string[] = [];

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    const issues = (err as { issues?: unknown[] }).issues;
    if (issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: 'Internal Server Error', message: err.message });
  });
  await app.register(async (api) => platformRoutes(api), { prefix: '/api/v1' });
  await app.ready();
  platformOrgId = (await prisma.organization.create({ data: { slug: `del-op-${stamp}`, name: 'Operator Home', timezone: 'Asia/Dhaka' } })).id;
  const operator = await prisma.user.create({ data: { organizationId: platformOrgId, phone: `0173${stamp.slice(-7)}`, role: 'backend_admin' as never, name: 'Deleting Operator' } });
  operatorToken = app.jwt.sign({ sub: operator.id, orgId: platformOrgId, role: 'backend_admin' as never, name: operator.name });
});

afterAll(async () => {
  await app?.close();
  // Whatever a case left behind -- the refused deletion leaves its clinic.
  for (const id of [...created, platformOrgId]) {
    if (await prisma.organization.count({ where: { id } })) await deleteOrganization(id);
  }
  await prisma.$disconnect();
});

/** A clinic with the records that used to block its deletion. */
async function usedClinic(label: string) {
  const org = await prisma.organization.create({ data: { slug: `del-${label}-${stamp}`, name: `Used Clinic ${label}`, timezone: 'Asia/Dhaka' } });
  created.push(org.id);
  const doctorUser = await prisma.user.create({ data: { organizationId: org.id, phone: `0172${stamp.slice(-6)}${label.length}`, role: 'doctor' as never, name: 'Doc' } });
  const doctor = await prisma.doctorProfile.create({ data: { userId: doctorUser.id, spec: 'GP', init: 'D', grad: 'none' } });
  const chamber = await prisma.chamber.create({ data: { organizationId: org.id, doctorId: doctor.id, name: 'Room', city: 'Dhaka', address: 'Road', schedule: 'Daily' } });
  const patient = await prisma.patient.create({ data: { id: `P-DEL-${label}-${stamp}`, organizationId: org.id, name: 'Pat', init: 'P', age: 50, sex: 'F', blood: 'O+', phone: `0171${stamp.slice(-6)}${label.length}` } });
  await prisma.appointment.create({ data: { patientId: patient.id, doctorId: doctor.id, chamberId: chamber.id, slotAt: new Date(), status: 'completed' as never } });
  const ward = await prisma.ward.create({ data: { organizationId: org.id, name: 'Ward' } });
  const [bedA, bedB] = await Promise.all(
    (['cleaning', 'occupied'] as const).map((status, i) => prisma.bed.create({ data: { organizationId: org.id, wardId: ward.id, label: `B${i}`, status } })),
  );
  const admission = await prisma.admission.create({ data: { organizationId: org.id, patientId: patient.id, bedId: bedB!.id, wardId: ward.id } });
  await prisma.bedTransfer.create({ data: { admissionId: admission.id, fromBedId: bedA!.id, toBedId: bedB!.id } });
  // Ledger postings and a reversal: each journal line holds a key on its account.
  const [cash, income] = await Promise.all(
    (['asset', 'income'] as const).map((type, i) => prisma.ledgerAccount.create({ data: { organizationId: org.id, code: `${i}000`, name: type, type } })),
  );
  const posted = { organizationId: org.id, entryDate: new Date(), postedById: doctorUser.id, postedByName: 'Doc' };
  const fee = await prisma.journalEntry.create({
    data: { ...posted, memo: 'Fee', lines: { create: [{ accountId: cash!.id, debitBdt: 500 }, { accountId: income!.id, creditBdt: 500 }] } },
  });
  await prisma.journalEntry.create({
    data: { ...posted, memo: 'Undo fee', source: 'reversal', reversesId: fee.id, lines: { create: [{ accountId: income!.id, debitBdt: 500 }, { accountId: cash!.id, creditBdt: 500 }] } },
  });
  return org;
}

describe('deleting an organisation', () => {
  it('removes a clinic that admitted, moved and booked patients', async () => {
    const org = await usedClinic('a');
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/platform/organizations/${org.id}`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { confirm: org.slug },
    });

    expect(res.statusCode, res.body).toBe(200);
    expect(await prisma.organization.count({ where: { id: org.id } })).toBe(0);
    expect(await prisma.bed.count({ where: { organizationId: org.id } })).toBe(0);
    expect(await prisma.patient.count({ where: { organizationId: org.id } })).toBe(0);
  });

  it("takes the clinic's own drugs with it, never into the global catalogue", async () => {
    const org = await usedClinic('drugs');
    const name = `Private brand ${Date.now()}`;
    const drug = await prisma.drug.create({ data: { organizationId: org.id, name, generic: 'private', strength: '1mg', form: 'tablet', manufacturer: 'Own', priceBdt: 7 } });
    await deleteOrganization(org.id);
    // Null is the global catalogue: a drug left there is shown to every clinic.
    expect(await prisma.drug.count({ where: { id: drug.id } })).toBe(0);
    expect(await prisma.drug.count({ where: { name, organizationId: null } })).toBe(0);
  });

  it('still refuses without the confirmation, and deletes nothing', async () => {
    const org = await usedClinic('bb');
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/platform/organizations/${org.id}`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { confirm: 'wrong' },
    });
    expect(res.statusCode).toBe(400);
    expect(await prisma.admission.count({ where: { organizationId: org.id } })).toBe(1);
  });
});
