import { writeFileSync } from 'node:fs';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { patientRoutes } from '../../apps/api/src/routes/patients.js';
import { aiRoutes } from '../../apps/api/src/routes/ai.js';
import multipart from '@fastify/multipart';
import { prescriptionRoutes } from '../../apps/api/src/routes/prescriptions.js';
import { billingRoutes } from '../../apps/api/src/routes/billing.js';
import { saveUpload } from '../../apps/api/src/services/storage.js';
import { labRoutes } from '../../apps/api/src/routes/lab.js';
import { labOrderRoutes } from '../../apps/api/src/routes/lab-orders.js';
import { inventoryRoutes } from '../../apps/api/src/routes/inventory.js';
import { intakeRoutes } from '../../apps/api/src/routes/intake.js';
import { messageRoutes } from '../../apps/api/src/routes/messages.js';
import { recordShareRoutes } from '../../apps/api/src/routes/record-share.js';
import { queueRoutes } from '../../apps/api/src/routes/queue.js';
import { adminMgmtRoutes } from '../../apps/api/src/routes/admin-mgmt.js';
import { appointmentRoutes } from '../../apps/api/src/routes/appointments.js';
import { assistantRoutes } from '../../apps/api/src/routes/assistants.js';
import { availabilityRoutes } from '../../apps/api/src/routes/availability.js';
import { clinicalDocsRoutes } from '../../apps/api/src/routes/clinical-docs.js';
import { roleRoutes } from '../../apps/api/src/routes/roles.js';
import { orgRoutes } from '../../apps/api/src/routes/org.js';
import { dashboardRoutes } from '../../apps/api/src/routes/dashboard.js';
import { deskRoutes } from '../../apps/api/src/routes/desk.js';
import { drugRoutes } from '../../apps/api/src/routes/drugs.js';
import { paymentRoutes } from '../../apps/api/src/routes/payments.js';
import { hospitalRoutes } from '../../apps/api/src/routes/hospital.js';
import { bloodSupportRoutes } from '../../apps/api/src/routes/blood-support.js';
import { queueSocketRoutes } from '../../apps/api/src/routes/queue-socket.js';
import { meRoutes } from '../../apps/api/src/routes/me.js';
import { reportExtractionRoutes } from '../../apps/api/src/routes/report-extraction.js';
import { pharmacyRoutes } from '../../apps/api/src/routes/pharmacy.js';
import { reviewRoutes } from '../../apps/api/src/routes/reviews.js';
import { vaccinationRoutes } from '../../apps/api/src/routes/vaccinations.js';
import { searchRoutes } from '../../apps/api/src/routes/search.js';
import { cmsRoutes } from '../../apps/api/src/routes/cms.js';
import { checkinRoutes } from '../../apps/api/src/routes/checkin.js';
import { equipmentRoutes } from '../../apps/api/src/routes/equipment.js';
import { imagingRoutes } from '../../apps/api/src/routes/imaging.js';
import { ledgerRoutes } from '../../apps/api/src/routes/ledger.js';
import { hrRoutes } from '../../apps/api/src/routes/hr.js';
import { bloodBankRoutes } from '../../apps/api/src/routes/blood-bank.js';
import { bloodColdChainRoutes } from '../../apps/api/src/routes/blood-cold-chain.js';
import { outboxRoutes } from '../../apps/api/src/routes/outbox.js';
import { theatreRoutes } from '../../apps/api/src/routes/theatre.js';
import { observationRoutes } from '../../apps/api/src/routes/observations.js';
import { procurementRoutes } from '../../apps/api/src/routes/procurement.js';
import { clinicalNoteRoutes } from '../../apps/api/src/routes/clinical-notes.js';
import { cashierRoutes } from '../../apps/api/src/routes/cashier.js';
import { patientMergeRoutes } from '../../apps/api/src/routes/patient-merge.js';
import { authRoutes } from '../../apps/api/src/routes/auth.js';
import { labQcRoutes } from '../../apps/api/src/routes/lab-qc.js';
import { hrLoanRoutes } from '../../apps/api/src/routes/hr-loans.js';
import { hrRosterRoutes } from '../../apps/api/src/routes/hr-roster.js';
import { workOrderRoutes } from '../../apps/api/src/routes/work-orders.js';
import { incidentRoutes } from '../../apps/api/src/routes/incidents.js';
import { branchRoutes } from '../../apps/api/src/routes/branches.js';
import { interopRoutes } from '../../apps/api/src/routes/interop.js';
import { fhirRoutes } from '../../apps/api/src/routes/fhir.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * The authorization suites all run inside one organisation, so they prove who
 * may act, never whose records they act on. A handler that forgets
 * organizationId passes every one of them. This builds two organisations with
 * identically shaped data, signs in as staff of the first, and asks for the
 * second's records by id.
 *
 * Two things make a leak visible rather than merely absent: every record in the
 * far organisation carries the marker ZZLEAK in a human-readable field, and the
 * assertion is on the whole response body, so a leak through a nested include
 * fails too.
 *
 * Prescription has no organizationId column at all -- it is tenant-scoped only
 * through its patient -- which is exactly the shape that makes this worth
 * asserting rather than reasoning about.
 */
const MARKER = 'ZZLEAK';
/**
 * A bcrypt-shaped value stored as every staff fixture's passwordHash. Many
 * handlers load a full user row -- `include: { user: true }` -- which carries the
 * hash; whether it reaches a response depends on each handler mapping to named
 * fields. This makes the answer observable rather than a matter of reading
 * sixteen call sites.
 */
const HASH_MARKER = '$2b$12$HASHLEAKCHECKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
const prisma = new PrismaClient();

type Tenant = {
  orgId: string;
  patientId: string;
  prescriptionId: string;
  invoiceId: string;
  labOrderId: string;
  inventoryItemId: string;
  intakeId: string;
  reportId: string;
  shareId: string;
  chamberId: string;
  doctorId: string;
  referralId: string;
  certificateId: string;
  grantId: string;
  assistantUserId: string;
  tokens: Record<'admin' | 'doctor' | 'platform' | 'assistant' | 'patient' | 'owner', string>;
};

let app: FastifyInstance;
let near: Tenant;
let far: Tenant;

// The routes the cases below exercise, for scripts/isolation-coverage.ts.
// Recording starts once the fixtures exist, so a route only the setup calls is
// not counted as tested.
const exercised = new Set<string>();
let recording = false;

async function makeTenant(app: FastifyInstance, label: string, marked: boolean): Promise<Tenant> {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const tag = marked ? MARKER : 'OWN';
  const org = await prisma.organization.create({
    data: { slug: `xt-${label}-${stamp}`, name: `${tag} Clinic`, timezone: 'Asia/Dhaka' },
  });

  const admin = await prisma.user.create({
    data: {
      organizationId: org.id,
      phone: `0191${stamp.slice(-7)}`,
      role: 'admin' as never,
      passwordHash: HASH_MARKER,
      name: `${tag} Admin`,
    },
  });
  const assistantUser = await prisma.user.create({
    data: {
      organizationId: org.id,
      phone: `0195${stamp.slice(-7)}`,
      role: 'assistant' as never,
      passwordHash: HASH_MARKER,
      name: `${tag} Assistant`,
    },
  });
  await prisma.assistantProfile.create({ data: { userId: assistantUser.id, init: tag, grad: 'none' } });
  const portalUser = await prisma.user.create({
    data: {
      organizationId: org.id,
      phone: `0196${stamp.slice(-7)}`,
      role: 'patient' as never,
      name: `${tag} Portal`,
    },
  });
  const ownerUser = await prisma.user.create({
    data: {
      organizationId: org.id,
      phone: `0197${stamp.slice(-7)}`,
      role: 'org_owner' as never,
      passwordHash: HASH_MARKER,
      name: `${tag} Owner`,
    },
  });
  const platformUser = await prisma.user.create({
    data: {
      organizationId: org.id,
      phone: `0194${stamp.slice(-7)}`,
      role: 'backend_admin' as never,
      name: `${tag} Platform`,
    },
  });
  const doctorUser = await prisma.user.create({
    data: {
      organizationId: org.id,
      phone: `0192${stamp.slice(-7)}`,
      role: 'doctor' as never,
      passwordHash: HASH_MARKER,
      name: `${tag} Doctor`,
    },
  });
  const doctor = await prisma.doctorProfile.create({
    data: { userId: doctorUser.id, spec: 'General', init: tag, grad: 'none' },
  });

  const patient = await prisma.patient.create({
    data: {
      id: `P-${label}-${stamp}`,
      organizationId: org.id,
      name: `${tag} Patient`,
      init: tag,
      age: 44,
      sex: 'F',
      blood: 'O+',
      phone: `0193${stamp.slice(-7)}`,
    },
  });

  await prisma.patientProfile.create({ data: { userId: portalUser.id, patientId: patient.id } });

  const prescription = await prisma.prescription.create({
    data: { patientId: patient.id, doctorId: doctor.id, advice: `${tag} advice` },
  });

  const invoice = await prisma.invoice.create({
    data: {
      organizationId: org.id,
      patientId: patient.id,
      number: `INV-${tag}-${stamp}`,
      totalBdt: 500,
      subtotalBdt: 500,
    },
  });

  const labOrder = await prisma.labOrder.create({
    data: {
      organizationId: org.id,
      patientId: patient.id,
      orderedById: doctorUser.id,
      tests: [`${tag} CBC`],
      note: `${tag} order`,
    },
  });

  const item = await prisma.inventoryItem.create({
    data: { organizationId: org.id, name: `${tag} Paracetamol`, quantity: 10 },
  });

  const intake = await prisma.intakeForm.create({
    data: { organizationId: org.id, patientId: patient.id, chiefComplaint: `${tag} complaint` },
  });

  const report = await prisma.reportUpload.create({
    data: {
      patientId: patient.id,
      uploadedById: doctorUser.id,
      type: 'lab',
      storageKey: `${tag}/report.pdf`,
    },
  });

  await prisma.vitalReading.create({
    data: { patientId: patient.id, bp: '120/80', pulse: 70, recordedBy: `${tag} nurse` },
  });

  await prisma.directMessage.create({
    data: {
      organizationId: org.id,
      patientId: patient.id,
      senderUserId: doctorUser.id,
      senderRole: 'doctor' as never,
      senderName: `${tag} Doctor`,
      body: `${tag} message body`,
    },
  });

  const chamber = await prisma.chamber.create({
    data: {
      organizationId: org.id,
      name: `${tag} Chamber`,
      city: `${tag} City`,
      address: `${tag} Road 1`,
      schedule: 'Sat-Thu 9-5',
    },
  });
  await prisma.queueState.create({ data: { chamberId: chamber.id, nextTokenNumber: 7, paused: false } });
  await prisma.queueEntry.create({
    data: {
      chamberId: chamber.id,
      patientId: patient.id,
      token: 'A-1',
      meta: `${tag} 44F O+`,
      status: 'waiting' as never,
    },
  });

  const share = await prisma.patientRecordShare.create({
    data: {
      sourceOrgId: org.id,
      sourcePatientId: patient.id,
      shareCode: `${tag}${stamp.slice(-6)}`,
      expiresAt: new Date(Date.now() + 86_400_000),
      createdById: doctorUser.id,
      createdByName: `${tag} Doctor`,
    },
  });

  const referral = await prisma.referralLetter.create({
    data: {
      organizationId: org.id,
      patientId: patient.id,
      doctorId: doctor.id,
      doctorName: `${tag} Doctor`,
      toSpecialist: `${tag} Cardiology`,
      reason: `${tag} referral reason`,
    },
  });
  const certificate = await prisma.medicalCertificate.create({
    data: { organizationId: org.id, patientId: patient.id, doctorId: doctor.id, doctorName: `${tag} Doctor` },
  });
  // A real grant on the tenant's assistant, so revoking it is observable.
  const presetRole = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'pharmacist' } });
  const grant = await prisma.userAccessRole.create({ data: { userId: assistantUser.id, roleId: presetRole.id } });

  const sign = (u: { id: string; name: string }, role: string) =>
    app.jwt.sign({ sub: u.id, orgId: org.id, role: role as never, name: u.name });

  return {
    orgId: org.id,
    patientId: patient.id,
    prescriptionId: prescription.id,
    invoiceId: invoice.id,
    labOrderId: labOrder.id,
    inventoryItemId: item.id,
    intakeId: intake.id,
    reportId: report.id,
    shareId: share.id,
    chamberId: chamber.id,
    doctorId: doctor.id,
    referralId: referral.id,
    certificateId: certificate.id,
    grantId: grant.id,
    assistantUserId: assistantUser.id,
    tokens: {
      admin: sign(admin, 'admin'),
      doctor: sign(doctorUser, 'doctor'),
      platform: sign(platformUser, 'backend_admin'),
      assistant: sign(assistantUser, 'assistant'),
      patient: sign(portalUser, 'patient'),
      owner: sign(ownerUser, 'org_owner'),
    },
  };
}

beforeAll(async () => {
  await seedRbac(prisma);

  app = Fastify({ logger: false });
  app.addHook('onRequest', async (request) => {
    const route = request.routeOptions.url;
    if (recording && route) exercised.add(`${request.method} ${route}`);
  });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  await app.register(websocket);
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } });
  // Mirror the application's error handler (apps/api/src/index.ts). Without it
  // a handler that *throws* a 404 surfaces as 500 here, and a status assertion
  // would be testing the harness rather than the route. Duck-type on `issues`
  // rather than `instanceof ZodError`: the monorepo resolves two copies of zod.
  app.setErrorHandler((err, _request, reply) => {
    const issues = (err as { issues?: Array<{ path: Array<string | number>; message: string }> }).issues;
    if (issues) {
      return reply.status(400).send({
        error: 'Invalid input',
        message: issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
      });
    }
    if (typeof err.statusCode === 'number') {
      return reply.status(err.statusCode).send({ error: err.name ?? 'Error', message: err.message });
    }
    return reply.status(500).send({ error: 'Internal Server Error', message: 'Something went wrong.' });
  });
  await app.register(
    async (api) => {
      await patientRoutes(api);
      await prescriptionRoutes(api);
      await billingRoutes(api);
      await labRoutes(api);
      await labOrderRoutes(api);
      await inventoryRoutes(api);
      await intakeRoutes(api);
      await messageRoutes(api);
      await recordShareRoutes(api);
      await queueRoutes(api);
      await adminMgmtRoutes(api);
      await appointmentRoutes(api);
      await assistantRoutes(api);
      await availabilityRoutes(api);
      await clinicalDocsRoutes(api);
      await roleRoutes(api);
      await orgRoutes(api);
      await dashboardRoutes(api);
      await deskRoutes(api);
      await drugRoutes(api);
      await paymentRoutes(api);
      await hospitalRoutes(api);
      await bloodSupportRoutes(api);
      await queueSocketRoutes(api);
      await meRoutes(api);
      await reportExtractionRoutes(api);
      await aiRoutes(api);
      await pharmacyRoutes(api);
      await reviewRoutes(api);
      await vaccinationRoutes(api);
      await searchRoutes(api);
      await cmsRoutes(api);
      await checkinRoutes(api);
      await equipmentRoutes(api);
      await imagingRoutes(api);
      await ledgerRoutes(api);
      await hrRoutes(api);
      await bloodBankRoutes(api);
      await bloodColdChainRoutes(api);
      await outboxRoutes(api);
      await theatreRoutes(api);
      await observationRoutes(api);
      await procurementRoutes(api);
      await clinicalNoteRoutes(api);
      await cashierRoutes(api);
      await patientMergeRoutes(api);
      await authRoutes(api);
      await labQcRoutes(api);
      await hrLoanRoutes(api);
      await hrRosterRoutes(api);
      await workOrderRoutes(api);
      await incidentRoutes(api);
      await branchRoutes(api);
      await interopRoutes(api);
      await fhirRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  near = await makeTenant(app, 'near', false);
  far = await makeTenant(app, 'far', true);
  recording = true;
});

afterAll(async () => {
  if (process.env.ISOLATION_COVERAGE_OUT) {
    writeFileSync(process.env.ISOLATION_COVERAGE_OUT, JSON.stringify([...exercised].sort(), null, 1) + '\n');
  }
  await app?.close();
  for (const t of [near, far]) {
    // Not a bare delete: the RESTRICT keys under beds and chambers made that
    // fail, silently, leaving every run's organisations behind.
    if (t?.orgId) await deleteOrganization(t.orgId);
  }
  await prisma.$disconnect();
});

const call = (
  method: string,
  url: string,
  role: 'admin' | 'doctor' | 'platform' | 'assistant' | 'patient' | 'owner',
  payload?: unknown,
) => {
  const opts: InjectOptions = {
    method: method as InjectOptions['method'],
    url: `/api/v1${url}`,
    headers: { authorization: `Bearer ${near.tokens[role]}` },
  };
  // Spreading the payload conditionally collapsed inject()'s overload and typed
  // the result as `void`, so every res.statusCode assertion in this file had
  // been compiling against nothing. vitest never noticed: esbuild strips types
  // without checking them, which is why docs/testing.md carries an explicit
  // typecheck command for this directory.
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};

describe("reading the other organisation's records by id", () => {
  // The URLs are built inside each test, not in the describe body: that body
  // runs at collection time, before beforeAll has created either tenant.
  const cases: Array<[string, string, 'admin' | 'doctor', (t: Tenant) => string]> = [
    ['GET', 'patient', 'admin', (t) => `/patients/${t.patientId}`],
    ['GET', 'vitals history', 'admin', (t) => `/patients/${t.patientId}/vitals/history`],
    ['GET', 'reports', 'admin', (t) => `/patients/${t.patientId}/reports`],
    ['GET', 'history', 'admin', (t) => `/patients/${t.patientId}/history`],
    ['GET', 'prescriptions', 'doctor', (t) => `/patients/${t.patientId}/prescriptions`],
    ['GET', 'lab results', 'doctor', (t) => `/patients/${t.patientId}/lab-results`],
    ['GET', 'conditions', 'doctor', (t) => `/patients/${t.patientId}/conditions`],
    ['GET', 'family history', 'doctor', (t) => `/patients/${t.patientId}/family`],
    ['GET', 'intake', 'doctor', (t) => `/patients/${t.patientId}/intake`],
    ['GET', 'message thread', 'admin', (t) => `/patients/${t.patientId}/messages`],
    ['GET', 'record shares', 'admin', (t) => `/patients/${t.patientId}/record-shares`],
    ['GET', 'prescription by id', 'doctor', (t) => `/prescriptions/${t.prescriptionId}`],
    ['GET', 'invoice by id', 'admin', (t) => `/invoices/${t.invoiceId}`],
    ['GET', 'lab order by id', 'admin', (t) => `/lab/orders/${t.labOrderId}`],
    ['GET', 'report extraction', 'doctor', (t) => `/reports/${t.reportId}/extraction`],
  ];

  for (const [method, label, role, build] of cases) {
    it(`${method} ${label} leaks nothing`, async () => {
      const url = build(far);
      const res = await call(method, url, role);
      expect(res.body, `${method} ${url} returned the far tenant's data`).not.toContain(MARKER);
      // A refusal or an empty result is correct; a 200 carrying the far
      // tenant's record is not, which the marker assertion above catches.
      expect([200, 403, 404]).toContain(res.statusCode);
    });
  }
});

describe("writing to the other organisation's records by id", () => {
  const cases: Array<[string, string, 'admin' | 'doctor', (t: Tenant) => string, unknown]> = [
    ['PATCH', 'rename a patient', 'admin', (t) => `/patients/${t.patientId}`, { name: 'Renamed By Outsider' }],
    ['PATCH', 'zero a stock item', 'admin', (t) => `/inventory/${t.inventoryItemId}`, { quantity: 0 }],
    ['PATCH', 'cancel a lab order', 'admin', (t) => `/lab-orders/${t.labOrderId}`, { status: 'cancelled' }],
    ['POST', 'void a prescription', 'doctor', (t) => `/prescriptions/${t.prescriptionId}/void`, { reason: 'outsider' }],
    ['POST', 'void an invoice', 'admin', (t) => `/invoices/${t.invoiceId}/void`, { reason: 'outsider' }],
    ['DELETE', 'delete a stock item', 'admin', (t) => `/inventory/${t.inventoryItemId}`, undefined],
    ['PATCH', 'mark an intake reviewed', 'doctor', (t) => `/patients/${t.patientId}/intake/${t.intakeId}/reviewed`, {}],
    ['POST', 'post into a thread', 'admin', (t) => `/patients/${t.patientId}/messages`, { body: 'outsider message' }],
    ['DELETE', 'revoke a record share', 'admin', (t) => `/patients/${t.patientId}/record-shares/${t.shareId}`, undefined],
  ];

  for (const [method, label, role, build, payload] of cases) {
    it(`${method} ${label} changes nothing`, async () => {
      const url = build(far);
      const res = await call(method, url, role, payload);
      expect(res.body).not.toContain(MARKER);
      expect([400, 403, 404, 422]).toContain(res.statusCode);
    });
  }

  it('leaves every far record exactly as it was', async () => {
    const [patient, item, order, rx, invoice, intake, share] = await Promise.all([
      prisma.patient.findUniqueOrThrow({ where: { id: far.patientId } }),
      prisma.inventoryItem.findUniqueOrThrow({ where: { id: far.inventoryItemId } }),
      prisma.labOrder.findUniqueOrThrow({ where: { id: far.labOrderId } }),
      prisma.prescription.findUniqueOrThrow({ where: { id: far.prescriptionId } }),
      prisma.invoice.findUniqueOrThrow({ where: { id: far.invoiceId } }),
      prisma.intakeForm.findUniqueOrThrow({ where: { id: far.intakeId } }),
      prisma.patientRecordShare.findUniqueOrThrow({ where: { id: far.shareId } }),
    ]);
    expect(patient.name).toBe(`${MARKER} Patient`);
    expect(item.quantity).toBe(10);
    expect(order.status).not.toBe('cancelled');
    expect(rx.status).not.toBe('void');
    expect(invoice.status).not.toBe('void');
    expect(intake.status).not.toBe('reviewed');
    expect(share.revokedAt).toBeNull();

    // And nothing was appended to the far tenant's thread.
    const messages = await prisma.directMessage.count({ where: { organizationId: far.orgId } });
    expect(messages).toBe(1);
  });
});

// Fresh records for the cases below; `far`'s carry the marker.
let seq = 0;
// Eleven digits whatever seq has reached: past 999 a fourth digit made the number invalid.
const phone = () => `017${String(Date.now() % 100000).padStart(5, '0')}${String(++seq % 1000).padStart(3, '0')}`;
const tagOf = (t: Tenant) => (t === far ? MARKER : 'OWN');


/** A blood unit of a tenant, ten days from expiry. */
const unitIn = async (t: Tenant, status: string, extra: Record<string, unknown> = {}) =>
  (await prisma.bloodUnit.create({
    data: { organizationId: t.orgId, unitNo: `${tagOf(t)}-U-${++seq}`, bloodGroup: 'O-', component: 'packed_red_cells', volumeMl: 300, collectedAt: new Date(), expiresAt: new Date(Date.now() + 10 * 86_400_000), status, receivedById: 'x', ...extra },
  })).id;
/** The caller's own unit for a case whose seeded id is the other side's patient. */
const unitForPatient = new Map<string, string>();

/** A theatre of a tenant, and a case booked in it an hour from now. */
const theatreIn = async (t: Tenant) => (await prisma.theatre.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} OT ${++seq}` } })).id;
const caseIn = async (t: Tenant, extra: Record<string, unknown> = {}) =>
  (await prisma.surgeryCase.create({
    data: { organizationId: t.orgId, theatreId: await theatreIn(t), patientId: t.patientId, procedure: `${tagOf(t)} appendicectomy ${++seq}`, surgeonName: 'Dr S', scheduledStart: new Date(Date.now() + 3_600_000), scheduledEnd: new Date(Date.now() + 7_200_000), bookedById: 'x', ...extra },
  })).id;
/** The tenant's admin, by id: the author of notes and the cashier of shifts below. */
const adminOf = async (t: Tenant) => (await prisma.user.findFirstOrThrow({ where: { organizationId: t.orgId, role: 'admin' as never }, select: { id: true } })).id;
/** A clinical note on a tenant's patient, written by the tenant's admin. */
const noteIn = async (t: Tenant, status: 'draft' | 'signed' = 'draft') =>
  (await prisma.clinicalNote.create({
    data: { organizationId: t.orgId, patientId: t.patientId, kind: 'progress', body: `${tagOf(t)} note ${++seq}`, status, signedAt: status === 'signed' ? new Date() : null, authorId: await adminOf(t), authorName: `${tagOf(t)} Admin` },
  })).id;
/** A current admission of a tenant's patient, in critical care on a ward named for the tenant. */
const criticalAdmissionIn = async (t: Tenant) => {
  const ward = await prisma.ward.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} ward ${++seq}`, kind: 'icu' } });
  const bed = await prisma.bed.create({ data: { organizationId: t.orgId, wardId: ward.id, label: `B${seq}`, status: 'occupied' } });
  // A patient holds one current admission at a time, so each gets its own.
  return (await prisma.admission.create({ data: { organizationId: t.orgId, patientId: await patientIn(t), wardId: ward.id, bedId: bed.id } })).id;
};
const theatreForPatient = new Map<string, string>();
/** A running infusion on a current admission of a tenant; the map remembers its admission. */
const admissionOfInfusion = new Map<string, string>();
const infusionIn = async (t: Tenant) => {
  const admissionId = await criticalAdmissionIn(t);
  const i = await prisma.infusion.create({ data: { organizationId: t.orgId, admissionId, drug: `${tagOf(t)} infusion ${++seq}`, concentration: '1 mg/ml', startedByName: 'x', rates: { create: [{ rateMlPerHour: 2, changedByName: 'x' }] } } });
  admissionOfInfusion.set(i.id, admissionId);
  return i.id;
};
const hourAhead = (n: number) => new Date(Date.now() + (100 + n) * 3_600_000).toISOString();

/** Procurement records of a tenant, named so a leak of them is visible. */
const supplierIn = async (t: Tenant) => (await prisma.supplier.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} supplier ${++seq}` } })).id;
const stockItemIn = async (t: Tenant) => (await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} item ${++seq}`, quantity: 0 } })).id;
const purchaseOrderIn = async (t: Tenant, extra: Record<string, unknown> = {}) =>
  (await prisma.purchaseOrder.create({
    data: {
      organizationId: t.orgId,
      supplierId: await supplierIn(t),
      note: `${tagOf(t)} order ${++seq}`,
      totalBdt: 100,
      createdById: 'x',
      createdByName: 'x',
      lines: { create: [{ itemId: await stockItemIn(t), quantity: 10, unitCostBdt: 10 }] },
      ...extra,
    },
  })).id;
const nearSupplierFor = new Map<string, string>();
/** An order of a tenant fully received into batch RB, all five still on the shelf. */
const receivedOrderIn = async (t: Tenant) => {
  const itemId = await stockItemIn(t);
  await prisma.inventoryItem.update({ where: { id: itemId }, data: { quantity: 5 } });
  await prisma.stockMovement.create({ data: { organizationId: t.orgId, itemId, delta: 5, balanceAfter: 5, reason: 'receive' } });
  await prisma.stockBatch.create({ data: { organizationId: t.orgId, itemId, batchNo: 'RB', quantity: 5, receivedQty: 5 } });
  const order = await prisma.purchaseOrder.create({
    data: { organizationId: t.orgId, supplierId: await supplierIn(t), status: 'received', totalBdt: 50, receivedBdt: 50, createdById: 'x', createdByName: 'x', lines: { create: [{ itemId, quantity: 5, unitCostBdt: 10, receivedQty: 5 }] } },
    include: { lines: true },
  });
  await prisma.goodsReceipt.create({ data: { organizationId: t.orgId, orderId: order.id, valueBdt: 50, receivedById: 'x', receivedByName: 'x', lines: { create: [{ orderLineId: order.lines[0]!.id, quantity: 5, batchNo: 'RB' }] } } });
  return order.id;
};
/** An approved requisition of a tenant for one of its items. */
const approvedRequisitionIn = async (t: Tenant) =>
  (await prisma.purchaseRequisition.create({ data: { organizationId: t.orgId, status: 'approved', requestedById: 'x', requestedByName: 'x', lines: { create: [{ itemId: await stockItemIn(t), quantity: 3 }] } } })).id;
const itemOfRequisition = async (id: string) => (await prisma.requisitionLine.findFirstOrThrow({ where: { requisitionId: id } })).itemId;
const requisitionForSupplier = new Map<string, string>();
/** Ledger records of a tenant: a cost centre, an income line, a bank account with a statement line and the book line that matches it. */
const costCentreIn = async (t: Tenant) => (await prisma.costCentre.create({ data: { organizationId: t.orgId, code: `CC${++seq}`, name: `${tagOf(t)} centre ${seq}` } })).id;
const incomeLineIn = async (t: Tenant) => {
  const [cash, income] = await Promise.all(
    (['asset', 'income'] as const).map((type) => prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name: `${tagOf(t)} ${type}`, type } })),
  );
  const e = await prisma.journalEntry.create({
    data: { organizationId: t.orgId, entryDate: new Date(), memo: `${tagOf(t)} takings`, postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: cash!.id, debitBdt: 9 }, { accountId: income!.id, creditBdt: 9 }] } },
    include: { lines: true },
  });
  return e.lines.find((l) => l.accountId === income!.id)!.id;
};
const bookLineOfStatement = new Map<string, string>();
const bankIn = async (t: Tenant, matched = false) => {
  const bank = await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `B${++seq}`, name: `${tagOf(t)} bank`, type: 'asset' } });
  const other = await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `B${++seq}`, name: 'Capital', type: 'equity' } });
  const e = await prisma.journalEntry.create({
    data: { organizationId: t.orgId, entryDate: new Date(), memo: 'Deposit', postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: bank.id, debitBdt: 250 }, { accountId: other.id, creditBdt: 250 }] } },
    include: { lines: true },
  });
  const bookLine = e.lines.find((l) => l.accountId === bank.id)!.id;
  const line = await prisma.bankStatementLine.create({
    data: { organizationId: t.orgId, accountId: bank.id, date: new Date(), description: `${tagOf(t)} deposit ${seq}`, amountBdt: 250, importedById: 'x', importedByName: 'x', matchedLineId: matched ? bookLine : null },
  });
  bookLineOfStatement.set(line.id, bookLine);
  return { accountId: bank.id, statementLineId: line.id, description: line.description };
};
const lineForCentre = new Map<string, string>();
/** A completed operation of a tenant, with its recovery record (and a passing score) if asked. */
const recoveryCaseIn = async (t: Tenant, stage: 'completed' | 'received' | 'scored') => {
  const id = await caseIn(t, { status: 'completed', signInAt: new Date(), timeOutAt: new Date(), startedAt: new Date(), signOutAt: new Date(), endedAt: new Date() });
  if (stage !== 'completed') {
    const r = await prisma.recoveryRecord.create({ data: { organizationId: t.orgId, caseId: id, handedOverByName: 'x', receivedByName: 'x', handoverNote: `${tagOf(t)} handover` } });
    if (stage === 'scored') await prisma.recoveryScore.create({ data: { recoveryId: r.id, activity: 2, respiration: 2, circulation: 2, consciousness: 2, saturation: 2, total: 10, takenByName: 'x' } });
  }
  return id;
};
const wardOf = async (admissionId: string) => (await prisma.admission.findUniqueOrThrow({ where: { id: admissionId }, select: { wardId: true } })).wardId;
const onCallSpan = () => ({ startsAt: new Date(Date.now() - 3_600_000).toISOString(), endsAt: new Date(Date.now() + 3_600_000).toISOString() });
const nearDoctorFor = new Map<string, string>();
const alertIn = async (t: Tenant) => {
  const admissionId = await criticalAdmissionIn(t);
  const o = await prisma.observation.create({ data: { organizationId: t.orgId, admissionId, patientId: (await prisma.admission.findUniqueOrThrow({ where: { id: admissionId } })).patientId, respiratoryRate: 26, spo2: 90, onOxygen: true, systolicBp: 100, heartRate: 120, consciousness: 'A', temperature: 38, news2: 10, redFlag: false, recordedById: 'x', recordedByName: 'x' } });
  return (await prisma.escalationAlert.create({ data: { organizationId: t.orgId, admissionId, observationId: o.id, news2: 10, risk: 'high' } })).id;
};
const incomeAccountIn = async (t: Tenant) => (await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `I${++seq}`, name: `${tagOf(t)} fees ${seq}`, type: 'income' } })).id;
const contractIn = async (t: Tenant) =>
  (await prisma.supplierContract.create({ data: { organizationId: t.orgId, supplierId: await supplierIn(t), itemId: await stockItemIn(t), unitCostBdt: 5, validFrom: new Date('2030-01-01'), validTo: new Date('2030-12-31'), reference: `${tagOf(t)} contract ${++seq}`, createdById: 'x', createdByName: 'x' } })).id;
