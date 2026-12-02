import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { roleRoutes } from '../../apps/api/src/routes/roles.js';
import { platformRoutes } from '../../apps/api/src/routes/platform.js';
import { patientRoutes } from '../../apps/api/src/routes/patients.js';
import { integrationRoutes } from '../../apps/api/src/routes/integrations.js';
import { adminMgmtRoutes } from '../../apps/api/src/routes/admin-mgmt.js';
import { cmsRoutes } from '../../apps/api/src/routes/cms.js';

/**
 * Writes to DATABASE_URL -- run with `npm run test:db` against a scratch
 * database, never production.
 *
 * role:administer lets a clinic administrator create roles and grant them. The
 * question these tests ask is whether that authority is bounded: can it confer
 * anything the administrator does not already hold -- above all
 * platform:administer, which crosses every tenant?
 */
const prisma = new PrismaClient();
let app: FastifyInstance;
let orgId: string;
let farOrgId: string;
let adminId: string;
let farPatientId: string;
let token: string;

beforeAll(async () => {
  await seedRbac(prisma);
  app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    const issues = (err as { issues?: unknown[] }).issues;
    if (issues) return reply.status(400).send({ error: 'Invalid input' });
    if (typeof err.statusCode === 'number') return reply.status(err.statusCode).send({ error: err.message });
    return reply.status(500).send({ error: 'Internal Server Error' });
  });
  await app.register(
    async (api) => {
      await roleRoutes(api);
      await platformRoutes(api);
      await patientRoutes(api);
      await integrationRoutes(api);
      await adminMgmtRoutes(api);
      await cmsRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  const stamp = `${Date.now()}`;
  orgId = (await prisma.organization.create({ data: { slug: `esc-${stamp}`, name: 'Escalation Clinic', timezone: 'Asia/Dhaka' } })).id;
  farOrgId = (await prisma.organization.create({ data: { slug: `esc-far-${stamp}`, name: 'Other Clinic', timezone: 'Asia/Dhaka' } })).id;
  const admin = await prisma.user.create({
    data: { organizationId: orgId, phone: `0181${stamp.slice(-7)}`, role: 'admin' as never, name: 'Clinic Admin' },
  });
  adminId = admin.id;
  farPatientId = (
    await prisma.patient.create({
      data: { id: `P-ESC-${stamp}`, organizationId: farOrgId, name: 'ZZLEAK Far Patient', init: 'ZZ', age: 50, sex: 'M', blood: 'A+', phone: `0182${stamp.slice(-7)}` },
    })
  ).id;
  token = app.jwt.sign({ sub: admin.id, orgId, role: 'admin' as never, name: admin.name });
});

afterAll(async () => {
  await app?.close();
  for (const id of [orgId, farOrgId]) if (id) await prisma.organization.delete({ where: { id } }).catch(() => undefined);
  await prisma.$disconnect();
});

const call = (method: string, url: string, payload?: unknown) => {
  const opts: InjectOptions = {
    method: method as InjectOptions['method'],
    url: `/api/v1${url}`,
    headers: { authorization: `Bearer ${token}` },
  };
  if (payload !== undefined) opts.payload = payload as InjectOptions['payload'];
  return app.inject(opts);
};

describe('a clinic administrator cannot make themselves platform staff', () => {
  it('cannot grant itself the System Owner preset', async () => {
    const systemOwner = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'system_owner' } });
    const res = await call('POST', `/admin/users/${adminId}/roles`, { roleId: systemOwner.id });
    expect([400, 403]).toContain(res.statusCode);
    expect(await prisma.userAccessRole.count({ where: { userId: adminId, roleId: systemOwner.id } })).toBe(0);
  });

  it('cannot create a facility role carrying platform:administer', async () => {
    const res = await call('POST', '/admin/roles', { name: 'Totally Normal Role', permissions: ['platform:administer'] });
    expect([400, 403]).toContain(res.statusCode);
    expect(await prisma.accessRole.count({ where: { organizationId: orgId, name: 'Totally Normal Role' } })).toBe(0);
  });

  it('still cannot reach the platform console or another clinic\'s patient afterwards', async () => {
    const console_ = await call('GET', '/platform/organizations');
    expect(console_.statusCode).toBe(403);
    const patient = await call('GET', `/patients/${farPatientId}`);
    expect(patient.statusCode).toBe(404);
    expect(patient.body).not.toContain('ZZLEAK');
  });
});

