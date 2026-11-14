import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { observationRoutes } from '../../apps/api/src/routes/observations.js';
import { deleteOrganization } from '../../apps/api/src/lib/organization.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * Observation charts on admitted patients, scored as they are recorded, and
 * the critical-care board ranked by that score.
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
const tokens = {} as Record<'nurse' | 'patient', string>;
const adm = {} as Record<'icuA' | 'icuB' | 'general' | 'discharged', string>;
const stamp = `${Date.now()}`;
let seq = 0;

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
  await app.register(async (api) => observationRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  orgId = (await prisma.organization.create({ data: { slug: `obs-${stamp}`, name: 'Observation Clinic', timezone: 'Asia/Dhaka' } })).id;
  for (const [key, role, preset] of [['nurse', 'assistant', 'icu_staff'], ['patient', 'patient', null]] as const) {
    const u = await prisma.user.create({ data: { organizationId: orgId, phone: `0132${stamp.slice(-6)}${++seq}`, role: role as never, name: key } });
    if (preset) {
      const r = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: preset } });
      await prisma.userAccessRole.create({ data: { userId: u.id, roleId: r.id } });
    }
    tokens[key] = app.jwt.sign({ sub: u.id, orgId, role: role as never, name: key });
  }
  const icu = await prisma.ward.create({ data: { organizationId: orgId, name: 'ICU', kind: 'icu' } });
  const general = await prisma.ward.create({ data: { organizationId: orgId, name: 'General', kind: 'general' } });
  for (const [key, ward, status] of [['icuA', icu, 'admitted'], ['icuB', icu, 'admitted'], ['general', general, 'admitted'], ['discharged', icu, 'discharged']] as const) {
    const patient = await prisma.patient.create({ data: { id: `P-OBS-${stamp}-${key}`, organizationId: orgId, name: key, init: 'O', age: 60, sex: 'F', blood: 'O+', phone: `0131${stamp.slice(-6)}${++seq}` } });
    const bed = await prisma.bed.create({ data: { organizationId: orgId, wardId: ward.id, label: `${key}-bed`, status: status === 'admitted' ? 'occupied' : 'free' } });
    adm[key] = (await prisma.admission.create({ data: { organizationId: orgId, patientId: patient.id, bedId: bed.id, wardId: ward.id, status, ...(status === 'discharged' && { dischargedAt: new Date() }) } })).id;
  }
});

afterAll(async () => {
  await app?.close();
  if (orgId) await deleteOrganization(orgId);
  await prisma.$disconnect();
});