const contractSideFor = new Map<string, string>();
/** A stock item of a tenant with five on the shelf and the ledger row that says so. */
const stockedItemIn = async (t: Tenant) => {
  const item = await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} suture ${++seq}`, quantity: 5 } });
  await prisma.stockMovement.create({ data: { organizationId: t.orgId, itemId: item.id, delta: 5, balanceAfter: 5, reason: 'opening' } });
  return item.id;
};
const runningCaseFor = new Map<string, string>();
/** An issued blood unit of a tenant, as release leaves it. */
const issuedUnitIn = async (t: Tenant) => {
  const id = await unitIn(t, 'issued', { reservedForPatientId: t.patientId });
  const issue = await prisma.bloodIssue.create({ data: { organizationId: t.orgId, unitId: id, patientId: t.patientId, crossmatchId: 'x', issuedById: 'x', issuedByName: 'x' } });
  return { id, issueId: issue.id };
};
/** An employee of a tenant, named so a leak of them is visible. */
const employeeIn = async (t: Tenant, what = 'Employee') =>
  (await prisma.employee.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} ${what} ${++seq}`, designation: 'Nurse', joinedAt: new Date('2020-01-01'), basicBdt: 20_000 } })).id;
const soon = () => new Date(Date.now() + 3 * 86_400_000 + seq * 60_000);

const doctorIn = async (t: Tenant) => {
  const user = await prisma.user.create({
    data: { organizationId: t.orgId, phone: phone(), role: 'doctor' as never, name: `${tagOf(t)} Staff Doctor` },
  });
  const profile = await prisma.doctorProfile.create({ data: { userId: user.id, spec: `${tagOf(t)} spec`, init: 'SD', grad: 'none' } });
  return { userId: user.id, profileId: profile.id };
};
const appointmentIn = async (t: Tenant) =>
  (
    await prisma.appointment.create({
      data: { patientId: t.patientId, doctorId: t.doctorId, chamberId: t.chamberId, slotAt: soon(), status: 'confirmed' as never, meta: `${tagOf(t)} appt` },
    })
  ).id;
const patientIn = async (t: Tenant) =>
  (
    await prisma.patient.create({
      data: { id: `P-BYID-${Date.now()}-${++seq}`, organizationId: t.orgId, name: `${tagOf(t)} Spare Patient`, init: 'SP', age: 30, sex: 'M', blood: 'A+', phone: phone() },
    })
  ).id;
const orderIn = async (t: Tenant) => {
  const orderedById = (await prisma.doctorProfile.findUniqueOrThrow({ where: { id: t.doctorId } })).userId;
  return (await prisma.labOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, orderedById, tests: ['Hb'] } })).id;
};
/** A lab order signed and not yet released, with one result. */
const verifiedOrderIn = async (t: Tenant) => {
  const id = await orderIn(t);
  await prisma.labResult.create({ data: { orderId: id, analyte: 'Hb', value: '13.1', verifiedAt: new Date(), verifiedById: 'x' } });
  await prisma.labOrder.update({ where: { id }, data: { status: 'verified', verifiedAt: new Date(), verifiedById: 'x' } });
  return id;
};
const issuedRxIn = async (t: Tenant) =>
  (await prisma.prescription.create({ data: { patientId: t.patientId, doctorId: t.doctorId, status: 'issued' as never, issuedAt: new Date(), dx: `${tagOf(t)} dx`, lines: { create: [{ name: `${tagOf(t)} drug`, dose: '1', timing: 'x', duration: '1 day' }] } } })).id;
const qcLotIn = async (t: Tenant) =>
  (await prisma.labQcLot.create({ data: { organizationId: t.orgId, testId: await testIn(t), level: 2, lotNo: `${tagOf(t)}-LOT-${++seq}`, mean: 5, sd: 0.2, createdById: 'x' } })).id;
const testIn = async (t: Tenant) =>
  (await prisma.labTest.create({ data: { organizationId: t.orgId, code: `XT${Date.now()}${++seq}`, name: `${tagOf(t)} Haemoglobin`, unit: 'g/dL' } })).id;
const wardIn = async (t: Tenant) => (await prisma.ward.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Ward ${++seq}` } })).id;
const fridgeIn = async (t: Tenant, kind = 'red_cells') => (await prisma.bloodFridge.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Fridge ${++seq}`, kind } })).id;
/** An open cold-chain hold on a red-cell unit of a tenant, after a warm reading. */
const holdIn = async (t: Tenant) => {
  const fridgeId = await fridgeIn(t);
  const reading = await prisma.bloodFridgeReading.create({ data: { organizationId: t.orgId, fridgeId, celsius: 9, inRange: false, readAt: new Date(), note: `${tagOf(t)} warm`, recordedById: 'x', recordedByName: 'x' } });
  return (await prisma.bloodColdChainHold.create({ data: { organizationId: t.orgId, unitId: await unitIn(t, 'available', { fridgeId }), readingId: reading.id } })).id;
};
/** A parked SMS of a tenant, its recipient's last digits the marker's position in the body. */
const parkedMessageIn = async (t: Tenant) =>
  (await prisma.notificationOutbox.create({ data: { organizationId: t.orgId, eventKey: `xt-${tagOf(t)}:${Date.now()}:${++seq}`, channel: 'sms', recipient: '01700000000', subject: `${tagOf(t)} reminder ${seq}`, body: 'Reminder', status: 'parked', attempts: 5, lastError: 'gateway refused' } })).id;
const equipmentIn = async (t: Tenant) => (await prisma.equipment.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Monitor ${++seq}` } })).id;
/** A stock item of a tenant holding three units in one batch, so a part can be drawn from it. */
const shelvedItemIn = async (t: Tenant) => {
  const id = (await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Fuse ${++seq}`, quantity: 3 } })).id;
  await prisma.stockBatch.create({ data: { organizationId: t.orgId, itemId: id, batchNo: `F${seq}`, quantity: 3, receivedQty: 3 } });
  return id;
};
const workOrderIn = async (t: Tenant, status = 'reported') =>
  (await prisma.workOrder.create({
    data: {
      organizationId: t.orgId, title: `${tagOf(t)} Leaking tap ${++seq}`, location: 'Ward 2', description: 'Drips', status, reportedById: 'x', reportedByName: 'x',
      ...(status === 'done' && { doneById: 'someone-else', doneByName: 'x', doneAt: new Date(), doneNote: 'Washer replaced' }),
    },
  })).id;
const incidentIn = async (t: Tenant) =>
  (await prisma.incident.create({ data: { organizationId: t.orgId, kind: 'fall', occurredAt: new Date(), location: 'Ward 2', narrative: `${tagOf(t)} slipped near the bed ${++seq}`, reportedById: 'someone-else', reportedByName: 'x' } })).id;
const maintenanceContractIn = async (t: Tenant) =>
  (await prisma.equipmentContract.create({ data: { organizationId: t.orgId, equipmentId: await equipmentIn(t), kind: 'amc', vendor: `${tagOf(t)} Vendor ${++seq}`, startsOn: new Date('2030-01-01'), endsOn: new Date('2030-12-31'), createdById: 'x' } })).id;
const bedIn = async (t: Tenant) => {
  const wardId = await wardIn(t);
  return (await prisma.bed.create({ data: { organizationId: t.orgId, wardId, label: `${tagOf(t)} Bed ${++seq}` } })).id;
};
const admissionIn = async (t: Tenant) => {
  const wardId = await wardIn(t);
  const bed = await prisma.bed.create({ data: { organizationId: t.orgId, wardId, label: `${tagOf(t)} Bed ${++seq}`, status: 'occupied' } });
  const patientId = await patientIn(t);
  return (await prisma.admission.create({ data: { organizationId: t.orgId, patientId, bedId: bed.id, wardId, reason: `${tagOf(t)} admitted` } })).id;
};