describe('nobody raises their own authority', () => {
  // The rule is not "only grant what you hold": that would have blocked 49 of
  // 83 job presets for a clinic administrator, and staffing the facility is
  // what role:administer is for. The rule is that you cannot raise your *own*
  // authority, and cannot confer platform authority at all.
  let colleagueId: string;
  beforeAll(async () => {
    colleagueId = (
      await prisma.user.create({
        data: { organizationId: orgId, phone: `0184${Date.now() % 10_000_000}`, role: 'assistant' as never, name: 'New Hire' },
      })
    ).id;
  });

  const doctorPreset = () =>
    prisma.accessRole.findFirstOrThrow({
      where: {
        preset: true,
        permissions: { some: { permission: { key: 'prescription:issue' } } },
        NOT: [{ slug: { startsWith: 'legacy_' } }, { slug: 'system_owner' }],
      },
    });

  it('refuses granting yourself a preset that carries what you lack', async () => {
    // A clinic administrator does not prescribe; prescribing comes from being a
    // doctor. role:administer must not be a way round that for oneself.
    const preset = await doctorPreset();
    const res = await call('POST', `/admin/users/${adminId}/roles`, { roleId: preset.id });
    expect(res.statusCode).toBe(403);
    expect(res.body).toContain('prescription:issue');
    expect(await prisma.userAccessRole.count({ where: { userId: adminId, roleId: preset.id } })).toBe(0);
  });

  it("still lets the administrator assign that preset to someone else", async () => {
    // The legitimate workflow the strict rule would have broken.
    const preset = await doctorPreset();
    const res = await call('POST', `/admin/users/${colleagueId}/roles`, { roleId: preset.id });
    expect(res.statusCode).toBe(201);
  });

  it('refuses assigning System Owner even to someone else', async () => {
    const systemOwner = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'system_owner' } });
    const res = await call('POST', `/admin/users/${colleagueId}/roles`, { roleId: systemOwner.id });
    expect(res.statusCode).toBe(403);
    expect(await prisma.userAccessRole.count({ where: { userId: colleagueId, roleId: systemOwner.id } })).toBe(0);
  });

  it('still grants yourself a preset you fully hold', async () => {
    const pharmacist = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'pharmacist' } });
    const res = await call('POST', `/admin/users/${adminId}/roles`, { roleId: pharmacist.id });
    expect(res.statusCode).toBe(201);
  });

  it('lets an administrator create a facility role with clinical permissions', async () => {
    // A role is a template with no holders yet; granting is where the
    // self-escalation check sits.
    const res = await call('POST', '/admin/roles', { name: 'Prescriber', permissions: ['prescription:issue'] });
    expect(res.statusCode).toBe(201);
  });

  it('refuses editing a role you hold to add what you lack', async () => {
    // Grant yourself a harmless role, then widen it: the self-escalation a
    // grant-time check alone would miss.
    const created = await call('POST', '/admin/roles', { name: 'Ward Clerk', permissions: ['ward:read', 'admission:read'] });
    expect(created.statusCode).toBe(201);
    const roleId = created.json().id as string;
    const granted = await call('POST', `/admin/users/${adminId}/roles`, { roleId });
    expect(granted.statusCode).toBe(201);

    const res = await call('PATCH', `/admin/roles/${roleId}`, { permissions: ['ward:read', 'prescription:issue'] });
    expect(res.statusCode).toBe(403);
    const keys = await prisma.accessRolePermission.findMany({ where: { roleId }, select: { permission: { select: { key: true } } } });
    expect(keys.map((k) => k.permission.key)).not.toContain('prescription:issue');
  });

  it("still lets an administrator edit a role they do not hold", async () => {
    const prescriber = await prisma.accessRole.findFirstOrThrow({ where: { organizationId: orgId, name: 'Prescriber' } });
    const res = await call('PATCH', `/admin/roles/${prescriber.id}`, { permissions: ['prescription:issue', 'prescription:read'] });
    expect(res.statusCode).toBe(200);
  });

  it('refuses any edit that adds a platform permission', async () => {
    const prescriber = await prisma.accessRole.findFirstOrThrow({ where: { organizationId: orgId, name: 'Prescriber' } });
    const res = await call('PATCH', `/admin/roles/${prescriber.id}`, { permissions: ['prescription:issue', 'platform:administer'] });
    expect(res.statusCode).toBe(403);
  });
});

