import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { appointmentRoutes } from '../../apps/api/src/routes/appointments.js';
import { patientRoutes } from '../../apps/api/src/routes/patients.js';
import { vaccinationRoutes } from '../../apps/api/src/routes/vaccinations.js';
import { saveUpload } from '../../apps/api/src/services/storage.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Four routes admit clinical staff **or** the patient the record belongs to in
 * a single `requireRole`. A permission cannot express "or the subject of this
 * record", so ownership is resolved in the handler, and these are the tests for
 * that resolution.
 *
 * Two of the four were scoped by organisation alone, which inside a clinic is
 * no restriction at all between patients:
 *
 *   - GET /appointments/:id/teleconsult returned any appointment in the clinic
 *     to any patient: another patient's name, chamber and video join URL.
 *   - POST /patients/:id/avatar let any patient replace any patient's avatar.
 *
 * The other two already compared the caller's profile by hand; they now use the
 * same helper, so the next route of this shape inherits the check instead of
 * re-deriving it.
 */
const prisma = new PrismaClient();

let app: FastifyInstance;
let orgId: string;
let farOrgId: string;
let aPatientId: string;
let bPatientId: string;
let farPatientId: string;
let appointmentId: string;
let farAppointmentId: string;
let vaccinationId: string;
const tokens: Record<string, string> = {};

async function patient(org: string, tag: string, stamp: string, n: number) {
  const p = await prisma.patient.create({
    data: {
      id: `P-${tag}-${stamp}`,
      organizationId: org,
      name: `${tag} Patient`,
      init: tag,
      age: 30,
      sex: 'F',
      blood: 'B+',
      phone: `017${stamp.slice(-7)}${n}`,
    },
  });
  const u = await prisma.user.create({
    data: {
      organizationId: org,
      phone: `018${stamp.slice(-7)}${n}`,
      role: 'patient' as never,
      name: `${tag} Portal`,
    },
  });
  await prisma.patientProfile.create({ data: { userId: u.id, patientId: p.id } });
  return { patientId: p.id, user: u };
}

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  await app.register(
    async (api) => {
      await appointmentRoutes(api);
      await patientRoutes(api);
      await vaccinationRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  const stamp = `${Date.now()}`;
  const org = await prisma.organization.create({
    data: { slug: `own-${stamp}`, name: 'Ownership Clinic', timezone: 'Asia/Dhaka' },
  });
  orgId = org.id;
  const farOrg = await prisma.organization.create({
    data: { slug: `own-far-${stamp}`, name: 'Far Clinic', timezone: 'Asia/Dhaka' },
  });
  farOrgId = farOrg.id;

  const a = await patient(orgId, 'AA', stamp, 1);
  const b = await patient(orgId, 'BB', stamp, 2);
  const far = await patient(farOrgId, 'FF', stamp, 3);
  aPatientId = a.patientId;
  bPatientId = b.patientId;
  farPatientId = far.patientId;

  const doctorUser = await prisma.user.create({
    data: { organizationId: orgId, phone: `0191${stamp.slice(-6)}`, role: 'doctor' as never, name: 'Dr Staff' },
  });
  const doctor = await prisma.doctorProfile.create({
    data: { userId: doctorUser.id, spec: 'General', init: 'DS', grad: 'none' },
  });
  // A user with neither a patient profile nor a doctor profile.
  const orphan = await prisma.user.create({
    data: { organizationId: orgId, phone: `0192${stamp.slice(-6)}`, role: 'patient' as never, name: 'No Profile' },
  });

  const chamber = await prisma.chamber.create({
    data: { organizationId: orgId, name: 'Room 1', city: 'Dhaka', address: 'Road 1', schedule: 'Sat-Thu' },
  });
  const farChamber = await prisma.chamber.create({
    data: { organizationId: farOrgId, name: 'Far Room', city: 'Khulna', address: 'Road 9', schedule: 'Sat-Thu' },
  });
  const farDoctorUser = await prisma.user.create({
    data: { organizationId: farOrgId, phone: `0193${stamp.slice(-6)}`, role: 'doctor' as never, name: 'Far Dr' },
  });
  const farDoctor = await prisma.doctorProfile.create({
    data: { userId: farDoctorUser.id, spec: 'General', init: 'FD', grad: 'none' },
  });

  const appt = await prisma.appointment.create({
    data: { patientId: aPatientId, doctorId: doctor.id, chamberId: chamber.id, slotAt: new Date(Date.now() + 86_400_000) },
  });
  appointmentId = appt.id;
  const farAppt = await prisma.appointment.create({
    data: { patientId: farPatientId, doctorId: farDoctor.id, chamberId: farChamber.id, slotAt: new Date(Date.now() + 86_400_000) },
  });
  farAppointmentId = farAppt.id;

  const vac = await prisma.vaccinationRecord.create({
    data: {
      organizationId: orgId,
      patientId: aPatientId,
      childName: 'AA Child',
      vaccine: 'BCG',
      dueAt: new Date(Date.now() + 86_400_000),
    },
  });
  vaccinationId = vac.id;

  const sign = (u: { id: string; name: string }, role: string, org: string) =>
    app.jwt.sign({ sub: u.id, orgId: org, role: role as never, name: u.name });
  tokens.patientA = sign(a.user, 'patient', orgId);
  tokens.patientB = sign(b.user, 'patient', orgId);
  tokens.patientFar = sign(far.user, 'patient', farOrgId);
  tokens.orphan = sign(orphan, 'patient', orgId);
  tokens.doctor = sign(doctorUser, 'doctor', orgId);
});

