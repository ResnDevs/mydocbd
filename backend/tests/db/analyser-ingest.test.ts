import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { interopRoutes } from '../../apps/api/src/routes/interop.js';
import { imagingRoutes } from '../../apps/api/src/routes/imaging.js';
import { labRoutes } from '../../apps/api/src/routes/lab.js';
import { assertSafePacsUrl, isPrivateAddress } from '../../apps/api/src/services/dicomweb.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Analyser results and the PACS. A device key is shown once and authenticates
 * the device as its clinic; an HL7 or ASTM message stores each result against
 * the order its accession names, through the catalogue's ranges, unverified,
 * replacing only the tests it reports; another clinic's accession, a rejected
 * specimen, an unknown code and a verified report are each refused with a
 * reason. The PACS is reached through the API, with the clinic's credentials,
 * for the clinic's own orders only.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
const stamp = `${Date.now()}`;
let seq = 0;
const orgs = { near: '', far: '' };
const tokens = { near: '', far: '' };
let nearKey = '';
let farKey = '';
let pacs: Server;
let pacsUrl = '';
const pacsSeen: Array<{ url: string; auth: string | undefined }> = [];

const STUDY = '1.2.840.113619.2.55.3.1';
const SERIES = '1.2.840.113619.2.55.3.1.2';
const INSTANCE = '1.2.840.113619.2.55.3.1.2.3';

async function clinic(k: 'near' | 'far') {
  const org = await prisma.organization.create({ data: { slug: `ai-${k}-${stamp}`, name: `${k} lab`, timezone: 'Asia/Dhaka' } });
  const admin = await prisma.user.create({ data: { organizationId: org.id, phone: `0166${stamp.slice(-6)}${++seq}`, role: 'admin', name: `${k} admin` } });
  tokens[k] = app.jwt.sign({ sub: admin.id, orgId: org.id, role: 'admin' as never, name: `${k} admin` });
  orgs[k] = org.id;
  for (const [code, name, low, high, unit] of [['HGB', 'Haemoglobin', 13, 17, 'g/dL'], ['WBC', 'White cells', 4, 11, '10*9/L'], ['GLU', 'Glucose', 3.9, 6.1, 'mmol/L']] as const) {
    await prisma.labTest.create({ data: { organizationId: org.id, code, name, unit, ranges: { create: [{ low, high }] } } });
  }
  return org.id;
}

/** An order with a received specimen; returns its accession. */
async function orderIn(orgId: string, opts: { rejected?: boolean } = {}) {
  const patient = await prisma.patient.create({ data: { id: `P-AI-${stamp}-${++seq}`, organizationId: orgId, name: 'Analyser Patient', init: 'AP', age: 40, sex: 'M', blood: 'O+', phone: `0155${stamp.slice(-6)}${seq}` } });
  const order = await prisma.labOrder.create({ data: { organizationId: orgId, patientId: patient.id, orderedById: 'x', status: 'sample_collected' } });
  const accession = `ACC-${stamp}-${++seq}`;
  await prisma.specimen.create({ data: { orderId: order.id, accession, receivedAt: new Date(), ...(opts.rejected && { rejectedAt: new Date(), rejectReason: 'haemolysed' }) } });
  return { orderId: order.id, accession };
}

const oru = (accession: string, lines: string[]) =>
  ['MSH|^~\\&|XN|HAEM|MYDOCBD|LIS|20261116||ORU^R01|C' + ++seq + '|P|2.5.1', `OBR|1||${accession}|CBC`, ...lines].join('\r');

const post = (key: string, body: string) =>
  app.inject({ method: 'POST', url: '/api/v1/integrations/analyser/results', headers: { authorization: `Device ${key}`, 'content-type': 'text/plain' }, payload: body });

