import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { fhirRoutes } from '../../apps/api/src/routes/fhir.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Read-only FHIR R4. An account granted the Interoperability Client preset
 * reads its own clinic's patients and their encounters, observations, reports
 * and prescriptions, as FHIR; only signed-off records appear; another clinic's
 * patient is not found and its records never appear; an account without the
 * permission is refused.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
const stamp = `${Date.now()}`;
let seq = 0;
const MARK = 'ZZFAR';
const ids = { near: '', far: '', nearPatient: '', farPatient: '', released: '', held: '', draftRx: '', unsignedImaging: '' };
const tokens = { client: '', admin: '', farClient: '' };

async function clinicWithRecords(k: 'near' | 'far') {
  const tag = k === 'far' ? MARK : 'OWN';
  const org = await prisma.organization.create({ data: { slug: `fh-${k}-${stamp}`, name: `${tag} clinic`, timezone: 'Asia/Dhaka' } });
  const patient = await prisma.patient.create({ data: { id: `P-FH-${stamp}-${++seq}`, organizationId: org.id, name: `${tag} Rahima Begum`, init: 'RB', age: 34, sex: 'F', blood: 'B+', phone: `0144${stamp.slice(-6)}${seq}`, district: 'Dhaka' } });
  const chamber = await prisma.chamber.create({ data: { organizationId: org.id, name: `${tag} chamber`, city: 'Dhaka', address: 'x', schedule: 'x' } });
  await prisma.appointment.create({ data: { patientId: patient.id, doctorId: 'doc', chamberId: chamber.id, slotAt: new Date(), status: 'completed', initialDiagnosis: `${tag} fever` } });
  const ward = await prisma.ward.create({ data: { organizationId: org.id, name: `${tag} ward` } });
  const bed = await prisma.bed.create({ data: { organizationId: org.id, wardId: ward.id, label: 'B1', status: 'occupied' } });
  const adm = await prisma.admission.create({ data: { organizationId: org.id, patientId: patient.id, bedId: bed.id, wardId: ward.id, diagnosis: `${tag} pneumonia` } });
  await prisma.observation.create({ data: { organizationId: org.id, admissionId: adm.id, patientId: patient.id, respiratoryRate: 22, spo2: 94, onOxygen: false, systolicBp: 108, heartRate: 104, consciousness: 'A', temperature: 38.4, news2: 5, redFlag: false, recordedById: 'x', recordedByName: 'x' } });
  await prisma.vitalReading.create({ data: { patientId: patient.id, bp: '130/85', pulse: 80, weight: 61.5 } });
  const test = await prisma.labTest.create({ data: { organizationId: org.id, code: 'HGB', name: 'Haemoglobin', unit: 'g/dL' } });
  const released = await prisma.labOrder.create({ data: { organizationId: org.id, patientId: patient.id, orderedById: 'x', status: 'completed', verifiedAt: new Date(), deliveredAt: new Date() } });
  await prisma.labResult.create({ data: { orderId: released.id, testId: test.id, analyte: `${tag} Haemoglobin`, value: '10.9', numeric: 10.9, unit: 'g/dL', refLow: 12, refHigh: 15.5, abnormal: 'low', verifiedAt: new Date() } });
  const held = await prisma.labOrder.create({ data: { organizationId: org.id, patientId: patient.id, orderedById: 'x', status: 'resulted' } });
  await prisma.labResult.create({ data: { orderId: held.id, testId: test.id, analyte: 'UNRELEASED value', value: '99' } });
  await prisma.imagingOrder.create({ data: { organizationId: org.id, patientId: patient.id, modality: 'xray', studyName: `${tag} Chest PA`, orderedById: 'x', orderedByName: 'x', status: 'signed', signedAt: new Date(), impression: 'No active disease', studyInstanceUid: '1.2.3.4' } });
  const unsigned = await prisma.imagingOrder.create({ data: { organizationId: org.id, patientId: patient.id, modality: 'ct', studyName: 'UNSIGNED study', orderedById: 'x', orderedByName: 'x', status: 'reported', impression: 'draft' } });
  await prisma.prescription.create({ data: { patientId: patient.id, doctorId: 'doc', status: 'issued', issuedAt: new Date(), dx: `${tag} URTI`, lines: { create: [{ name: 'Napa', generic: 'Paracetamol', dose: '500 mg', timing: '1+1+1', duration: '5 days' }] } } });
  const draft = await prisma.prescription.create({ data: { patientId: patient.id, doctorId: 'doc', status: 'draft', lines: { create: [{ name: 'DRAFT drug', dose: 'x', timing: 'x', duration: 'x' }] } } });
  return { org: org.id, patient: patient.id, released: released.id, held: held.id, draft: draft.id, unsigned: unsigned.id };
}