describe('by-id writes, each proved against its own clinic as well', () => {
  // The cases above accept a 403, and a 403 can come from a permission the
  // role lacks rather than from tenancy -- two earlier tests passed that way.
  // Each case here seeds a fresh record in both clinics, fires at the far one
  // and re-reads it unchanged, then fires the same request at the near one and
  // requires success. The second half is what makes the first mean anything.
  type Case = {
    label: string;
    role: 'admin' | 'doctor' | 'assistant' | 'owner';
    method: string;
    seed: (t: Tenant) => Promise<string>;
    url: (id: string, t: Tenant) => string;
    payload?: (t: Tenant, id: string) => unknown;
    snapshot: (id: string, t: Tenant) => Promise<unknown>;
  };

  const cases: Case[] = [
    {
      label: "edit a doctor's profile",
      role: 'admin', method: 'PATCH',
      seed: async (t) => (await doctorIn(t)).profileId,
      url: (id) => `/admin/doctors/${id}`,
      payload: () => ({ spec: 'Rewritten' }),
      snapshot: (id) => prisma.doctorProfile.findUnique({ where: { id }, select: { spec: true } }),
    },
    {
      label: 'switch a doctor off',
      role: 'admin', method: 'DELETE',
      seed: async (t) => (await doctorIn(t)).profileId,
      url: (id) => `/admin/doctors/${id}`,
      snapshot: (id) => prisma.doctorProfile.findUnique({ where: { id }, select: { user: { select: { active: true } } } }),
    },
    {
      label: "set a doctor's subscription",
      role: 'admin', method: 'PATCH',
      seed: async (t) => (await doctorIn(t)).profileId,
      url: (id) => `/admin/doctors/${id}/subscription`,
      payload: () => ({ status: 'cancelled' }),
      snapshot: (id) => prisma.doctorSubscription.findUnique({ where: { doctorId: id } }),
    },
    {
      label: "edit a user's account",
      role: 'admin', method: 'PATCH',
      seed: async (t) => (await doctorIn(t)).userId,
      url: (id) => `/admin/users/${id}`,
      payload: () => ({ name: 'Renamed Outsider', active: false }),
      snapshot: (id) => prisma.user.findUnique({ where: { id }, select: { name: true, active: true } }),
    },
    {
      label: "switch a doctor's seat off",
      role: 'owner', method: 'PATCH',
      seed: async (t) => {
        const d = await doctorIn(t);
        await prisma.chamber.create({ data: { organizationId: t.orgId, doctorId: d.profileId, name: `${tagOf(t)} Seat Room`, city: 'Dhaka', address: 'Road', schedule: 'Sat' } });
        return d.profileId;
      },
      url: (id) => `/org/doctors/${id}/active`,
      payload: () => ({ active: false }),
      snapshot: (id) => prisma.doctorProfile.findUnique({ where: { id }, select: { user: { select: { active: true } } } }),
    },
    {
      label: 'delete a chamber',
      role: 'admin', method: 'DELETE',
      seed: async (t) => (await prisma.chamber.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Spare Room`, city: 'Dhaka', address: 'Road', schedule: 'Sat' } })).id,
      url: (id) => `/admin/chambers/${id}`,
      snapshot: (id) => prisma.chamber.count({ where: { id } }),
    },
    {
      label: "delete a clinic's own drug",
      role: 'admin', method: 'DELETE',
      seed: async (t) => (await prisma.drug.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Drug`, generic: 'g', strength: '1mg', form: 'tablet', manufacturer: 'M' } })).id,
      url: (id) => `/admin/drugs/${id}`,
      snapshot: (id) => prisma.drug.count({ where: { id } }),
    },
    ...(['cancel', 'complete', 'no-show'] as const).map((action): Case => ({
      label: `${action} an appointment`,
      role: 'admin', method: 'POST',
      seed: appointmentIn,
      url: (id) => `/appointments/${id}/${action}`,
      snapshot: (id) => prisma.appointment.findUnique({ where: { id }, select: { status: true } }),
    })),
    {
      label: 'reschedule an appointment',
      role: 'admin', method: 'POST',
      seed: appointmentIn,
      url: (id) => `/appointments/${id}/reschedule`,
      payload: () => ({ slotAt: new Date(Date.now() + 9 * 86_400_000).toISOString() }),
      snapshot: (id) => prisma.appointment.findUnique({ where: { id }, select: { slotAt: true, status: true } }),
    },
    ...(['approve', 'decline'] as const).map((action): Case => ({
      label: `${action} an appointment request`,
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.appointmentRequest.create({ data: { patientId: t.patientId, doctorId: t.doctorId, chamberId: t.chamberId, reason: `${tagOf(t)} request`, preferredSlot: soon() } })).id,
      url: (id) => `/appointments/requests/${id}/${action}`,
      snapshot: (id) => prisma.appointmentRequest.findUnique({ where: { id }, select: { status: true } }),
    })),
    {
      label: 'delete an open slot',
      role: 'admin', method: 'DELETE',
      seed: async (t) => {
        const startsAt = soon();
        return (await prisma.appointmentSlot.create({ data: { organizationId: t.orgId, doctorId: t.doctorId, chamberId: t.chamberId, startsAt, endsAt: new Date(startsAt.getTime() + 900_000) } })).id;
      },
      url: (id) => `/appointment-slots/${id}`,
      snapshot: (id) => prisma.appointmentSlot.count({ where: { id } }),
    },
    {
      label: 'record a payment on an invoice',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.invoice.create({ data: { organizationId: t.orgId, patientId: t.patientId, number: `INV-BYID-${Date.now()}-${++seq}`, totalBdt: 300, subtotalBdt: 300 } })).id,
      url: (id) => `/invoices/${id}/payments`,
      payload: () => ({ amountBdt: 100, method: 'cash' }),
      snapshot: async (id) => ({
        paid: (await prisma.invoice.findUnique({ where: { id }, select: { paidBdt: true } }))?.paidBdt,
        payments: await prisma.invoicePayment.count({ where: { invoiceId: id } }),
      }),
    },
    {
      label: 'edit a blood donor',
      role: 'admin', method: 'PATCH',
      seed: async (t) => (await prisma.bloodDonor.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Donor`, mobile: phone(), bloodGroup: 'O+' } })).id,
      url: (id) => `/admin/blood/donors/${id}`,
      payload: () => ({ name: 'Renamed Donor' }),
      snapshot: (id) => prisma.bloodDonor.findUnique({ where: { id }, select: { name: true } }),
    },
    {
      label: 'switch a blood donor off',
      role: 'admin', method: 'DELETE',
      seed: async (t) => (await prisma.bloodDonor.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Donor`, mobile: phone(), bloodGroup: 'B+' } })).id,
      url: (id) => `/admin/blood/donors/${id}`,
      snapshot: (id) => prisma.bloodDonor.findUnique({ where: { id }, select: { active: true } }),
    },
    {
      label: 'close a blood request',
      role: 'admin', method: 'PATCH',
      seed: async (t) =>
        (await prisma.bloodRequest.create({
          data: { organizationId: t.orgId, patientName: `${tagOf(t)} Needy`, contactPerson: 'C', mobile: phone(), bloodGroup: 'A+', bagsNeeded: 1, hospitalName: 'H', reason: 'R' },
        })).id,
      url: (id) => `/admin/blood/requests/${id}`,
      payload: () => ({ status: 'fulfilled' }),
      snapshot: (id) => prisma.bloodRequest.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: 'mark a bed out of service',
      role: 'admin', method: 'PATCH',
      seed: bedIn,
      url: (id) => `/org/hospital/beds/${id}`,
      payload: () => ({ status: 'blocked' }),
      snapshot: (id) => prisma.bed.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: 'discharge an admitted patient',
      role: 'admin', method: 'POST',
      seed: admissionIn,
      url: (id) => `/org/hospital/admissions/${id}/discharge`,
      payload: () => ({ summary: 'Outsider discharge' }),
      snapshot: (id) => prisma.admission.findUnique({ where: { id }, select: { status: true, dischargedAt: true } }),
    },
    {
      label: 'record vitals',
      role: 'admin', method: 'POST',
      seed: patientIn,
      url: (id) => `/patients/${id}/vitals`,
      payload: () => ({ bp: '140/90', pulse: 99 }),
      snapshot: (id) => prisma.vitalReading.count({ where: { patientId: id } }),
    },
    {
      label: 'delete a patient',
      role: 'admin', method: 'DELETE',
      seed: patientIn,
      url: (id) => `/patients/${id}`,
      snapshot: (id) => prisma.patient.count({ where: { id } }),
    },
    {
      label: 'dispense a pharmacy order',
      role: 'admin', method: 'PATCH',
      seed: async (t) => (await prisma.pharmacyOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, prescriptionId: t.prescriptionId, note: `${tagOf(t)} order` } })).id,
      url: (id) => `/pharmacy/orders/${id}`,
      payload: () => ({ status: 'ready' }),
      snapshot: (id) => prisma.pharmacyOrder.findUnique({ where: { id }, select: { status: true } }),
    },
    ...(['approve', 'decline'] as const).map((action): Case => ({
      label: `${action} a refill request`,
      role: 'doctor', method: 'POST',
      seed: async (t) => (await prisma.refillRequest.create({ data: { organizationId: t.orgId, patientId: t.patientId, prescriptionId: t.prescriptionId, doctorId: t.doctorId, note: `${tagOf(t)} refill` } })).id,
      url: (id) => `/refills/${id}/${action}`,
      snapshot: (id) => prisma.refillRequest.findUnique({ where: { id }, select: { status: true } }),
    })),
    {
      label: "write a queue entry's diagnosis",
      role: 'doctor', method: 'PATCH',
      seed: async (t) => {
        // Its own chamber: the queue invariants elsewhere count the main one's entries.
        const room = await prisma.chamber.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Queue Room`, city: 'Dhaka', address: 'Road', schedule: 'Sat' } });
        return (await prisma.queueEntry.create({ data: { chamberId: room.id, patientId: t.patientId, token: `B-${++seq}`, meta: `${tagOf(t)} entry`, status: 'waiting' as never } })).id;
      },
      url: (id) => `/queue/entries/${id}/diagnosis`,
      payload: () => ({ initialDiagnosis: 'Outsider diagnosis' }),
      snapshot: (id) => prisma.queueEntry.findUnique({ where: { id }, select: { initialDiagnosis: true } }),
    },
    {
      label: 'moderate a review',
      role: 'admin', method: 'PATCH',
      // A fresh patient: a doctor can be reviewed once per patient.
      seed: async (t) => (await prisma.doctorReview.create({ data: { organizationId: t.orgId, doctorId: t.doctorId, patientId: await patientIn(t), rating: 5, comment: `${tagOf(t)} review` } })).id,
      url: (id) => `/admin/reviews/${id}`,
      payload: () => ({ status: 'hidden' }),
      snapshot: (id) => prisma.doctorReview.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: 'record a vaccination as given',
      role: 'doctor', method: 'PATCH',
      seed: async (t) => (await prisma.vaccinationRecord.create({ data: { organizationId: t.orgId, patientId: t.patientId, childName: `${tagOf(t)} Child`, vaccine: 'BCG', dueAt: soon() } })).id,
      url: (id) => `/vaccinations/${id}`,
      payload: () => ({ givenAt: new Date().toISOString() }),
      snapshot: (id) => prisma.vaccinationRecord.findUnique({ where: { id }, select: { givenAt: true } }),
    },
    {
      label: 'edit a custom role',
      role: 'admin', method: 'PATCH',
      seed: async (t) => (await prisma.accessRole.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Role ${++seq}`, preset: false } })).id,
      url: (id) => `/admin/roles/${id}`,
      payload: () => ({ name: `Renamed Role ${++seq}` }),
      snapshot: (id) => prisma.accessRole.findUnique({ where: { id }, select: { name: true } }),
    },
    {
      label: 'delete a custom role',
      role: 'admin', method: 'DELETE',
      seed: async (t) => (await prisma.accessRole.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Role ${++seq}`, preset: false } })).id,
      url: (id) => `/admin/roles/${id}`,
      snapshot: (id) => prisma.accessRole.count({ where: { id } }),
    },
    {
      label: "grant a role to the clinic's user",
      role: 'admin', method: 'POST',
      seed: async (t) => (await doctorIn(t)).userId,
      url: (id) => `/admin/users/${id}/roles`,
      payload: () => ({ roleId: receptionistPreset }),
      snapshot: (id) => prisma.userAccessRole.count({ where: { userId: id } }),
    },
    ...([
      ['referrals', () => ({ toSpecialist: 'Cardiology', reason: 'Outsider referral' }), (id: string) => prisma.referralLetter.count({ where: { patientId: id } })],
      ['certificates', () => ({ kind: 'sick_leave', fromDate: new Date().toISOString(), days: 1 }), (id: string) => prisma.medicalCertificate.count({ where: { patientId: id } })],
      ['record-shares', () => ({ daysValid: 3 }), (id: string) => prisma.patientRecordShare.count({ where: { sourcePatientId: id } })],
    ] as const).map(([child, payload, count]): Case => ({
      label: `create ${child} for a patient`,
      role: 'doctor', method: 'POST',
      seed: patientIn,
      url: (id) => `/patients/${id}/${child}`,
      payload,
      snapshot: (id) => count(id),
    })),
    {
      label: 'rotate a chamber check-in code',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.chamber.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Kiosk Room`, city: 'Dhaka', address: 'Road', schedule: 'Sat', checkInEnabled: true, checkInToken: `${tagOf(t)}tok${Date.now()}${++seq}` } })).id,
      url: (id) => `/chambers/${id}/checkin-code`,
      payload: () => ({ enabled: true, rotate: true }),
      snapshot: (id) => prisma.chamber.findUnique({ where: { id }, select: { checkInToken: true, checkInEnabled: true } }),
    },
    {
      label: "record a patient's consent",
      role: 'doctor', method: 'POST',
      seed: patientIn,
      url: (id) => `/patients/${id}/consents`,
      payload: () => ({ consentType: 'treatment', agreed: true }),
      snapshot: (id) => prisma.consentLog.count({ where: { patientId: id } }),
    },
    {
      label: 'send a follow-up reminder to a patient',
      role: 'doctor', method: 'POST',
      seed: patientIn,
      url: (id) => `/doctor/follow-ups/${id}/remind`,
      snapshot: (id) => prisma.auditLog.count({ where: { target: id } }),
    },
    {
      label: 'move an admitted patient to a bed in the same clinic',
      role: 'admin', method: 'POST',
      seed: admissionIn,
      url: (id) => `/org/hospital/admissions/${id}/transfer`,
      // The destination is always the caller's own bed: the far half asks to
      // move the other clinic's patient, the near half moves its own.
      payload: async () => ({ toBedId: await bedIn(near) }),
      snapshot: (id) => prisma.admission.findUnique({ where: { id }, select: { bedId: true } }),
    },
    {
      label: "move this clinic's patient into a bed of the clinic named",
      role: 'admin', method: 'POST',
      // The admission is always the caller's; the bed belongs to the tenant
      // under test. Encoded as "admission|bed".
      seed: async (t) => `${await admissionIn(near)}|${await bedIn(t)}`,
      url: (id) => `/org/hospital/admissions/${id.split('|')[0]}/transfer`,
      payload: (_t, id) => ({ toBedId: id.split('|')[1] }),
      snapshot: async (id) => prisma.bed.findUnique({ where: { id: id.split('|')[1] }, select: { status: true } }),
    },
    {
      label: 'receive a specimen against a lab order',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.labOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, orderedById: (await prisma.doctorProfile.findUniqueOrThrow({ where: { id: t.doctorId } })).userId, tests: ['CBC'] } })).id,
      url: (id) => `/lab/orders/${id}/specimen`,
      payload: () => ({ specimenType: 'Blood' }),
      snapshot: (id) => prisma.specimen.count({ where: { orderId: id } }),
    },
    {
      label: "verify a lab order's results",
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const order = await prisma.labOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, orderedById: (await prisma.doctorProfile.findUniqueOrThrow({ where: { id: t.doctorId } })).userId, tests: ['Hb'] } });
        await prisma.labResult.create({ data: { orderId: order.id, analyte: 'Hb', value: '13.1' } });
        return order.id;
      },
      url: (id) => `/lab/orders/${id}/verify`,
      snapshot: (id) => prisma.labOrder.findUnique({ where: { id }, select: { verifiedAt: true } }),
    },
    {
      label: "record a loan for an employee",
      role: 'admin', method: 'POST',
      seed: (t) => employeeIn(t, 'Borrower'),
      url: () => '/hr/loans',
      payload: (_t, id) => ({ employeeId: id, principalBdt: 1000, instalmentBdt: 500, reason: 'School fees' }),
      snapshot: (id) => prisma.employeeLoan.count({ where: { employeeId: id } }),
    },
    {
      label: 'approve a loan',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.employeeLoan.create({ data: { organizationId: t.orgId, employeeId: await employeeIn(t, 'Borrower'), principalBdt: 1000, instalmentBdt: 500, reason: `${tagOf(t)} loan`, requestedById: 'someone-else', requestedByName: 'x' } })).id,
      url: (id) => `/hr/loans/${id}/approve`,
      snapshot: (id) => prisma.employeeLoan.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: 'reject a loan',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.employeeLoan.create({ data: { organizationId: t.orgId, employeeId: await employeeIn(t, 'Borrower'), principalBdt: 1000, instalmentBdt: 500, reason: `${tagOf(t)} loan`, requestedById: 'someone-else', requestedByName: 'x' } })).id,
      url: (id) => `/hr/loans/${id}/reject`,
      payload: () => ({ note: 'Not this month' }),
      snapshot: (id) => prisma.employeeLoan.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: "settle an employee's gratuity",
      role: 'admin', method: 'POST',
      seed: (t) => employeeIn(t, 'Leaver'),
      url: (id) => `/hr/employees/${id}/gratuity/settle`,
      payload: () => ({ leftOn: '2024-01-01', payoutMethod: 'cash' }),
      snapshot: async (id) => ({ settled: await prisma.gratuitySettlement.count({ where: { employeeId: id } }), active: (await prisma.employee.findUnique({ where: { id }, select: { active: true } }))?.active }),
    },
    {
      label: 'put an employee on the roster',
      role: 'admin', method: 'POST',
      seed: (t) => employeeIn(t, 'Rostered'),
      url: () => '/hr/roster',
      payload: (_t, id) => ({ employeeId: id, date: '2031-01-0' + (1 + (++seq % 9)), shift: 'morning' }),
      snapshot: (id) => prisma.shiftRoster.count({ where: { employeeId: id } }),
    },
    {
      label: 'take a shift off the roster',
      role: 'admin', method: 'DELETE',
      seed: async (t) => (await prisma.shiftRoster.create({ data: { organizationId: t.orgId, employeeId: await employeeIn(t, 'Rostered'), date: new Date(Date.UTC(2031, 1, 1)), shift: 'night', createdById: 'x' } })).id,
      url: (id) => `/hr/roster/${id}`,
      snapshot: (id) => prisma.shiftRoster.count({ where: { id } }),
    },
    {
      label: 'put a maintenance contract on a piece of equipment',
      role: 'admin', method: 'POST',
      seed: equipmentIn,
      url: (id) => `/equipment/${id}/contracts`,
      payload: () => ({ kind: 'amc', vendor: 'Medi Services', startsOn: '2031-01-01', endsOn: '2031-12-31', costBdt: 5000 }),
      snapshot: (id) => prisma.equipmentContract.count({ where: { equipmentId: id } }),
    },
    {
      label: 'end a maintenance contract early',
      role: 'admin', method: 'POST',
      seed: maintenanceContractIn,
      url: (id) => `/equipment/contracts/${id}/end`,
      payload: () => ({ endedOn: '2030-06-30', reason: 'Vendor closed' }),
      snapshot: (id) => prisma.equipmentContract.findUnique({ where: { id }, select: { endedOn: true } }),
    },
    {
      label: "fit a spare part from the named clinic's stock",
      role: 'admin', method: 'POST',
      // The equipment is always the caller's; the part's stock item belongs to
      // the tenant under test. Encoded as "equipment|item".
      seed: async (t) => `${await equipmentIn(near)}|${await shelvedItemIn(t)}`,
      url: (id) => `/equipment/${id.split('|')[0]}/service`,
      payload: (_t, id) => ({ kind: 'repair', parts: [{ itemId: id.split('|')[1], quantity: 1 }] }),
      snapshot: async (id) => ({ stock: await prisma.inventoryItem.findUnique({ where: { id: id.split('|')[1] }, select: { quantity: true } }), parts: await prisma.equipmentPartUse.count({ where: { itemId: id.split('|')[1] } }) }),
    },
    {
      label: 'report a facility fault on a piece of equipment',
      role: 'admin', method: 'POST',
      seed: equipmentIn,
      url: () => '/work-orders',
      payload: (_t, id) => ({ title: 'Screen flickers', location: 'ICU', description: 'Flickers on start', equipmentId: id }),
      snapshot: (id) => prisma.workOrder.count({ where: { equipmentId: id } }),
    },
    ...([
      ['assign', 'reported', () => ({ to: 'Rahim (plumber)' })],
      ['start', 'reported', () => undefined],
      ['done', 'in_progress', () => ({ note: 'Washer replaced' })],
      ['close', 'done', () => undefined],
      ['reopen', 'done', () => ({ note: 'Still dripping' })],
      ['cancel', 'reported', () => undefined],
    ] as const).map(([action, from, payload]): Case => ({
      label: `${action} a work order`,
      role: 'admin', method: 'POST',
      seed: (t) => workOrderIn(t, from),
      url: (id) => `/work-orders/${id}/${action}`,
      payload,
      snapshot: (id) => prisma.workOrder.findUnique({ where: { id }, select: { status: true, assignedToName: true, description: true } }),
    })),
    {
      label: 'report an incident involving a patient',
      role: 'admin', method: 'POST',
      seed: patientIn,
      url: () => '/incidents',
      payload: (_t, id) => ({ kind: 'fall', occurredAt: new Date(Date.now() - 3_600_000).toISOString(), location: 'Ward 2', narrative: 'Slipped getting out of bed', patientId: id }),
      snapshot: (id) => prisma.incident.count({ where: { patientId: id } }),
    },
    {
      label: 'report an incident involving equipment',
      role: 'admin', method: 'POST',
      seed: equipmentIn,
      url: () => '/incidents',
      payload: (_t, id) => ({ kind: 'equipment', occurredAt: new Date(Date.now() - 3_600_000).toISOString(), location: 'ICU', narrative: 'Alarm failed to sound', equipmentId: id }),
      snapshot: (id) => prisma.incident.count({ where: { equipmentId: id } }),
    },
    {
      label: 'review an incident',
      role: 'admin', method: 'POST',
      seed: incidentIn,
      url: (id) => `/incidents/${id}/review`,
      payload: () => ({ harm: 'minor', findings: 'Floor was wet after mopping', actions: 'Signs placed' }),
      snapshot: (id) => prisma.incident.findUnique({ where: { id }, select: { status: true, harm: true } }),
    },
    {
      label: 'split a whole-blood unit into components',
      role: 'admin', method: 'POST',
      seed: (t) => unitIn(t, 'available', { component: 'whole_blood', volumeMl: 450 }),
      url: (id) => `/blood/units/${id}/split`,
      payload: () => ({ components: [{ component: 'plasma', unitNo: `XT-FP-${Date.now()}-${++seq}`, volumeMl: 150 }] }),
      snapshot: async (id) => ({ status: (await prisma.bloodUnit.findUnique({ where: { id }, select: { status: true } }))?.status, children: await prisma.bloodUnit.count({ where: { parentUnitId: id } }) }),
    },
    {
      label: "store the named clinic's unit in the caller's fridge",
      role: 'admin', method: 'POST',
      seed: async (t) => `${await unitIn(t, 'available')}|${await fridgeIn(near)}`,
      url: (id) => `/blood/units/${id.split('|')[0]}/store`,
      payload: (_t, id) => ({ fridgeId: id.split('|')[1] }),
      snapshot: (id) => prisma.bloodUnit.findUnique({ where: { id: id.split('|')[0] }, select: { fridgeId: true } }),
    },
    {
      label: "store the caller's unit in the named clinic's fridge",
      role: 'admin', method: 'POST',
      seed: async (t) => `${await unitIn(near, 'available')}|${await fridgeIn(t)}`,
      url: (id) => `/blood/units/${id.split('|')[0]}/store`,
      payload: (_t, id) => ({ fridgeId: id.split('|')[1] }),
      snapshot: (id) => prisma.bloodUnit.findUnique({ where: { id: id.split('|')[0] }, select: { fridgeId: true } }),
    },
    {
      label: 'take a blood fridge out of use',
      role: 'admin', method: 'PATCH',
      seed: (t) => fridgeIn(t),
      url: (id) => `/blood/fridges/${id}`,
      payload: () => ({ active: false }),
      snapshot: (id) => prisma.bloodFridge.findUnique({ where: { id }, select: { active: true } }),
    },
    {
      label: "record a blood fridge's temperature",
      role: 'admin', method: 'POST',
      seed: (t) => fridgeIn(t),
      url: (id) => `/blood/fridges/${id}/readings`,
      payload: () => ({ celsius: 4 }),
      snapshot: (id) => prisma.bloodFridgeReading.count({ where: { fridgeId: id } }),
    },
    {
      label: 'retry a parked notification',
      role: 'admin', method: 'POST',
      seed: parkedMessageIn,
      url: (id) => `/notifications/outbox/${id}/retry`,
      snapshot: (id) => prisma.notificationOutbox.findUnique({ where: { id }, select: { status: true, attempts: true } }),
    },
    {
      label: 'decide a cold-chain hold',
      role: 'admin', method: 'POST',
      seed: holdIn,
      url: (id) => `/blood/holds/${id}/decide`,
      payload: () => ({ decision: 'keep', note: 'Probe fault confirmed' }),
      snapshot: (id) => prisma.bloodColdChainHold.findUnique({ where: { id }, select: { decision: true } }),
    },
    {
      label: 'approve a credit note waiting on an invoice',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const inv = await prisma.invoice.create({ data: { organizationId: t.orgId, patientId: t.patientId, number: `XT-CNA-${tagOf(t)}-${++seq}`, status: 'issued', subtotalBdt: 900, totalBdt: 900 } });
        await prisma.creditNote.create({ data: { id: `cn-${inv.id}`, organizationId: t.orgId, invoiceId: inv.id, number: `CN-XT-${seq}`, amountBdt: 100, reason: `${tagOf(t)} credit`, status: 'pending', issuedById: 'someone-else', issuedByName: 'x' } });
        return inv.id;
      },
      url: (id) => `/invoices/${id}/credit-notes/cn-${id}/approve`,
      snapshot: async (id) => ({ inv: await prisma.invoice.findUnique({ where: { id }, select: { totalBdt: true } }), note: await prisma.creditNote.findUnique({ where: { id: `cn-${id}` }, select: { status: true } }) }),
    },
    {
      label: 'reject a credit note waiting on an invoice',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const inv = await prisma.invoice.create({ data: { organizationId: t.orgId, patientId: t.patientId, number: `XT-CNR-${tagOf(t)}-${++seq}`, status: 'issued', subtotalBdt: 900, totalBdt: 900 } });
        await prisma.creditNote.create({ data: { id: `cn-${inv.id}`, organizationId: t.orgId, invoiceId: inv.id, number: `CN-XT-${seq}`, amountBdt: 100, reason: `${tagOf(t)} credit`, status: 'pending', issuedById: 'someone-else', issuedByName: 'x' } });
        return inv.id;
      },
      url: (id) => `/invoices/${id}/credit-notes/cn-${id}/reject`,
      payload: () => ({ note: 'Not agreed' }),
      snapshot: (id) => prisma.creditNote.findUnique({ where: { id: `cn-${id}` }, select: { status: true } }),
    },
    {
      label: 'dispense a pharmacy order by quantity',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.pharmacyOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, prescriptionId: await issuedRxIn(t) } })).id,
      url: (id) => `/pharmacy/orders/${id}/dispense`,
      // The caller's own stock item both times: against the other clinic's
      // order, only the order is foreign, so only the order's own check refuses.
      payload: () => ({ lines: [{ itemId: near.inventoryItemId, quantity: 1 }] }),
      snapshot: async (id) => ({ order: await prisma.pharmacyOrder.findUnique({ where: { id }, select: { status: true } }), lines: await prisma.pharmacyDispenseLine.count({ where: { orderId: id } }) }),
    },
    {
      label: 'take medicine back on a pharmacy order',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const order = await prisma.pharmacyOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, prescriptionId: await issuedRxIn(t), status: 'dispensed' } });
        await prisma.pharmacyDispenseLine.create({ data: { id: `dl-${order.id}`, organizationId: t.orgId, orderId: order.id, itemId: t.inventoryItemId, quantity: 2 } });
        return order.id;
      },
      url: (id) => `/pharmacy/orders/${id}/returns`,
      payload: (_t, id) => ({ reason: 'Brought back', lines: [{ dispenseLineId: `dl-${id}`, quantity: 1 }] }),
      snapshot: async (id, t) => ({ line: await prisma.pharmacyDispenseLine.findUnique({ where: { id: `dl-${id}` }, select: { returnedQty: true } }), stock: (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: t.inventoryItemId } })).quantity }),
    },
    {
      label: 'record a stock movement',
      role: 'admin', method: 'POST',
      seed: stockedItemIn,
      url: (id) => `/inventory/${id}/movements`,
      payload: () => ({ delta: -1, reason: 'One broken' }),
      snapshot: (id) => prisma.inventoryItem.findUnique({ where: { id }, select: { quantity: true } }),
    },
    {
      label: 'transfer stock out of an item',
      role: 'admin', method: 'POST',
      seed: stockedItemIn,
      url: () => '/inventory/transfers',
      // Into the caller's own item: only the source is the other clinic's.
      payload: async (_t, id) => ({ fromItemId: id, toItemId: await stockItemIn(near), quantity: 1 }),
      snapshot: (id) => prisma.inventoryItem.findUnique({ where: { id }, select: { quantity: true } }),
    },
    {
      label: 'transfer stock into an item',
      role: 'admin', method: 'POST',
      seed: stockItemIn,
      url: () => '/inventory/transfers',
      payload: async (_t, id) => ({ fromItemId: await stockedItemIn(near), toItemId: id, quantity: 1 }),
      snapshot: (id) => prisma.inventoryItem.findUnique({ where: { id }, select: { quantity: true } }),
    },
    {
      label: 'correct an issued prescription',
      role: 'doctor', method: 'POST',
      seed: issuedRxIn,
      url: (id) => `/prescriptions/${id}/amend`,
      payload: () => ({ reason: 'Wrong strength', lines: [{ name: 'Corrected', dose: '1', timing: 'After meal', duration: '3 days' }] }),
      snapshot: async (id) => ({ rx: await prisma.prescription.findUnique({ where: { id }, select: { status: true } }), corrections: await prisma.prescription.count({ where: { amendsId: id } }) }),
    },
    {
      label: 'record a sample drawn for a lab order',
      role: 'admin', method: 'POST',
      seed: orderIn,
      url: (id) => `/lab/orders/${id}/collect`,
      payload: () => ({}),
      snapshot: (id) => prisma.specimen.count({ where: { orderId: id } }),
    },
    {
      label: 'reject a sample',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.specimen.create({ data: { orderId: await orderIn(t), accession: `XT-${Date.now()}-${++seq}` } })).id,
      url: (id) => `/lab/specimens/${id}/reject`,
      payload: () => ({ reason: 'Haemolysed' }),
      snapshot: (id) => prisma.specimen.findUnique({ where: { id }, select: { rejectedAt: true, rejectReason: true } }),
    },
    {
      label: 'release a verified lab report',
      role: 'admin', method: 'POST',
      seed: verifiedOrderIn,
      url: (id) => `/lab/orders/${id}/release`,
      snapshot: (id) => prisma.labOrder.findUnique({ where: { id }, select: { deliveredAt: true, status: true } }),
    },
    {
      label: 'correct a signed lab report',
      role: 'admin', method: 'POST',
      seed: verifiedOrderIn,
      url: (id) => `/lab/orders/${id}/amend`,
      payload: () => ({ reason: 'Decimal point', results: [{ analyte: 'Hb', value: '14.1' }] }),
      snapshot: async (id) => ({ order: await prisma.labOrder.findUnique({ where: { id }, select: { reportVersion: true } }), rows: await prisma.labResult.count({ where: { orderId: id } }) }),
    },
    {
      label: 'set up a control lot for a test',
      role: 'admin', method: 'POST',
      seed: testIn,
      url: () => '/lab/qc/lots',
      payload: (_t, id) => ({ testId: id, level: 1, lotNo: `XT-${++seq}`, mean: 1, sd: 0.1 }),
      snapshot: (id) => prisma.labQcLot.count({ where: { testId: id } }),
    },
    {
      label: 'retire a control lot',
      role: 'admin', method: 'PATCH',
      seed: qcLotIn,
      url: (id) => `/lab/qc/lots/${id}`,
      payload: () => ({ active: false }),
      snapshot: (id) => prisma.labQcLot.findUnique({ where: { id }, select: { active: true, mean: true } }),
    },
    {
      label: 'record a control run',
      role: 'admin', method: 'POST',
      seed: qcLotIn,
      url: () => '/lab/qc/runs',
      payload: (_t, id) => ({ lotId: id, value: 5.1 }),
      snapshot: (id) => prisma.labQcRun.count({ where: { lotId: id } }),
    },
    {
      label: 'purge a patient',
      role: 'admin', method: 'POST',
      seed: patientIn,
      url: (id) => `/patients/${id}/purge`,
      payload: (_t, id) => ({ confirm: id }),
      snapshot: (id) => prisma.patient.count({ where: { id } }),
    },
    {
      label: "resend a prescription's SMS link",
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.prescription.create({ data: { patientId: t.patientId, doctorId: t.doctorId, status: 'issued' as never, shareToken: `${tagOf(t)}share${Date.now()}${++seq}` } })).id,
      url: (id) => `/prescriptions/${id}/resend-sms`,
      snapshot: (id) => prisma.prescription.findUnique({ where: { id }, select: { smsSentAt: true } }),
    },
    {
      label: 'mark a desk invoice paid',
      role: 'admin', method: 'PATCH',
      seed: async (t) =>
        (await prisma.appointment.create({
          data: { patientId: t.patientId, doctorId: t.doctorId, chamberId: t.chamberId, slotAt: soon(), status: 'confirmed' as never, meta: JSON.stringify({ invoiceId: `INV-${++seq}`, amountBdt: 500, paid: false }) },
        })).id,
      url: (id) => `/desk/billing/${id}`,
      snapshot: (id) => prisma.appointment.findUnique({ where: { id }, select: { meta: true, status: true } }),
    },
    {
      label: 'enter results on a lab order',
      role: 'admin', method: 'PUT',
      seed: (t) => orderIn(t),
      url: (id) => `/lab/orders/${id}/results`,
      payload: () => ({ results: [{ analyte: 'Hb', value: '13.5' }] }),
      snapshot: (id) => prisma.labResult.count({ where: { orderId: id } }),
    },
    {
      label: "enter results that name the clinic's lab test",
      role: 'admin', method: 'PUT',
      // This clinic's order, the named clinic's test: "order|test".
      seed: async (t) => `${await orderIn(near)}|${await testIn(t)}`,
      url: (id) => `/lab/orders/${id.split('|')[0]}/results`,
      payload: (_t, id) => ({ results: [{ analyte: 'Hb', value: '13.5', testId: id.split('|')[1] }] }),
      snapshot: (id) => prisma.labResult.count({ where: { testId: id.split('|')[1] } }),
    },
    {
      label: "enter results that name a line on the clinic's order",
      role: 'admin', method: 'PUT',
      // This clinic's order; the line is on it for the near half and on the
      // far clinic's order for the far half: "order|item".
      seed: async (t) => {
        const order = await orderIn(near);
        const lineOrder = t === near ? order : await orderIn(t);
        const item = await prisma.labOrderItem.create({ data: { orderId: lineOrder, name: `${tagOf(t)} Hb line` } });
        return `${order}|${item.id}`;
      },
      url: (id) => `/lab/orders/${id.split('|')[0]}/results`,
      payload: (_t, id) => ({ results: [{ analyte: 'Hb', value: '13.5', orderItemId: id.split('|')[1] }] }),
      snapshot: (id) => prisma.labResult.count({ where: { orderItemId: id.split('|')[1] } }),
    },
    {
      label: "bill the clinic's lab order",
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const order = await orderIn(t);
        await prisma.labOrderItem.create({ data: { orderId: order, name: `${tagOf(t)} CBC line`, priceBdt: 250 } });
        return order;
      },
      url: (id) => `/invoices/from-lab-order/${id}`,
      snapshot: (id) => prisma.invoice.count({ where: { labOrderId: id } }),
    },
    {
      label: "admit the clinic's patient into this clinic's bed",
      role: 'admin', method: 'POST',
      seed: async (t) => `${await patientIn(t)}|${await bedIn(near)}`,
      url: () => '/org/hospital/admissions',
      payload: (_t, id) => ({ patientId: id.split('|')[0], bedId: id.split('|')[1] }),
      snapshot: (id) => prisma.admission.count({ where: { patientId: id.split('|')[0] } }),
    },
    {
      label: "admit this clinic's patient into the clinic's bed",
      role: 'admin', method: 'POST',
      seed: async (t) => `${await patientIn(near)}|${await bedIn(t)}`,
      url: () => '/org/hospital/admissions',
      payload: (_t, id) => ({ patientId: id.split('|')[0], bedId: id.split('|')[1] }),
      snapshot: (id) => prisma.bed.findUnique({ where: { id: id.split('|')[1] }, select: { status: true } }),
    },
    {
      label: "admit under the clinic's doctor",
      role: 'admin', method: 'POST',
      seed: async (t) => `${await patientIn(near)}|${await bedIn(near)}|${(await doctorIn(t)).profileId}`,
      url: () => '/org/hospital/admissions',
      payload: (_t, id) => ({ patientId: id.split('|')[0], bedId: id.split('|')[1], admittingDoctorId: id.split('|')[2] }),
      snapshot: (id) => prisma.admission.count({ where: { admittingDoctorId: id.split('|')[2] } }),
    },
    {
      label: "add a bed to the clinic's ward",
      role: 'admin', method: 'POST',
      seed: wardIn,
      url: () => '/org/hospital/beds',
      payload: (_t, id) => ({ wardId: id, label: `B${++seq}` }),
      snapshot: (id) => prisma.bed.count({ where: { wardId: id } }),
    },
    ...(['/billing/confirm', '/billing/demo-complete'] as const).map((route): Case => ({
      label: `complete the clinic's demo payment through ${route}`,
      role: 'admin', method: 'POST',
      seed: async (t) =>
        (await prisma.payment.create({ data: { organizationId: t.orgId, tranId: `CC-XTD-${Date.now()}-${++seq}`, amountBdt: 100, gatewayPayload: { initDemoMode: true } } })).tranId,
      url: () => route,
      payload: (_t, tranId) => ({ tranId }),
      snapshot: (tranId) => prisma.payment.findUnique({ where: { tranId }, select: { status: true } }),
    })),
    {
      label: "add a test to the clinic's panel",
      role: 'admin', method: 'POST',
      seed: testIn,
      url: () => '/lab/tests',
      payload: (_t, id) => ({ code: `XM${Date.now()}${++seq}`, name: 'Injected Member', parentId: id }),
      snapshot: (id) => prisma.labTest.count({ where: { parentId: id } }),
    },
    {
      label: "receive a batch into the clinic's stock item",
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Stocked`, quantity: 0 } })).id,
      url: (id) => `/inventory/${id}/batches`,
      payload: () => ({ batchNo: `B${Date.now()}${++seq}`, quantity: 5 }),
      snapshot: (id) => prisma.stockBatch.count({ where: { itemId: id } }),
    },
    ...([
      ['PATCH', 'move a piece of equipment', (id: string) => `/equipment/${id}`, () => ({ location: 'Moved by outsider' }), (id: string) => prisma.equipment.findUnique({ where: { id }, select: { location: true } })],
      ['POST', 'report an equipment fault', (id: string) => `/equipment/${id}/faults`, () => ({ notes: 'Outsider fault' }), (id: string) => prisma.equipment.findUnique({ where: { id }, select: { status: true } })],
      ['POST', 'record equipment service', (id: string) => `/equipment/${id}/service`, () => ({ kind: 'inspection' }), (id: string) => prisma.equipmentServiceRecord.count({ where: { equipmentId: id } })],
    ] as const).map(([method, label, url, payload, snapshot]): Case => ({
      label,
      role: 'admin', method,
      seed: async (t) => (await prisma.equipment.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Autoclave`, location: 'CSSD' } })).id,
      url,
      payload,
      snapshot,
    })),
    {
      label: 'order imaging for a patient',
      role: 'admin', method: 'POST',
      seed: patientIn,
      url: () => '/imaging/orders',
      payload: (_t, id) => ({ patientId: id, modality: 'xray', studyName: 'Chest X-ray' }),
      snapshot: (id) => prisma.imagingOrder.count({ where: { patientId: id } }),
    },
    ...([
      ['perform', 'ordered', {}],
      ['report', 'performed', { findings: 'Outsider findings', impression: 'Outsider impression' }],
      ['sign', 'reported', undefined],
      ['cancel', 'ordered', undefined],
    ] as const).map(([step, from, body]): Case => ({
      label: `${step} an imaging study`,
      role: 'admin', method: step === 'report' ? 'PUT' : 'POST',
      seed: async (t) =>
        (await prisma.imagingOrder.create({
          data: { organizationId: t.orgId, patientId: t.patientId, modality: 'ct', studyName: `${tagOf(t)} CT head`, status: from, orderedById: 'x', orderedByName: `${tagOf(t)} Doctor` },
        })).id,
      url: (id) => `/imaging/orders/${id}/${step}`,
      payload: body === undefined ? undefined : () => body,
      snapshot: (id) => prisma.imagingOrder.findUnique({ where: { id }, select: { status: true, findings: true } }),
    })),
    {
      label: 'post a journal entry to an account',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name: `${tagOf(t)} Suspense`, type: 'asset' } })).id,
      url: () => '/ledger/entries',
      // One account on both sides balances, so the near control posts.
      payload: (_t, id) => ({ memo: 'Cross-tenant entry', lines: [{ accountId: id, debitBdt: 10 }, { accountId: id, creditBdt: 10 }] }),
      snapshot: (id) => prisma.journalLine.count({ where: { accountId: id } }),
    },
    {
      label: 'rename a cost centre',
      role: 'admin', method: 'PATCH',
      seed: (t) => costCentreIn(t),
      url: (id) => `/ledger/cost-centres/${id}`,
      payload: () => ({ name: 'Renamed by an outsider' }),
      snapshot: (id) => prisma.costCentre.findUnique({ where: { id }, select: { name: true, active: true } }),
    },
    {
      label: 'post a journal entry under a cost centre',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const centre = await costCentreIn(t);
        lineForCentre.set(centre, (await prisma.ledgerAccount.create({ data: { organizationId: near.orgId, code: `X${++seq}`, name: 'Near income', type: 'income' } })).id);
        return centre;
      },
      url: () => '/ledger/entries',
      payload: (_t, id) => ({ memo: 'Cross-tenant centre', lines: [{ accountId: lineForCentre.get(id), debitBdt: 10 }, { accountId: lineForCentre.get(id), creditBdt: 10, costCentreId: id }] }),
      snapshot: (id) => prisma.journalLine.count({ where: { costCentreId: id } }),
    },
    {
      label: 'put a journal line under a cost centre',
      role: 'admin', method: 'PUT',
      seed: async (t) => {
        const lineId = await incomeLineIn(t);
        lineForCentre.set(lineId, await costCentreIn(near));
        return lineId;
      },
      url: (id) => `/ledger/lines/${id}/cost-centre`,
      payload: (_t, id) => ({ costCentreId: lineForCentre.get(id) }),
      snapshot: (id) => prisma.journalLine.findUnique({ where: { id }, select: { costCentreId: true } }),
    },
    {
      label: "put a journal line under another clinic's cost centre",
      role: 'admin', method: 'PUT',
      seed: async (t) => {
        const centre = await costCentreIn(t);
        lineForCentre.set(centre, await incomeLineIn(near));
        return centre;
      },
      url: (id) => `/ledger/lines/${lineForCentre.get(id)}/cost-centre`,
      payload: (_t, id) => ({ costCentreId: id }),
      snapshot: (id) => prisma.journalLine.count({ where: { costCentreId: id } }),
    },
    {
      label: 'import a bank statement',
      role: 'admin', method: 'POST',
      seed: async (t) => (await bankIn(t)).accountId,
      url: () => '/ledger/bank/statement',
      payload: (_t, id) => ({ accountId: id, lines: [{ date: '2030-01-01', description: 'Imported', amountBdt: 5 }] }),
      snapshot: (id) => prisma.bankStatementLine.count({ where: { accountId: id } }),
    },
    {
      label: 'match a bank statement line',
      role: 'admin', method: 'POST',
      seed: async (t) => (await bankIn(t)).statementLineId,
      url: (id) => `/ledger/bank/statement-lines/${id}/match`,
      payload: (_t, id) => ({ journalLineId: bookLineOfStatement.get(id) }),
      snapshot: (id) => prisma.bankStatementLine.findUnique({ where: { id }, select: { matchedLineId: true } }),
    },
    {
      label: 'unmatch a bank statement line',
      role: 'admin', method: 'POST',
      seed: async (t) => (await bankIn(t, true)).statementLineId,
      url: (id) => `/ledger/bank/statement-lines/${id}/unmatch`,
      payload: () => ({}),
      snapshot: (id) => prisma.bankStatementLine.findUnique({ where: { id }, select: { matchedLineId: true } }),
    },
    {
      label: 'auto-match a bank account',
      role: 'admin', method: 'POST',
      seed: async (t) => (await bankIn(t)).accountId,
      url: () => '/ledger/bank/auto-match',
      payload: (_t, id) => ({ accountId: id }),
      snapshot: (id) => prisma.bankStatementLine.findMany({ where: { accountId: id }, select: { matchedLineId: true } }),
    },
    {
      label: 'rename a ledger account',
      role: 'admin', method: 'PATCH',
      seed: async (t) => (await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name: `${tagOf(t)} Petty cash`, type: 'asset' } })).id,
      url: (id) => `/ledger/accounts/${id}`,
      payload: () => ({ name: 'Renamed by an outsider' }),
      snapshot: (id) => prisma.ledgerAccount.findUnique({ where: { id }, select: { name: true, active: true } }),
    },
    {
      label: 'reverse a journal entry',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const a = await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name: `${tagOf(t)} Clearing`, type: 'asset' } });
        return (await prisma.journalEntry.create({
          data: { organizationId: t.orgId, entryDate: new Date(), memo: `${tagOf(t)} entry`, postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: a.id, debitBdt: 5 }, { accountId: a.id, creditBdt: 5 }] } },
        })).id;
      },
      url: (id) => `/ledger/entries/${id}/reverse`,
      payload: () => ({}),
      snapshot: (id) => prisma.journalEntry.count({ where: { reversesId: id } }),
    },
    {
      label: "link an employee to a clinic's staff account",
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.user.create({ data: { organizationId: t.orgId, phone: `0177${Date.now().toString().slice(-6)}${++seq}`, role: 'assistant' as never, name: `${tagOf(t)} staff` } })).id,
      url: () => '/hr/employees',
      payload: (_t, id) => ({ name: 'Linked employee', designation: 'Nurse', joinedAt: '2020-01-01', basicBdt: 1, userId: id }),
      snapshot: (id) => prisma.employee.count({ where: { userId: id } }),
    },
    {
      label: 'rename an employee',
      role: 'admin', method: 'PATCH',
      seed: (t) => employeeIn(t),
      url: (id) => `/hr/employees/${id}`,
      payload: () => ({ name: 'Renamed by an outsider', basicBdt: 1 }),
      snapshot: (id) => prisma.employee.findUnique({ where: { id }, select: { name: true, basicBdt: true } }),
    },
    {
      label: "record an employee's attendance",
      role: 'admin', method: 'PUT',
      seed: (t) => employeeIn(t),
      url: () => '/hr/attendance',
      payload: (_t, id) => ({ date: '2021-03-01', entries: [{ employeeId: id, status: 'absent' }] }),
      snapshot: (id) => prisma.attendanceRecord.count({ where: { employeeId: id } }),
    },
    {
      label: 'file leave for an employee',
      role: 'admin', method: 'POST',
      seed: (t) => employeeIn(t),
      url: () => '/hr/leave',
      payload: (_t, id) => ({ employeeId: id, kind: 'casual', fromDate: '2021-04-05', toDate: '2021-04-06', reason: 'Cross-tenant leave' }),
      snapshot: (id) => prisma.leaveRequest.count({ where: { employeeId: id } }),
    },
    ...(['approve', 'reject'] as const).map((step): Case => ({
      label: `${step} a leave request`,
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const employeeId = await employeeIn(t);
        return (await prisma.leaveRequest.create({
          data: { organizationId: t.orgId, employeeId, kind: 'sick', fromDate: new Date('2021-05-03'), toDate: new Date('2021-05-04'), days: 2, reason: `${tagOf(t)} leave`, requestedById: 'x' },
        })).id;
      },
      url: (id) => `/hr/leave/${id}/${step}`,
      payload: () => ({}),
      snapshot: (id) => prisma.leaveRequest.findUnique({ where: { id }, select: { status: true, decidedById: true } }),
    })),
    {
      label: 'recalculate a payroll run',
      role: 'admin', method: 'POST',
      // A stale payslip the recalculation would replace: employees joined in 2020 are not paid for this month.
      seed: async (t) => {
        const employeeId = await employeeIn(t);
        const run = await prisma.payrollRun.create({ data: { organizationId: t.orgId, period: `${1900 + ++seq}-01`, netBdt: 999, preparedById: 'x', preparedByName: 'x' } });
        await prisma.payslip.create({ data: { runId: run.id, employeeId, basicBdt: 999, allowancesBdt: 0, grossBdt: 999, daysInMonth: 31, unpaidDays: 0, deductionBdt: 0, netBdt: 999 } });
        return run.id;
      },
      url: (id) => `/hr/payroll/runs/${id}/recalculate`,
      payload: () => ({}),
      snapshot: async (id) => ({ run: await prisma.payrollRun.findUnique({ where: { id }, select: { netBdt: true } }), slips: await prisma.payslip.count({ where: { runId: id } }) }),
    },
    {
      label: 'approve a payroll run',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.payrollRun.create({ data: { organizationId: t.orgId, period: `${1900 + ++seq}-02`, preparedById: 'x', preparedByName: 'x' } })).id,
      url: (id) => `/hr/payroll/runs/${id}/approve`,
      payload: () => ({}),
      snapshot: (id) => prisma.payrollRun.findUnique({ where: { id }, select: { status: true, approvedById: true } }),
    },
    {
      label: 'receive a blood unit from a donor',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.bloodDonor.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} donor`, mobile: `0133${Date.now().toString().slice(-6)}${++seq}`, bloodGroup: 'O-' } })).id,
      url: () => '/blood/units',
      payload: (_t, id) => ({ unitNo: `XT-${++seq}`, donorId: id, bloodGroup: 'O-', component: 'plasma', volumeMl: 200, collectedAt: new Date().toISOString() }),
      snapshot: async (id) => ({ donor: await prisma.bloodDonor.findUnique({ where: { id }, select: { donationCount: true } }), units: await prisma.bloodUnit.count({ where: { donorId: id } }) }),
    },
    {
      label: 'screen a blood unit',
      role: 'admin', method: 'POST',
      seed: (t) => unitIn(t, 'quarantine'),
      url: (id) => `/blood/units/${id}/screen`,
      payload: () => ({ hiv: 'negative', hbsag: 'negative', hcv: 'negative', syphilis: 'negative', malaria: 'negative' }),
      snapshot: (id) => prisma.bloodUnit.findUnique({ where: { id }, select: { status: true, screenedAt: true } }),
    },
    {
      label: 'crossmatch a blood unit',
      role: 'admin', method: 'POST',
      seed: (t) => unitIn(t, 'available'),
      url: (id) => `/blood/units/${id}/crossmatch`,
      // Always the caller's own patient; "incompatible" is recordable whatever the groups.
      payload: () => ({ patientId: near.patientId, result: 'incompatible' }),
      snapshot: (id) => prisma.bloodCrossmatch.count({ where: { unitId: id } }),
    },
    {
      label: 'crossmatch a patient against a unit',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        unitForPatient.set(t.patientId, await unitIn(near, 'available'));
        return t.patientId;
      },
      url: (id) => `/blood/units/${unitForPatient.get(id)}/crossmatch`,
      payload: (_t, id) => ({ patientId: id, result: 'incompatible' }),
      snapshot: (id) => prisma.bloodCrossmatch.count({ where: { patientId: id } }),
    },
    {
      label: 'release a blood unit',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const id = await unitIn(t, 'reserved', { reservedForPatientId: t.patientId });
        await prisma.bloodCrossmatch.create({ data: { organizationId: t.orgId, unitId: id, patientId: t.patientId, result: 'compatible', testedById: 'x', testedByName: 'x' } });
        return id;
      },
      url: (id) => `/blood/units/${id}/release`,
      payload: (t) => ({ patientId: t.patientId }),
      snapshot: async (id) => ({ unit: await prisma.bloodUnit.findUnique({ where: { id }, select: { status: true } }), issues: await prisma.bloodIssue.count({ where: { unitId: id } }) }),
    },
    {
      label: 'return a reserved blood unit',
      role: 'admin', method: 'POST',
      seed: (t) => unitIn(t, 'reserved', { reservedForPatientId: t.patientId }),
      url: (id) => `/blood/units/${id}/unreserve`,
      payload: () => ({}),
      snapshot: (id) => prisma.bloodUnit.findUnique({ where: { id }, select: { status: true, reservedForPatientId: true } }),
    },
    {
      label: 'discard a blood unit',
      role: 'admin', method: 'POST',
      seed: (t) => unitIn(t, 'available'),
      url: (id) => `/blood/units/${id}/discard`,
      payload: () => ({ reason: 'Discarded by an outsider' }),
      snapshot: (id) => prisma.bloodUnit.findUnique({ where: { id }, select: { status: true, discardReason: true } }),
    },
    {
      label: 'rename a theatre',
      role: 'admin', method: 'PATCH',
      seed: (t) => theatreIn(t),
      url: (id) => `/theatres/${id}`,
      payload: () => ({ name: `Renamed ${++seq}` }),
      snapshot: (id) => prisma.theatre.findUnique({ where: { id }, select: { name: true, active: true } }),
    },
    {
      label: 'book a theatre',
      role: 'admin', method: 'POST',
      seed: (t) => theatreIn(t),
      url: () => '/theatre/cases',
      payload: (_t, id) => ({ theatreId: id, patientId: near.patientId, procedure: 'Hernia repair', surgeonName: 'Dr S', scheduledStart: hourAhead(++seq * 3), scheduledEnd: hourAhead(seq * 3 + 1) }),
      snapshot: (id) => prisma.surgeryCase.count({ where: { theatreId: id } }),
    },
    {
      label: 'book a patient into a theatre',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        theatreForPatient.set(t.patientId, await theatreIn(near));
        return t.patientId;
      },
      url: () => '/theatre/cases',
      payload: (_t, id) => ({ theatreId: theatreForPatient.get(id), patientId: id, procedure: 'Hernia repair', surgeonName: 'Dr S', scheduledStart: hourAhead(++seq * 3), scheduledEnd: hourAhead(seq * 3 + 1) }),
      snapshot: (id) => prisma.surgeryCase.count({ where: { patientId: id } }),
    },
    {
      label: 'move a surgical booking',
      role: 'admin', method: 'PATCH',
      seed: (t) => caseIn(t),
      url: (id) => `/theatre/cases/${id}`,
      payload: () => ({ scheduledStart: hourAhead(++seq * 3), scheduledEnd: hourAhead(seq * 3 + 1) }),
      snapshot: (id) => prisma.surgeryCase.findUnique({ where: { id }, select: { scheduledStart: true } }),
    },
    {
      label: 'cancel an operation',
      role: 'admin', method: 'POST',
      seed: (t) => caseIn(t),
      url: (id) => `/theatre/cases/${id}/cancel`,
      payload: () => ({ reason: 'Cancelled by an outsider' }),
      snapshot: (id) => prisma.surgeryCase.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: 'sign a patient in for surgery',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const id = await caseIn(t);
        await prisma.preOpAssessment.create({ data: { organizationId: t.orgId, caseId: id, asaGrade: 2, mallampati: 1, fastingSince: new Date(Date.now() - 8 * 3_600_000), allergies: 'None known', anticoagulants: false, consentConfirmed: true, assessedById: 'x', assessedByName: 'x' } });
        return id;
      },
      url: (id) => `/theatre/cases/${id}/checklist/sign-in`,
      payload: () => ({ identityConfirmed: 'yes', siteMarked: 'na', consentSigned: 'yes', anaesthesiaCheckComplete: 'yes', pulseOximeterOn: 'yes', allergiesChecked: 'yes', airwayRiskAssessed: 'yes', bloodLossRiskAssessed: 'yes' }),
      snapshot: (id) => prisma.surgeryCase.findUnique({ where: { id }, select: { signInAt: true, checklist: true } }),
    },
    {
      label: 'start an operation',
      role: 'admin', method: 'POST',
      seed: (t) => caseIn(t, { signInAt: new Date(), timeOutAt: new Date() }),
      url: (id) => `/theatre/cases/${id}/start`,
      payload: () => ({}),
      snapshot: (id) => prisma.surgeryCase.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: 'complete an operation',
      role: 'admin', method: 'POST',
      seed: (t) => caseIn(t, { status: 'in_progress', signInAt: new Date(), timeOutAt: new Date(), startedAt: new Date(), signOutAt: new Date() }),
      url: (id) => `/theatre/cases/${id}/complete`,
      payload: () => ({}),
      snapshot: (id) => prisma.surgeryCase.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: "record a patient's observations",
      role: 'admin', method: 'POST',
      seed: (t) => criticalAdmissionIn(t),
      url: (id) => `/admissions/${id}/observations`,
      payload: () => ({ respiratoryRate: 16, spo2: 98, onOxygen: false, systolicBp: 120, heartRate: 70, consciousness: 'A', temperature: 37 }),
      snapshot: (id) => prisma.observation.count({ where: { admissionId: id } }),
    },
    {
      label: 'rename a supplier',
      role: 'admin', method: 'PATCH',
      seed: (t) => supplierIn(t),
      url: (id) => `/procurement/suppliers/${id}`,
      payload: () => ({ name: `Renamed supplier ${++seq}` }),
      snapshot: (id) => prisma.supplier.findUnique({ where: { id }, select: { name: true } }),
    },
    {
      label: 'requisition a stock item',
      role: 'admin', method: 'POST',
      seed: (t) => stockItemIn(t),
      url: () => '/procurement/requisitions',
      payload: (_t, id) => ({ lines: [{ itemId: id, quantity: 5 }] }),
      snapshot: (id) => prisma.requisitionLine.count({ where: { itemId: id } }),
    },
    ...(['approve', 'reject'] as const).map((step): Case => ({
      label: `${step} a requisition`,
      role: 'admin', method: 'POST',
      seed: async (t) =>
        (await prisma.purchaseRequisition.create({ data: { organizationId: t.orgId, requestedById: 'x', requestedByName: 'x', lines: { create: [{ itemId: await stockItemIn(t), quantity: 1 }] } } })).id,
      url: (id) => `/procurement/requisitions/${id}/${step}`,
      payload: () => ({}),
      snapshot: (id) => prisma.purchaseRequisition.findUnique({ where: { id }, select: { status: true } }),
    })),
    {
      label: 'order from a supplier',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const supplierId = await supplierIn(t);
        nearSupplierFor.set(supplierId, await stockItemIn(near));
        return supplierId;
      },
      url: () => '/procurement/orders',
      payload: (_t, id) => ({ supplierId: id, lines: [{ itemId: nearSupplierFor.get(id), quantity: 1, unitCostBdt: 1 }] }),
      snapshot: (id) => prisma.purchaseOrder.count({ where: { supplierId: id } }),
    },
    {
      label: 'order a stock item',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const itemId = await stockItemIn(t);
        nearSupplierFor.set(itemId, await supplierIn(near));
        return itemId;
      },
      url: () => '/procurement/orders',
      payload: (_t, id) => ({ supplierId: nearSupplierFor.get(id), lines: [{ itemId: id, quantity: 1, unitCostBdt: 1 }] }),
      snapshot: (id) => prisma.purchaseOrderLine.count({ where: { itemId: id } }),
    },
    ...(['issue', 'cancel'] as const).map((step): Case => ({
      label: `${step} a purchase order`,
      role: 'admin', method: 'POST',
      seed: (t) => purchaseOrderIn(t),
      url: (id) => `/procurement/orders/${id}/${step}`,
      payload: () => ({}),
      snapshot: (id) => prisma.purchaseOrder.findUnique({ where: { id }, select: { status: true } }),
    })),
    {
      label: 'receive goods against an order',
      role: 'admin', method: 'POST',
      seed: (t) => purchaseOrderIn(t, { status: 'issued' }),
      url: (id) => `/procurement/orders/${id}/receipts`,
      payload: async (_t, id) => ({ lines: [{ orderLineId: (await prisma.purchaseOrderLine.findFirstOrThrow({ where: { orderId: id } })).id, quantity: 1, batchNo: `XT-${++seq}` }] }),
      snapshot: async (id) => ({ order: await prisma.purchaseOrder.findUnique({ where: { id }, select: { receivedBdt: true } }), receipts: await prisma.goodsReceipt.count({ where: { orderId: id } }) }),
    },
    {
      label: 'pay a supplier',
      role: 'admin', method: 'POST',
      seed: (t) => purchaseOrderIn(t, { status: 'received', receivedBdt: 100 }),
      url: (id) => `/procurement/orders/${id}/payments`,
      payload: () => ({ amountBdt: 10, method: 'cash' }),
      snapshot: async (id) => ({ order: await prisma.purchaseOrder.findUnique({ where: { id }, select: { paidBdt: true } }), payments: await prisma.supplierPayment.count({ where: { orderId: id } }) }),
    },
    {
      label: "set an employee's tax withholding",
      role: 'admin', method: 'POST',
      // Paid enough to owe tax, so a write that crossed clinics would show.
      seed: async (t) => (await prisma.employee.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Taxed ${++seq}`, designation: 'Consultant', joinedAt: new Date('2020-01-01'), basicBdt: 300_000, monthlyTaxBdt: 1 } })).id,
      url: () => '/hr/tax/apply',
      payload: (_t, id) => ({ year: 2026, employeeIds: [id] }),
      snapshot: (id) => prisma.employee.findUnique({ where: { id }, select: { monthlyTaxBdt: true } }),
    },
    {
      label: 'receive a patient in recovery',
      role: 'admin', method: 'POST',
      seed: (t) => recoveryCaseIn(t, 'completed'),
      url: (id) => `/theatre/cases/${id}/recovery`,
      payload: () => ({ handedOverByName: 'Dr Anaes', handoverNote: 'Stable' }),
      snapshot: (id) => prisma.recoveryRecord.count({ where: { caseId: id } }),
    },
    {
      label: 'score a patient in recovery',
      role: 'admin', method: 'POST',
      seed: (t) => recoveryCaseIn(t, 'received'),
      url: (id) => `/theatre/cases/${id}/recovery/scores`,
      payload: () => ({ activity: 2, respiration: 2, circulation: 2, consciousness: 2, saturation: 2 }),
      snapshot: (id) => prisma.recoveryScore.count({ where: { recovery: { caseId: id } } }),
    },
    {
      label: 'discharge a patient from recovery',
      role: 'admin', method: 'POST',
      seed: (t) => recoveryCaseIn(t, 'scored'),
      url: (id) => `/theatre/cases/${id}/recovery/discharge`,
      payload: () => ({ destination: 'ward' }),
      snapshot: (id) => prisma.recoveryRecord.findUnique({ where: { caseId: id }, select: { dischargedAt: true } }),
    },
    {
      label: 'answer an escalation',
      role: 'doctor', method: 'POST',
      seed: (t) => alertIn(t),
      url: (id) => `/observations/escalations/${id}/acknowledge`,
      payload: () => ({ response: 'Reviewed' }),
      snapshot: (id) => prisma.escalationAlert.findUnique({ where: { id }, select: { acknowledgedAt: true } }),
    },
    {
      label: 'put a doctor on call for a ward',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const ward = await wardOf(await criticalAdmissionIn(t));
        nearDoctorFor.set(ward, (await doctorIn(near)).userId);
        return ward;
      },
      url: (id) => `/wards/${id}/on-call`,
      payload: (_t, id) => ({ userId: nearDoctorFor.get(id), ...onCallSpan() }),
      snapshot: (id) => prisma.wardOnCall.count({ where: { wardId: id } }),
    },
    {
      label: "put another clinic's doctor on call",
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const doctor = (await doctorIn(t)).userId;
        nearDoctorFor.set(doctor, await wardOf(await criticalAdmissionIn(near)));
        return doctor;
      },
      url: (id) => `/wards/${nearDoctorFor.get(id)}/on-call`,
      payload: (_t, id) => ({ userId: id, ...onCallSpan() }),
      snapshot: (id) => prisma.wardOnCall.count({ where: { userId: id } }),
    },
    {
      label: 'take a doctor off call',
      role: 'admin', method: 'DELETE',
      seed: async (t) => {
        const ward = await wardOf(await criticalAdmissionIn(t));
        const entry = await prisma.wardOnCall.create({ data: { organizationId: t.orgId, wardId: ward, userId: (await doctorIn(t)).userId, startsAt: new Date(), endsAt: new Date(Date.now() + 3_600_000), createdById: 'x' } });
        nearDoctorFor.set(entry.id, ward);
        return entry.id;
      },
      url: (id) => `/wards/${nearDoctorFor.get(id)}/on-call/${id}`,
      snapshot: (id) => prisma.wardOnCall.count({ where: { id } }),
    },
    {
      label: "put an admission on SpO2 scale 2",
      role: 'doctor', method: 'PUT',
      seed: (t) => criticalAdmissionIn(t),
      url: (id) => `/admissions/${id}/spo2-scale`,
      payload: () => ({ scale: 2 }),
      snapshot: (id) => prisma.admission.findUnique({ where: { id }, select: { spo2Scale: true } }),
    },
    {
      label: 'count a stock item',
      role: 'admin', method: 'POST',
      seed: (t) => stockedItemIn(t),
      url: () => '/inventory/counts',
      payload: (_t, id) => ({ lines: [{ itemId: id, countedQty: 4 }] }),
      snapshot: (id) => prisma.stockCountLine.count({ where: { itemId: id } }),
    },
    ...(['approve', 'reject'] as const).map((step): Case => ({
      label: `${step} a stock count`,
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.stockCount.create({ data: { organizationId: t.orgId, countedById: 'x', countedByName: 'x', lines: { create: [{ itemId: await stockedItemIn(t), systemQty: 5, countedQty: 4 }] } } })).id,
      url: (id) => `/inventory/counts/${id}/${step}`,
      payload: () => ({ note: 'Recount' }),
      snapshot: async (id) => ({ count: await prisma.stockCount.findUnique({ where: { id }, select: { status: true } }), moves: await prisma.stockMovement.count({ where: { refId: id } }) }),
    })),
    {
      label: 'put a requisition out to tender',
      role: 'admin', method: 'POST',
      seed: (t) => approvedRequisitionIn(t),
      url: (id) => `/procurement/requisitions/${id}/tender`,
      payload: () => ({ quotesDueAt: new Date(Date.now() + 3_600_000).toISOString() }),
      snapshot: (id) => prisma.purchaseRequisition.findUnique({ where: { id }, select: { quotesDueAt: true } }),
    },
    {
      label: 'budget an account',
      role: 'admin', method: 'PUT',
      seed: (t) => incomeAccountIn(t),
      url: () => '/ledger/budgets',
      payload: (_t, id) => ({ accountId: id, months: [{ period: '2030-01', amountBdt: 100 }] }),
      snapshot: (id) => prisma.budget.count({ where: { accountId: id } }),
    },
    {
      label: "budget under another clinic's cost centre",
      role: 'admin', method: 'PUT',
      seed: async (t) => {
        const centre = await costCentreIn(t);
        contractSideFor.set(centre, await incomeAccountIn(near));
        return centre;
      },
      url: () => '/ledger/budgets',
      payload: (_t, id) => ({ accountId: contractSideFor.get(id), costCentreId: id, months: [{ period: '2030-02', amountBdt: 100 }] }),
      snapshot: (id) => prisma.budget.count({ where: { costCentreId: id } }),
    },
    {
      label: 'agree a contract with a supplier',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const supplier = await supplierIn(t);
        contractSideFor.set(supplier, await stockItemIn(near));
        return supplier;
      },
      url: () => '/procurement/contracts',
      payload: (_t, id) => ({ supplierId: id, itemId: contractSideFor.get(id), unitCostBdt: 3, validFrom: '2031-01-01', validTo: '2031-06-30' }),
      snapshot: (id) => prisma.supplierContract.count({ where: { supplierId: id } }),
    },
    {
      label: "agree a contract for another clinic's item",
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const item = await stockItemIn(t);
        contractSideFor.set(item, await supplierIn(near));
        return item;
      },
      url: () => '/procurement/contracts',
      payload: (_t, id) => ({ supplierId: contractSideFor.get(id), itemId: id, unitCostBdt: 3, validFrom: '2031-01-01', validTo: '2031-06-30' }),
      snapshot: (id) => prisma.supplierContract.count({ where: { itemId: id } }),
    },
    {
      label: 'end a supplier contract',
      role: 'admin', method: 'POST',
      seed: (t) => contractIn(t),
      url: (id) => `/procurement/contracts/${id}/end`,
      payload: () => ({}),
      snapshot: (id) => prisma.supplierContract.findUnique({ where: { id }, select: { active: true } }),
    },
    {
      label: 'return goods to the supplier',
      role: 'admin', method: 'POST',
      seed: (t) => receivedOrderIn(t),
      url: (id) => `/procurement/orders/${id}/returns`,
      payload: async (_t, id) => ({ reason: 'Damaged', lines: [{ orderLineId: (await prisma.purchaseOrderLine.findFirstOrThrow({ where: { orderId: id } })).id, quantity: 1, batchNo: 'RB' }] }),
      snapshot: async (id) => ({ order: await prisma.purchaseOrder.findUnique({ where: { id }, select: { returnedBdt: true } }), returns: await prisma.purchaseReturn.count({ where: { orderId: id } }) }),
    },
    {
      label: 'record a quotation for a requisition',
      role: 'admin', method: 'POST',
      seed: (t) => approvedRequisitionIn(t),
      url: (id) => `/procurement/requisitions/${id}/quotations`,
      payload: async (_t, id) => ({ supplierId: await supplierIn(near), lines: [{ itemId: await itemOfRequisition(id), quantity: 3, unitCostBdt: 7 }] }),
      snapshot: (id) => prisma.supplierQuotation.count({ where: { requisitionId: id } }),
    },
    {
      label: "record another clinic's supplier's quotation",
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const supplierId = await supplierIn(t);
        requisitionForSupplier.set(supplierId, await approvedRequisitionIn(near));
        return supplierId;
      },
      url: (id) => `/procurement/requisitions/${requisitionForSupplier.get(id)}/quotations`,
      payload: async (_t, id) => ({ supplierId: id, lines: [{ itemId: await itemOfRequisition(requisitionForSupplier.get(id)!), quantity: 3, unitCostBdt: 7 }] }),
      snapshot: (id) => prisma.supplierQuotation.count({ where: { supplierId: id } }),
    },
    {
      label: 'accept a quotation',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const requisitionId = await approvedRequisitionIn(t);
        const q = await prisma.supplierQuotation.create({
          data: { organizationId: t.orgId, requisitionId, supplierId: await supplierIn(t), totalBdt: 21, recordedById: 'x', recordedByName: 'x', lines: { create: [{ itemId: await itemOfRequisition(requisitionId), quantity: 3, unitCostBdt: 7 }] } },
        });
        return q.id;
      },
      url: (id) => `/procurement/quotations/${id}/accept`,
      payload: () => ({}),
      snapshot: (id) => prisma.supplierQuotation.findUnique({ where: { id }, select: { status: true, orderId: true } }),
    },
    {
      label: 'bill an imaging study',
      role: 'admin', method: 'POST',
      seed: async (t) =>
        (await prisma.imagingOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, modality: 'xray', studyName: `${tagOf(t)} X-ray`, orderedById: 'x', orderedByName: 'Dr' } })).id,
      url: (id) => `/invoices/from-imaging-order/${id}`,
      payload: () => ({ unitPriceBdt: 100 }),
      snapshot: (id) => prisma.invoice.count({ where: { imagingOrderId: id } }),
    },
    {
      label: 'record the anaesthetic of an operation',
      role: 'admin', method: 'PUT',
      seed: (t) => caseIn(t, { signInAt: new Date() }),
      url: (id) => `/theatre/cases/${id}/anaesthesia`,
      payload: () => ({ technique: 'general', asaGrade: 2, agents: 'Recorded by an outsider' }),
      snapshot: (id) => prisma.anaesthesiaRecord.count({ where: { caseId: id } }),
    },
    {
      label: 'take anaesthetic readings',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const id = await caseIn(t, { status: 'in_progress', signInAt: new Date(), timeOutAt: new Date(), startedAt: new Date() });
        await prisma.anaesthesiaRecord.create({ data: { organizationId: t.orgId, caseId: id, technique: 'spinal', asaGrade: 1, recordedByName: 'x' } });
        return id;
      },
      url: (id) => `/theatre/cases/${id}/anaesthesia/readings`,
      payload: () => ({ heartRate: 80, systolicBp: 120, diastolicBp: 80, spo2: 98 }),
      snapshot: (id) => prisma.anaesthesiaReading.count({ where: { record: { caseId: id } } }),
    },
    {
      label: 'use stock in an operation',
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const id = await caseIn(t, { status: 'in_progress', signInAt: new Date(), timeOutAt: new Date(), startedAt: new Date() });
        runningCaseFor.set(id, await stockedItemIn(near));
        return id;
      },
      url: (id) => `/theatre/cases/${id}/consumables`,
      payload: (_t, id) => ({ itemId: runningCaseFor.get(id), quantity: 1 }),
      snapshot: (id) => prisma.surgeryConsumable.count({ where: { caseId: id } }),
    },
    {
      label: "use another clinic's stock item in an operation",
      role: 'admin', method: 'POST',
      seed: async (t) => {
        const itemId = await stockedItemIn(t);
        runningCaseFor.set(itemId, await caseIn(near, { status: 'in_progress', signInAt: new Date(), timeOutAt: new Date(), startedAt: new Date() }));
        return itemId;
      },
      url: (id) => `/theatre/cases/${runningCaseFor.get(id)}/consumables`,
      payload: (_t, id) => ({ itemId: id, quantity: 1 }),
      snapshot: (id) => prisma.inventoryItem.findUnique({ where: { id }, select: { quantity: true } }),
    },
    {
      label: "chart a patient's fluids",
      role: 'admin', method: 'POST',
      seed: (t) => criticalAdmissionIn(t),
      url: (id) => `/admissions/${id}/fluids`,
      payload: () => ({ direction: 'in', route: 'iv', volumeMl: 100 }),
      snapshot: (id) => prisma.fluidEntry.count({ where: { admissionId: id } }),
    },
    {
      label: "chart a patient's ventilator settings",
      role: 'admin', method: 'POST',
      seed: (t) => criticalAdmissionIn(t),
      url: (id) => `/admissions/${id}/ventilation`,
      payload: () => ({ mode: 'CPAP', fio2: 30 }),
      snapshot: (id) => prisma.ventilatorSetting.count({ where: { admissionId: id } }),
    },
    {
      label: 'record an implant in an operation',
      role: 'admin', method: 'POST',
      seed: (t) => caseIn(t, { status: 'in_progress', signInAt: new Date(), timeOutAt: new Date(), startedAt: new Date() }),
      url: (id) => `/theatre/cases/${id}/implants`,
      payload: () => ({ name: 'Hip stem', manufacturer: 'OrthoCo', lotNumber: `LOT-${++seq}` }),
      snapshot: (id) => prisma.surgeryImplant.count({ where: { caseId: id } }),
    },
    {
      label: 'start an infusion',
      role: 'admin', method: 'POST',
      seed: (t) => criticalAdmissionIn(t),
      url: (id) => `/admissions/${id}/infusions`,
      payload: () => ({ drug: 'Noradrenaline', concentration: '4 mg in 50 ml', rateMlPerHour: 5 }),
      snapshot: (id) => prisma.infusion.count({ where: { admissionId: id } }),
    },
    {
      label: "change an infusion's rate",
      role: 'admin', method: 'POST',
      seed: (t) => infusionIn(t),
      url: (id) => `/admissions/${admissionOfInfusion.get(id)}/infusions/${id}/rate`,
      payload: () => ({ rateMlPerHour: 9 }),
      snapshot: (id) => prisma.infusionRate.count({ where: { infusionId: id } }),
    },
    {
      label: 'stop an infusion',
      role: 'admin', method: 'POST',
      seed: (t) => infusionIn(t),
      url: (id) => `/admissions/${admissionOfInfusion.get(id)}/infusions/${id}/stop`,
      snapshot: (id) => prisma.infusion.findUnique({ where: { id }, select: { stoppedAt: true } }),
    },
    {
      label: 'record a transfusion',
      role: 'admin', method: 'POST',
      seed: async (t) => (await issuedUnitIn(t)).id,
      url: (id) => `/blood/units/${id}/transfusion`,
      payload: () => ({ secondCheckerName: 'Second Checker', startedAt: new Date().toISOString() }),
      snapshot: (id) => prisma.bloodTransfusion.count({ where: { issue: { unitId: id } } }),
    },
    {
      label: 'amend a transfusion',
      role: 'admin', method: 'PATCH',
      seed: async (t) => {
        const { id, issueId } = await issuedUnitIn(t);
        await prisma.bloodTransfusion.create({ data: { organizationId: t.orgId, issueId, checkedByName: 'a', secondCheckerName: 'b', startedAt: new Date(Date.now() - 3_600_000), recordedByName: 'a' } });
        return id;
      },
      url: (id) => `/blood/units/${id}/transfusion`,
      payload: () => ({ completedAt: new Date().toISOString(), reaction: 'other', reactionNotes: 'Amended by an outsider' }),
      snapshot: (id) => prisma.bloodTransfusion.findFirst({ where: { issue: { unitId: id } }, select: { completedAt: true, reaction: true } }),
    },
    {
      label: 'bill a patient at the desk',
      role: 'assistant', method: 'POST',
      seed: patientIn,
      url: () => '/desk/billing',
      payload: (_t, id) => ({ patientId: id, amountBdt: 300 }),
      snapshot: (id) => prisma.appointment.count({ where: { patientId: id } }),
    },
    {
      label: 'write a clinical note',
      role: 'admin', method: 'POST',
      seed: patientIn,
      url: (id) => `/patients/${id}/notes`,
      payload: () => ({ kind: 'progress', body: 'Written by an outsider' }),
      snapshot: (id) => prisma.clinicalNote.count({ where: { patientId: id } }),
    },
    {
      label: 'edit a draft note',
      role: 'admin', method: 'PATCH',
      seed: (t) => noteIn(t),
      url: (id) => `/notes/${id}`,
      payload: () => ({ body: 'Rewritten by an outsider' }),
      snapshot: (id) => prisma.clinicalNote.findUnique({ where: { id }, select: { body: true } }),
    },
    {
      label: 'sign a note',
      role: 'admin', method: 'POST',
      seed: (t) => noteIn(t),
      url: (id) => `/notes/${id}/sign`,
      snapshot: (id) => prisma.clinicalNote.findUnique({ where: { id }, select: { status: true } }),
    },
    {
      label: 'discard a draft note',
      role: 'admin', method: 'DELETE',
      seed: (t) => noteIn(t),
      url: (id) => `/notes/${id}`,
      snapshot: (id) => prisma.clinicalNote.count({ where: { id } }),
    },
    {
      label: 'amend a signed note',
      role: 'admin', method: 'POST',
      seed: (t) => noteIn(t, 'signed'),
      url: (id) => `/notes/${id}/amend`,
      payload: () => ({ body: 'Amended by an outsider', reason: 'outsider' }),
      snapshot: (id) => prisma.clinicalNote.findUnique({ where: { id }, select: { status: true, amendedBy: { select: { id: true } } } }),
    },
    {
      label: 'retire a report template',
      role: 'admin', method: 'PATCH',
      seed: async (t) => (await prisma.reportTemplate.create({ data: { organizationId: t.orgId, modality: 'xray', name: `${tagOf(t)} tmpl ${++seq}`, findings: 'f', impression: 'i', createdByName: 'x' } })).id,
      url: (id) => `/imaging/templates/${id}`,
      payload: () => ({ active: false, findings: 'Rewritten by an outsider' }),
      snapshot: (id) => prisma.reportTemplate.findUnique({ where: { id }, select: { active: true, findings: true } }),
    },
    {
      label: 'close a cashier shift',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.cashierShift.create({ data: { organizationId: t.orgId, cashierId: await adminOf(t), cashierName: 'x', openingFloatBdt: 100 } })).id,
      url: (id) => `/cashier/shifts/${id}/close`,
      payload: () => ({ countedCashBdt: 0 }),
      snapshot: (id) => prisma.cashierShift.findUnique({ where: { id }, select: { closedAt: true } }),
    },
    {
      label: 'merge a duplicate patient',
      role: 'admin', method: 'POST',
      seed: patientIn,
      url: (id) => `/patients/${id}/merge`,
      payload: async (t) => ({ intoId: await patientIn(t), reason: 'duplicate' }),
      snapshot: (id) => prisma.patient.count({ where: { id } }),
    },
    {
      label: 'credit an invoice',
      role: 'admin', method: 'POST',
      seed: async (t) => (await prisma.invoice.create({ data: { organizationId: t.orgId, patientId: t.patientId, number: `INV-CN-${tagOf(t)}-${Date.now()}-${++seq}`, status: 'issued', subtotalBdt: 500, totalBdt: 500, issuedAt: new Date() } })).id,
      url: (id) => `/invoices/${id}/credit-notes`,
      payload: () => ({ amountBdt: 100, reason: 'credited by an outsider' }),
      snapshot: (id) => prisma.invoice.findUnique({ where: { id }, select: { totalBdt: true, creditedBdt: true } }),
    },
    {
      label: 'mark a controlled drug',
      role: 'admin', method: 'PUT',
      seed: async (t) => (await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Morphine ${++seq}` } })).id,
      url: (id) => `/inventory/${id}/controlled`,
      payload: () => ({ controlled: true }),
      snapshot: (id) => prisma.inventoryItem.findUnique({ where: { id }, select: { controlled: true } }),
    },
    {
      label: 'record a pre-operative assessment',
      role: 'admin', method: 'PUT',
      seed: (t) => caseIn(t),
      url: (id) => `/theatre/cases/${id}/pre-op`,
      payload: () => ({ asaGrade: 2, mallampati: 1, fastingSince: new Date(Date.now() - 8 * 3_600_000).toISOString(), allergies: 'None', anticoagulants: false, consentConfirmed: true }),
      snapshot: (id) => prisma.preOpAssessment.count({ where: { caseId: id } }),
    },
  ];

  let receptionistPreset = '';
  beforeAll(async () => {
    receptionistPreset = (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'receptionist' } })).id;
    // Servicing equipment is an engineer's permission; both clinics' admins get
    // it, so the near control can succeed and the far refusal is tenancy.
    // Likewise performing, reporting and signing imaging, keeping the ledger, HR, releasing blood, the surgical checklist, purchasing, and reporting and reviewing incidents.
    const grants = await prisma.accessRole.findMany({ where: { preset: true, slug: { in: ['laboratory_director', 'phlebotomist', 'biomedical_engineer', 'radiology_technician', 'radiologist', 'accountant', 'hr_manager', 'hr_officer', 'transfusion_officer', 'ot_nurse', 'procurement_manager', 'purchase_officer', 'inventory_manager', 'consultant', 'medical_records_officer', 'cashier', 'billing_officer', 'infection_control_officer'] } } });
    for (const t of [near, far]) {
      const admin = await prisma.user.findFirstOrThrow({ where: { organizationId: t.orgId, role: 'admin' as never } });
      for (const g of grants) await prisma.userAccessRole.create({ data: { userId: admin.id, roleId: g.id } });
    }
    // Desk billing bills against the assistant's working doctor and chamber.
    const desk = await prisma.assistantProfile.findUniqueOrThrow({ where: { userId: near.assistantUserId } });
    await prisma.assistantContext.upsert({
      where: { assistantId: desk.id },
      create: { assistantId: desk.id, doctorId: near.doctorId, chamberId: near.chamberId },
      update: {},
    });
  });

  for (const c of cases) {
    it(`${c.method} ${c.label}: refused for the other clinic, works for its own`, async () => {
      const farId = await c.seed(far);
      const before = await c.snapshot(farId, far);
      const res = await call(c.method, c.url(farId, far), c.role, await c.payload?.(far, farId));
      expect(res.body, 'the far record leaked into the response').not.toContain(MARKER);
      expect([400, 403, 404, 409, 422], `far: ${res.statusCode} ${res.body.slice(0, 160)}`).toContain(res.statusCode);
      expect(await c.snapshot(farId, far), 'the far record changed').toEqual(before);

      const nearId = await c.seed(near);
      const own = await call(c.method, c.url(nearId, near), c.role, await c.payload?.(near, nearId));
      expect(own.statusCode, `near control: ${own.body.slice(0, 200)}`).toBeLessThan(300);
    });
  }
});

describe('list endpoints', () => {
  const lists: Array<[string, 'admin' | 'doctor']> = [
    ['/patients', 'admin'],
    ['/patients/search?q=Patient', 'admin'],
    ['/invoices', 'admin'],
    ['/billing/dues', 'admin'],
    ['/inventory', 'admin'],
    ['/lab-orders', 'admin'],
    ['/lab/worklist', 'admin'],
    ['/lab/tests', 'admin'],
    ['/messages/inbox', 'admin'],
  ];

  for (const [url, role] of lists) {
    it(`GET ${url} returns only the caller's organisation`, async () => {
      const res = await call('GET', url, role);
      expect([200, 402, 403]).toContain(res.statusCode);
      expect(res.body, `${url} included the far tenant's rows`).not.toContain(MARKER);
    });
  }
});

