/**
 * HTTP-level checks for the role administration API, using Fastify's inject()
 * so no test framework or listening socket is needed.
 *
 * What matters here is authorization: that `role:administer` actually gates
 * these routes, that a facility cannot touch another's roles or presets, and
 * that a grant cannot reference a ward belonging to someone else.
 *
 * Run against a scratch database:
 *   DATABASE_URL=... JWT_SECRET=test npx tsx scripts/check-roles-api.ts
 */
import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { roleRoutes } from '../apps/api/src/routes/roles.js';

const prisma = new PrismaClient();
const SECRET = process.env.JWT_SECRET ?? 'check-secret';
let failures = 0;

function check(name: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

async function main() {
  await seedRbac(prisma);

  const app = Fastify({ logger: false });
  await app.register(jwt, { secret: SECRET, sign: { expiresIn: '7d' } });
  await app.register(async (api) => roleRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  const stamp = Date.now();
  const orgA = await prisma.organization.create({
    data: { slug: `roles-a-${stamp}`, name: 'Facility A', timezone: 'Asia/Dhaka' },
  });
  const orgB = await prisma.organization.create({
    data: { slug: `roles-b-${stamp}`, name: 'Facility B', timezone: 'Asia/Dhaka' },
  });

  const mk = async (orgId: string, role: string, phone: string) =>
    prisma.user.create({ data: { organizationId: orgId, phone, role: role as never, name: `${role} user` } });

  const adminA = await mk(orgA.id, 'admin', `0191${stamp % 1000000}`);
  const nurseA = await mk(orgA.id, 'assistant', `0192${stamp % 1000000}`);
  const adminB = await mk(orgB.id, 'admin', `0193${stamp % 1000000}`);

  const tok = (u: { id: string; organizationId: string; role: string; name: string }) =>
    app.jwt.sign({ sub: u.id, orgId: u.organizationId, role: u.role as never, name: u.name });

  const call = (method: string, url: string, token?: string, payload?: unknown) =>
    app.inject({
      method: method as never,
      url: `/api/v1${url}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(payload === undefined ? {} : { payload: payload as never }),
    });

  const tAdminA = tok(adminA);
  const tNurseA = tok(nurseA);
  const tAdminB = tok(adminB);

  // ── Authorization ────────────────────────────────────────────────────────
  check('unauthenticated is rejected', (await call('GET', '/admin/roles')).statusCode === 401);
  check('admin holds role:administer', (await call('GET', '/admin/roles', tAdminA)).statusCode === 200);

  const nurseRes = await call('GET', '/admin/roles', tNurseA);
  check('an assistant cannot administer roles', nurseRes.statusCode === 403, `got ${nurseRes.statusCode}`);
  check('the 403 names the permission needed', JSON.parse(nurseRes.body).error?.required?.includes('role:administer'));

  // ── Catalogue and listing ────────────────────────────────────────────────
  const cat = JSON.parse((await call('GET', '/admin/permissions', tAdminA)).body);
  check('catalogue is returned', Array.isArray(cat) && cat.length > 90, `${cat.length}`);
  check('catalogue excludes the fingerprint row', !cat.some((p: { resource: string }) => p.resource === '_meta'));

  const roles = JSON.parse((await call('GET', '/admin/roles', tAdminA)).body);
  check('presets are listed', roles.some((r: { preset: boolean }) => r.preset));
  check('presets are not editable', roles.filter((r: { preset: boolean }) => r.preset).every((r: { editable: boolean }) => !r.editable));

  // ── Creating a facility role ─────────────────────────────────────────────
  const created = await call('POST', '/admin/roles', tAdminA, {
    name: 'Night Verifier',
    description: 'Verifies results on the night shift.',
    permissions: ['result:verify', 'result:read'],
  });
  check('a facility role can be created', created.statusCode === 201, `got ${created.statusCode}`);
  const roleId = JSON.parse(created.body).id as string;

  const dupe = await call('POST', '/admin/roles', tAdminA, { name: 'Night Verifier', permissions: [] });
  check('a duplicate role name is rejected', dupe.statusCode === 409, `got ${dupe.statusCode}`);

  const bogus = await call('POST', '/admin/roles', tAdminA, {
    name: 'Bogus',
    permissions: ['result:verify', 'nonsense:action'],
  });
  check('an unknown permission key is rejected', bogus.statusCode === 400);
  check('the rejection names the bad key', JSON.parse(bogus.body).error?.unknown?.includes('nonsense:action'));

  // ── Tenant isolation ─────────────────────────────────────────────────────
  const crossEdit = await call('PATCH', `/admin/roles/${roleId}`, tAdminB, { name: 'Hijacked' });
  check("another facility cannot edit this role", crossEdit.statusCode === 404, `got ${crossEdit.statusCode}`);

  const presetId = roles.find((r: { preset: boolean }) => r.preset).id as string;
  const presetEdit = await call('PATCH', `/admin/roles/${presetId}`, tAdminA, { name: 'Renamed preset' });
  check('a preset cannot be edited', presetEdit.statusCode === 404, `got ${presetEdit.statusCode}`);

  const presetDelete = await call('DELETE', `/admin/roles/${presetId}`, tAdminA);
  check('a preset cannot be deleted', presetDelete.statusCode === 404);

  // ── Grants ───────────────────────────────────────────────────────────────
  const granted = await call('POST', `/admin/users/${nurseA.id}/roles`, tAdminA, {
    roleId,
    reason: 'night shift cover',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  check('a role can be granted', granted.statusCode === 201, `got ${granted.statusCode}`);
  const grantId = JSON.parse(granted.body).id as string;

  const perms = JSON.parse((await call('GET', '/me/permissions', tNurseA)).body);
  check('the grant reaches the holder', perms.permissions.includes('result:verify'));
  check('the holder keeps their identity permissions', perms.permissions.includes('appointment:create'));

  const legacyPreset = roles.find((r: { slug: string | null }) => r.slug?.startsWith('legacy_'));
  const legacyGrant = await call('POST', `/admin/users/${nurseA.id}/roles`, tAdminA, { roleId: legacyPreset.id });
  check('an identity preset cannot be granted', legacyGrant.statusCode === 400, `got ${legacyGrant.statusCode}`);

  const pastGrant = await call('POST', `/admin/users/${nurseA.id}/roles`, tAdminA, {
    roleId,
    expiresAt: new Date(Date.now() - 1000).toISOString(),
  });
  check('a grant cannot expire in the past', pastGrant.statusCode === 400);

  // A ward belonging to another facility must not be usable as scope.
  const deptB = await prisma.department.create({ data: { organizationId: orgB.id, name: 'Medicine B' } });
  const wardB = await prisma.ward.create({ data: { organizationId: orgB.id, name: 'Ward B', departmentId: deptB.id } });
  const badScope = await call('POST', `/admin/users/${nurseA.id}/roles`, tAdminA, { roleId, wardId: wardB.id });
  check("another facility's ward is rejected as scope", badScope.statusCode === 400, `got ${badScope.statusCode}`);

  const crossGrant = await call('POST', `/admin/users/${nurseA.id}/roles`, tAdminB, { roleId });
  check('another facility cannot grant to this user', crossGrant.statusCode === 404);

  // ── Deletion guard and revocation ────────────────────────────────────────
  const inUse = await call('DELETE', `/admin/roles/${roleId}`, tAdminA);
  check('a held role cannot be deleted', inUse.statusCode === 409, `got ${inUse.statusCode}`);

  check('a grant can be revoked', (await call('DELETE', `/admin/users/${nurseA.id}/roles/${grantId}`, tAdminA)).statusCode === 200);

  const afterRevoke = JSON.parse((await call('GET', '/me/permissions', tNurseA)).body);
  check('revoking removes the permission', !afterRevoke.permissions.includes('result:verify'));

  // ── Audit ────────────────────────────────────────────────────────────────
  const actions = (
    await prisma.auditLog.findMany({ where: { organizationId: orgA.id }, select: { action: true } })
  ).map((a) => a.action);
  for (const want of ['role.create', 'role.grant', 'role.revoke']) {
    check(`${want} is audited`, actions.includes(want));
  }

  await app.close();
  await prisma.organization.deleteMany({ where: { id: { in: [orgA.id, orgB.id] } } });
  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