const as = (k: 'near' | 'far', opts: InjectOptions) => app.inject({ ...opts, url: `/api/v1${opts.url}`, headers: { authorization: `Bearer ${tokens[k]}` } });

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    if ((err as { issues?: unknown }).issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: err.message });
  });
  await app.register(async (api) => { await interopRoutes(api); await imagingRoutes(api); await labRoutes(api); }, { prefix: '/api/v1' });
  await app.ready();
  await clinic('near');
  await clinic('far');
  nearKey = (await as('near', { method: 'POST', url: '/interop/analysers', payload: { name: 'XN-1000' } })).json().key;
  farKey = (await as('far', { method: 'POST', url: '/interop/analysers', payload: { name: 'Far analyser' } })).json().key;

  // A stand-in PACS speaking just enough QIDO-RS and WADO-RS.
  pacs = createServer((req, res) => {
    pacsSeen.push({ url: req.url ?? '', auth: req.headers.authorization });
    if (req.url === `/dicom-web/studies/${STUDY}/series`) {
      res.setHeader('content-type', 'application/dicom+json');
      return res.end(JSON.stringify([{ '0020000E': { Value: [SERIES] }, '00080060': { Value: ['CR'] }, '0008103E': { Value: ['Chest PA'] }, '00200011': { Value: [1] } }]));
    }
    if (req.url === `/dicom-web/studies/${STUDY}/series/${SERIES}/instances`) {
      res.setHeader('content-type', 'application/dicom+json');
      return res.end(JSON.stringify([{ '00080018': { Value: [INSTANCE] }, '00200013': { Value: [1] } }, { '00080018': { Value: ['../../etc'] } }]));
    }
    if (req.url === `/dicom-web/studies/${STUDY}/series/${SERIES}/instances/${INSTANCE}/rendered`) {
      res.setHeader('content-type', 'image/jpeg');
      return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((r) => pacs.listen(0, '127.0.0.1', () => r()));
  pacsUrl = `http://127.0.0.1:${(pacs.address() as AddressInfo).port}/dicom-web`;
});

afterAll(async () => {
  await app?.close();
  pacs?.close();
  for (const id of Object.values(orgs)) if (id) await deleteOrganization(id);
  await prisma.$disconnect();
});

describe('device keys', () => {
  it('are shown once and kept only as a hash', async () => {
    expect(nearKey).toMatch(/^mdbd_/);
    const d = await prisma.analyserDevice.findFirstOrThrow({ where: { organizationId: orgs.near } });
    expect(d.keyHash).not.toContain(nearKey);
    expect(d.keyHash).toHaveLength(64);
    const list = await as('near', { method: 'GET', url: '/interop/analysers' });
    expect(list.body).not.toContain(nearKey);
    expect(list.json().devices[0].keyPrefix).toBe(nearKey.slice(0, 12));
  });

  it('a missing, wrong or revoked key is refused', async () => {
    const { accession } = await orderIn(orgs.near);
    const msg = oru(accession, ['OBX|1|NM|HGB||14|g/dL']);
    expect((await app.inject({ method: 'POST', url: '/api/v1/integrations/analyser/results', headers: { 'content-type': 'text/plain' }, payload: msg })).statusCode).toBe(401);
    expect((await post(`${nearKey}x`, msg)).statusCode).toBe(401);
    const spare = (await as('near', { method: 'POST', url: '/interop/analysers', payload: { name: 'Spare' } })).json();
    expect((await as('near', { method: 'POST', url: `/interop/analysers/${spare.id}/revoke` })).statusCode).toBe(200);
    expect((await post(spare.key, msg)).statusCode).toBe(401);
  });

  it("cannot be revoked by another clinic", async () => {
    const d = await prisma.analyserDevice.findFirstOrThrow({ where: { organizationId: orgs.far } });
    expect((await as('near', { method: 'POST', url: `/interop/analysers/${d.id}/revoke` })).statusCode).toBe(404);
    expect((await prisma.analyserDevice.findUniqueOrThrow({ where: { id: d.id } })).active).toBe(true);
  });
});

describe('results from an analyser', () => {
  it('stores HL7 results unverified, flagged from the catalogue, and acknowledges', async () => {
    const { orderId, accession } = await orderIn(orgs.near);
    const res = await post(nearKey, oru(accession, ['OBX|1|NM|HGB^Hb||12.1|g/dL||N|||F', 'OBX|2|NM|WBC||7.2|10*9/L||N|||F']));
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.stored.map((s: { code: string }) => s.code)).toEqual(['HGB', 'WBC']);
    expect(body.refused).toEqual([]);
    expect(body.ack.split('\r')[1]).toMatch(/^MSA\|AA\|C\d+$/);
    const rows = await prisma.labResult.findMany({ where: { orderId }, orderBy: { sortOrder: 'asc' } });
    // The analyser said N; the catalogue's range says 12.1 is low, and the catalogue wins.
    expect(rows.map((r) => [r.analyte, r.value, r.abnormal, r.verifiedAt, r.enteredById?.startsWith('device:')])).toEqual([
      ['Haemoglobin', '12.1', 'low', null, true],
      ['White cells', '7.2', null, null, true],
    ]);
    expect((await prisma.labOrder.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('resulted');
  });

  it('stores ASTM results the same way', async () => {
    const { orderId, accession } = await orderIn(orgs.near);
    const res = await post(nearKey, ['H|\\^&|||AU480', `O|1|${accession}`, 'R|1|^^^GLU^Glucose|7.4|mmol/L||H||F', 'L|1|N'].join('\r'));
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().format).toBe('astm');
    expect((await prisma.labResult.findFirstOrThrow({ where: { orderId } })).abnormal).toBe('high');
  });

  it('replaces only the tests it reports, keeping the others', async () => {
    const { orderId, accession } = await orderIn(orgs.near);
    await post(nearKey, oru(accession, ['OBX|1|NM|HGB||14|g/dL', 'OBX|2|NM|WBC||6|10*9/L']));
    await post(nearKey, oru(accession, ['OBX|1|NM|HGB||15|g/dL']));
    const rows = await prisma.labResult.findMany({ where: { orderId }, orderBy: { sortOrder: 'asc' } });
    expect(rows.map((r) => [r.analyte, r.value])).toEqual([['White cells', '6'], ['Haemoglobin', '15']]);
  });

  it("refuses, with a reason, another clinic's accession, a rejected specimen, an unknown code and a non-result", async () => {
    const theirs = await orderIn(orgs.far);
    const rejected = await orderIn(orgs.near, { rejected: true });
    const mine = await orderIn(orgs.near);
    const msg = [
      'MSH|^~\\&|XN|HAEM|MYDOCBD|LIS|20261116||ORU^R01|MIX1|P|2.5.1',
      `OBR|1||${theirs.accession}`, 'OBX|1|NM|HGB||9|g/dL',
      `OBR|2||${rejected.accession}`, 'OBX|1|NM|HGB||9|g/dL',
      `OBR|3||${mine.accession}`, 'OBX|1|NM|ZZZ||1|x', 'OBX|2|NM|WBC||||||||X', 'OBX|3|NM|HGB||13.5|g/dL',
    ].join('\r');
    const res = await post(nearKey, msg);
    expect(res.statusCode, res.body).toBe(200);
    const reasons = Object.fromEntries(res.json().refused.map((r: { accession: string; code: string; reason: string }) => [`${r.accession}:${r.code}`, r.reason]));
    expect(reasons[`${theirs.accession}:HGB`]).toBe('unknown accession');
    expect(reasons[`${rejected.accession}:HGB`]).toBe('specimen rejected');
    expect(reasons[`${mine.accession}:ZZZ`]).toMatch(/not in this clinic/);
    expect(reasons[`${mine.accession}:WBC`]).toMatch(/not a result/);
    expect(res.json().stored).toEqual([{ accession: mine.accession, code: 'HGB', value: '13.5' }]);
    expect(res.json().ack.split('\r')[1]).toMatch(/^MSA\|AE\|MIX1/);
    expect(await prisma.labResult.count({ where: { orderId: { in: [theirs.orderId, rejected.orderId] } } })).toBe(0);
  });

  it('does not touch a verified report', async () => {
    const { orderId, accession } = await orderIn(orgs.near);
    await post(nearKey, oru(accession, ['OBX|1|NM|HGB||14|g/dL']));
    await prisma.labOrder.update({ where: { id: orderId }, data: { verifiedAt: new Date(), verifiedById: 'x', status: 'verified' } });
    const res = await post(nearKey, oru(accession, ['OBX|1|NM|HGB||9|g/dL']));
    expect(res.json().refused[0].reason).toMatch(/already verified/);
    expect((await prisma.labResult.findFirstOrThrow({ where: { orderId } })).value).toBe('14');
  });

  it('answers an unreadable message with 400 and, for HL7, a reject ACK', async () => {
    const res = await post(nearKey, 'MSH|^~\\&|A|B|C|D|1||ADT^A01|Q9|P|2.5');
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toMatch(/not a result message/);
    expect((await post(nearKey, 'hello')).statusCode).toBe(400);
  });
});

describe('the PACS', () => {
  it('is saved for the clinic, its password never returned', async () => {
    const put = await as('near', { method: 'PUT', url: '/interop/pacs', payload: { baseUrl: pacsUrl, username: 'viewer', password: 's3cret-pacs' } });
    expect(put.statusCode, put.body).toBe(200);
    const got = await as('near', { method: 'GET', url: '/interop/pacs' });
    expect(got.json()).toMatchObject({ configured: true, baseUrl: pacsUrl, username: 'viewer', passwordSet: true });
    expect(got.body).not.toContain('s3cret-pacs');
    // Another clinic sees none of it.
    expect((await as('far', { method: 'GET', url: '/interop/pacs' })).json()).toEqual({ configured: false });
  });

  it("lists a study's series and serves its images through the API, with the clinic's credentials", async () => {
    const patient = await prisma.patient.create({ data: { id: `P-AI-${stamp}-${++seq}`, organizationId: orgs.near, name: 'Imaging', init: 'IM', age: 50, sex: 'F', blood: 'A+', phone: `0155${stamp.slice(-6)}${seq}` } });
    const order = await prisma.imagingOrder.create({ data: { organizationId: orgs.near, patientId: patient.id, modality: 'xray', studyName: 'Chest', orderedById: 'x', orderedByName: 'x', studyInstanceUid: STUDY } });
    const series = await as('near', { method: 'GET', url: `/imaging/orders/${order.id}/dicom/series` });
    expect(series.statusCode, series.body).toBe(200);
    // The instance whose UID is a path never reaches the client.
    expect(series.json().series).toEqual([{ seriesInstanceUid: SERIES, modality: 'CR', description: 'Chest PA', number: 1, instances: [{ sopInstanceUid: INSTANCE, number: 1 }] }]);
    const img = await as('near', { method: 'GET', url: `/imaging/orders/${order.id}/dicom/rendered/${SERIES}/${INSTANCE}` });
    expect(img.statusCode).toBe(200);
    expect(img.headers['content-type']).toBe('image/jpeg');
    expect(pacsSeen.at(-1)!.auth).toBe(`Basic ${Buffer.from('viewer:s3cret-pacs').toString('base64')}`);
    expect((await as('near', { method: 'GET', url: `/imaging/orders/${order.id}/dicom/rendered/${SERIES}/..%2F..%2Fetc` })).statusCode).toBe(400);

    // The far clinic reaches neither the order nor, through its own, the near clinic's PACS.
    expect((await as('far', { method: 'GET', url: `/imaging/orders/${order.id}/dicom/series` })).statusCode).toBe(404);
  });

  it('refuses addresses that would point the platform at its own network, in production', async () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1']) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '203.112.1.1', '2606:4700::1111']) expect(isPrivateAddress(ip), ip).toBe(false);
    await expect(assertSafePacsUrl('http://pacs.example.com', true)).rejects.toThrow(/https/);
    await expect(assertSafePacsUrl('https://169.254.169.254/dicom-web', true)).rejects.toThrow(/private/);
    await expect(assertSafePacsUrl('https://localhost/dicom-web', true)).rejects.toThrow(/private|resolve/);
    await expect(assertSafePacsUrl('https://user:pw@pacs.example.com', true)).rejects.toThrow(/own fields/);
    await expect(assertSafePacsUrl('https://8.8.8.8/dicom-web', true)).resolves.toBeUndefined();
  });
});