describe('by-id reads, each proved against its own clinic as well', () => {
  // As with the by-id writes: the far read must not leak, and the same read of
  // the near clinic's record must return it, so the refusal is tenancy and not
  // a permission, a missing route or an empty table.
  // `refuse`: the route answers 404 for a record outside the clinic, so a 200
  // is the leak even when the body carries no marker -- availability is times.
  type ReadCase = { label: string; role: 'admin' | 'doctor'; refuse?: true; seed: (t: Tenant) => Promise<{ url: string; text: string }> };
  const cases: ReadCase[] = [
    { label: "a patient's clinical notes", role: 'admin', seed: async (t) => {
      const id = await noteIn(t, 'signed');
      return { url: `/patients/${t.patientId}/notes`, text: (await prisma.clinicalNote.findUniqueOrThrow({ where: { id } })).body };
    } },
    { label: "a merged patient's old id", role: 'admin', refuse: true, seed: async (t) => {
      const oldId = `P-ALIAS-${Date.now()}-${++seq}`;
      await prisma.patientAlias.create({ data: { oldId, organizationId: t.orgId, patientId: t.patientId, mergedById: 'x', mergedByName: 'x' } });
      return { url: `/patients/resolve/${oldId}`, text: t.patientId };
    } },
    { label: "a patient's referrals", role: 'doctor', seed: async (t) => ({ url: `/patients/${t.patientId}/referrals`, text: `${tagOf(t)} Cardiology` }) },
    { label: "a patient's certificates", role: 'doctor', seed: async (t) => ({ url: `/patients/${t.patientId}/certificates`, text: `${tagOf(t)} Doctor` }) },
    { label: "a patient's consents", role: 'doctor', seed: async (t) => {
      const consentType = `${tagOf(t)} consent ${++seq}`;
      await prisma.consentLog.create({ data: { organizationId: t.orgId, patientId: t.patientId, consentType, version: 'v1', agreed: true, recordedById: t.assistantUserId, recordedByName: 'R' } });
      return { url: `/patients/${t.patientId}/consents`, text: consentType };
    } },
    { label: "a chamber's check-in code", role: 'admin', seed: async (t) => {
      const token = `${tagOf(t)}code${Date.now()}${++seq}`;
      const room = await prisma.chamber.create({ data: { organizationId: t.orgId, name: 'Kiosk', city: 'Dhaka', address: 'Road', schedule: 'Sat', checkInEnabled: true, checkInToken: token } });
      return { url: `/chambers/${room.id}/checkin-code`, text: token };
    } },
    { label: 'a subscription payment receipt', role: 'admin', seed: async (t) => {
      const payment = await prisma.payment.create({ data: { organizationId: t.orgId, tranId: `CC-XT-${Date.now()}-${++seq}`, amountBdt: 100, status: 'success', paidAt: new Date() } });
      return { url: `/billing/payments/${payment.id}/receipt`, text: `${tagOf(t)} Clinic` };
    } },
    { label: "a clinic drug's alternatives", role: 'doctor', seed: async (t) => {
      const generic = `generic${Date.now()}${++seq}`;
      const make = (name: string) => prisma.drug.create({ data: { organizationId: t.orgId, name, generic, strength: '1mg', form: 'tablet', manufacturer: 'M' } });
      const first = await make(`${tagOf(t)} First`);
      await make(`${tagOf(t)} Second`);
      return { url: `/drugs/${first.id}/alternatives`, text: `${tagOf(t)} Second` };
    } },
    { label: "a doctor's published reviews", role: 'admin', seed: async (t) => {
      const comment = `${tagOf(t)} published review ${++seq}`;
      await prisma.doctorReview.create({ data: { organizationId: t.orgId, doctorId: t.doctorId, patientId: await patientIn(t), rating: 5, comment } });
      return { url: `/doctors/${t.doctorId}/reviews`, text: comment };
    } },
    { label: 'a desk invoice receipt', role: 'admin', seed: async (t) => {
      const appt = await prisma.appointment.create({
        data: { patientId: t.patientId, doctorId: t.doctorId, chamberId: t.chamberId, slotAt: soon(), status: 'confirmed' as never, meta: JSON.stringify({ invoiceId: `INV-R${++seq}`, amountBdt: 400, paid: false }) },
      });
      return { url: `/desk/billing/${appt.id}/receipt`, text: `${tagOf(t)} Patient` };
    } },
    { label: "a patient's prescription draft", role: 'doctor', refuse: true, seed: async (t) => {
      const advice = `${tagOf(t)} draft advice ${++seq}`;
      await prisma.prescription.create({ data: { patientId: t.patientId, doctorId: t.doctorId, status: 'draft' as never, advice: [advice] } });
      return { url: `/patients/${t.patientId}/prescriptions/draft`, text: advice };
    } },
    { label: "a patient's extracted report values", role: 'doctor', refuse: true, seed: async (t) => ({ url: `/patients/${t.patientId}/report-values`, text: '' }) },
    { label: "a doctor's availability", role: 'admin', refuse: true, seed: async (t) => ({ url: `/doctors/${t.doctorId}/availability`, text: '' }) },
    { label: "a stock item's batches", role: 'admin', seed: async (t) => {
      const item = await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name: 'Batched', quantity: 3 } });
      const batchNo = `${tagOf(t)}-LOT-${++seq}`;
      await prisma.stockBatch.create({ data: { organizationId: t.orgId, itemId: item.id, batchNo, quantity: 3, receivedQty: 3 } });
      return { url: `/inventory/${item.id}/batches`, text: batchNo };
    } },
    { label: "a stock item's ledger", role: 'admin', seed: async (t) => {
      const item = await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name: 'Ledgered', quantity: 2 } });
      const note = `${tagOf(t)} ledger note ${++seq}`;
      await prisma.stockMovement.create({ data: { organizationId: t.orgId, itemId: item.id, delta: 2, balanceAfter: 2, reason: 'opening', note } });
      return { url: `/inventory/${item.id}/movements`, text: note };
    } },
    { label: 'a piece of equipment and its history', role: 'admin', seed: async (t) => {
      const name = `${tagOf(t)} ECG ${++seq}`;
      const e = await prisma.equipment.create({ data: { organizationId: t.orgId, name } });
      await prisma.equipmentServiceRecord.create({ data: { organizationId: t.orgId, equipmentId: e.id, kind: 'inspection', notes: `${tagOf(t)} inspected` } });
      return { url: `/equipment/${e.id}`, text: name };
    } },
    { label: 'an imaging study', role: 'admin', seed: async (t) => {
      const studyName = `${tagOf(t)} MRI spine ${++seq}`;
      const o = await prisma.imagingOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, modality: 'mri', studyName, orderedById: 'x', orderedByName: 'Dr' } });
      return { url: `/imaging/orders/${o.id}`, text: studyName };
    } },
    { label: 'a journal entry', role: 'admin', seed: async (t) => {
      const memo = `${tagOf(t)} journal ${++seq}`;
      const a = await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name: 'Clearing', type: 'asset' } });
      const e = await prisma.journalEntry.create({
        data: { organizationId: t.orgId, entryDate: new Date(), memo, postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: a.id, debitBdt: 5 }, { accountId: a.id, creditBdt: 5 }] } },
      });
      return { url: `/ledger/entries/${e.id}`, text: memo };
    } },
    { label: "an account's ledger", role: 'admin', seed: async (t) => {
      const name = `${tagOf(t)} ledger account ${++seq}`;
      const a = await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name, type: 'asset' } });
      return { url: `/ledger/accounts/${a.id}/ledger`, text: name };
    } },
    { label: "an employee's attendance", role: 'admin', seed: async (t) => {
      const id = await employeeIn(t, 'Attendance employee');
      const e = await prisma.employee.findUniqueOrThrow({ where: { id } });
      return { url: `/hr/employees/${id}/attendance?month=2021-03`, text: e.name };
    } },
    { label: 'a payroll run', role: 'admin', seed: async (t) => {
      const preparedByName = `${tagOf(t)} preparer ${++seq}`;
      const run = await prisma.payrollRun.create({ data: { organizationId: t.orgId, period: `${1900 + seq}-03`, preparedById: 'x', preparedByName } });
      return { url: `/hr/payroll/runs/${run.id}`, text: preparedByName };
    } },
    { label: 'a blood unit', role: 'admin', seed: async (t) => {
      const id = await unitIn(t, 'available');
      const u = await prisma.bloodUnit.findUniqueOrThrow({ where: { id } });
      return { url: `/blood/units/${id}`, text: u.unitNo };
    } },
    { label: 'a surgical case', role: 'admin', seed: async (t) => {
      const id = await caseIn(t);
      return { url: `/theatre/cases/${id}`, text: (await prisma.surgeryCase.findUniqueOrThrow({ where: { id } })).procedure };
    } },
    { label: "an admission's observation chart", role: 'admin', seed: async (t) => {
      const id = await criticalAdmissionIn(t);
      const a = await prisma.admission.findUniqueOrThrow({ where: { id }, include: { ward: true } });
      return { url: `/admissions/${id}/observations`, text: a.ward.name };
    } },
    { label: 'a purchase order', role: 'admin', seed: async (t) => {
      const id = await purchaseOrderIn(t);
      return { url: `/procurement/orders/${id}`, text: (await prisma.purchaseOrder.findUniqueOrThrow({ where: { id } })).note! };
    } },
    { label: "a ward's on-call rota", role: 'admin', seed: async (t) => {
      const ward = await wardOf(await criticalAdmissionIn(t));
      const doctor = await doctorIn(t);
      await prisma.wardOnCall.create({ data: { organizationId: t.orgId, wardId: ward, userId: doctor.userId, startsAt: new Date(), endsAt: new Date(Date.now() + 3_600_000), createdById: 'x' } });
      return { url: `/wards/${ward}/on-call`, text: (await prisma.user.findUniqueOrThrow({ where: { id: doctor.userId } })).name };
    } },
    { label: "an employee's tax certificate", role: 'admin', seed: async (t) => {
      const id = await employeeIn(t, 'Certified');
      return { url: `/hr/employees/${id}/tax-certificate?year=2026`, text: (await prisma.employee.findUniqueOrThrow({ where: { id } })).name };
    } },
    { label: 'a bank reconciliation', role: 'admin', seed: async (t) => {
      const b = await bankIn(t);
      return { url: `/ledger/bank/reconciliation?accountId=${b.accountId}&through=2099-01-01`, text: b.description };
    } },
    { label: "a payroll's bank transfer file", role: 'admin', seed: async (t) => {
      const accountName = `${tagOf(t)} SALARY ACCOUNT ${++seq}`;
      const e = await prisma.employee.create({
        data: { organizationId: t.orgId, name: `${tagOf(t)} Banked ${seq}`, designation: 'Nurse', joinedAt: new Date('2020-01-01'), basicBdt: 20_000, payMethod: 'bank', bankName: 'Sonali Bank', bankAccountName: accountName, bankAccountNumber: '1234567890', bankRoutingNumber: '200274950' },
      });
      const run = await prisma.payrollRun.create({ data: { organizationId: t.orgId, period: `${1900 + ++seq}-05`, status: 'approved', preparedById: 'x', preparedByName: 'x' } });
      await prisma.payslip.create({ data: { runId: run.id, employeeId: e.id, basicBdt: 20_000, allowancesBdt: 0, grossBdt: 20_000, daysInMonth: 30, unpaidDays: 0, deductionBdt: 0, netBdt: 20_000 } });
      return { url: `/hr/payroll/runs/${run.id}/bank-transfer`, text: accountName };
    } },
    { label: "a requisition's quotations", role: 'admin', seed: async (t) => {
      const requisitionId = await approvedRequisitionIn(t);
      const supplierId = await supplierIn(t);
      await prisma.supplierQuotation.create({ data: { organizationId: t.orgId, requisitionId, supplierId, totalBdt: 7, recordedById: 'x', recordedByName: 'x' } });
      return { url: `/procurement/requisitions/${requisitionId}/quotations`, text: (await prisma.supplier.findUniqueOrThrow({ where: { id: supplierId } })).name };
    } },
    { label: 'an image of a study', role: 'admin', seed: async (t) => {
      // The file's own bytes carry the marker, so serving another clinic's film shows in the body.
      const text = `${tagOf(t)} film ${++seq}`;
      const o = await prisma.imagingOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, modality: 'xray', studyName: 'Film', status: 'performed', orderedById: 'x', orderedByName: 'Dr' } });
      const storageKey = await saveUpload(Buffer.from(text), 'film.png');
      const img = await prisma.imagingImage.create({ data: { organizationId: t.orgId, imagingOrderId: o.id, storageKey, filename: 'film.png', mime: 'image/png', sizeBytes: text.length, uploadedById: 'x', uploadedByName: 'x' } });
      return { url: `/imaging/orders/${o.id}/images/${img.id}`, text };
    } },
    { label: "an employee's leave balance", role: 'admin', seed: async (t) => {
      const id = await employeeIn(t, 'Balance employee');
      return { url: `/hr/employees/${id}/leave-balance?year=2030`, text: (await prisma.employee.findUniqueOrThrow({ where: { id } })).name };
    } },
    { label: "an admission's fluid chart", role: 'admin', seed: async (t) => {
      const id = await criticalAdmissionIn(t);
      const by = `${tagOf(t)} fluid nurse ${++seq}`;
      await prisma.fluidEntry.create({ data: { organizationId: t.orgId, admissionId: id, direction: 'in', route: 'oral', volumeMl: 50, recordedByName: by } });
      return { url: `/admissions/${id}/fluids`, text: by };
    } },
    { label: "an admission's infusion chart", role: 'admin', seed: async (t) => {
      const id = await infusionIn(t);
      const i = await prisma.infusion.findUniqueOrThrow({ where: { id } });
      return { url: `/admissions/${admissionOfInfusion.get(id)}/infusions`, text: i.drug };
    } },
    { label: 'an implant recall by lot', role: 'admin', seed: async (t) => {
      const caseId = await caseIn(t, { status: 'in_progress', signInAt: new Date(), timeOutAt: new Date(), startedAt: new Date() });
      // The same lot in both clinics: each recall must name only its own patient.
      await prisma.surgeryImplant.create({ data: { organizationId: t.orgId, caseId, name: `${tagOf(t)} stem`, manufacturer: 'OrthoCo', lotNumber: 'SHARED-LOT', recordedByName: 'x' } });
      return { url: '/theatre/implants?lot=SHARED-LOT', text: `${tagOf(t)} stem` };
    } },
    { label: "an admission's ventilator chart", role: 'admin', seed: async (t) => {
      const id = await criticalAdmissionIn(t);
      const note = `${tagOf(t)} vent note ${++seq}`;
      await prisma.ventilatorSetting.create({ data: { organizationId: t.orgId, admissionId: id, mode: 'CPAP', fio2: 30, note, recordedByName: 'x' } });
      return { url: `/admissions/${id}/ventilation`, text: note };
    } },
    { label: 'the staff loans', role: 'admin', seed: async (t) => {
      const reason = `${tagOf(t)} loan ${++seq}`;
      await prisma.employeeLoan.create({ data: { organizationId: t.orgId, employeeId: await employeeIn(t, 'Borrower'), principalBdt: 1000, instalmentBdt: 500, reason, requestedById: 'x', requestedByName: 'x' } });
      return { url: '/hr/loans', text: reason };
    } },
    { label: 'the gratuity provisions', role: 'admin', seed: async (t) => {
      const id = await employeeIn(t, 'Gratuity');
      return { url: '/hr/gratuity', text: (await prisma.employee.findUniqueOrThrow({ where: { id } })).name };
    } },
    { label: 'the shift roster', role: 'admin', seed: async (t) => {
      const note = `${tagOf(t)} cover ${++seq}`;
      await prisma.shiftRoster.create({ data: { organizationId: t.orgId, employeeId: await employeeIn(t, 'Rostered'), date: new Date(Date.UTC(2031, 2, 15)), shift: 'evening', note, createdById: 'x' } });
      return { url: '/hr/roster?from=2031-03-01&to=2031-03-31', text: note };
    } },
    { label: 'the spare parts an engineer can fit', role: 'admin', seed: async (t) => {
      const id = await shelvedItemIn(t);
      return { url: '/equipment/parts', text: (await prisma.inventoryItem.findUniqueOrThrow({ where: { id } })).name };
    } },
    { label: 'the patients a registration resembles', role: 'admin', seed: async (t) => {
      // Asked for by the exact name and phone of the tenant's own patient: the
      // far clinic's is never offered to this one, its own is.
      const name = `${tagOf(t)} Resembled`;
      await prisma.patient.create({ data: { id: `P-SIM-${Date.now()}-${++seq}`, organizationId: t.orgId, name, init: 'RS', age: 40, sex: 'M', blood: 'O+', phone: '01712345678' } });
      return { url: `/patients/similar?name=${encodeURIComponent(name)}&phone=01712345678`, text: name };
    } },
    { label: 'the notification outbox', role: 'admin', seed: async (t) => {
      const id = await parkedMessageIn(t);
      return { url: '/notifications/outbox', text: (await prisma.notificationOutbox.findUniqueOrThrow({ where: { id } })).subject! };
    } },
    { label: 'the blood fridges', role: 'admin', seed: async (t) => {
      const id = await fridgeIn(t);
      return { url: '/blood/fridges', text: (await prisma.bloodFridge.findUniqueOrThrow({ where: { id } })).name };
    } },
    { label: "a blood fridge's readings", role: 'admin', seed: async (t) => {
      const id = await fridgeIn(t);
      const note = `${tagOf(t)} reading ${++seq}`;
      await prisma.bloodFridgeReading.create({ data: { organizationId: t.orgId, fridgeId: id, celsius: 4, inRange: true, readAt: new Date(), note, recordedById: 'x', recordedByName: 'x' } });
      return { url: `/blood/fridges/${id}/readings`, text: note };
    } },
    { label: 'the cold-chain holds', role: 'admin', seed: async (t) => {
      const id = await holdIn(t);
      return { url: '/blood/holds', text: (await prisma.bloodColdChainHold.findUniqueOrThrow({ where: { id }, include: { unit: true } })).unit.unitNo };
    } },
    { label: 'the haemovigilance report', role: 'admin', seed: async (t) => {
      const unitId = await unitIn(t, 'issued');
      const issue = await prisma.bloodIssue.create({ data: { organizationId: t.orgId, unitId, patientId: t.patientId, crossmatchId: 'x', issuedById: 'x', issuedByName: 'x' } });
      await prisma.bloodTransfusion.create({ data: { organizationId: t.orgId, issueId: issue.id, checkedByName: 'a', secondCheckerName: 'b', startedAt: new Date(), recordedByName: 'a', reaction: 'allergic', reactionNotes: 'Rash' } });
      return { url: '/blood/haemovigilance', text: (await prisma.bloodUnit.findUniqueOrThrow({ where: { id: unitId } })).unitNo };
    } },
    { label: 'the maintenance contracts', role: 'admin', seed: async (t) => {
      const id = await maintenanceContractIn(t);
      return { url: '/equipment/contracts', text: (await prisma.equipmentContract.findUniqueOrThrow({ where: { id } })).vendor };
    } },
    { label: 'the equipment downtime report', role: 'admin', seed: async (t) => {
      const id = await equipmentIn(t);
      return { url: '/equipment/downtime?days=30', text: (await prisma.equipment.findUniqueOrThrow({ where: { id } })).name };
    } },
    { label: 'the open work orders', role: 'admin', seed: async (t) => {
      const id = await workOrderIn(t);
      return { url: '/work-orders?status=open', text: (await prisma.workOrder.findUniqueOrThrow({ where: { id } })).title };
    } },
    { label: 'the incidents', role: 'admin', seed: async (t) => {
      const id = await incidentIn(t);
      return { url: '/incidents', text: (await prisma.incident.findUniqueOrThrow({ where: { id } })).narrative };
    } },
    { label: 'the stock transfers', role: 'admin', seed: async (t) => {
      const [from, to] = [await stockItemIn(t), await stockItemIn(t)];
      const note = `${tagOf(t)} transfer ${++seq}`;
      await prisma.stockTransfer.create({ data: { organizationId: t.orgId, fromItemId: from, toItemId: to, quantity: 1, note, movedById: 'x', movedByName: 'x' } });
      return { url: '/inventory/transfers', text: note };
    } },
    { label: "a control lot's runs", role: 'admin', refuse: true, seed: async (t) => {
      const id = await qcLotIn(t);
      await prisma.labQcRun.create({ data: { organizationId: t.orgId, lotId: id, value: 5, z: 0, verdict: 'accept', recordedById: 'x', recordedByName: `${tagOf(t)} bench` } });
      return { url: `/lab/qc/runs?lotId=${id}`, text: `${tagOf(t)} bench` };
    } },
    { label: 'the control lots', role: 'admin', seed: async (t) => {
      const id = await qcLotIn(t);
      return { url: '/lab/qc/lots', text: (await prisma.labQcLot.findUniqueOrThrow({ where: { id } })).lotNo };
    } },
    { label: 'a custom role', role: 'admin', seed: async (t) => {
      const name = `${tagOf(t)} Readable Role ${++seq}`;
      const role = await prisma.accessRole.create({ data: { organizationId: t.orgId, name, preset: false } });
      return { url: `/admin/roles/${role.id}`, text: name };
    } },
  ];

  for (const c of cases) {
    it(`${c.label}: nothing for the other clinic, its own for this one`, async () => {
      const farRead = await c.seed(far);
      const res = await call('GET', farRead.url, c.role);
      expect(res.body, `${farRead.url} returned the far clinic's data`).not.toContain(MARKER);
      expect(c.refuse ? [403, 404] : [200, 403, 404], res.body.slice(0, 160)).toContain(res.statusCode);

      const nearRead = await c.seed(near);
      const own = await call('GET', nearRead.url, c.role);
      expect(own.statusCode, `near control: ${own.body.slice(0, 200)}`).toBe(200);
      expect(own.body, 'near control did not return its own record').toContain(nearRead.text);
    });
  }
});

