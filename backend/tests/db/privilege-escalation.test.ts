import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance, type InjectOptions } from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { roleRoutes } from '../../apps/api/src/routes/roles.js';
import { platformRoutes } from '../../apps/api/src/routes/platform.js';
import { patientRoutes } from '../../apps/api/src/routes/patients.js';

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