async function account(orgId: string, preset: string | null, role: 'assistant' | 'admin') {
  const u = await prisma.user.create({ data: { organizationId: orgId, phone: `0133${stamp.slice(-6)}${++seq}`, role, name: 'fhir' } });
  if (preset) await prisma.userAccessRole.create({ data: { userId: u.id, roleId: (await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } })).id } });
  return app.jwt.sign({ sub: u.id, orgId, role: role as never, name: 'fhir' });
}

const get = (token: string, url: string) => app.inject({ method: 'GET', url: `/api/v1/fhir/r4${url}`, headers: { authorization: `Bearer ${token}` } });
const types = (bundle: { entry: Array<{ resource: { resourceType: string; id: string } }> }) => bundle.entry.map((e) => e.resource.id);

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => reply.status(typeof err.statusCode === 'number' ? err.statusCode : 500).send({ error: err.message }));
  await app.register(async (api) => fhirRoutes(api), { prefix: '/api/v1' });
  await app.ready();
  const near = await clinicWithRecords('near');
  const far = await clinicWithRecords('far');
  Object.assign(ids, { near: near.org, far: far.org, nearPatient: near.patient, farPatient: far.patient, released: near.released, held: near.held, draftRx: near.draft, unsignedImaging: near.unsigned });
  tokens.client = await account(near.org, 'interop_client', 'assistant');
  tokens.admin = await account(near.org, null, 'admin');
  tokens.farClient = await account(far.org, 'interop_client', 'assistant');
});

afterAll(async () => {
  await app?.close();
  for (const id of [ids.near, ids.far]) if (id) await deleteOrganization(id);
  await prisma.$disconnect();
});