describe('lists, each shown to contain its own clinic\'s row', () => {
  // The list cases above accept a 403 and an empty body, and both pass whether
  // or not the query is scoped. Each case here seeds a row in both clinics with
  // a name only that row carries, and requires the near one to be listed and
  // nothing of the far one's.
  const named = (t: Tenant, what: string) => `${tagOf(t)} ${what} ${Date.now()}${++seq}`;
  const namedPatient = async (t: Tenant, what: string) => {
    const name = named(t, what);
    const id = (await prisma.patient.create({
      data: { id: `P-LIST-${Date.now()}-${++seq}`, organizationId: t.orgId, name, init: 'LP', age: 33, sex: 'F', blood: 'B+', phone: phone() },
    })).id;
    return { id, name };
  };

  type ListCase = { url: string | ((shared: string) => string); role: 'admin' | 'doctor'; seed: (t: Tenant, shared: string) => Promise<string> };
  const cases: Array<[string, ListCase]> = [
    ['appointments', { url: '/appointments?limit=200', role: 'admin', seed: async (t) => {
      const p = await namedPatient(t, 'Appointment Patient');
      await prisma.appointment.create({ data: { patientId: p.id, doctorId: t.doctorId, chamberId: t.chamberId, slotAt: soon(), status: 'confirmed' as never } });
      return p.name;
    } }],
    ['controlled drugs register', { url: '/inventory/controlled/register', role: 'admin', seed: async (t) => {
      const name = named(t, 'Controlled');
      const item = await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name, quantity: 0, controlled: true, controlledSince: new Date(Date.now() - 60_000) } });
      return item.name;
    } }],
    ['supplier performance', { url: '/procurement/suppliers/performance', role: 'admin', seed: async (t) => {
      const name = named(t, 'Supplier');
      const s = await prisma.supplier.create({ data: { organizationId: t.orgId, name } });
      await prisma.purchaseOrder.create({ data: { organizationId: t.orgId, supplierId: s.id, status: 'issued', totalBdt: 10, issuedAt: new Date(), createdById: 'x', createdByName: 'x' } });
      return name;
    } }],
    ['theatre utilisation', { url: '/theatre/utilisation', role: 'admin', seed: async (t) => {
      const name = named(t, 'Theatre');
      await prisma.theatre.create({ data: { organizationId: t.orgId, name } });
      return name;
    } }],
    ['report templates', { url: '/imaging/templates', role: 'admin', seed: async (t) => {
      const name = named(t, 'Template');
      await prisma.reportTemplate.create({ data: { organizationId: t.orgId, modality: 'ct', name, findings: 'f', impression: 'i', createdByName: 'x' } });
      return name;
    } }],
    ['cashier shifts', { url: '/cashier/shifts', role: 'admin', seed: async (t) => {
      const cashierName = named(t, 'Cashier');
      await prisma.cashierShift.create({ data: { organizationId: t.orgId, cashierId: `x-${++seq}`, cashierName, openingFloatBdt: 0 } });
      return cashierName;
    } }],
    ['duplicate patients', { url: '/patients/duplicates', role: 'admin', seed: async (t) => {
      const twin = await namedPatient(t, 'Twin');
      await prisma.patient.create({ data: { id: `P-TWIN-${Date.now()}-${++seq}`, organizationId: t.orgId, name: twin.name, init: 'TW', age: 33, sex: 'F', blood: 'B+', phone: phone() } });
      return twin.name;
    } }],
    ['appointment requests', { url: '/appointments/requests', role: 'admin', seed: async (t) => {
      const p = await namedPatient(t, 'Request Patient');
      await prisma.appointmentRequest.create({ data: { patientId: p.id, doctorId: t.doctorId, chamberId: t.chamberId, reason: 'list' } });
      return p.name;
    } }],
    ['blood donors', { url: '/admin/blood/donors?limit=200', role: 'admin', seed: async (t) => {
      const name = named(t, 'Donor');
      await prisma.bloodDonor.create({ data: { organizationId: t.orgId, name, mobile: phone(), bloodGroup: 'AB+' } });
      return name;
    } }],
    ['blood requests', { url: '/admin/blood/requests?limit=200', role: 'admin', seed: async (t) => {
      const patientName = named(t, 'Blood Needy');
      await prisma.bloodRequest.create({ data: { organizationId: t.orgId, patientName, contactPerson: 'C', mobile: phone(), bloodGroup: 'A-', bagsNeeded: 2, hospitalName: 'H', reason: 'R' } });
      return patientName;
    } }],
    ['pharmacy orders', { url: '/pharmacy/orders', role: 'admin', seed: async (t) => {
      const p = await namedPatient(t, 'Pharmacy Patient');
      const rx = await prisma.prescription.create({ data: { patientId: p.id, doctorId: t.doctorId } });
      await prisma.pharmacyOrder.create({ data: { organizationId: t.orgId, patientId: p.id, prescriptionId: rx.id } });
      return p.name;
    } }],
    ['refill requests', { url: '/refills', role: 'doctor', seed: async (t) => {
      const p = await namedPatient(t, 'Refill Patient');
      await prisma.refillRequest.create({ data: { organizationId: t.orgId, patientId: p.id, doctorId: t.doctorId } });
      return p.name;
    } }],
    ['reviews for moderation', { url: '/admin/reviews', role: 'admin', seed: async (t) => {
      const comment = named(t, 'Review');
      await prisma.doctorReview.create({ data: { organizationId: t.orgId, doctorId: t.doctorId, patientId: (await namedPatient(t, 'Reviewer')).id, rating: 4, comment } });
      return comment;
    } }],
    ['custom roles', { url: '/admin/roles', role: 'admin', seed: async (t) => {
      const name = named(t, 'Listed Role');
      await prisma.accessRole.create({ data: { organizationId: t.orgId, name, preset: false } });
      return name;
    } }],
    ['vaccinations due', { url: '/vaccinations', role: 'doctor', seed: async (t) => {
      const childName = named(t, 'Child');
      await prisma.vaccinationRecord.create({ data: { organizationId: t.orgId, patientId: t.patientId, childName, vaccine: 'OPV', dueAt: new Date(Date.now() + 2 * 86_400_000) } });
      return childName;
    } }],
    ['vitals alerts', { url: '/vitals/alerts', role: 'doctor', seed: async (t) => {
      const p = await namedPatient(t, 'Alert Patient');
      await prisma.vitalReading.create({ data: { patientId: p.id, bp: '175/112', recordedBy: 'patient' } });
      return p.name;
    } }],
    ['prescriptions, administratively', { url: '/admin/prescriptions?limit=200', role: 'admin', seed: async (t) => {
      const p = await namedPatient(t, 'Rx Patient');
      await prisma.prescription.create({ data: { patientId: p.id, doctorId: t.doctorId } });
      return p.name;
    } }],
    ['global search', { url: (shared) => `/search?q=${encodeURIComponent(shared)}`, role: 'admin', seed: async (t, shared) => {
      const name = `${tagOf(t)} ${shared}`;
      await prisma.patient.create({ data: { id: `P-SRCH-${Date.now()}-${++seq}`, organizationId: t.orgId, name, init: 'SR', age: 50, sex: 'M', blood: 'O-', phone: phone() } });
      return name;
    } }],
    ['the drug catalogue', { url: (shared) => `/drugs?q=${encodeURIComponent(shared)}`, role: 'doctor', seed: async (t, shared) => {
      const name = `${tagOf(t)} ${shared}`;
      await prisma.drug.create({ data: { organizationId: t.orgId, name, generic: 'listgeneric', strength: '5mg', form: 'tablet', manufacturer: 'L' } });
      return name;
    } }],
    ['suppliers', { url: '/procurement/suppliers', role: 'admin', seed: async (t) => {
      const id = await supplierIn(t);
      return (await prisma.supplier.findUniqueOrThrow({ where: { id } })).name;
    } }],
    ['requisitions', { url: '/procurement/requisitions', role: 'admin', seed: async (t) => {
      const note = named(t, 'Requisition');
      await prisma.purchaseRequisition.create({ data: { organizationId: t.orgId, note, requestedById: 'x', requestedByName: 'x', lines: { create: [{ itemId: await stockItemIn(t), quantity: 1 }] } } });
      return note;
    } }],
    ['purchase orders', { url: '/procurement/orders', role: 'admin', seed: async (t) => {
      const id = await purchaseOrderIn(t);
      return (await prisma.purchaseOrder.findUniqueOrThrow({ where: { id } })).note!;
    } }],
    ['supplier payables', { url: '/procurement/payables', role: 'admin', seed: async (t) => {
      const id = await purchaseOrderIn(t, { status: 'received', receivedBdt: 100 });
      return (await prisma.purchaseOrder.findUniqueOrThrow({ where: { id }, include: { supplier: true } })).supplier.name;
    } }],
    ['theatres', { url: '/theatres', role: 'admin', seed: async (t) => {
      const id = await theatreIn(t);
      return (await prisma.theatre.findUniqueOrThrow({ where: { id } })).name;
    } }],
    ['the theatre schedule', { url: '/theatre/cases', role: 'admin', seed: async (t) => {
      const id = await caseIn(t);
      return (await prisma.surgeryCase.findUniqueOrThrow({ where: { id } })).procedure;
    } }],
    ['the observation board', { url: '/observations/board?all=1', role: 'admin', seed: async (t) => {
      const id = await criticalAdmissionIn(t);
      return (await prisma.admission.findUniqueOrThrow({ where: { id }, include: { ward: true } })).ward.name;
    } }],
    ['blood units', { url: '/blood/units', role: 'admin', seed: async (t) => {
      const id = await unitIn(t, 'available');
      return (await prisma.bloodUnit.findUniqueOrThrow({ where: { id } })).unitNo;
    } }],
    ['the employee register', { url: '/hr/employees', role: 'admin', seed: async (t) => {
      const name = named(t, 'Employee');
      await prisma.employee.create({ data: { organizationId: t.orgId, name, designation: 'Nurse', joinedAt: new Date('2020-01-01'), basicBdt: 1 } });
      return name;
    } }],
    ['staff accounts HR may link', { url: '/hr/staff-accounts', role: 'admin', seed: async (t) => {
      const name = named(t, 'Unlinked staff');
      await prisma.user.create({ data: { organizationId: t.orgId, phone: `0176${Date.now().toString().slice(-6)}${++seq}`, role: 'assistant' as never, name } });
      return name;
    } }],
    ['the attendance sheet', { url: '/hr/attendance?date=2025-01-01', role: 'admin', seed: async (t) => {
      const name = named(t, 'On the sheet');
      await prisma.employee.create({ data: { organizationId: t.orgId, name, designation: 'Nurse', joinedAt: new Date('2020-01-01'), basicBdt: 1 } });
      return name;
    } }],
    ['leave requests', { url: '/hr/leave', role: 'admin', seed: async (t) => {
      const reason = named(t, 'Leave');
      const employeeId = await employeeIn(t);
      await prisma.leaveRequest.create({ data: { organizationId: t.orgId, employeeId, kind: 'casual', fromDate: new Date('2021-06-01'), toDate: new Date('2021-06-01'), days: 1, reason, requestedById: 'x' } });
      return reason;
    } }],
    ['stock counts', { url: '/inventory/counts', role: 'admin', seed: async (t) => {
      const itemId = await stockedItemIn(t);
      await prisma.stockCount.create({ data: { organizationId: t.orgId, countedById: 'x', countedByName: 'x', lines: { create: [{ itemId, systemQty: 5, countedQty: 5 }] } } });
      return (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: itemId } })).name;
    } }],
    ['the tax withheld statement', { url: '/hr/tax/withholding?year=2026', role: 'admin', seed: async (t) => {
      const id = await employeeIn(t, 'Withheld');
      const run = await prisma.payrollRun.create({ data: { organizationId: t.orgId, period: `2026-${String(7 + (++seq % 5)).padStart(2, '0')}`, status: 'approved', preparedById: 'x', preparedByName: `x${seq}` } }).catch(() => prisma.payrollRun.findFirstOrThrow({ where: { organizationId: t.orgId, status: 'approved', period: { gte: '2026-07', lte: '2027-06' } } }));
      await prisma.payslip.create({ data: { runId: run.id, employeeId: id, basicBdt: 1, allowancesBdt: 0, grossBdt: 1, daysInMonth: 30, unpaidDays: 0, deductionBdt: 0, netBdt: 1 } });
      return (await prisma.employee.findUniqueOrThrow({ where: { id } })).name;
    } }],
    ['escalations', { url: '/observations/escalations?all=1', role: 'admin', seed: async (t) => {
      const id = await alertIn(t);
      const a = await prisma.escalationAlert.findUniqueOrThrow({ where: { id }, include: { admission: { include: { patient: true } } } });
      return a.admission.patient.name;
    } }],
    ['budgets', { url: '/ledger/budgets?from=2030-01&to=2030-12', role: 'admin', seed: async (t) => {
      const accountId = await incomeAccountIn(t);
      await prisma.budget.create({ data: { organizationId: t.orgId, year: 2030, month: 3, accountId, amountBdt: 50, updatedById: 'x' } });
      return (await prisma.ledgerAccount.findUniqueOrThrow({ where: { id: accountId } })).name;
    } }],
    ['the budget report', { url: '/ledger/budgets/report?from=2030-01&to=2030-12', role: 'admin', seed: async (t) => {
      const accountId = await incomeAccountIn(t);
      await prisma.budget.create({ data: { organizationId: t.orgId, year: 2030, month: 4, accountId, amountBdt: 50, updatedById: 'x' } });
      return (await prisma.ledgerAccount.findUniqueOrThrow({ where: { id: accountId } })).name;
    } }],
    ['supplier contracts', { url: '/procurement/contracts', role: 'admin', seed: async (t) => (await prisma.supplierContract.findUniqueOrThrow({ where: { id: await contractIn(t) } })).reference! }],
    ['cost centres', { url: '/ledger/cost-centres', role: 'admin', seed: async (t) => (await prisma.costCentre.findUniqueOrThrow({ where: { id: await costCentreIn(t) } })).name }],
    ['the cost centre report', { url: '/ledger/cost-centres/report?from=2000-01-01&to=2099-12-31', role: 'admin', seed: async (t) => (await prisma.costCentre.findUniqueOrThrow({ where: { id: await costCentreIn(t) } })).name }],
    ['the income tax computation', { url: '/hr/tax/computation?year=2026', role: 'admin', seed: async (t) => {
      const id = await employeeIn(t, 'Taxpayer');
      return (await prisma.employee.findUniqueOrThrow({ where: { id } })).name;
    } }],
    ['payroll runs', { url: '/hr/payroll/runs', role: 'admin', seed: async (t) => {
      const preparedByName = named(t, 'Payroll');
      await prisma.payrollRun.create({ data: { organizationId: t.orgId, period: `${1900 + ++seq}-04`, preparedById: 'x', preparedByName } });
      return preparedByName;
    } }],
    ['the chart of accounts', { url: '/ledger/accounts', role: 'admin', seed: async (t) => {
      const name = named(t, 'Account');
      await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name, type: 'expense' } });
      return name;
    } }],
    ['the trial balance', { url: '/ledger/trial-balance', role: 'admin', seed: async (t) => {
      const name = named(t, 'TB account');
      await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name, type: 'expense' } });
      return name;
    } }],
    ['the financial statements', { url: '/ledger/statements?from=2000-01-01&to=2100-01-01', role: 'admin', seed: async (t) => {
      // An account appears on the balance sheet once it carries a balance.
      const name = named(t, 'Statement account');
      const [a, b] = await Promise.all([name, `${name} other`].map((n) => prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name: n, type: 'asset' } })));
      await prisma.journalEntry.create({
        data: { organizationId: t.orgId, entryDate: new Date(), memo: 'Move', postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: a!.id, debitBdt: 5 }, { accountId: b!.id, creditBdt: 5 }] } },
      });
      return name;
    } }],
    ['receivables', { url: '/ledger/receivables', role: 'admin', seed: async (t) => {
      const p = await namedPatient(t, 'Owes');
      await prisma.invoice.create({ data: { organizationId: t.orgId, patientId: p.id, number: `AR-${Date.now()}-${++seq}`, status: 'issued', totalBdt: 100, issuedAt: new Date() } });
      return p.name;
    } }],
    ['the journal', { url: '/ledger/entries', role: 'admin', seed: async (t) => {
      const memo = named(t, 'Journal');
      const a = await prisma.ledgerAccount.create({ data: { organizationId: t.orgId, code: `X${++seq}`, name: 'Clearing', type: 'asset' } });
      await prisma.journalEntry.create({
        data: { organizationId: t.orgId, entryDate: new Date(), memo, postedById: 'x', postedByName: 'x', lines: { create: [{ accountId: a.id, debitBdt: 5 }, { accountId: a.id, creditBdt: 5 }] } },
      });
      return memo;
    } }],
    ['the imaging worklist', { url: '/imaging/orders?open=1', role: 'admin', seed: async (t) => {
      const studyName = named(t, 'Ultrasound');
      await prisma.imagingOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, modality: 'ultrasound', studyName, orderedById: 'x', orderedByName: 'Dr' } });
      return studyName;
    } }],
    ['equipment', { url: '/equipment', role: 'admin', seed: async (t) => {
      const name = named(t, 'Defibrillator');
      await prisma.equipment.create({ data: { organizationId: t.orgId, name } });
      return name;
    } }],
    ['expiring stock', { url: '/inventory/expiring?days=30', role: 'admin', seed: async (t) => {
      const name = named(t, 'Expiring Item');
      const item = await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name, quantity: 4 } });
      await prisma.stockBatch.create({ data: { organizationId: t.orgId, itemId: item.id, batchNo: `EXP${++seq}`, quantity: 4, receivedQty: 4, expiresAt: new Date(Date.now() + 5 * 86_400_000) } });
      return name;
    } }],
    ['site content', { url: '/admin/content?locale=en', role: 'admin', seed: async (t) => {
      const value = named(t, 'Content');
      await prisma.contentEntry.create({ data: { organizationId: t.orgId, locale: 'en', key: `xt.list.${Date.now()}${++seq}`, value } });
      return value;
    } }],
  ];

  for (const [label, c] of cases) {
    it(`${label}: lists this clinic's row and nothing of the other's`, async () => {
      const shared = `Sharedword${Date.now()}${++seq}`;
      const own = await c.seed(near, shared);
      await c.seed(far, shared);
      const url = typeof c.url === 'string' ? c.url : c.url(shared);
      const res = await call('GET', url, c.role);
      expect(res.statusCode, res.body.slice(0, 200)).toBe(200);
      expect(res.body, `${url} did not list the near clinic's own row`).toContain(own);
      expect(res.body, `${url} listed the far clinic's rows`).not.toContain(MARKER);
    });
  }
});