describe('platform authority needs the platform identity', () => {
  it('ignores a System Owner grant made before the grant path was fixed', async () => {
    // Simulate the grant the old code accepted, by writing it directly.
    const systemOwner = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'system_owner' } });
    const legacyGrant = await prisma.userAccessRole.create({ data: { userId: adminId, roleId: systemOwner.id } });
    try {
      const console_ = await call('GET', '/platform/organizations');
      expect(console_.statusCode).toBe(403);
      const patient = await call('GET', `/patients/${farPatientId}`);
      expect(patient.statusCode).toBe(404);
      expect(patient.body).not.toContain('ZZLEAK');
    } finally {
      await prisma.userAccessRole.delete({ where: { id: legacyGrant.id } });
    }
  });

  it('still admits platform staff to the platform console', async () => {
    const platformUser = await prisma.user.create({
      data: { organizationId: orgId, phone: `0183${Date.now() % 10_000_000}`, role: 'backend_admin' as never, name: 'Platform Operator' },
    });
    const platformToken = app.jwt.sign({ sub: platformUser.id, orgId, role: 'backend_admin' as never, name: platformUser.name });
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/platform/organizations',
      headers: { authorization: `Bearer ${platformToken}` },
    });
    expect(res.statusCode).toBe(200);
  });
});

describe('a key held unscoped anywhere applies everywhere', () => {
  it('is not narrowed by an additional ward-scoped grant of the same key', async () => {
    const { effectivePermissions } = await import('../../apps/api/src/plugins/permissions.js');
    const ward = await prisma.ward.create({ data: { organizationId: orgId, name: 'Scope Ward' } });
    // The admin preset holds ward:read unscoped. A ward-scoped grant of a role
    // that also carries ward:read must not confine the admin to that ward.
    const role = await prisma.accessRole.findFirstOrThrow({ where: { organizationId: orgId, name: 'Ward Clerk' } });
    await prisma.userAccessRole.create({ data: { userId: adminId, roleId: role.id, wardId: ward.id } });
    const resolved = await effectivePermissions({ user: { sub: adminId, role: 'admin', orgId } } as never);
    expect(resolved.permissions.has('ward:read')).toBe(true);
    expect(resolved.scopes.get('ward:read') ?? []).toHaveLength(0);
  });
});

describe("a clinic administrator cannot configure the platform's integrations", () => {
  // Every /integrations write lands in the platform organisation's settings:
  // the merchant account all subscription payments go to, the SMS gateway
  // every login OTP goes through. The guard admitted role 'admin', which is a
  // clinic administrator, and production answered 200 to the demo clinic's.
  const PLATFORM_SLUG = process.env.PLATFORM_ORG_SLUG ?? 'connected-care-platform';
  let platformOrgId: string;
  let createdPlatformOrg = false;
  let savedSettings: unknown;

  beforeAll(async () => {
    const existing = await prisma.organization.findUnique({ where: { slug: PLATFORM_SLUG } });
    if (existing) {
      platformOrgId = existing.id;
    } else {
      platformOrgId = (await prisma.organization.create({ data: { slug: PLATFORM_SLUG, name: 'Platform', timezone: 'Asia/Dhaka' } })).id;
      createdPlatformOrg = true;
    }
    savedSettings = (await prisma.organization.findUniqueOrThrow({ where: { id: platformOrgId } })).settings;
  });

  afterAll(async () => {
    if (createdPlatformOrg) await prisma.organization.delete({ where: { id: platformOrgId } }).catch(() => undefined);
    else await prisma.organization.update({ where: { id: platformOrgId }, data: { settings: savedSettings as never } });
  });

  const platformSettings = async () =>
    JSON.stringify((await prisma.organization.findUniqueOrThrow({ where: { id: platformOrgId } })).settings);

  it("cannot read the platform's integration settings", async () => {
    expect((await call('GET', '/integrations')).statusCode).toBe(403);
  });

  it("cannot replace the platform's payment merchant account", async () => {
    const before = await platformSettings();
    const res = await call('PUT', '/integrations/payment', { storeId: 'ZZLEAK-store', storePassword: 'ZZLEAK-pass', sandbox: true });
    expect(res.statusCode).toBe(403);
    expect(await platformSettings()).toBe(before);
  });

  it("cannot replace the SMS gateway every clinic's OTPs go through", async () => {
    const before = await platformSettings();
    const res = await call('PUT', '/integrations/sms', { provider: 'bulksms_bd', apiKey: 'ZZLEAK', senderId: 'ZZLEAK', apiUrl: 'https://example.invalid/sms' });
    expect(res.statusCode).toBe(403);
    expect(await platformSettings()).toBe(before);
  });

  it('cannot verify payments across clinics', async () => {
    expect((await call('POST', '/billing/verify', { tranId: 'CC-none' })).statusCode).toBe(403);
  });

  it('still admits platform staff', async () => {
    const operator = await prisma.user.create({
      data: { organizationId: orgId, phone: `0184${Date.now() % 10_000_000}`, role: 'backend_admin' as never, name: 'Integrations Operator' },
    });
    const operatorToken = app.jwt.sign({ sub: operator.id, orgId, role: 'backend_admin' as never, name: operator.name });
    const res = await app.inject({ method: 'GET', url: '/api/v1/integrations', headers: { authorization: `Bearer ${operatorToken}` } });
    expect(res.statusCode).toBe(200);

    // A save is recorded against the platform, naming who made it -- and not
    // what it was set to.
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/v1/integrations/ai',
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { model: 'audit-probe-model' },
    });
    expect(saved.statusCode).toBe(200);
    const rows = await prisma.auditLog.findMany({ where: { organizationId: platformOrgId, action: 'integration.ai.saved', actorId: operator.id } });
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows[0])).not.toContain('audit-probe-model');
    await prisma.auditLog.deleteMany({ where: { id: rows[0]!.id } });
  });
});