afterAll(async () => {
  await app?.close();
  for (const id of [orgId, farOrgId]) {
    if (id) await prisma.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await prisma.$disconnect();
});

const call = (method: string, url: string, who: string, payload?: unknown) => {
  const opts: InjectOptions = {
    method: method as InjectOptions['method'],
    url: `/api/v1${url}`,
    headers: { authorization: `Bearer ${tokens[who]}` },
  };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};

describe('GET /appointments/:id/teleconsult', () => {
  it('lets the patient it belongs to join', async () => {
    const res = await call('GET', `/appointments/${appointmentId}/teleconsult`, 'patientA');
    expect(res.statusCode).toBe(200);
    expect(res.json().appointmentId).toBe(appointmentId);
  });

  it('refuses another patient in the same clinic', async () => {
    const res = await call('GET', `/appointments/${appointmentId}/teleconsult`, 'patientB');
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain('AA Patient');
  });

  it('refuses a patient from another clinic', async () => {
    const res = await call('GET', `/appointments/${appointmentId}/teleconsult`, 'patientFar');
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain('AA Patient');
  });

  it('refuses a signed-in user with no patient profile', async () => {
    const res = await call('GET', `/appointments/${appointmentId}/teleconsult`, 'orphan');
    expect(res.statusCode).toBe(404);
  });

  it('lets clinical staff in the same clinic join', async () => {
    const res = await call('GET', `/appointments/${appointmentId}/teleconsult`, 'doctor');
    expect(res.statusCode).toBe(200);
  });

  it('refuses staff an appointment in another clinic', async () => {
    const res = await call('GET', `/appointments/${farAppointmentId}/teleconsult`, 'doctor');
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain('FF Patient');
  });

  it('answers 404 for a malformed id rather than failing open', async () => {
    const res = await call('GET', '/appointments/not-an-id/teleconsult', 'patientA');
    expect(res.statusCode).toBe(404);
  });
});

describe('POST /patients/:id/avatar', () => {
  // The upload itself needs multipart; authorization runs first, so a plain
  // body is enough to separate "refused" from "got as far as the file check".
  it("refuses a patient another patient's record", async () => {
    const res = await call('POST', `/patients/${aPatientId}/avatar`, 'patientB');
    expect(res.statusCode).toBe(403);
  });

  it('refuses a patient from another clinic', async () => {
    const res = await call('POST', `/patients/${aPatientId}/avatar`, 'patientFar');
    expect(res.statusCode).toBe(403);
  });

  it('refuses a user with no patient profile', async () => {
    const res = await call('POST', `/patients/${aPatientId}/avatar`, 'orphan');
    expect(res.statusCode).toBe(403);
  });

  it('lets the patient past the ownership check for their own record', async () => {
    const res = await call('POST', `/patients/${aPatientId}/avatar`, 'patientA');
    expect(res.statusCode).not.toBe(403);
  });

  it('lets staff past the ownership check', async () => {
    const res = await call('POST', `/patients/${aPatientId}/avatar`, 'doctor');
    expect(res.statusCode).not.toBe(403);
  });
});

describe('POST /patients/:id/reports', () => {
  it("refuses a patient another patient's record", async () => {
    const res = await call('POST', `/patients/${aPatientId}/reports`, 'patientB');
    expect(res.statusCode).toBe(403);
  });

  it('lets the patient past the ownership check for their own record', async () => {
    const res = await call('POST', `/patients/${aPatientId}/reports`, 'patientA');
    expect(res.statusCode).not.toBe(403);
  });
});

describe('PATCH /vaccinations/:id', () => {
  it('refuses another patient in the same clinic', async () => {
    const res = await call('PATCH', `/vaccinations/${vaccinationId}`, 'patientB', { given: true });
    expect([402, 404]).toContain(res.statusCode);
    const row = await prisma.vaccinationRecord.findUniqueOrThrow({ where: { id: vaccinationId } });
    expect(row.givenAt).toBeNull();
  });

  it('refuses a user with no patient profile', async () => {
    const res = await call('PATCH', `/vaccinations/${vaccinationId}`, 'orphan', { given: true });
    expect([402, 404]).toContain(res.statusCode);
    const row = await prisma.vaccinationRecord.findUniqueOrThrow({ where: { id: vaccinationId } });
    expect(row.givenAt).toBeNull();
  });
});

describe('a client-supplied identity is never trusted', () => {
  it('ignores patientId in the body and resolves the caller from the session', async () => {
    // Patient B naming patient A in the body must not reach A's record: the
    // helper reads the caller's profile through request.user.sub.
    const res = await call('PATCH', `/vaccinations/${vaccinationId}`, 'patientB', {
      given: true,
      patientId: aPatientId,
      userId: aPatientId,
      organizationId: orgId,
    });
    expect([402, 404]).toContain(res.statusCode);
    const row = await prisma.vaccinationRecord.findUniqueOrThrow({ where: { id: vaccinationId } });
    expect(row.givenAt).toBeNull();
  });

  it('ignores a forged patient id on the avatar route', async () => {
    const res = await call('POST', `/patients/${aPatientId}/avatar?patientId=${aPatientId}`, 'patientB');
    expect(res.statusCode).toBe(403);
  });
});

describe('report files and uploaded images', () => {
  let reportId: string;
  let reportKey: string;
  let logoKey: string;
  let farLogoKey: string;

  beforeAll(async () => {
    reportKey = await saveUpload(Buffer.from('AA-REPORT-BYTES'), 'report.pdf');
    reportId = (await prisma.reportUpload.create({ data: { patientId: aPatientId, uploadedById: 'x', type: 'report', storageKey: reportKey } })).id;
    logoKey = await saveUpload(Buffer.from('NEAR-LOGO-BYTES'), 'logo.png');
    farLogoKey = await saveUpload(Buffer.from('FAR-LOGO-BYTES'), 'logo.png');
    await prisma.organization.update({ where: { id: orgId }, data: { settings: { 'logo:org': logoKey } } });
    await prisma.organization.update({ where: { id: farOrgId }, data: { settings: { 'logo:org': farLogoKey } } });
  });

  it("serves a report file to its patient and the clinic's staff, not to another patient", async () => {
    const own = await call('GET', `/reports/${reportId}/file`, 'patientA');
    expect(own.statusCode).toBe(200);
    expect(own.body).toContain('AA-REPORT-BYTES');
    expect((await call('GET', `/reports/${reportId}/file`, 'doctor')).statusCode).toBe(200);
    const other = await call('GET', `/reports/${reportId}/file`, 'patientB');
    expect(other.statusCode).toBe(404);
    expect(other.body).not.toContain('AA-REPORT-BYTES');
    expect((await call('GET', `/reports/${reportId}/file`, 'patientFar')).statusCode).toBe(404);
  });

  it('never hands out the storage key of a report', async () => {
    const list = await call('GET', `/patients/${aPatientId}/reports`, 'doctor');
    expect(list.statusCode).toBe(200);
    expect(list.body).not.toContain(reportKey);
  });

  it("serves an avatar or logo only to the clinic that holds it, and never a report's file", async () => {
    const mine = await call('GET', `/avatars/${encodeURIComponent(logoKey)}`, 'patientB');
    expect(mine.statusCode).toBe(200);
    expect(mine.body).toContain('NEAR-LOGO-BYTES');
    const theirs = await call('GET', `/avatars/${encodeURIComponent(farLogoKey)}`, 'doctor');
    expect(theirs.statusCode).toBe(404);
    expect(theirs.body).not.toContain('FAR-LOGO-BYTES');
    const report = await call('GET', `/avatars/${encodeURIComponent(reportKey)}`, 'patientB');
    expect(report.statusCode).toBe(404);
    expect(report.body).not.toContain('AA-REPORT-BYTES');
  });
});