const call = (method: string, url: string, as: keyof typeof tokens, payload?: unknown) => {
  const opts: InjectOptions = { method: method as InjectOptions['method'], url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[as]}` } };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};
const normal = { respiratoryRate: 16, spo2: 98, onOxygen: false, systolicBp: 120, heartRate: 70, consciousness: 'A', temperature: 37 };

describe('observation charts', () => {
  it('scores an observation set as it is recorded', async () => {
    const sick = await call('POST', `/admissions/${adm.icuA}/observations`, 'nurse', { ...normal, respiratoryRate: 26, spo2: 90, onOxygen: true, heartRate: 120 });
    expect(sick.statusCode, sick.body).toBe(201);
    // 3 (RR) + 3 (SpO2) + 2 (oxygen) + 2 (HR) = 10.
    expect(sick.json()).toMatchObject({ news2: 10, redFlag: true, risk: 'high', scale: 1, recordedByName: 'nurse' });
    expect((await call('POST', `/admissions/${adm.icuB}/observations`, 'nurse', { ...normal, consciousness: 'V' })).json()).toMatchObject({ news2: 3, risk: 'low-medium' });
    expect((await call('POST', `/admissions/${adm.general}/observations`, 'nurse', normal)).json()).toMatchObject({ news2: 0, risk: 'low' });
  });

  it('records only on a current admission, and refuses nonsense', async () => {
    expect((await call('POST', `/admissions/${adm.discharged}/observations`, 'nurse', normal)).statusCode).toBe(409);
    expect((await call('POST', `/admissions/${adm.icuA}/observations`, 'nurse', { ...normal, spo2: 140 })).statusCode).toBe(400);
    expect((await call('POST', `/admissions/${adm.icuA}/observations`, 'nurse', { ...normal, consciousness: 'X' })).statusCode).toBe(400);
    expect((await call('POST', `/admissions/${adm.icuA}/observations`, 'patient', normal)).statusCode).toBe(403);
  });

  it('ranks critical care by the latest score, and leaves general wards off unless asked', async () => {
    const board = (await call('GET', '/observations/board', 'nurse')).json().patients as Array<{ admissionId: string; latest: { news2: number } | null }>;
    expect(board.map((p) => p.admissionId)).toEqual([adm.icuA, adm.icuB]);
    const all = (await call('GET', '/observations/board?all=1', 'nurse')).json().patients as Array<{ admissionId: string }>;
    expect(all.map((p) => p.admissionId)).toEqual([adm.icuA, adm.icuB, adm.general]);

    // A newer set replaces the older one on the board.
    await call('POST', `/admissions/${adm.icuA}/observations`, 'nurse', normal);
    const again = (await call('GET', '/observations/board', 'nurse')).json().patients as Array<{ admissionId: string; latest: { news2: number } }>;
    expect(again.map((p) => [p.admissionId, p.latest.news2])).toEqual([
      [adm.icuB, 3],
      [adm.icuA, 0],
    ]);
    const chart = (await call('GET', `/admissions/${adm.icuA}/observations`, 'nurse')).json();
    expect(chart.observations.map((o: { news2: number }) => o.news2)).toEqual([0, 10]);
  });
});

describe('fluid balance and ventilation', () => {
  const fluid = (id: string, direction: string, route: string, volumeMl: number, who: keyof typeof tokens = 'nurse') =>
    call('POST', `/admissions/${id}/fluids`, who, { direction, route, volumeMl });

  it('totals fluid in and out over a window, on a current admission only', async () => {
    for (const [d, r, v] of [['in', 'iv', 1000], ['in', 'oral', 200], ['out', 'urine', 600]] as const) expect((await fluid(adm.icuA, d, r, v)).statusCode).toBe(201);
    expect((await fluid(adm.icuA, 'in', 'urine', 100)).statusCode).toBe(400);
    expect((await fluid(adm.discharged, 'in', 'iv', 100)).statusCode).toBe(409);
    expect((await fluid(adm.icuA, 'in', 'iv', 100, 'patient')).statusCode).toBe(403);
    // Thirty hours ago: outside the day, inside two.
    await prisma.fluidEntry.create({ data: { organizationId: orgId, admissionId: adm.icuA, direction: 'in', route: 'iv', volumeMl: 500, recordedByName: 'x', recordedAt: new Date(Date.now() - 30 * 3_600_000) } });

    expect((await call('GET', `/admissions/${adm.icuA}/fluids`, 'nurse')).json()).toMatchObject({ hours: 24, inMl: 1200, outMl: 600, balanceMl: 600 });
    expect((await call('GET', `/admissions/${adm.icuA}/fluids?hours=48`, 'nurse')).json()).toMatchObject({ inMl: 1700, balanceMl: 1100 });
  });

  it('charts ventilator settings, and shows both on the board', async () => {
    const set = (body: Record<string, unknown>, id = adm.icuA) => call('POST', `/admissions/${id}/ventilation`, 'nurse', body);
    expect((await set({ mode: 'VC-AC', fio2: 40, peep: 5, tidalVolumeMl: 450, setRate: 14 })).statusCode).toBe(201);
    expect((await set({ mode: 'VC-AC', fio2: 15 })).statusCode).toBe(400);
    expect((await set({ mode: 'XYZ', fio2: 40 })).statusCode).toBe(400);
    expect((await set({ mode: 'CPAP', fio2: 30 }, adm.discharged)).statusCode).toBe(409);
    expect((await set({ mode: 'PSV', fio2: 35, pressureSupport: 10 })).statusCode).toBe(201);
    expect((await call('GET', `/admissions/${adm.icuA}/ventilation`, 'nurse')).json().settings.map((v: { mode: string }) => v.mode)).toEqual(['PSV', 'VC-AC']);

    const row = ((await call('GET', '/observations/board', 'nurse')).json().patients as Array<{ admissionId: string; fluidBalance24hMl: number; ventilation: { mode: string } | null }>).find((p) => p.admissionId === adm.icuA)!;
    expect(row).toMatchObject({ fluidBalance24hMl: 600, ventilation: { mode: 'PSV', fio2: 35 } });
  });
});

describe('escalation and infusions', () => {
  let watched: string;
  let unwatched: string;
  let doctorUserId: string;

  beforeAll(async () => {
    const doctor = await prisma.user.create({ data: { organizationId: orgId, phone: `0127${stamp.slice(-6)}${++seq}`, role: 'doctor' as never, name: 'Dr Admitting' } });
    doctorUserId = doctor.id;
    const profile = await prisma.doctorProfile.create({ data: { userId: doctor.id, spec: 'Medicine', init: 'DA', grad: 'none' } });
    const ward = await prisma.ward.create({ data: { organizationId: orgId, name: 'HDU', kind: 'hdu' } });
    for (const key of ['watched', 'unwatched'] as const) {
      const patient = await prisma.patient.create({ data: { id: `P-OBS-${stamp}-${key}`, organizationId: orgId, name: key, init: 'O', age: 70, sex: 'M', blood: 'O+', phone: `0126${stamp.slice(-6)}${++seq}` } });
      const bed = await prisma.bed.create({ data: { organizationId: orgId, wardId: ward.id, label: `${key}-bed`, status: 'occupied' } });
      const a = await prisma.admission.create({ data: { organizationId: orgId, patientId: patient.id, bedId: bed.id, wardId: ward.id, ...(key === 'watched' && { admittingDoctorId: profile.id }) } });
      if (key === 'watched') watched = a.id;
      else unwatched = a.id;
    }
  });

  const sick = { ...normal, respiratoryRate: 26, spo2: 90, onOxygen: true, heartRate: 120 };

  it('tells the admitting doctor when a patient moves up into an urgent band, and only then', async () => {
    expect((await call('POST', `/admissions/${watched}/observations`, 'nurse', normal)).json()).toMatchObject({ escalated: false });
    expect((await call('POST', `/admissions/${watched}/observations`, 'nurse', sick)).json()).toMatchObject({ risk: 'high', escalated: true, notified: true });
    const notes = await prisma.notification.findMany({ where: { userId: doctorUserId } });
    expect(notes).toHaveLength(1);
    expect(notes[0]!.text).toContain('NEWS2 10 (high) for watched');
    // Staying high is not news.
    expect((await call('POST', `/admissions/${watched}/observations`, 'nurse', sick)).json()).toMatchObject({ escalated: false });
    expect(await prisma.notification.count({ where: { userId: doctorUserId } })).toBe(1);
    // With no admitting doctor the set still says it escalated, and nobody is told.
    expect((await call('POST', `/admissions/${unwatched}/observations`, 'nurse', sick)).json()).toMatchObject({ escalated: true, notified: false });
  });

  it('also texts the doctor told, ward and bed only, where the clinic has turned the call-out on', async () => {
    await prisma.organization.update({ where: { id: orgId }, data: { settings: { critical: { smsCallout: true } } } });
    try {
      const ward = await prisma.ward.findFirstOrThrow({ where: { organizationId: orgId, name: 'HDU' } });
      const profile = await prisma.doctorProfile.findUniqueOrThrow({ where: { userId: doctorUserId } });
      const patient = await prisma.patient.create({ data: { id: `P-OBS-${stamp}-callout`, organizationId: orgId, name: 'Callout Patient', init: 'C', age: 70, sex: 'M', blood: 'O+', phone: `0125${stamp.slice(-6)}${++seq}` } });
      const bed = await prisma.bed.create({ data: { organizationId: orgId, wardId: ward.id, label: 'C-bed', status: 'occupied' } });
      const a = await prisma.admission.create({ data: { organizationId: orgId, patientId: patient.id, bedId: bed.id, wardId: ward.id, admittingDoctorId: profile.id } });
      const res = (await call('POST', `/admissions/${a.id}/observations`, 'nurse', sick)).json();
      expect(res).toMatchObject({ risk: 'high', escalated: true });
      const text = await prisma.notificationOutbox.findUniqueOrThrow({ where: { eventKey: `escalation:${res.alertId}:0:${doctorUserId}` } });
      const doctor = await prisma.user.findUniqueOrThrow({ where: { id: doctorUserId } });
      expect(text.recipient).toBe(doctor.phone);
      expect(text.body).toContain('HDU, bed C-bed');
      expect(text.body).not.toContain('Callout Patient');
    } finally {
      await prisma.organization.update({ where: { id: orgId }, data: { settings: {} } });
    }
  });

  it('charts an infusion through its rate changes until it stops', async () => {
    const start = await call('POST', `/admissions/${watched}/infusions`, 'nurse', { drug: 'Noradrenaline', concentration: '4 mg in 50 ml', rateMlPerHour: 5 });
    expect(start.statusCode, start.body).toBe(201);
    const inf = start.json().id as string;
    expect((await call('POST', `/admissions/${watched}/infusions/${inf}/rate`, 'nurse', { rateMlPerHour: 8 })).json()).toMatchObject({ rateMlPerHour: 8 });
    expect((await call('POST', `/admissions/${unwatched}/infusions/${inf}/rate`, 'nurse', { rateMlPerHour: 9 })).statusCode).toBe(404);
    expect((await call('POST', `/admissions/${adm.discharged}/infusions`, 'nurse', { drug: 'Insulin', concentration: '50 u in 50 ml', rateMlPerHour: 2 })).statusCode).toBe(409);
    expect((await call('POST', `/admissions/${watched}/infusions`, 'patient', { drug: 'Insulin', concentration: '50 u in 50 ml', rateMlPerHour: 2 })).statusCode).toBe(403);

    const stops = await Promise.all([call('POST', `/admissions/${watched}/infusions/${inf}/stop`, 'nurse'), call('POST', `/admissions/${watched}/infusions/${inf}/stop`, 'nurse')]);
    expect(stops.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect((await call('POST', `/admissions/${watched}/infusions/${inf}/rate`, 'nurse', { rateMlPerHour: 3 })).statusCode).toBe(409);
    const chart = (await call('GET', `/admissions/${watched}/infusions`, 'nurse')).json().infusions[0];
    expect(chart).toMatchObject({ drug: 'Noradrenaline', rateMlPerHour: 0 });
    expect(chart.rates.map((r: { rateMlPerHour: number }) => r.rateMlPerHour)).toEqual([5, 8]);
  });
});


describe('the on-call rota and answering an escalation', () => {
  let wardId: string;
  let admissionId: string;
  let onCallUserId: string;
  const extra = {} as Record<'wardManager' | 'doctor' | 'otherClinicDoctor', string>;
  const as = (who: keyof typeof extra, method: string, url: string, payload?: unknown) =>
    app.inject({ method: method as never, url: `/api/v1${url}`, headers: { authorization: `Bearer ${extra[who]}` }, ...(payload !== undefined && { payload: payload as never }) });
  const sick = { ...normal, respiratoryRate: 26, spo2: 90, onOxygen: true, heartRate: 120 };

  beforeAll(async () => {
    const manager = await prisma.user.create({ data: { organizationId: orgId, phone: `0128${stamp.slice(-6)}${++seq}`, role: 'assistant' as never, name: 'Ward Manager' } });
    const preset = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'ward_manager' } });
    await prisma.userAccessRole.create({ data: { userId: manager.id, roleId: preset.id } });
    const doctor = await prisma.user.create({ data: { organizationId: orgId, phone: `0128${stamp.slice(-6)}${++seq}`, role: 'doctor' as never, name: 'Dr On Call' } });
    onCallUserId = doctor.id;
    const elsewhere = await prisma.organization.create({ data: { slug: `obs-else-${stamp}`, name: 'Elsewhere' } });
    const foreign = await prisma.user.create({ data: { organizationId: elsewhere.id, phone: `0128${stamp.slice(-6)}${++seq}`, role: 'doctor' as never, name: 'Dr Elsewhere' } });
    extra.wardManager = app.jwt.sign({ sub: manager.id, orgId, role: 'assistant' as never, name: 'Ward Manager' });
    extra.doctor = app.jwt.sign({ sub: doctor.id, orgId, role: 'doctor' as never, name: 'Dr On Call' });
    extra.otherClinicDoctor = foreign.id;
    const ward = await prisma.ward.create({ data: { organizationId: orgId, name: `CCU ${stamp}`, kind: 'ccu' } });
    wardId = ward.id;
    const patient = await prisma.patient.create({ data: { id: `P-OBS-${stamp}-oncall`, organizationId: orgId, name: 'Rota Patient', init: 'R', age: 66, sex: 'F', blood: 'A+', phone: `0125${stamp.slice(-6)}${++seq}` } });
    const bed = await prisma.bed.create({ data: { organizationId: orgId, wardId, label: 'CCU-1', status: 'occupied' } });
    admissionId = (await prisma.admission.create({ data: { organizationId: orgId, patientId: patient.id, bedId: bed.id, wardId } })).id;
  });

  it("keeps the ward's on-call doctors with whoever runs the ward, and only this clinic's doctors", async () => {
    const span = { startsAt: new Date(Date.now() - 3_600_000).toISOString(), endsAt: new Date(Date.now() + 8 * 3_600_000).toISOString() };
    expect((await call('POST', `/wards/${wardId}/on-call`, 'nurse', { userId: onCallUserId, ...span })).statusCode).toBe(403);
    expect((await as('wardManager', 'POST', `/wards/${wardId}/on-call`, { userId: extra.otherClinicDoctor, ...span })).statusCode).toBe(400);
    expect((await as('wardManager', 'POST', `/wards/${wardId}/on-call`, { userId: onCallUserId, startsAt: span.endsAt, endsAt: span.startsAt })).statusCode).toBe(400);
    const added = await as('wardManager', 'POST', `/wards/${wardId}/on-call`, { userId: onCallUserId, ...span });
    expect(added.statusCode, added.body).toBe(201);
    expect((await as('wardManager', 'GET', `/wards/${wardId}/on-call`)).json().onCall).toEqual([expect.objectContaining({ user: { id: onCallUserId, name: 'Dr On Call' } })]);
  });

  it('tells the on-call doctor of an escalation, shows it open on the board, and takes one answer', async () => {
    const res = (await call('POST', `/admissions/${admissionId}/observations`, 'nurse', sick)).json();
    expect(res).toMatchObject({ escalated: true, notified: true, notifiedCount: 1 });
    expect(await prisma.notification.count({ where: { userId: onCallUserId } })).toBe(1);
    type Alert = { id: string; admissionId: string };
    const mine = async (url: string) => ((await call('GET', url, 'nurse')).json().escalations as Alert[]).filter((a) => a.admissionId === admissionId);
    expect(await mine('/observations/escalations')).toEqual([expect.objectContaining({ id: res.alertId, risk: 'high', acknowledgedAt: null })]);
    const board = (await call('GET', '/observations/board', 'nurse')).json().patients.find((p: { admissionId: string }) => p.admissionId === admissionId);
    expect(board.openEscalation).toMatchObject({ id: res.alertId });

    expect((await call('POST', `/observations/escalations/${res.alertId}/acknowledge`, 'nurse', { response: 'Seen' })).statusCode).toBe(403);
    const answers = await Promise.all([0, 1].map(() => as('doctor', 'POST', `/observations/escalations/${res.alertId}/acknowledge`, { response: 'Reviewed at bedside, fluids started' })));
    expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await mine('/observations/escalations')).toEqual([]);
    expect((await mine('/observations/escalations?all=1'))[0]).toMatchObject({ acknowledgedByName: 'Dr On Call', response: 'Reviewed at bedside, fluids started' });
    expect((await call('GET', '/observations/board', 'nurse')).json().patients.find((p: { admissionId: string }) => p.admissionId === admissionId).openEscalation).toBeNull();
  });

  it('tells nobody once the shift has ended', async () => {
    await prisma.wardOnCall.updateMany({ where: { wardId }, data: { endsAt: new Date(Date.now() - 1000), startsAt: new Date(Date.now() - 3_600_000) } });
    await call('POST', `/admissions/${admissionId}/observations`, 'nurse', normal);
    expect((await call('POST', `/admissions/${admissionId}/observations`, 'nurse', sick)).json()).toMatchObject({ escalated: true, notified: false, notifiedCount: 0 });
  });
});

describe('SpO2 scale 2', () => {
  it('is set by a clinician on a current admission, and scores later sets on it', async () => {
    const doctor = await prisma.user.create({ data: { organizationId: orgId, phone: `0124${stamp.slice(-6)}${++seq}`, role: 'doctor' as never, name: 'Dr Scale' } });
    const token = app.jwt.sign({ sub: doctor.id, orgId, role: 'doctor' as never, name: 'Dr Scale' });
    const put = (id: string, scale: number, bearer = token) => app.inject({ method: 'PUT', url: `/api/v1/admissions/${id}/spo2-scale`, headers: { authorization: `Bearer ${bearer}` }, payload: { scale } });
    const low = { ...normal, spo2: 90 };
    // On scale 1, 90% scores 3 and is a red flag.
    expect((await call('POST', `/admissions/${adm.general}/observations`, 'nurse', low)).json()).toMatchObject({ news2: 3, scale: 1, redFlag: true });
    expect((await put(adm.general, 2, tokens.nurse)).statusCode).toBe(403);
    expect((await put(adm.general, 3)).statusCode).toBe(400);
    expect((await put(adm.discharged, 2)).statusCode).toBe(409);
    expect((await put(adm.general, 2)).json()).toEqual({ admissionId: adm.general, spo2Scale: 2 });
    // The same set now scores nothing, and says which scale it used; the earlier set keeps its own.
    expect((await call('POST', `/admissions/${adm.general}/observations`, 'nurse', low)).json()).toMatchObject({ news2: 0, scale: 2, redFlag: false });
    const chart = (await call('GET', `/admissions/${adm.general}/observations`, 'nurse')).json().observations as Array<{ scale: number; news2: number }>;
    expect(chart.slice(0, 2).map((o) => [o.scale, o.news2])).toEqual([[2, 0], [1, 3]]);
    expect(await prisma.auditLog.count({ where: { organizationId: orgId, action: 'admission.spo2_scale', target: adm.general } })).toBe(1);
  });
});