describe('platform staff, by contrast, do reach across organisations', () => {
  // The fix narrowed isPlatformAdminUser from `backend_admin || admin` to the
  // platform:administer permission. These assertions exist so that narrowing it
  // further -- or to nothing -- is a failure rather than an improvement: the
  // platform console is meant to address a patient in any tenant.
  it('reads the far patient', async () => {
    const res = await call('GET', `/patients/${far.patientId}`, 'platform');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain(MARKER);
  });

  it('is refused for a clinic administrator on the same URL', async () => {
    const res = await call('GET', `/patients/${far.patientId}`, 'admin');
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain(MARKER);
  });

  it('resolves from the permission, not the role enum', async () => {
    // A clinic administrator granted platform:administer would resolve as
    // platform staff; nothing in the identity presets grants it, which is the
    // property that makes the permission the right test.
    const { LEGACY_ROLE_PRESETS } = await import('@connected-care/db');
    expect(LEGACY_ROLE_PRESETS.backend_admin).toContain('platform:administer');
    expect(LEGACY_ROLE_PRESETS.admin).not.toContain('platform:administer');
    expect(LEGACY_ROLE_PRESETS.org_owner).not.toContain('platform:administer');
  });
});

describe('identifiers taken from a query string or a request body', () => {
  // The queue module read chamberId straight from the query or the body and
  // handed it to a service with no organisation parameter at all. The read
  // routes carry only requireAuth, so any signed-in account -- a patient
  // included -- could name another clinic's chamber and receive its waiting
  // list with the patient records attached, or advance, skip and pause that
  // clinic's queue. An inventory sweep put this route in the UNRESOLVED column;
  // reading it is what found it.
  //
  // Routes whose identifiers arrive outside the path are the gap a `:id` sweep
  // cannot see, which is why they have a section of their own.
  const reads = ['/queue', '/queue/state', '/queue/stats', '/queue/daily'];

  for (const url of reads) {
    it(`GET ${url}?chamberId=<far> discloses nothing`, async () => {
      const res = await call('GET', `${url}?chamberId=${far.chamberId}`, 'admin');
      expect(res.body, `${url} returned the far tenant's queue`).not.toContain(MARKER);
      expect([400, 403, 404]).toContain(res.statusCode);
    });
  }

  // The role matters. queue:pause and queue:checkin are held by `doctor`
  // alone, so running those two as `admin` passed on a 403 from the permission
  // guard while the tenant hole was wide open underneath -- a test that proved
  // nothing. Each case runs as a role that actually holds the permission.
  const writes: Array<[string, string, 'admin' | 'doctor', unknown]> = [
    ['POST', '/queue/pause', 'doctor', { chamberId: 'FAR', paused: true }],
    ['POST', '/queue/call-next', 'admin', { chamberId: 'FAR' }],
    ['POST', '/queue/complete', 'admin', { chamberId: 'FAR' }],
    ['POST', '/queue/skip', 'admin', { chamberId: 'FAR' }],
  ];

  for (const [method, url, role, template] of writes) {
    it(`${method} ${url} with the far chamberId changes nothing`, async () => {
      const payload = JSON.parse(JSON.stringify(template).replace('"FAR"', JSON.stringify(far.chamberId)));
      const res = await call(method, url, role, payload);
      expect(res.body).not.toContain(MARKER);
      expect([400, 403, 404]).toContain(res.statusCode);
    });
  }

  it('cannot check its own patient into the far tenant\'s queue', async () => {
    // queue:checkin is a doctor/assistant permission, not an admin one.
    const res = await call('POST', '/queue/check-in', 'doctor', {
      chamberId: far.chamberId,
      patientId: near.patientId,
    });
    expect([400, 403, 404]).toContain(res.statusCode);
  });

  it('leaves the far queue exactly as it was', async () => {
    const state = await prisma.queueState.findUniqueOrThrow({ where: { chamberId: far.chamberId } });
    expect(state.paused).toBe(false);
    expect(state.currentEntryId).toBeNull();
    expect(state.nextTokenNumber).toBe(7);

    const entries = await prisma.queueEntry.findMany({ where: { chamberId: far.chamberId } });
    expect(entries).toHaveLength(1);
    expect(entries[0]!.status).toBe('waiting');
  });

  it('still serves the caller its own queue', async () => {
    // The guard must refuse the far chamber without breaking the near one.
    const res = await call('GET', `/queue?chamberId=${near.chamberId}`, 'admin');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('OWN');
  });
});

