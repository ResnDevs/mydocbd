/**
 * Runtime proof that migrating hospital.ts from requireRole to
 * requirePermission preserved access, role by role and endpoint by endpoint.
 *
 * check-guard-parity.ts compares the mapping against the seeded presets, which
 * is a statement about data. This drives the real guards over HTTP and compares
 * the outcome against the role tiers as they were before the migration, which
 * is a statement about behaviour. Both are worth having: the first is fast and
 * catches a bad mapping before any code changes, the second catches a guard
 * wired to the wrong permission.
 *
 *   DATABASE_URL=... JWT_SECRET=test npx tsx scripts/check-hospital-guards.ts
 */
import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { hospitalRoutes } from '../apps/api/src/routes/hospital.js';

const prisma = new PrismaClient();
let failures = 0;

/**
 * The tiers as hospital.ts defined them before the migration — with one
 * wrinkle. The old requireRole carried a superuser clause:
 *
 *   role === 'backend_admin' && roles.includes('admin')
 *
 * so backend_admin reached every admin-gated route without being listed. A
 * tier table that ignores that understates the old access and makes a correct
 * migration look like a regression, which is exactly what it did on the first
 * run of this check. `withSuperuser` restores it.
 */
const withSuperuser = (roles: string[]) =>
  roles.includes('admin') && !roles.includes('backend_admin') ? [...roles, 'backend_admin'] : roles;

const STRUCTURE = withSuperuser(['org_owner', 'admin']);
const FLOOR_WRITE = withSuperuser(['org_owner', 'admin', 'assistant', 'doctor']);
const FLOOR_READ = withSuperuser(['org_owner', 'admin', 'assistant', 'doctor', 'lab_tech', 'backend_admin']);
const ALL = ['org_owner', 'admin', 'assistant', 'doctor', 'lab_tech', 'backend_admin', 'patient'];

/** Reads only — a write would need valid bodies and would mutate state. */
const READS: Array<[string, string[]]> = [
  ['/org/hospital/overview', FLOOR_READ],
  ['/org/hospital/departments', FLOOR_READ],
  ['/org/hospital/wards', FLOOR_READ],
  ['/org/hospital/beds', FLOOR_READ],
  ['/org/hospital/admissions', FLOOR_READ],
];

/** Writes, probed with an empty body: authorization runs before validation, so
 *  403 vs "not 403" is the signal. A permitted caller gets 400 instead. */
const WRITES: Array<[string, string, string[]]> = [
  ['POST', '/org/hospital/departments', STRUCTURE],
  ['POST', '/org/hospital/wards', STRUCTURE],
  ['POST', '/org/hospital/beds', STRUCTURE],
  ['PATCH', '/org/hospital/beds/00000000-0000-0000-0000-000000000000', FLOOR_WRITE],
  ['POST', '/org/hospital/admissions', FLOOR_WRITE],
];

function check(name: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  await seedRbac(prisma);

  const app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  await app.register(async (api) => hospitalRoutes(api), { prefix: '/api/v1' });
  await app.ready();

  const stamp = Date.now();
  const org = await prisma.organization.create({
    data: { slug: `hosp-guards-${stamp}`, name: 'Guard Check', timezone: 'Asia/Dhaka' },
  });

  const tokens: Record<string, string> = {};
  for (const [i, role] of ALL.entries()) {
    const u = await prisma.user.create({
      data: { organizationId: org.id, phone: `019${stamp % 100000}${i}`, role: role as never, name: `${role} user` },
    });
    tokens[role] = app.jwt.sign({ sub: u.id, orgId: org.id, role, name: u.name });
  }

  const status = (method: string, url: string, role: string) =>
    app
      .inject({ method: method as never, url: `/api/v1${url}`, headers: { authorization: `Bearer ${tokens[role]}` } })
      .then((r) => r.statusCode);

  console.log('reads — every role formerly in FLOOR_READ must still be allowed');
  for (const [url, allowed] of READS) {
    for (const role of ALL) {
      const code = await status('GET', url, role);
      const shouldPass = allowed.includes(role);
      check(
        `${role.padEnd(14)} GET ${url}`,
        shouldPass ? code !== 403 : code === 403,
        shouldPass ? `expected not 403, got ${code}` : `expected 403, got ${code}`,
      );
    }
  }

  console.log('\nwrites — authorization runs before body validation, so 403 is the signal');
  for (const [method, url, allowed] of WRITES) {
    for (const role of ALL) {
      const code = await status(method, url, role);
      const shouldPass = allowed.includes(role);
      check(
        `${role.padEnd(14)} ${method} ${url.replace(/\/0{8}.*/, '/:id')}`,
        shouldPass ? code !== 403 : code === 403,
        shouldPass ? `expected not 403, got ${code}` : `expected 403, got ${code}`,
      );
    }
  }

  // A grant must be able to extend reach beyond the identity role: this is the
  // whole point of the migration, so it is worth asserting rather than assuming.
  console.log('\na grant extends reach beyond the identity role');
  const patient = await prisma.user.findFirstOrThrow({ where: { organizationId: org.id, role: 'patient' } });
  check('patient is refused the ward list', (await status('GET', '/org/hospital/wards', 'patient')) === 403);
  const bedManager = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'bed_manager' } });
  await prisma.userAccessRole.create({ data: { userId: patient.id, roleId: bedManager.id } });
  const after = await app.inject({
    method: 'GET',
    url: '/api/v1/org/hospital/wards',
    headers: { authorization: `Bearer ${tokens.patient}` },
  });
  check('granting Bed Manager admits them', after.statusCode !== 403, `got ${after.statusCode}`);

  await app.close();
  await prisma.organization.delete({ where: { id: org.id } });
  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