describe('a clinic administrator cannot take over an account above their own', () => {
  // /auth/forgot-password mails a reset link to an account's email, so
  // rewriting the email is signing in as that account. user:administer let an
  // administrator do it to the owner, or to a doctor -- prescribing under a
  // real doctor's name and registration.
  const member = async (role: string, name: string) =>
    prisma.user.create({
      data: { organizationId: orgId, phone: `0185${Math.floor(Math.random() * 10_000_000)}`, role: role as never, name, email: `${role}-${Date.now()}@clinic.test` },
    });
  const emailOf = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).email;

  it("cannot change the owner's email", async () => {
    const owner = await member('org_owner', 'Clinic Owner');
    const res = await call('PATCH', `/admin/users/${owner.id}`, { email: 'taken-over@attacker.test' });
    expect(res.statusCode).toBe(403);
    expect(await emailOf(owner.id)).toBe(owner.email);
  });

  it('cannot switch the owner off', async () => {
    const owner = await member('org_owner', 'Clinic Owner Two');
    const res = await call('PATCH', `/admin/users/${owner.id}`, { active: false });
    expect(res.statusCode).toBe(403);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).active).toBe(true);
  });

  it("cannot change a doctor's email, and so cannot sign in as that doctor", async () => {
    const doctor = await member('doctor', 'Dr Prescriber');
    const res = await call('PATCH', `/admin/users/${doctor.id}`, { email: 'taken-over@attacker.test' });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toContain('prescription:issue');
    expect(await emailOf(doctor.id)).toBe(doctor.email);
  });

  it("still switches a doctor off, renames them, and edits a patient's email", async () => {
    const doctor = await member('doctor', 'Dr Leaving');
    expect((await call('PATCH', `/admin/users/${doctor.id}`, { active: false, name: 'Dr Left' })).statusCode).toBe(200);
    const patient = await member('patient', 'Portal Patient');
    expect((await call('PATCH', `/admin/users/${patient.id}`, { email: 'patient-new@clinic.test' })).statusCode).toBe(200);
    expect(await emailOf(patient.id)).toBe('patient-new@clinic.test');
  });

  it('still edits its own email', async () => {
    expect((await call('PATCH', `/admin/users/${adminId}`, { email: `admin-${Date.now()}@clinic.test` })).statusCode).toBe(200);
  });

  it('rejects a malformed body with 400 rather than writing it', async () => {
    const patient = await member('patient', 'Shape Patient');
    expect((await call('PATCH', `/admin/users/${patient.id}`, { email: { not: 'an email' } })).statusCode).toBe(400);
    expect((await call('PATCH', `/admin/users/${patient.id}`, { active: 'false' })).statusCode).toBe(400);
  });
});