describe('FHIR R4, read-only', () => {
  it('publishes a CapabilityStatement', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/fhir/r4/metadata' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/fhir\+json/);
    expect(res.json()).toMatchObject({ resourceType: 'CapabilityStatement', fhirVersion: '4.0.1' });
  });

  it('refuses an account without interop:read, a clinic administrator included', async () => {
    expect((await get(tokens.admin, `/Patient/${ids.nearPatient}`)).statusCode).toBe(403);
  });

  it("reads and searches the clinic's own patient", async () => {
    const p = await get(tokens.client, `/Patient/${ids.nearPatient}`);
    expect(p.statusCode).toBe(200);
    expect(p.json()).toMatchObject({ resourceType: 'Patient', id: ids.nearPatient, gender: 'female', telecom: [{ system: 'phone' }] });
    const byName = (await get(tokens.client, '/Patient?name=rahima')).json();
    expect(byName).toMatchObject({ resourceType: 'Bundle', type: 'searchset' });
    expect(types(byName)).toEqual([ids.nearPatient]);
    expect(types((await get(tokens.client, `/Patient?identifier=${ids.nearPatient}`)).json())).toEqual([ids.nearPatient]);
  });

  it("does not find another clinic's patient, by id or by search", async () => {
    const res = await get(tokens.client, `/Patient/${ids.farPatient}`);
    expect(res.statusCode).toBe(404);
    expect(res.json().resourceType).toBe('OperationOutcome');
    for (const url of [`/Patient?identifier=${ids.farPatient}`, `/Patient?name=${MARK}`, `/Encounter?patient=Patient/${ids.farPatient}`, `/Observation?patient=${ids.farPatient}`, `/DiagnosticReport?patient=${ids.farPatient}`, `/MedicationRequest?patient=${ids.farPatient}`]) {
      const r = await get(tokens.client, url);
      expect(r.statusCode, url).toBe(200);
      expect(r.json().total, url).toBe(0);
      expect(r.body, url).not.toContain(MARK);
    }
  });

  it('needs a patient to search the clinical resources', async () => {
    const res = await get(tokens.client, '/Observation');
    expect(res.statusCode).toBe(400);
    expect(res.json().resourceType).toBe('OperationOutcome');
  });

  it('lists encounters: the admission and the appointment', async () => {
    const b = (await get(tokens.client, `/Encounter?patient=Patient/${ids.nearPatient}`)).json();
    const classes = b.entry.map((e: { resource: { class: { code: string } } }) => e.resource.class.code).sort();
    expect(classes).toEqual(['AMB', 'IMP']);
    expect(b.entry.find((e: { resource: { class: { code: string } } }) => e.resource.class.code === 'IMP').resource.status).toBe('in-progress');
  });

  it('serves vital signs with LOINC, and only released lab results', async () => {
    const b = (await get(tokens.client, `/Observation?patient=${ids.nearPatient}`)).json();
    const codes = b.entry.map((e: { resource: { code: { coding?: Array<{ code: string }> } } }) => e.resource.code.coding?.[0]?.code);
    for (const loinc of ['85354-9', '8867-4', '29463-7', '9279-1', '59408-5', '8310-5']) expect(codes).toContain(loinc);
    const lab = b.entry.filter((e: { resource: { category: Array<{ coding: Array<{ code: string }> }> } }) => e.resource.category[0].coding[0].code === 'laboratory');
    expect(lab).toHaveLength(1);
    expect(lab[0].resource).toMatchObject({ valueQuantity: { value: 10.9, unit: 'g/dL' }, interpretation: [{ coding: [{ code: 'L' }] }], referenceRange: [{ low: { value: 12 }, high: { value: 15.5 } }] });
    expect(JSON.stringify(b)).not.toContain('UNRELEASED');
    const vitals = (await get(tokens.client, `/Observation?patient=${ids.nearPatient}&category=vital-signs`)).json();
    expect(JSON.stringify(vitals)).not.toContain('laboratory');
  });

  it('serves released lab reports and signed imaging reports, nothing in progress', async () => {
    const b = (await get(tokens.client, `/DiagnosticReport?patient=${ids.nearPatient}`)).json();
    expect(types(b)).toHaveLength(2);
    expect(types(b)).toContain(`lab-${ids.released}`);
    expect(types(b)).not.toContain(`lab-${ids.held}`);
    expect(types(b)).not.toContain(`img-${ids.unsignedImaging}`);
    expect(JSON.stringify(b)).toContain('Impression: No active disease');
    expect(JSON.stringify(b)).toContain('urn:oid:1.2.3.4');
  });

  it('serves issued prescriptions as MedicationRequest, not drafts', async () => {
    const b = (await get(tokens.client, `/MedicationRequest?patient=${ids.nearPatient}`)).json();
    expect(b.total).toBe(1);
    expect(b.entry[0].resource).toMatchObject({ resourceType: 'MedicationRequest', status: 'active', medicationCodeableConcept: { text: 'Napa (Paracetamol)' }, dosageInstruction: [{ text: '500 mg · 1+1+1 · 5 days' }] });
    expect(JSON.stringify(b)).not.toContain('DRAFT');
  });

  it("serves the far clinic's client its own records and none of the near clinic's", async () => {
    const b = (await get(tokens.farClient, `/Observation?patient=${ids.nearPatient}`)).json();
    expect(b.total).toBe(0);
    expect((await get(tokens.farClient, `/Patient/${ids.farPatient}`)).statusCode).toBe(200);
  });
});