describe('creates that name a parent in the other organisation', () => {
  // The sharpest case, and the one a read-only audit cannot reach: not "can I
  // see your record" but "can I attach mine to yours". A missing check here
  // links two tenants' data, which is worse than a disclosure because it
  // corrupts both sides and outlives the request.
  //
  // Each case asserts the database invariant as well as the status, because a
  // 400 from schema validation means the authorization check was never reached
  // and is weaker evidence than the invariant itself.
  const before: Record<string, number> = {};

  beforeAll(async () => {
    before.labOrder = await prisma.labOrder.count({ where: { patientId: far.patientId } });
    before.prescription = await prisma.prescription.count({ where: { patientId: far.patientId } });
    before.invoice = await prisma.invoice.count({ where: { patientId: far.patientId } });
    before.slot = await prisma.appointmentSlot.count({ where: { chamberId: far.chamberId } });
    before.appointment = await prisma.appointment.count({ where: { patientId: far.patientId } });
  });

  it("POST /lab-orders cannot order against the far tenant's patient", async () => {
    const res = await call('POST', '/lab-orders', 'admin', { patientId: far.patientId, tests: ['CBC'] });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.labOrder.count({ where: { patientId: far.patientId } })).toBe(before.labOrder);
  });

  it("POST /appointment-slots cannot publish slots in the far tenant's chamber", async () => {
    const res = await call('POST', '/appointment-slots', 'admin', {
      doctorId: far.doctorId,
      chamberId: far.chamberId,
      slots: [new Date(Date.now() + 86_400_000).toISOString()],
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      endsAt: new Date(Date.now() + 90_000_000).toISOString(),
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.appointmentSlot.count({ where: { chamberId: far.chamberId } })).toBe(before.slot);
  });

  it("POST /prescriptions cannot prescribe for the far tenant's patient", async () => {
    const res = await call('POST', '/prescriptions', 'doctor', {
      patientId: far.patientId,
      lines: [{ name: 'Paracetamol', dose: '500mg', timing: '1+0+1', duration: '3 days' }],
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.prescription.count({ where: { patientId: far.patientId } })).toBe(before.prescription);
  });

  it("POST /invoices cannot bill the far tenant's patient", async () => {
    const res = await call('POST', '/invoices', 'admin', {
      patientId: far.patientId,
      lines: [{ description: 'Consultation', amountBdt: 500, qty: 1 }],
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.invoice.count({ where: { patientId: far.patientId } })).toBe(before.invoice);
  });

  it("POST /appointments/requests cannot book for the far tenant's patient", async () => {
    const res = await call('POST', '/appointments/requests', 'admin', {
      patientId: far.patientId,
      doctorId: far.doctorId,
      chamberId: far.chamberId,
      slotAt: new Date(Date.now() + 86_400_000).toISOString(),
      type: 'in_person',
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.appointment.count({ where: { patientId: far.patientId } })).toBe(before.appointment);
  });

  it('left no row in either organisation linking the two', async () => {
    const [nearOrders, nearInvoices] = await Promise.all([
      prisma.labOrder.count({ where: { organizationId: near.orgId, patientId: far.patientId } }),
      prisma.invoice.count({ where: { organizationId: near.orgId, patientId: far.patientId } }),
    ]);
    expect(nearOrders).toBe(0);
    expect(nearInvoices).toBe(0);
  });
});

describe("a verified record cannot carry the other organisation's doctor or chamber", () => {
  // The shape these cases exist for: the handler checks its *primary* record --
  // the patient on an appointment request, the chamber on a PATCH -- and then
  // writes a *secondary* doctorId or chamberId straight from the body. Eight
  // routes did that. Each let a record in this organisation reference another
  // organisation's doctor or chamber.
  //
  // Every case runs as a role that holds the route's permission, so a refusal
  // here is the tenant check and not a 403 from the wrong guard.
  const nearIds = () => ({ patientId: near.patientId, chamberId: near.chamberId, doctorId: near.doctorId });

  it('POST /admin/chambers cannot assign the far doctor', async () => {
    const res = await call('POST', '/admin/chambers', 'admin', {
      name: 'Outsider Room', city: 'Dhaka', address: 'Road 2', schedule: 'Sat-Thu',
      doctorId: far.doctorId,
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.chamber.count({ where: { doctorId: far.doctorId, organizationId: near.orgId } })).toBe(0);
  });

  it('PATCH /admin/chambers/:id cannot assign the far doctor', async () => {
    const res = await call('PATCH', `/admin/chambers/${near.chamberId}`, 'admin', { doctorId: far.doctorId });
    expect([400, 403, 404]).toContain(res.statusCode);
    const chamber = await prisma.chamber.findUniqueOrThrow({ where: { id: near.chamberId } });
    expect(chamber.doctorId).not.toBe(far.doctorId);
  });

  it('PATCH /admin/chambers/:id rejects a non-string doctorId rather than passing it to the database', async () => {
    const res = await call('PATCH', `/admin/chambers/${near.chamberId}`, 'admin', { doctorId: { $ne: null } });
    expect(res.statusCode).toBe(400);
  });

  it('POST /appointments/requests cannot name the far doctor or chamber for its own patient', async () => {
    const res = await call('POST', '/appointments/requests', 'admin', {
      patientId: near.patientId,
      doctorId: far.doctorId,
      chamberId: far.chamberId,
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.appointmentRequest.count({ where: { patientId: near.patientId, doctorId: far.doctorId } })).toBe(0);
  });

  it("PUT /assistants/context cannot point the assistant at the far doctor's chamber", async () => {
    const res = await call('PUT', '/assistants/context', 'assistant', {
      doctorId: far.doctorId,
      chamberId: far.chamberId,
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.assistantContext.count({ where: { doctorId: far.doctorId } })).toBe(0);
  });

  it('POST /me/appointments/book-time cannot book the far doctor at the patient\'s own chamber', async () => {
    // Without availability for that doctor at that chamber the route refuses
    // with 409 SLOT_TAKEN for a business reason, and the case would pass with
    // the tenant guard removed -- it did, the first time. Give the far doctor
    // bookable time at the near chamber so the guard is the only thing left to
    // refuse it. 06:00 UTC is 12:00 in Dhaka, the same calendar day in both,
    // and on a 20-minute slot boundary from 00:00.
    const startsAt = new Date(Date.now() + 3 * 86_400_000);
    startsAt.setUTCHours(6, 0, 0, 0);
    await prisma.doctorAvailability.create({
      data: {
        organizationId: near.orgId,
        doctorId: far.doctorId,
        chamberId: near.chamberId,
        weekday: startsAt.getUTCDay(),
        startTime: '00:00',
        endTime: '23:59',
      },
    });
    const res = await call('POST', '/me/appointments/book-time', 'patient', {
      doctorId: far.doctorId,
      chamberId: near.chamberId,
      startsAt: startsAt.toISOString(),
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.appointment.count({ where: { doctorId: far.doctorId, chamberId: near.chamberId } })).toBe(0);
  });

  it('POST /inventory cannot pin a stock item to the far chamber', async () => {
    const res = await call('POST', '/inventory', 'admin', { name: 'Outsider Gauze', chamberId: far.chamberId });
    expect([400, 402, 403, 404]).toContain(res.statusCode);
    expect(await prisma.inventoryItem.count({ where: { chamberId: far.chamberId, organizationId: near.orgId } })).toBe(0);
  });

  it('POST /lab-orders cannot order from the far chamber for its own patient', async () => {
    const res = await call('POST', '/lab-orders', 'admin', {
      patientId: near.patientId,
      tests: ['CBC'],
      chamberId: far.chamberId,
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.labOrder.count({ where: { chamberId: far.chamberId, organizationId: near.orgId } })).toBe(0);
  });

  it('POST /prescriptions cannot issue from the far chamber for its own patient', async () => {
    const res = await call('POST', '/prescriptions', 'doctor', {
      patientId: near.patientId,
      chamberId: far.chamberId,
      lines: [{ name: 'Paracetamol', dose: '500mg', timing: '1+0+1', duration: '3 days' }],
    });
    expect([400, 403, 404]).toContain(res.statusCode);
    expect(await prisma.prescription.count({ where: { chamberId: far.chamberId, patientId: near.patientId } })).toBe(0);
  });

  it('still lets every one of those routes name its own organisation\'s doctor and chamber', async () => {
    // The guard must refuse the far reference without breaking the near one.
    const ids = nearIds();
    const ctx = await call('PUT', '/assistants/context', 'assistant', { doctorId: ids.doctorId, chamberId: ids.chamberId });
    expect(ctx.statusCode).toBe(200);
    const chamber = await call('PATCH', `/admin/chambers/${ids.chamberId}`, 'admin', { doctorId: ids.doctorId });
    expect(chamber.statusCode).toBe(200);
    const order = await call('POST', '/lab-orders', 'admin', { patientId: ids.patientId, tests: ['CBC'], chamberId: ids.chamberId });
    expect([200, 201]).toContain(order.statusCode);
  });
});

describe('nested resources check the child as well as the parent', () => {
  // Two identifiers in one path invite a handler to check one and trust the
  // other. The mismatch cases are the sharp ones: the caller's *own* patient,
  // or own user, paired with the other organisation's child id. A handler that
  // checks only the parent passes that check and hands over the child.
  it('a referral receipt for the far patient discloses nothing', async () => {
    const res = await call('GET', `/patients/${far.patientId}/referrals/${far.referralId}/receipt`, 'doctor');
    expect([403, 404]).toContain(res.statusCode);
    expect(res.body).not.toContain(MARKER);
  });

  it('own patient + the far referral id discloses nothing', async () => {
    const res = await call('GET', `/patients/${near.patientId}/referrals/${far.referralId}/receipt`, 'doctor');
    expect([403, 404]).toContain(res.statusCode);
    expect(res.body).not.toContain(MARKER);
  });

  it('a certificate receipt for the far patient discloses nothing', async () => {
    const res = await call('GET', `/patients/${far.patientId}/certificates/${far.certificateId}/receipt`, 'doctor');
    expect([403, 404]).toContain(res.statusCode);
    expect(res.body).not.toContain(MARKER);
  });

  it('own patient + the far certificate id discloses nothing', async () => {
    const res = await call('GET', `/patients/${near.patientId}/certificates/${far.certificateId}/receipt`, 'doctor');
    expect([403, 404]).toContain(res.statusCode);
    expect(res.body).not.toContain(MARKER);
  });

  it('own user + the far grant id revokes nothing', async () => {
    const res = await call('DELETE', `/admin/users/${near.assistantUserId}/roles/${far.grantId}`, 'admin');
    expect([403, 404]).toContain(res.statusCode);
    expect(await prisma.userAccessRole.count({ where: { id: far.grantId } })).toBe(1);
  });

  it('the far user + the far grant id revokes nothing', async () => {
    const res = await call('DELETE', `/admin/users/${far.assistantUserId}/roles/${far.grantId}`, 'admin');
    expect([403, 404]).toContain(res.statusCode);
    expect(await prisma.userAccessRole.count({ where: { id: far.grantId } })).toBe(1);
  });

  it("still serves the caller's own receipt and revokes the caller's own grant", async () => {
    // Without these, a handler that refused everything would pass every case above.
    const receipt = await call('GET', `/patients/${near.patientId}/referrals/${near.referralId}/receipt`, 'doctor');
    expect(receipt.statusCode).toBe(200);
    expect(receipt.body).toContain('OWN');
    const revoke = await call('DELETE', `/admin/users/${near.assistantUserId}/roles/${near.grantId}`, 'admin');
    expect(revoke.statusCode).toBe(200);
    expect(await prisma.userAccessRole.count({ where: { id: near.grantId } })).toBe(0);
  });
});

describe('exports, reports and aggregates', () => {
  // An export leak is the whole register rather than one record, and an
  // aggregate can leak through a *number* that no marker string will ever
  // match. So each case asserts two things: no marker anywhere in the body, and
  // a status that proves the data was actually reached -- a 400 or 403 here
  // would mean the case never got past validation or the guard, and would pass
  // for the wrong reason. Each runs as a role that holds the route's
  // permission.
  const cases: Array<[string, 'admin' | 'doctor' | 'assistant' | 'owner']> = [
    ['/admin/blood/donors/export', 'admin'],
    ['/admin/export/patients.csv', 'admin'],
    ['/admin/export/prescriptions.csv', 'admin'],
    ['/audit', 'admin'],
    ['/audit/export.csv', 'admin'],
    ['/billing/day-end', 'admin'],
    ['/billing/gateway', 'admin'],
    ['/billing/payments', 'admin'],
    ['/billing/services', 'admin'],
    ['/billing/subscription', 'admin'],
    ['/dashboard/admin', 'admin'],
    ['/dashboard/admin/analytics', 'admin'],
    ['/dashboard/assistant', 'assistant'],
    ['/dashboard/doctor', 'doctor'],
    ['/desk/billing', 'admin'],
    ['/desk/billing/day-end', 'admin'],
    ['/org/activity', 'owner'],
    ['/org/billing', 'owner'],
    ['/org/doctors', 'owner'],
    ['/org/hospital/admissions', 'admin'],
    ['/org/hospital/beds', 'admin'],
    ['/org/hospital/departments', 'admin'],
    ['/org/hospital/overview', 'admin'],
    ['/org/hospital/wards', 'admin'],
    ['/org/overview', 'owner'],
  ];

  for (const [url, role] of cases) {
    it(`GET ${url} contains nothing of the far tenant's`, async () => {
      const res = await call('GET', url, role);
      expect([200, 402], `${url} answered ${res.statusCode}: ${res.body.slice(0, 160)}`).toContain(res.statusCode);
      expect(res.body, `${url} included the far tenant's data`).not.toContain(MARKER);
    });
  }

  it('GET /dashboard/admin counts only the caller\'s own patients', async () => {
    // The numeric leak a marker cannot see: before isPlatformAdminUser was
    // corrected, this KPI counted every patient on the platform.
    const res = await call('GET', '/dashboard/admin', 'admin');
    expect(res.statusCode).toBe(200);
    const kpi = (res.json().kpis as Array<{ label: string; value: number }>).find((k) => k.label === 'Patients');
    const own = await prisma.patient.count({ where: { organizationId: near.orgId } });
    expect(kpi?.value).toBe(own);
  });
});

describe("a user's effective permissions", () => {
  it("are not readable for another organisation's user", async () => {
    const res = await call('GET', `/admin/users/${far.assistantUserId}/permissions`, 'admin');
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain(MARKER);
  });

  it("are readable for the caller's own staff", async () => {
    const res = await call('GET', `/admin/users/${near.assistantUserId}/permissions`, 'admin');
    expect(res.statusCode).toBe(200);
    const body = res.json() as { user: { id: string }; permissions: string[] };
    expect(body.user.id).toBe(near.assistantUserId);
    expect(body.permissions.length).toBeGreaterThan(0);
    // Platform authority never appears for a tenant user, whatever they were granted.
    expect(body.permissions.some((k) => k.startsWith('platform:'))).toBe(false);
  });
});

describe('the queue websocket', () => {
  // The same defect the HTTP queue routes had, on the socket: the token was
  // checked for validity and then its organisation was ignored. These cases open
  // real websocket connections and record everything the server sends.
  const listen = async (chamberId: string, token: string) => {
    const ws = await app.injectWS(`/api/v1/ws/queue?chamberId=${chamberId}&token=${encodeURIComponent(token)}`);
    return new Promise<{ messages: string[]; code: number | null }>((resolve) => {
      const messages: string[] = [];
      let settled = false;
      const finish = (code: number | null) => {
        if (settled) return;
        settled = true;
        resolve({ messages, code });
      };
      ws.on('message', (data: Buffer) => messages.push(data.toString()));
      ws.on('close', (code: number) => finish(code));
      // An accepted socket stays open; collect what arrives, then hang up.
      setTimeout(() => {
        ws.terminate();
        finish(null);
      }, 1500);
    });
  };

  it("refuses the far tenant's chamber and sends nothing", async () => {
    const { messages, code } = await listen(far.chamberId, near.tokens.admin);
    expect(messages.join('')).not.toContain(MARKER);
    expect(messages).toHaveLength(0);
    expect(code).toBe(1008);
  });

  it("refuses the far tenant's chamber to a patient as well", async () => {
    const { messages, code } = await listen(far.chamberId, near.tokens.patient);
    expect(messages).toHaveLength(0);
    expect(code).toBe(1008);
  });

  it('refuses a token that does not verify', async () => {
    const { messages, code } = await listen(near.chamberId, 'not-a-token');
    expect(messages).toHaveLength(0);
    expect(code).not.toBeNull();
  });

  it('still streams the caller its own queue', async () => {
    const { messages } = await listen(near.chamberId, near.tokens.admin);
    expect(messages.length).toBeGreaterThan(0);
    const first = JSON.parse(messages[0]!) as { type: string };
    expect(first.type).toBe('queue.updated');
    expect(messages.join('')).toContain('OWN');
    expect(messages.join('')).not.toContain(MARKER);
  });
});

describe('no response carries a password hash', () => {
  // Every GET the harness can reach, as every staff role that might reach it.
  // Routes the role may not use simply refuse; what matters is that no body,
  // refused or not, contains the hash.
  const urls = (t: Tenant) => [
    '/doctor/profile', '/doctor/settings', '/doctor/follow-ups', '/doctor/analytics',
    '/dashboard/doctor', '/dashboard/assistant', '/dashboard/admin', '/dashboard/admin/analytics',
    '/assistants', '/assistants/links', '/assistants/context', '/assistants/profile',
    '/admin/doctors', '/admin/staff', '/admin/organization', '/admin/chambers',
    '/org/overview', '/org/doctors', '/org/activity',
    `/patients/${t.patientId}`, `/prescriptions/${t.prescriptionId}`,
    '/me', '/me/profile', '/me/doctors', '/me/prescriptions',
    `/admin/users/${t.assistantUserId}/roles`, `/admin/users/${t.assistantUserId}/permissions`,
    '/audit', '/messages/inbox',
  ];
  const roles = ['admin', 'doctor', 'assistant', 'owner', 'patient'] as const;

  it('across every reachable read route and role', async () => {
    const leaks: string[] = [];
    let reached = 0;
    for (const role of roles) {
      for (const url of urls(near)) {
        const res = await call('GET', url, role);
        if (res.statusCode === 200) reached++;
        if (res.body.includes('HASHLEAKCHECK') || /"passwordHash"/.test(res.body)) leaks.push(`${role} GET ${url}`);
      }
    }
    expect(leaks, `password hash in: ${leaks.join(', ')}`).toEqual([]);
    // Guard against a sweep that passes because nothing answered.
    expect(reached).toBeGreaterThan(30);
  });
});

describe('writes that spread a parsed body', () => {
  // `data: { ...body }` is safe only if the schema behind `body` declares
  // nothing dangerous: zod drops undeclared keys, but every declared one reaches
  // the write. A reference a schema declares has to be checked; a body that is
  // only type-cast is not parsed at all.

  it('a clinic drug cannot be made global or moved to another clinic', async () => {
    // PATCH /admin/drugs/:id read its body through `as Partial<{...}>` and passed
    // the whole thing to prisma.drug.update.
    const drug = await prisma.drug.create({
      data: { organizationId: near.orgId, name: 'Own Brand', generic: 'paracetamol', strength: '500mg', form: 'tablet', manufacturer: 'OWN Pharma' },
    });
    for (const organizationId of [null, far.orgId]) {
      await call('PATCH', `/admin/drugs/${drug.id}`, 'admin', { organizationId, name: 'Renamed' });
      const after = await prisma.drug.findUniqueOrThrow({ where: { id: drug.id } });
      expect(after.organizationId, `organizationId ${organizationId} was written`).toBe(near.orgId);
    }
    // The declared fields still update.
    const after = await prisma.drug.findUniqueOrThrow({ where: { id: drug.id } });
    expect(after.name).toBe('Renamed');
  });

  it("writing off expired stock leaves the other clinic's alone", async () => {
    const expired = async (t: Tenant) => {
      const item = await prisma.inventoryItem.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} Lapsed`, quantity: 3 } });
      return prisma.stockBatch.create({ data: { organizationId: t.orgId, itemId: item.id, batchNo: `L${Date.now()}${++seq}`, quantity: 3, receivedQty: 3, expiresAt: new Date(Date.now() - 86_400_000) } });
    };
    const [own, theirs] = [await expired(near), await expired(far)];
    const res = await call('POST', '/inventory/expired/write-off', 'admin');
    expect(res.statusCode, res.body).toBe(200);
    expect((await prisma.stockBatch.findUniqueOrThrow({ where: { id: own.id } })).quantity).toBe(0);
    expect((await prisma.stockBatch.findUniqueOrThrow({ where: { id: theirs.id } })).quantity).toBe(3);
  });

  it("a prescription line cannot name the other clinic's private drug", async () => {
    // lines[].drugId went from the body into the write, on create and on edit.
    const farDrug = await prisma.drug.create({
      data: { organizationId: far.orgId, name: `${MARKER} Far Brand`, generic: 'far-generic', strength: '1mg', form: 'tablet', manufacturer: 'FAR Pharma' },
    });
    const line = (drugId: string) => ({ name: 'Linked', dose: '1', timing: '1+0+0', duration: '1 day', drugId });
    const ids = { patientId: near.patientId, chamberId: near.chamberId };

    const created = await call('POST', '/prescriptions', 'doctor', { patientId: ids.patientId, chamberId: ids.chamberId, lines: [line(farDrug.id)] });
    expect([400, 403, 404]).toContain(created.statusCode);

    const draft = await call('POST', '/prescriptions', 'doctor', { patientId: ids.patientId, chamberId: ids.chamberId, lines: [] });
    expect([200, 201]).toContain(draft.statusCode);
    const edited = await call('PUT', `/prescriptions/${draft.json().id}`, 'doctor', { lines: [line(farDrug.id)] });
    expect([400, 403, 404]).toContain(edited.statusCode);

    expect(await prisma.prescriptionLine.count({ where: { drugId: farDrug.id } })).toBe(0);

    // Both bodies were type casts; a malformed one reached Prisma as a 500.
    expect((await call('PUT', `/prescriptions/${draft.json().id}`, 'doctor', { lines: [{ drugId: 'x' }] })).statusCode).toBe(400);
    expect((await call('POST', `/prescriptions/${draft.json().id}/issue`, 'doctor', { advice: 'not a list' })).statusCode).toBe(400);
    expect((await prisma.prescription.findUniqueOrThrow({ where: { id: draft.json().id } })).status).toBe('draft');

    // The shared catalogue and the clinic's own entries still link.
    const own = await prisma.drug.create({
      data: { organizationId: near.orgId, name: 'Near Brand', generic: 'near-generic', strength: '1mg', form: 'tablet', manufacturer: 'NEAR Pharma' },
    });
    const shared = await prisma.drug.create({
      data: { organizationId: null, name: `Shared ${Date.now()}`, generic: 'shared-generic', strength: '1mg', form: 'tablet', manufacturer: 'Shared Pharma' },
    });
    const ok = await call('PUT', `/prescriptions/${draft.json().id}`, 'doctor', { lines: [line(own.id), line(shared.id)] });
    expect(ok.statusCode).toBe(200);
    await prisma.prescriptionLine.deleteMany({ where: { drugId: { in: [own.id, shared.id] } } });
    await prisma.drug.deleteMany({ where: { id: { in: [farDrug.id, own.id, shared.id] } } });
  });

  it("a ward cannot be placed in the other clinic's department", async () => {
    const farDept = await prisma.department.create({ data: { organizationId: far.orgId, name: `${MARKER} Cardiology` } });
    const created = await call('POST', '/org/hospital/wards', 'admin', { name: 'Outsider Ward', departmentId: farDept.id });
    expect([400, 403, 404]).toContain(created.statusCode);
    expect(await prisma.ward.count({ where: { organizationId: near.orgId, departmentId: farDept.id } })).toBe(0);

    const own = await prisma.ward.create({ data: { organizationId: near.orgId, name: `Own Ward ${Date.now()}` } });
    const patched = await call('PATCH', `/org/hospital/wards/${own.id}`, 'admin', { departmentId: farDept.id });
    expect([400, 403, 404]).toContain(patched.statusCode);
    expect((await prisma.ward.findUniqueOrThrow({ where: { id: own.id } })).departmentId).toBeNull();
  });

  it("a department cannot be headed by the other clinic's doctor", async () => {
    const created = await call('POST', '/org/hospital/departments', 'admin', { name: 'Outsider Dept', headDoctorId: far.doctorId });
    expect([400, 403, 404]).toContain(created.statusCode);
    expect(await prisma.department.count({ where: { organizationId: near.orgId, headDoctorId: far.doctorId } })).toBe(0);

    const own = await prisma.department.create({ data: { organizationId: near.orgId, name: `Own Dept ${Date.now()}` } });
    const patched = await call('PATCH', `/org/hospital/departments/${own.id}`, 'admin', { headDoctorId: far.doctorId });
    expect([400, 403, 404]).toContain(patched.statusCode);
    expect((await prisma.department.findUniqueOrThrow({ where: { id: own.id } })).headDoctorId).toBeNull();
  });

  it("still accepts the caller's own department and doctor", async () => {
    const dept = await prisma.department.create({ data: { organizationId: near.orgId, name: `Own Head ${Date.now()}` } });
    const ward = await call('POST', '/org/hospital/wards', 'admin', { name: `Ward in own dept ${Date.now()}`, departmentId: dept.id });
    expect(ward.statusCode).toBe(201);
    const head = await call('PATCH', `/org/hospital/departments/${dept.id}`, 'admin', { headDoctorId: near.doctorId });
    expect(head.statusCode).toBe(200);
  });
});

describe("a clinic's own settings and codes stay its own", () => {
  // Endpoints that take no identifier: each acts on the caller's clinic by
  // construction. What can still go wrong is reading or writing the other
  // clinic's row of the same kind, so the far clinic holds one first.
  beforeAll(async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { organizationId: near.orgId, role: 'admin' as never } });
    for (const slug of ['accountant', 'hr_manager']) {
      const role = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
      if (!(await prisma.userAccessRole.findFirst({ where: { userId: admin.id, roleId: role.id } }))) await prisma.userAccessRole.create({ data: { userId: admin.id, roleId: role.id } });
    }
  });

  it("reads and sets only the caller's tax rules", async () => {
    const rules = { exemptDivisor: 0, exemptCapBdt: 0, generalThresholdBdt: 0, femaleSeniorThresholdBdt: 0, disabledThresholdBdt: 0, freedomFighterThresholdBdt: 0, bands: [{ widthBdt: null, ratePercent: 7 }], updatedById: 'x' };
    await prisma.taxPolicy.upsert({ where: { organizationId: far.orgId }, create: { organizationId: far.orgId, ...rules, minimumTaxBdt: 98_765 }, update: { minimumTaxBdt: 98_765 } });
    const read = await call('GET', '/hr/tax-policy', 'admin');
    expect(read.statusCode, read.body).toBe(200);
    expect(read.body).not.toContain('98765');
    const put = await call('PUT', '/hr/tax-policy', 'admin', { exemptDivisor: 3, exemptCapBdt: 1, thresholds: { general: 1, female_or_senior: 1, disabled: 1, freedom_fighter: 1 }, bands: [{ widthBdt: null, ratePercent: 1 }], minimumTaxBdt: 11 });
    expect(put.statusCode, put.body).toBe(200);
    expect((await prisma.taxPolicy.findUniqueOrThrow({ where: { organizationId: far.orgId } })).minimumTaxBdt).toBe(98_765);
    expect((await prisma.taxPolicy.findUniqueOrThrow({ where: { organizationId: near.orgId } })).minimumTaxBdt).toBe(11);
  });

  it("reads and sets only the caller's gratuity rules", async () => {
    await prisma.gratuityPolicy.upsert({ where: { organizationId: far.orgId }, create: { organizationId: far.orgId, daysPerYear: 77, longServiceYears: 10, longServiceDaysPerYear: 45, minYears: 1, updatedById: 'x' }, update: { daysPerYear: 77 } });
    const read = await call('GET', '/hr/gratuity-policy', 'admin');
    expect(read.statusCode, read.body).toBe(200);
    expect(read.json().policy.daysPerYear).not.toBe(77);
    const put = await call('PUT', '/hr/gratuity-policy', 'admin', { daysPerYear: 21, longServiceYears: 10, longServiceDaysPerYear: 45, minYears: 1 });
    expect(put.statusCode, put.body).toBe(200);
    expect((await prisma.gratuityPolicy.findUniqueOrThrow({ where: { organizationId: far.orgId } })).daysPerYear).toBe(77);
    expect((await prisma.gratuityPolicy.findUniqueOrThrow({ where: { organizationId: near.orgId } })).daysPerYear).toBe(21);
  });

  it("creates a cost centre under the caller's clinic, whatever codes the other uses", async () => {
    const code = `SAME${++seq}`;
    await prisma.costCentre.create({ data: { organizationId: far.orgId, code, name: `${MARKER} centre` } });
    const res = await call('POST', '/ledger/cost-centres', 'admin', { code, name: 'Near centre' });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.body).not.toContain(MARKER);
    expect(await prisma.costCentre.findFirstOrThrow({ where: { id: res.json().id } })).toMatchObject({ organizationId: near.orgId });
    expect(await prisma.costCentre.count({ where: { organizationId: far.orgId, code } })).toBe(1);
  });
});

describe('identifiers and clinic-wide actions reached by hand', () => {
  // Each of these lacks an ordinary near control -- a model this harness has
  // not configured, a file upload, an action over the whole clinic -- so each
  // asserts the far refusal and the near effect side by side.
  beforeAll(async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { organizationId: near.orgId, role: 'admin' as never } });
    for (const slug of ['accountant', 'cfo', 'hr_manager', 'radiology_technician', 'biomedical_engineer', 'procurement_manager', 'medical_records_officer', 'cashier', 'radiologist']) {
      const role = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug } });
      if (!(await prisma.userAccessRole.findFirst({ where: { userId: admin.id, roleId: role.id } }))) await prisma.userAccessRole.create({ data: { userId: admin.id, roleId: role.id } });
    }
  });
  const reportWithFile = async (t: Tenant) => {
    const text = `${tagOf(t)} report bytes ${++seq}`;
    const storageKey = await saveUpload(Buffer.from(text), 'scan.png');
    return { id: (await prisma.reportUpload.create({ data: { patientId: t.patientId, uploadedById: 'x', type: 'report', storageKey } })).id, text };
  };

  it("opens a shift and saves a template in the caller's own clinic, and shows only its own open shift", async () => {
    // Nothing here takes an id: the clinic comes from the caller alone.
    const farShift = await prisma.cashierShift.create({ data: { organizationId: far.orgId, cashierId: `far-cashier-${++seq}`, cashierName: `${MARKER} cashier`, openingFloatBdt: 1 } });
    const opened = await call('POST', '/cashier/shifts', 'admin', { openingFloatBdt: 250 });
    expect(opened.statusCode, opened.body).toBe(201);
    expect((await prisma.cashierShift.findUniqueOrThrow({ where: { id: opened.json().id } })).organizationId).toBe(near.orgId);
    const current = await call('GET', '/cashier/shifts/current', 'admin');
    expect(current.json().shift.id).toBe(opened.json().id);
    expect(current.body).not.toContain(MARKER);
    await prisma.cashierShift.deleteMany({ where: { id: { in: [opened.json().id, farShift.id] } } });

    const t = await call('POST', '/imaging/templates', 'admin', { modality: 'mri', name: `Own template ${++seq}`, findings: 'f', impression: 'i' });
    expect(t.statusCode, t.body).toBe(201);
    expect((await prisma.reportTemplate.findUniqueOrThrow({ where: { id: t.json().id } })).organizationId).toBe(near.orgId);
  });

  it('merges patients only within the clinic, in either direction', async () => {
    // The by-id case merges two far patients; this one crosses: a far patient
    // into a near one would steal its records, a near one into a far one would
    // give them away.
    const mine = await patientIn(near);
    const theirs = await patientIn(far);
    const note = await prisma.clinicalNote.create({ data: { organizationId: far.orgId, patientId: theirs, kind: 'progress', body: `${MARKER} note`, authorId: 'x', authorName: 'x' } });
    for (const [from, into] of [[theirs, mine], [mine, theirs]]) {
      const res = await call('POST', `/patients/${from}/merge`, 'admin', { intoId: into, reason: 'crossing' });
      expect(res.statusCode, res.body).toBe(404);
      expect(res.body).not.toContain(MARKER);
    }
    expect(await prisma.patient.count({ where: { id: { in: [mine, theirs] } } })).toBe(2);
    expect((await prisma.clinicalNote.findUniqueOrThrow({ where: { id: note.id } })).patientId).toBe(theirs);
    expect((await call('POST', `/patients/${mine}/merge`, 'admin', { intoId: await patientIn(near), reason: 'own clinic' })).statusCode).toBe(200);
  });

  it("serves a report's file only to its own clinic", async () => {
    const [mine, theirs] = [await reportWithFile(near), await reportWithFile(far)];
    const own = await call('GET', `/reports/${mine.id}/file`, 'admin');
    expect(own.statusCode).toBe(200);
    expect(own.body).toContain(mine.text);
    const other = await call('GET', `/reports/${theirs.id}/file`, 'admin');
    expect(other.statusCode).toBe(404);
    expect(other.body).not.toContain(MARKER);
  });

  it("refuses to run or review an extraction of another clinic's report", async () => {
    const [mine, theirs] = [await reportWithFile(near), await reportWithFile(far)];
    // No vision model is configured here: the near run gets past tenancy and is read by the on-server OCR.
    expect((await call('POST', `/reports/${mine.id}/extraction`, 'admin')).statusCode).not.toBe(404);
    expect((await call('POST', `/reports/${theirs.id}/extraction`, 'admin')).statusCode).toBe(404);
    const values = new Map<string, string>();
    for (const r of [mine, theirs]) {
      // The near run above left an extraction of its own; one report has one extraction.
      await prisma.reportExtraction.deleteMany({ where: { reportId: r.id } });
      const e = await prisma.reportExtraction.create({ data: { reportId: r.id, status: 'extracted', values: { create: [{ analyte: 'Hb', value: '12', sortOrder: 0 }] } }, include: { values: true } });
      values.set(r.id, e.values[0]!.id);
    }
    const review = (id: string) => call('PATCH', `/reports/${id}/extraction`, 'admin', { values: [{ id: values.get(id), value: '99', confirmed: true }] });
    expect((await review(mine.id)).statusCode).toBe(200);
    expect((await review(theirs.id)).statusCode).toBe(404);
    expect((await prisma.reportValue.findUniqueOrThrow({ where: { id: values.get(theirs.id)! } })).value).toBe('12');
  });

  it("gives the AI assistant and the scribe no context from another clinic's patient", async () => {
    for (const url of ['/ai/chat', '/ai/scribe']) {
      const body = (patientId: string) => (url === '/ai/chat' ? { message: 'summarise this patient', patientId } : { patientId, chiefComplaint: 'Fever for three days' });
      const theirs = await call('POST', url, 'doctor', body(far.patientId));
      expect(theirs.statusCode, theirs.body).toBe(200);
      expect(theirs.body, url).not.toContain(MARKER);
      expect((await call('POST', url, 'doctor', body(near.patientId))).statusCode).toBe(200);
    }
    // Without a model the chat answers from the record, so the near patient's own context shows.
    const own = (await call('POST', '/ai/chat', 'doctor', { message: 'summarise this patient', patientId: near.patientId })).json() as { reply: string; source: string };
    if (!own.source.includes('(')) expect(own.reply).toContain((await prisma.patient.findUniqueOrThrow({ where: { id: near.patientId } })).name);
  });

  it("lists only the caller's clinic's slots, whichever doctor is asked for", async () => {
    const theirs = await prisma.appointmentSlot.create({ data: { organizationId: far.orgId, doctorId: far.doctorId, chamberId: far.chamberId, startsAt: new Date(Date.now() + 3_600_000), endsAt: new Date(Date.now() + 5_400_000) } });
    const res = await call('GET', `/appointment-slots?doctorId=${far.doctorId}`, 'admin');
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain(theirs.id);
    const mine = await prisma.appointmentSlot.create({ data: { organizationId: near.orgId, doctorId: near.doctorId, chamberId: near.chamberId, startsAt: new Date(Date.now() + 3_600_000), endsAt: new Date(Date.now() + 5_400_000) } });
    expect((await call('GET', `/appointment-slots?doctorId=${near.doctorId}`, 'admin')).body).toContain(mine.id);
  });

  it("attaches an image only to the caller's clinic's study", async () => {
    const study = async (t: Tenant) => (await prisma.imagingOrder.create({ data: { organizationId: t.orgId, patientId: t.patientId, modality: 'xray', studyName: `${tagOf(t)} film`, status: 'performed', orderedById: 'x', orderedByName: 'Dr' } })).id;
    const upload = (id: string) => {
      const boundary = `----xt${++seq}`;
      const payload = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="film.png"\r\nContent-Type: image/png\r\n\r\n`),
        Buffer.from('PNGBYTES'),
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      return app.inject({ method: 'POST', url: `/api/v1/imaging/orders/${id}/images`, payload, headers: { authorization: `Bearer ${near.tokens.admin}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
    };
    const [mine, theirs] = [await study(near), await study(far)];
    expect((await upload(mine)).statusCode).toBe(201);
    expect((await upload(theirs)).statusCode).toBe(404);
    expect(await prisma.imagingImage.count({ where: { imagingOrderId: theirs } })).toBe(0);
  });

  it("prepares payroll from the caller's own employees only", async () => {
    const [mine, theirs] = [await employeeIn(near, 'Payroll own'), await employeeIn(far, 'Payroll far')];
    const d = new Date();
    const period = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
    await prisma.payrollRun.deleteMany({ where: { organizationId: near.orgId, period } });
    const res = await call('POST', '/hr/payroll/runs', 'admin', { period });
    expect(res.statusCode, res.body).toBe(201);
    const slips = await prisma.payslip.findMany({ where: { runId: res.json().id }, select: { employeeId: true, employee: { select: { organizationId: true } } } });
    expect(slips.map((x) => x.employeeId)).toContain(mine);
    expect(slips.map((x) => x.employeeId)).not.toContain(theirs);
    expect(slips.every((x) => x.employee.organizationId === near.orgId)).toBe(true);
  });

  it("imports the caller's invoice payments only, and closes only the caller's books", async () => {
    const [mine, theirs] = await Promise.all([near, far].map((t) => prisma.invoicePayment.create({ data: { invoiceId: t.invoiceId, amountBdt: 77, method: 'cash' } })));
    const res = await call('POST', '/ledger/import-payments', 'admin');
    expect(res.statusCode, res.body).toBe(200);
    expect(await prisma.journalEntry.count({ where: { source: 'invoicePayment', sourceRef: mine!.id, organizationId: near.orgId } })).toBe(1);
    expect(await prisma.journalEntry.count({ where: { sourceRef: theirs!.id } })).toBe(0);

    await prisma.ledgerPeriod.upsert({ where: { organizationId: far.orgId }, create: { organizationId: far.orgId, closedThrough: new Date('2001-01-31T00:00:00Z'), closedById: 'x' }, update: {} });
    const read = await call('GET', '/ledger/period', 'admin');
    expect(read.statusCode).toBe(200);
    expect(read.body).not.toContain('2001-01-31');
    expect((await call('POST', '/ledger/period/close', 'admin', { through: '2001-02-28' })).statusCode).toBe(200);
    expect((await prisma.ledgerPeriod.findUniqueOrThrow({ where: { organizationId: far.orgId } })).closedThrough.toISOString().slice(0, 10)).toBe('2001-01-31');
  });

  it("expires the caller's own lapsed blood only", async () => {
    const lapsed = { expiresAt: new Date(Date.now() - 86_400_000) };
    const [mine, theirs] = [await unitIn(near, 'available', lapsed), await unitIn(far, 'available', lapsed)];
    expect((await call('POST', '/blood/units/expire', 'admin')).statusCode).toBe(200);
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id: mine } })).status).toBe('expired');
    expect((await prisma.bloodUnit.findUniqueOrThrow({ where: { id: theirs } })).status).toBe('available');
  });

  it("reads and writes only the caller's settings, theme and feature flags", async () => {
    await prisma.organization.update({ where: { id: far.orgId }, data: { themeTokens: { brand: MARKER }, featureFlags: { [MARKER]: true } } });
    for (const url of ['/admin/settings', '/admin/theme', '/admin/feature-flags']) {
      const res = await call('GET', url, 'admin');
      expect(res.statusCode, url).toBe(200);
      expect(res.body, url).not.toContain(MARKER);
    }
    expect((await call('PUT', '/admin/theme', 'admin', { tokens: { brand: 'OWN' } })).statusCode).toBe(200);
    expect((await call('PUT', '/admin/feature-flags', 'admin', { flags: { ownFlag: true } })).statusCode).toBe(200);
    expect((await call('PUT', '/admin/settings', 'admin', { settings: { org: { tagline: 'OWN' } } })).statusCode).toBe(200);
    const farNow = await prisma.organization.findUniqueOrThrow({ where: { id: far.orgId } });
    expect(farNow.themeTokens).toEqual({ brand: MARKER });
    expect(farNow.featureFlags).toEqual({ [MARKER]: true });
    expect(JSON.stringify(farNow.settings ?? {})).not.toContain('"tagline":"OWN"');
  });

  it("reads drug catalogue aggregates, blood stock and policies of the caller's clinic only", async () => {
    // A far drug whose every field is the marker, so a list, a class, a price or a count from it shows.
    await prisma.drug.create({ data: { organizationId: far.orgId, name: `${MARKER} Brand ${++seq}`, generic: MARKER, strength: '1mg', form: 'tablet', manufacturer: MARKER, drugClass: MARKER, priceBdt: 1 } });
    await unitIn(far, 'available', { bloodGroup: 'AB-', component: `${MARKER}` });
    await prisma.leavePolicy.upsert({ where: { organizationId_kind: { organizationId: far.orgId, kind: 'casual' } }, create: { organizationId: far.orgId, kind: 'casual', daysPerYear: 97 }, update: { daysPerYear: 97 } });
    for (const url of ['/drugs/classes', '/drugs/prices', '/drugs/favorites', '/drugs/stats', `/drugs/lookup?name=${encodeURIComponent(MARKER)}`, '/blood/stock', '/hr/leave-policy', '/subscription-status']) {
      const res = await call('GET', url, url.startsWith('/drugs') ? 'doctor' : 'admin');
      expect([200, 404], `${url}: ${res.body.slice(0, 200)}`).toContain(res.statusCode);
      expect(res.body, url).not.toContain(MARKER);
      if (url === '/hr/leave-policy') expect(res.body).not.toContain('97');
    }
    expect((await call('PUT', '/hr/leave-policy', 'admin', { policy: [{ kind: 'casual', daysPerYear: 11 }] })).statusCode).toBe(200);
    expect((await prisma.leavePolicy.findUniqueOrThrow({ where: { organizationId_kind: { organizationId: far.orgId, kind: 'casual' } } })).daysPerYear).toBe(97);
  });

  it("creates each clinic record in the caller's clinic", async () => {
    const creates: Array<[string, unknown, (id: string) => Promise<{ organizationId: string } | null>]> = [
      ['/equipment', { name: `Own monitor ${++seq}` }, (id) => prisma.equipment.findUnique({ where: { id } })],
      ['/blood/fridges', { name: `Own fridge ${++seq}`, kind: 'platelets' }, (id) => prisma.bloodFridge.findUnique({ where: { id } })],
      ['/theatres', { name: `Own OT ${++seq}` }, (id) => prisma.theatre.findUnique({ where: { id } })],
      ['/procurement/suppliers', { name: `Own supplier ${++seq}` }, (id) => prisma.supplier.findUnique({ where: { id } })],
      ['/ledger/accounts', { code: `9${++seq}`, name: 'Own account', type: 'expense' }, (id) => prisma.ledgerAccount.findUnique({ where: { id } })],
    ];
    for (const [url, body, find] of creates) {
      const res = await call('POST', url, 'admin', body);
      expect(res.statusCode, `${url}: ${res.body}`).toBe(201);
      expect((await find(res.json().id))?.organizationId, url).toBe(near.orgId);
    }
  });
});

describe("the caller's own clinic and own account, where nothing in the request names either", () => {
  // The endpoints the harness had never sent a request to. Most take no
  // identifier: the clinic comes from the session. What can still go wrong is
  // an identifier inside the body, a list that forgets its filter, or a write
  // keyed by something the other clinic also has -- so the far clinic holds a
  // row of each kind first, and is re-read afterwards.
  const phone = () => `013${String(Date.now()).slice(-5)}${String(++seq % 1000).padStart(3, '0')}`;
  // From the token, not by looking for "the clinic's admin": the first case
  // below creates a second one, and a query for either would pick at random.
  const userOf = (t: Tenant, role: 'admin' | 'doctor') => (app.jwt.decode(t.tokens[role]) as { sub: string }).sub;
  const upload = (url: string, role: 'admin' | 'doctor' | 'patient', bytes = 'PNGBYTES') => {
    const boundary = `----own${++seq}`;
    const payload = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="pic.png"\r\nContent-Type: image/png\r\n\r\n`),
      Buffer.from(bytes),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    return app.inject({ method: 'POST', url: `/api/v1${url}`, payload, headers: { authorization: `Bearer ${near.tokens[role]}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  };
  const keyOf = (url: string) => decodeURIComponent(url.split('/avatars/')[1]!);

  it("creates staff, doctors, drugs, prices, donors, patients and roles in the caller's clinic", async () => {
    const before = {
      users: await prisma.user.count({ where: { organizationId: far.orgId } }),
      drugs: await prisma.drug.count({ where: { organizationId: far.orgId } }),
      services: await prisma.serviceItem.count({ where: { organizationId: far.orgId } }),
      donors: await prisma.bloodDonor.count({ where: { organizationId: far.orgId } }),
      patients: await prisma.patient.count({ where: { organizationId: far.orgId } }),
      roles: await prisma.accessRole.count({ where: { organizationId: far.orgId } }),
      chambers: await prisma.chamber.count({ where: { organizationId: far.orgId } }),
    };
    const org = async (found: Promise<{ organizationId: string | null } | null>) => (await found)?.organizationId;

    const doctor = await call('POST', '/admin/doctors', 'admin', { name: 'Own Doctor Two', phone: phone(), password: 'secret-pass-1', specialty: 'Medicine', bmdc: 'A-1' });
    expect(doctor.statusCode, doctor.body).toBe(201);
    expect(await org(prisma.user.findUnique({ where: { id: doctor.json().userId } }))).toBe(near.orgId);

    const staff = await call('POST', '/admin/staff', 'admin', { name: 'Own Staff Two', phone: phone(), password: 'secret-pass-1', role: 'admin' });
    expect(staff.statusCode, staff.body).toBe(201);
    expect(await org(prisma.user.findUnique({ where: { id: staff.json().id } }))).toBe(near.orgId);

    const drug = await call('POST', '/admin/drugs', 'admin', { name: `Own Brand ${++seq}`, generic: 'Ownamol', strength: '5mg', form: 'tablet', manufacturer: 'Own Pharma', organizationId: far.orgId });
    expect(drug.statusCode, drug.body).toBe(201);
    expect(await org(prisma.drug.findUnique({ where: { id: drug.json().id } }))).toBe(near.orgId);

    // The same code the other clinic already uses: unique per clinic, not across them.
    const code = `SVC${++seq}`;
    await prisma.serviceItem.create({ data: { organizationId: far.orgId, code, name: `${MARKER} service` } });
    const service = await call('POST', '/billing/services', 'admin', { code, name: 'Own service', priceBdt: 100 });
    expect(service.statusCode, service.body).toBe(200);
    expect(service.body).not.toContain(MARKER);
    expect(await org(prisma.serviceItem.findUnique({ where: { id: service.json().id } }))).toBe(near.orgId);

    const donor = await call('POST', '/admin/blood/donors', 'admin', { name: 'Own Donor', mobile: phone(), bloodGroup: 'O+', organizationId: far.orgId });
    expect(donor.statusCode, donor.body).toBe(201);
    expect(await org(prisma.bloodDonor.findUnique({ where: { id: donor.json().id } }))).toBe(near.orgId);

    const patient = await call('POST', '/patients', 'admin', { name: 'Own Registered', age: 30, sex: 'F', blood: 'A+', phone: phone(), organizationId: far.orgId });
    expect(patient.statusCode, patient.body).toBe(201);
    expect(await org(prisma.patient.findUnique({ where: { id: patient.json().id } }))).toBe(near.orgId);

    const role = await call('POST', '/admin/roles', 'admin', { name: `Own role ${++seq}`, permissions: ['patient:read'] });
    expect(role.statusCode, role.body).toBe(201);
    expect(await org(prisma.accessRole.findUnique({ where: { id: role.json().id } }))).toBe(near.orgId);

    const orgDoctor = await call('POST', '/org/doctors', 'owner', { name: 'Own Org Doctor', phone: phone(), password: 'secret-pass-1', specialty: 'Surgery', chamber: { name: 'Own new chamber', city: 'Dhaka', address: 'Road 2', schedule: 'Daily 9-5' } });
    expect(orgDoctor.statusCode, orgDoctor.body).toBe(201);
    expect(await org(prisma.chamber.findUnique({ where: { id: orgDoctor.json().chambers[0].id } }))).toBe(near.orgId);

    const renamed = await call('PATCH', '/admin/organization', 'admin', { supportPhone: '01700000000', id: far.orgId, organizationId: far.orgId });
    expect(renamed.statusCode, renamed.body).toBe(200);
    expect(renamed.json().id).toBe(near.orgId);
    expect((await prisma.organization.findUniqueOrThrow({ where: { id: far.orgId } })).supportPhone).not.toBe('01700000000');

    expect({
      users: await prisma.user.count({ where: { organizationId: far.orgId } }),
      drugs: await prisma.drug.count({ where: { organizationId: far.orgId } }),
      services: await prisma.serviceItem.count({ where: { organizationId: far.orgId } }),
      donors: await prisma.bloodDonor.count({ where: { organizationId: far.orgId } }),
      patients: await prisma.patient.count({ where: { organizationId: far.orgId } }),
      roles: await prisma.accessRole.count({ where: { organizationId: far.orgId } }),
      chambers: await prisma.chamber.count({ where: { organizationId: far.orgId } }),
    }).toEqual({ ...before, services: before.services + 1 });
  });

  it("invites an assistant only for the caller's own doctor and chambers", async () => {
    const invite = (url: string, role: 'admin' | 'doctor', extra: Record<string, unknown>) =>
      call('POST', url, role, { name: 'Invited', phone: phone(), perms: [], chamberIds: [near.chamberId], ...extra });
    const stored = async (res: { json: () => { inviteToken: string } }) => prisma.assistantInvite.findUniqueOrThrow({ where: { token: res.json().inviteToken } });

    const own = await invite('/admin/staff/invites', 'admin', { doctorId: near.doctorId });
    expect(own.statusCode, own.body).toBe(201);
    expect(await stored(own)).toMatchObject({ organizationId: near.orgId, doctorId: near.doctorId });
    expect((await invite('/admin/staff/invites', 'admin', { doctorId: far.doctorId })).statusCode).toBe(404);

    const byDoctor = await invite('/assistants/invites', 'doctor', {});
    expect(byDoctor.statusCode, byDoctor.body).toBe(200);
    expect(await stored(byDoctor)).toMatchObject({ organizationId: near.orgId, doctorId: near.doctorId });

    // An invite carries the chambers the assistant will work in, and accepting
    // it makes the first of them the assistant's working chamber.
    const invites = await prisma.assistantInvite.count();
    for (const [url, role, extra] of [['/admin/staff/invites', 'admin', { doctorId: near.doctorId }], ['/assistants/invites', 'doctor', {}]] as const) {
      const res = await invite(url, role, { ...extra, chamberIds: [near.chamberId, far.chamberId] });
      expect(res.statusCode, `${url}: ${res.body}`).toBe(404);
      expect(res.body).not.toContain(MARKER);
    }
    expect(await prisma.assistantInvite.count()).toBe(invites);
  });

  it("lists the caller's chambers, donor contacts and email log only", async () => {
    for (const t of [near, far]) {
      await prisma.bloodContactSubmission.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} asker`, mobile: '01700000001', subject: `${tagOf(t)} subject`, message: `${tagOf(t)} message` } });
      await prisma.bloodEmailLog.create({ data: { organizationId: t.orgId, kind: 'contact', toAddress: `${tagOf(t).toLowerCase()}@example.test`, subject: `${tagOf(t)} mail` } });
    }
    for (const [url, role, own] of [['/chambers', 'admin', 'OWN Chamber'], ['/admin/blood/contacts', 'admin', 'OWN asker'], ['/admin/blood/email-logs', 'admin', 'OWN mail']] as const) {
      const res = await call('GET', url, role);
      expect(res.statusCode, `${url}: ${res.body}`).toBe(200);
      expect(res.body, url).toContain(own);
      expect(res.body, url).not.toContain(MARKER);
      expect(res.body.toLowerCase(), url).not.toContain(MARKER.toLowerCase());
    }
  });

  it("edits, lists the history of and reverts only the caller's content, under a key both clinics use", async () => {
    const key = `shared.key.${++seq}`;
    const theirs = await prisma.contentEntry.create({ data: { organizationId: far.orgId, locale: 'en', key, value: `${MARKER} copy`, version: 7 } });
    await prisma.organization.update({ where: { id: far.orgId }, data: { settings: { [`cmsHistory:en:${key}`]: [{ version: 6, value: `${MARKER} old copy`, savedAt: new Date().toISOString() }] } } });

    for (const value of ['Own copy one', 'Own copy two']) {
      const put = await call('PUT', `/admin/content/${key}`, 'admin', { locale: 'en', value });
      expect(put.statusCode, put.body).toBe(200);
      expect(put.json().entry.organizationId).toBe(near.orgId);
    }
    const history = await call('GET', `/admin/content/${key}/history?locale=en`, 'admin');
    expect(history.statusCode).toBe(200);
    expect(history.body).toContain('Own copy one');
    expect(history.body).not.toContain(MARKER);
    expect(history.json().currentVersion).toBe(2);

    // The other clinic's revision 6 is not this clinic's to revert to.
    expect((await call('POST', `/admin/content/${key}/revert`, 'admin', { locale: 'en', version: 6 })).statusCode).toBe(404);
    const reverted = await call('POST', `/admin/content/${key}/revert`, 'admin', { locale: 'en', version: 1 });
    expect(reverted.statusCode, reverted.body).toBe(200);
    expect(reverted.json().entry.value).toBe('Own copy one');
    expect(await prisma.contentEntry.findUniqueOrThrow({ where: { id: theirs.id } })).toMatchObject({ value: `${MARKER} copy`, version: 7 });
  });

  it("stores a logo, a signature and an avatar under the caller's clinic, and serves each only there", async () => {
    const farKey = await saveUpload(Buffer.from(`${MARKER} logo bytes`), 'far-logo.png');
    await changeFarSettings({ 'logo:org': farKey });

    const logo = await upload('/org/logo', 'admin', 'OWN LOGO');
    const signature = await upload('/doctor/profile/signature', 'doctor', 'OWN SIGNATURE');
    const avatar = await upload('/doctor/profile/avatar', 'doctor', 'OWN AVATAR');
    const patientAvatar = await upload(`/patients/${near.patientId}/avatar`, 'admin', 'OWN FACE');
    for (const res of [logo, signature, avatar, patientAvatar]) expect(res.statusCode, res.body).toBe(200);
    const urls = [logo.json().logoUrl, signature.json().signatureUrl, avatar.json().avatarUrl, patientAvatar.json().avatarUrl] as string[];

    const nearSettings = JSON.stringify((await prisma.organization.findUniqueOrThrow({ where: { id: near.orgId } })).settings);
    const farSettings = (await prisma.organization.findUniqueOrThrow({ where: { id: far.orgId } })).settings as Record<string, unknown>;
    for (const url of urls) {
      expect(nearSettings).toContain(keyOf(url));
      expect(JSON.stringify(farSettings)).not.toContain(keyOf(url));
      expect((await call('GET', url.replace('/api/v1', ''), 'admin')).statusCode).toBe(200);
    }
    expect(farSettings['logo:org']).toBe(farKey);

    const other = await call('GET', `/avatars/${encodeURIComponent(farKey)}`, 'admin');
    expect(other.statusCode).toBe(404);
    expect(other.body).not.toContain(MARKER);

    // A patient's picture and report go to a patient of the caller's clinic, or nowhere.
    expect((await upload(`/patients/${far.patientId}/avatar`, 'admin')).statusCode).toBe(404);
    expect((await upload(`/patients/${far.patientId}/reports`, 'admin')).statusCode).toBe(404);
    const reports = await prisma.reportUpload.count({ where: { patientId: far.patientId } });
    const report = await upload(`/patients/${near.patientId}/reports`, 'admin');
    expect(report.statusCode, report.body).toBeLessThan(300);
    expect(await prisma.reportUpload.count({ where: { patientId: far.patientId } })).toBe(reports);
    expect(JSON.stringify((await prisma.organization.findUniqueOrThrow({ where: { id: far.orgId } })).settings)).not.toContain(`avatar:patient:${far.patientId}`);
  });

  it("keeps two-factor, push tokens and preferences on the caller's own account", async () => {
    const [mine, theirs] = [userOf(near, 'admin'), userOf(far, 'admin')];
    await prisma.userTwoFactor.upsert({ where: { userId: theirs }, create: { userId: theirs, secret: 'FARSECRETFARSECRET', enabled: true }, update: { secret: 'FARSECRETFARSECRET', enabled: true } });
    await prisma.userTwoFactor.deleteMany({ where: { userId: mine } });
    await prisma.pushToken.create({ data: { userId: theirs, orgId: far.orgId, token: `far-device-${Date.now()}-${++seq}`, platform: 'android' } });

    expect((await call('GET', '/auth/2fa/status', 'admin')).json()).toEqual({ enabled: false, configured: false });
    const setup = await call('POST', '/auth/2fa/setup', 'admin');
    expect(setup.statusCode, setup.body).toBe(200);
    expect(setup.body).not.toContain('FARSECRETFARSECRET');
    expect((await prisma.userTwoFactor.findUniqueOrThrow({ where: { userId: mine } })).enabled).toBe(false);
    // A wrong code changes nobody's enrolment, the caller's included. Turning
    // off what is not on is a no-op, whoever's id rides along in the body.
    expect((await call('POST', '/auth/2fa/enable', 'admin', { code: '000000', userId: theirs })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await call('POST', '/auth/2fa/disable', 'admin', { code: '000000', userId: theirs })).json()).toEqual({ ok: true, enabled: false });
    expect(await prisma.userTwoFactor.findUniqueOrThrow({ where: { userId: theirs } })).toMatchObject({ secret: 'FARSECRETFARSECRET', enabled: true });
    expect((await prisma.userTwoFactor.findUniqueOrThrow({ where: { userId: mine } })).enabled).toBe(false);

    // PushToken has no key to its user or clinic, so rows outlive both: the
    // token is unique to this run, and both are removed below.
    const token = `own-device-${Date.now()}-${++seq}`;
    expect((await call('POST', '/me/push-token', 'admin', { token, platform: 'android', userId: theirs, orgId: far.orgId })).statusCode).toBe(200);
    expect(await prisma.pushToken.findFirstOrThrow({ where: { token } })).toMatchObject({ userId: mine, orgId: near.orgId });
    expect(await prisma.pushToken.count({ where: { userId: theirs } })).toBe(1);

    expect((await call('PUT', '/assistants/prefs', 'assistant', { printToken: false })).statusCode).toBe(200);
    expect((await call('GET', '/assistants/prefs', 'assistant')).json().printToken).toBe(false);
    expect((await call('PUT', '/doctor/settings', 'doctor', { worksWithoutAssistant: true })).statusCode).toBe(200);
    expect((await prisma.doctorProfile.findUniqueOrThrow({ where: { id: near.doctorId } })).worksWithoutAssistant).toBe(true);
    expect((await prisma.doctorProfile.findUniqueOrThrow({ where: { id: far.doctorId } })).worksWithoutAssistant).toBe(false);
    const farSettings = JSON.stringify((await prisma.organization.findUniqueOrThrow({ where: { id: far.orgId } })).settings);
    expect(farSettings).not.toContain(token);
    expect(farSettings).not.toContain(`assistant:${near.assistantUserId}`);
    await prisma.pushToken.deleteMany({ where: { userId: { in: [mine, theirs] } } });
  });

  it("announces to the caller's clinic only", async () => {
    const theirs = await prisma.notification.count({ where: { user: { organizationId: far.orgId } } });
    const res = await call('POST', '/org/announcements', 'admin', { title: 'Own notice', message: 'Clinic closes early' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().sent).toBe(await prisma.user.count({ where: { organizationId: near.orgId, active: true } }));
    expect(await prisma.notification.count({ where: { user: { organizationId: far.orgId } } })).toBe(theirs);
    expect(await prisma.notification.count({ where: { text: 'Own notice', user: { organizationId: far.orgId } } })).toBe(0);
  });

  it("opens a teleconsult for the caller's clinic's appointment only", async () => {
    const [mine, theirs] = [await appointmentIn(near), await appointmentIn(far)];
    const own = await call('GET', `/appointments/${mine}/teleconsult`, 'doctor');
    expect(own.statusCode, own.body).toBe(200);
    const other = await call('GET', `/appointments/${theirs}/teleconsult`, 'doctor');
    expect(other.statusCode).toBe(404);
    expect(other.body).not.toContain(MARKER);
  });

  it("starts a subscription payment for the caller's clinic", async () => {
    const plan = await prisma.subscriptionPlan.create({ data: { name: `XT plan ${++seq}`, priceBdt: 1234 } });
    try {
      const res = await call('POST', '/billing/pay', 'admin', { planId: plan.id, gateway: 'bkash', organizationId: far.orgId });
      expect(res.statusCode, res.body).toBeLessThan(600);
      const rows = await prisma.payment.findMany({ where: { planId: plan.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.organizationId).toBe(near.orgId);
    } finally {
      await prisma.payment.deleteMany({ where: { planId: plan.id } });
      await prisma.subscriptionPlan.delete({ where: { id: plan.id } });
    }
  });

  it('reads or imports a shared record only while its code stands', async () => {
    // Crossing clinics is what a record share is for; what must hold is that
    // a code the patient withdrew, or one that ran out, opens nothing.
    const share = (extra: Record<string, unknown>) =>
      prisma.patientRecordShare.create({
        data: { sourceOrgId: far.orgId, sourcePatientId: far.patientId, shareCode: `XT${++seq}${Math.random().toString(36).slice(2, 10).toUpperCase()}`, expiresAt: new Date(Date.now() + 86_400_000), createdById: 'x', createdByName: 'x', ...extra },
      });
    const patients = await prisma.patient.count({ where: { organizationId: near.orgId } });
    for (const dead of [await share({ revokedAt: new Date() }), await share({ expiresAt: new Date(Date.now() - 1000) })]) {
      const looked = await call('GET', `/record-shares/lookup?code=${dead.shareCode}`, 'doctor');
      expect(looked.statusCode, looked.body).toBeGreaterThanOrEqual(400);
      expect(looked.body).not.toContain(MARKER);
      const imported = await call('POST', '/record-shares/import', 'doctor', { code: dead.shareCode });
      expect(imported.statusCode, imported.body).toBeGreaterThanOrEqual(400);
      expect(imported.body).not.toContain(MARKER);
    }
    expect(await prisma.patient.count({ where: { organizationId: near.orgId } })).toBe(patients);

    const live = await share({});
    expect((await call('GET', `/record-shares/lookup?code=${live.shareCode}`, 'doctor')).statusCode).toBe(200);
    const imported = await call('POST', '/record-shares/import', 'doctor', { code: live.shareCode });
    expect(imported.statusCode, imported.body).toBe(200);
    expect((await prisma.patient.findUniqueOrThrow({ where: { id: imported.json().patientId } })).organizationId).toBe(near.orgId);
    // The source clinic's patient is copied, never moved.
    expect((await prisma.patient.findUniqueOrThrow({ where: { id: far.patientId } })).organizationId).toBe(far.orgId);
  });
});

/** Sets keys on the far clinic's settings without disturbing what other cases put there. */
async function changeFarSettings(patch: Record<string, unknown>) {
  const now = ((await prisma.organization.findUniqueOrThrow({ where: { id: far.orgId } })).settings ?? {}) as Record<string, unknown>;
  await prisma.organization.update({ where: { id: far.orgId }, data: { settings: { ...now, ...patch } as never } });
}

describe('a credit note is decided only on its own invoice', () => {
  it("refuses the other clinic's pending note named under the caller's own invoice", async () => {
    const mine = await prisma.invoice.create({ data: { organizationId: near.orgId, patientId: near.patientId, number: `XT-OWN-${++seq}`, status: 'issued', subtotalBdt: 900, totalBdt: 900 } });
    const theirs = await prisma.invoice.create({ data: { organizationId: far.orgId, patientId: far.patientId, number: `XT-FAR-${++seq}`, status: 'issued', subtotalBdt: 900, totalBdt: 900 } });
    const note = await prisma.creditNote.create({ data: { organizationId: far.orgId, invoiceId: theirs.id, number: `CN-FAR-${seq}`, amountBdt: 100, reason: `${MARKER} credit`, status: 'pending', issuedById: 'someone-else', issuedByName: 'x' } });
    for (const step of ['approve', 'reject']) {
      const res = await call('POST', `/invoices/${mine.id}/credit-notes/${note.id}/${step}`, 'admin', step === 'reject' ? { note: 'crossing' } : {});
      expect(res.statusCode, step).toBe(404);
      expect(res.body).not.toContain(MARKER);
    }
    expect((await prisma.creditNote.findUniqueOrThrow({ where: { id: note.id } })).status).toBe('pending');
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: mine.id } })).totalBdt).toBe(900);
  });
});


describe('branches stay with their clinic', () => {
  const branchIn = async (t: Tenant) =>
    (await prisma.branch.create({ data: { organizationId: t.orgId, name: `${tagOf(t)} branch ${Date.now()}${++seq}` } })).id;

  it("renames, closes and makes default only the caller's own clinic's branch", async () => {
    const theirs = await branchIn(far);
    const mine = await branchIn(near);
    for (const payload of [{ name: 'Renamed' }, { active: false }, { isDefault: true }]) {
      expect((await call('PATCH', `/branches/${theirs}`, 'admin', payload)).statusCode).toBe(404);
    }
    const after = await prisma.branch.findUniqueOrThrow({ where: { id: theirs } });
    expect([after.name.startsWith(MARKER), after.active, after.isDefault]).toEqual([true, true, false]);
    expect((await call('PATCH', `/branches/${mine}`, 'admin', { name: `OWN renamed ${++seq}` })).statusCode).toBe(200);
  });

  it("reads and sets only the caller's own clinic's staff, and only onto its own branches", async () => {
    const mine = await branchIn(near);
    const theirs = await branchIn(far);
    expect((await call('GET', `/users/${far.assistantUserId}/branches`, 'admin')).statusCode).toBe(404);
    expect((await call('PUT', `/users/${far.assistantUserId}/branches`, 'admin', { branchIds: [] })).statusCode).toBe(404);
    expect((await call('PUT', `/users/${near.assistantUserId}/branches`, 'admin', { branchIds: [theirs] })).statusCode).toBe(404);
    expect(await prisma.userBranch.count({ where: { OR: [{ userId: far.assistantUserId }, { branchId: theirs }] } })).toBe(0);
    expect((await call('PUT', `/users/${near.assistantUserId}/branches`, 'admin', { branchIds: [mine] })).statusCode).toBe(200);
    expect((await call('GET', `/users/${near.assistantUserId}/branches`, 'admin')).json().branchIds).toEqual([mine]);
    await prisma.userBranch.deleteMany({ where: { userId: near.assistantUserId } });
  });

  it("lists only the caller's own clinic's branches and assignments", async () => {
    const theirs = await branchIn(far);
    await prisma.userBranch.create({ data: { userId: far.assistantUserId, branchId: theirs } });
    const mine = await branchIn(near);
    for (const url of ['/branches', '/branches/mine', '/branches/assignments']) {
      const res = await call('GET', url, 'admin');
      expect(res.statusCode, url).toBe(200);
      expect(res.body, url).not.toContain(MARKER);
      expect(res.body, url).not.toContain(theirs);
      if (url !== '/branches/assignments') expect(res.body, url).toContain(mine);
    }
    await prisma.userBranch.deleteMany({ where: { userId: far.assistantUserId } });
  });

  it("creates a branch in the caller's own clinic whatever the body names", async () => {
    const name = `OWN created ${Date.now()}${++seq}`;
    const res = await call('POST', '/branches', 'admin', { name, organizationId: far.orgId });
    expect(res.statusCode, res.body).toBe(201);
    expect((await prisma.branch.findUniqueOrThrow({ where: { id: res.json().id } })).organizationId).toBe(near.orgId);
    expect(await prisma.branch.count({ where: { organizationId: far.orgId, name } })).toBe(0);
  });

  it("refuses the other clinic's branch as the one picked in the switcher", async () => {
    const theirs = await branchIn(far);
    const res = await app.inject({ method: 'GET', url: '/api/v1/theatres', headers: { authorization: `Bearer ${near.tokens.admin}`, 'x-branch-id': theirs } });
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain(MARKER);
  });
});

describe('analysers, the PACS and FHIR stay with their clinic', () => {
  it("revokes only the caller's own clinic's analyser, and lists none of the other's", async () => {
    const theirs = await prisma.analyserDevice.create({ data: { organizationId: far.orgId, name: `${MARKER} analyser`, keyHash: `xt-${Date.now()}-${++seq}`, keyPrefix: 'x', createdById: 'x' } });
    expect((await call('POST', `/interop/analysers/${theirs.id}/revoke`, 'admin')).statusCode).toBe(404);
    expect((await prisma.analyserDevice.findUniqueOrThrow({ where: { id: theirs.id } })).active).toBe(true);
    const list = await call('GET', '/interop/analysers', 'admin');
    expect(list.statusCode).toBe(200);
    expect(list.body).not.toContain(MARKER);
    const added = await call('POST', '/interop/analysers', 'admin', { name: 'OWN analyser', organizationId: far.orgId });
    expect(added.statusCode).toBe(201);
    expect((await prisma.analyserDevice.findUniqueOrThrow({ where: { id: added.json().id } })).organizationId).toBe(near.orgId);
  });

  it("an analyser's message cannot reach the other clinic's specimen", async () => {
    const added = (await call('POST', '/interop/analysers', 'admin', { name: 'OWN bench' })).json();
    const order = await prisma.labOrder.create({ data: { organizationId: far.orgId, patientId: far.patientId, orderedById: 'x' } });
    const accession = `XT-ACC-${Date.now()}-${++seq}`;
    await prisma.specimen.create({ data: { orderId: order.id, accession } });
    const msg = ['MSH|^~\\&|A|B|C|D|1||ORU^R01|X1|P|2.5.1', `OBR|1||${accession}`, 'OBX|1|NM|HGB||1|g/dL'].join('\r');
    const res = await app.inject({ method: 'POST', url: '/api/v1/integrations/analyser/results', headers: { authorization: `Device ${added.key}`, 'content-type': 'text/plain' }, payload: msg });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().refused[0].reason).toBe('unknown accession');
    expect(await prisma.labResult.count({ where: { orderId: order.id } })).toBe(0);
  });

  it("reads and sets only the caller's own clinic's PACS, and views only its own orders' studies", async () => {
    await prisma.pacsConnection.upsert({ where: { organizationId: far.orgId }, create: { organizationId: far.orgId, baseUrl: `https://${MARKER.toLowerCase()}.example`, password: MARKER, updatedById: 'x' }, update: {} });
    const mine = await call('GET', '/interop/pacs', 'admin');
    expect(mine.statusCode).toBe(200);
    expect(mine.body).not.toContain(MARKER);
    expect(mine.body.toLowerCase()).not.toContain(MARKER.toLowerCase());
    expect((await call('PUT', '/interop/pacs', 'admin', { baseUrl: 'http://127.0.0.1:9/dicom-web', organizationId: far.orgId })).statusCode).toBe(200);
    expect((await prisma.pacsConnection.findUniqueOrThrow({ where: { organizationId: far.orgId } })).password).toBe(MARKER);
    const theirs = await prisma.imagingOrder.create({ data: { organizationId: far.orgId, patientId: far.patientId, modality: 'xray', studyName: `${MARKER} study`, orderedById: 'x', orderedByName: 'x', studyInstanceUid: '1.2.3' } });
    for (const url of [`/imaging/orders/${theirs.id}/dicom/series`, `/imaging/orders/${theirs.id}/dicom/rendered/1.2/1.2.3`]) {
      const res = await call('GET', url, 'admin');
      expect(res.statusCode, url).toBe(404);
      expect(res.body, url).not.toContain(MARKER);
    }
  });

  it("serves FHIR for the caller's own clinic only", async () => {
    const u = await prisma.user.create({ data: { organizationId: near.orgId, phone: phone(), role: 'assistant', name: 'fhir client' } });
    await prisma.userAccessRole.create({ data: { userId: u.id, roleId: (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'interop_client' } })).id } });
    const token = app.jwt.sign({ sub: u.id, orgId: near.orgId, role: 'assistant' as never, name: 'fhir client' });
    const get = (url: string) => app.inject({ method: 'GET', url: `/api/v1/fhir/r4${url}`, headers: { authorization: `Bearer ${token}` } });
    expect((await get(`/Patient/${far.patientId}`)).statusCode).toBe(404);
    expect((await get(`/Patient/${near.patientId}`)).statusCode).toBe(200);
    // A name only a far-clinic patient carries: earlier cases leave near-clinic
    // rows carrying the marker too, legitimately the near clinic's own.
    const farName = `${MARKER} fhir-only ${Date.now()}${++seq}`;
    await prisma.patient.create({ data: { id: `P-XT-FHIR-${Date.now()}-${seq}`, organizationId: far.orgId, name: farName, init: 'FF', age: 30, sex: 'F', blood: 'O+', phone: phone() } });
    expect((await get(`/Patient?name=${encodeURIComponent(farName)}`)).json().total).toBe(0);
    for (const url of [...['Encounter', 'Observation', 'DiagnosticReport', 'MedicationRequest'].map((t) => `/${t}?patient=${far.patientId}`)]) {
      const res = await get(url);
      expect(res.statusCode, url).toBe(200);
      expect(res.json().total, url).toBe(0);
      expect(res.body, url).not.toContain(MARKER);
    }
    const meta = await app.inject({ method: 'GET', url: '/api/v1/fhir/r4/metadata' });
    expect(meta.statusCode).toBe(200);
  });
});