describe("the organisation's settings blob does not cross the API whole", () => {
  // Organization.settings holds every staff member's TOTP secret, the
  // integrations' credentials and doctors' signature keys beside the handful of
  // values the settings page edits. GET returned all of it; PUT replaced all of
  // it with what came back.
  const SECRET = 'ZZSECRET-totp';
  const seeded = {
    queue: { tokenPrefix: 'B-' },
    twoFactor: { 'some-user': { secret: SECRET, enabled: true } },
    integrations: { payment: { storeId: 'store', storePassword: SECRET } },
    'signature:doctor:some-doctor': `uploads/${SECRET}.png`,
  };
  let saved: unknown;

  beforeAll(async () => {
    saved = (await prisma.organization.findUniqueOrThrow({ where: { id: orgId } })).settings;
    await prisma.organization.update({ where: { id: orgId }, data: { settings: seeded } });
  });
  afterAll(async () => {
    await prisma.organization.update({ where: { id: orgId }, data: { settings: (saved ?? {}) as never } });
  });

  it('GET /admin/settings and GET /admin/organization return no secret', async () => {
    for (const url of ['/admin/settings', '/admin/organization']) {
      const res = await call('GET', url);
      expect(res.statusCode, url).toBe(200);
      expect(res.body, url).not.toContain('ZZSECRET');
      expect(res.body, url).toContain('"tokenPrefix":"B-"');
    }
  });

  it('PATCH /admin/organization does not echo the settings back', async () => {
    const res = await call('PATCH', '/admin/organization', { name: 'Escalation Clinic' });
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain('ZZSECRET');
  });

  it("PUT /admin/settings cannot remove a colleague's 2FA or replace a doctor's signature", async () => {
    const refused = await call('PUT', '/admin/settings', { settings: { queue: { tokenPrefix: 'C-' }, twoFactor: {} } });
    expect(refused.statusCode).toBe(400);
    const signature = await call('PUT', '/admin/settings', { settings: { 'signature:doctor:some-doctor': 'uploads/mine.png' } });
    expect(signature.statusCode).toBe(400);

    const ok = await call('PUT', '/admin/settings', { settings: { queue: { tokenPrefix: 'C-' } } });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).not.toContain('ZZSECRET');

    const stored = (await prisma.organization.findUniqueOrThrow({ where: { id: orgId } })).settings as Record<string, any>;
    expect(stored.queue.tokenPrefix).toBe('C-');
    expect(stored.twoFactor['some-user'].secret).toBe(SECRET);
    expect(stored['signature:doctor:some-doctor']).toBe(`uploads/${SECRET}.png`);
    expect(stored.integrations.payment.storePassword).toBe(SECRET);
  });
});

describe('POST /admin/staff hospital role preset creation stays bounded', () => {
  it('creates an assistant with AssistantProfile and UserAccessRole grant for cashier preset', async () => {
    const phone = `0179${Date.now().toString().slice(-7)}`;
    const res = await call('POST', '/admin/staff', {
      name: 'Hospital Cashier',
      phone,
      password: 'Password123!',
      role: 'assistant',
      presetSlug: 'cashier',
    });
    expect(res.statusCode).toBe(201);
    const created = res.json();
    expect(created.role).toBe('assistant');
    expect(created.presetSlug).toBe('cashier');

    const profile = await prisma.assistantProfile.findUnique({ where: { userId: created.id } });
    expect(profile).not.toBeNull();
    const grants = await prisma.userAccessRole.findMany({
      where: { userId: created.id },
      include: { role: { select: { slug: true } } },
    });
    expect(grants.map((g) => g.role.slug)).toContain('cashier');
  });

  it('creates a lab_tech with UserAccessRole grant for pathologist preset', async () => {
    const phone = `0178${Date.now().toString().slice(-7)}`;
    const res = await call('POST', '/admin/staff', {
      name: 'Hospital Pathologist',
      phone,
      password: 'Password123!',
      role: 'lab_tech',
      presetSlug: 'pathologist',
    });
    expect(res.statusCode).toBe(201);
    const created = res.json();
    expect(created.role).toBe('lab_tech');
    expect(created.presetSlug).toBe('pathologist');
  });

  it('refuses creating staff with system_owner or legacy_* presets', async () => {
    const stamp = Date.now().toString().slice(-7);
    const sysRes = await call('POST', '/admin/staff', {
      name: 'Escalated Staff',
      phone: `0177${stamp}`,
      password: 'Password123!',
      role: 'admin',
      presetSlug: 'system_owner',
    });
    expect(sysRes.statusCode).toBe(403);

    const legacyRes = await call('POST', '/admin/staff', {
      name: 'Legacy Staff',
      phone: `0176${stamp}`,
      password: 'Password123!',
      role: 'admin',
      presetSlug: 'legacy_admin',
    });
    expect(legacyRes.statusCode).toBe(400);
  });
});
