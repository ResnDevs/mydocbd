/**
 * Proves that handlers which once read request.body through an unchecked cast
 * now reject a malformed body with 400 instead of failing some other way.
 *
 * A TypeScript cast is erased at runtime, so a missing field arrived as
 * undefined and took one of two paths, both verified against Postgres:
 *
 *   - into create() for a NOT NULL column -> PrismaClientValidationError, i.e.
 *     a 500 where a 400 belongs;
 *   - into a findFirst() where-clause -> Prisma DROPS an undefined condition,
 *     so `where: { id: undefined, organizationId }` matched an ARBITRARY row.
 *     POST /prescriptions with no patientId therefore attached a prescription
 *     to whichever patient came first in the organisation.
 *
 * The second is why this check exists: a 500 is loud, a prescription on the
 * wrong patient is silent. Each route below is probed with {} and must answer
 * 400 — never 500, and never 2xx.
 *
 *   DATABASE_URL=... JWT_SECRET=test npx tsx scripts/check-body-validation.ts
 */
import Fastify from 'fastify';
import { ZodError } from 'zod';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { seedRbac } from '@connected-care/db';
import { adminMgmtRoutes } from '../apps/api/src/routes/admin-mgmt.js';
import { cmsRoutes } from '../apps/api/src/routes/cms.js';
import { patientRoutes } from '../apps/api/src/routes/patients.js';
import { prescriptionRoutes } from '../apps/api/src/routes/prescriptions.js';
import { inventoryRoutes } from '../apps/api/src/routes/inventory.js';
import { assistantRoutes } from '../apps/api/src/routes/assistants.js';

const prisma = new PrismaClient();
let failures = 0;

function check(name: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

/** Routes whose body was previously cast, with the role that reaches them. */
const PROBES: Array<[method: string, url: string, role: string]> = [
  ['POST', '/admin/chambers', 'admin'],
  ['POST', '/admin/drugs', 'admin'],
  ['POST', '/admin/content/some-key/revert', 'admin'],
  ['PUT', '/admin/feature-flags', 'admin'],
  ['POST', '/patients', 'doctor'],
  ['POST', '/prescriptions', 'doctor'],
  // Migrated to requirePermission on 2026-10-27. Each parses its body with
  // zod on the first line, so an empty body must be a 400 and not a 500 --
  // the bare check harness returns 500 for an unhandled throw, which is what
  // made this worth asserting rather than assuming.
  ['POST', '/inventory', 'admin'],
  // PATCH /inventory/:id is deliberately absent: every field in its body is
  // optional, so {} is a *valid* body and the route answers 404 for the
  // missing item. An empty-body probe proves nothing there, and reading a
  // 404 as a validation failure would have been a false pass.
  ['POST', '/assistants/invites', 'doctor'],
];

async function main() {
  await seedRbac(prisma);

  const app = Fastify({ logger: false });
  await app.register(jwt, { secret: process.env.JWT_SECRET ?? 'check-secret', sign: { expiresIn: '7d' } });
  app.setErrorHandler((err, _req, reply) => {
    // Duck-type on `issues` instead of `instanceof ZodError`. The schemas live in
    // packages/shared, which can resolve its own copy of zod, and instanceof is
    // false across two copies of the same class — which is why an earlier version
    // of this check reported every correctly-rejected body as a 500.
    const issues = (err as { issues?: Array<{ path: Array<string | number>; message: string }> }).issues;
    if (issues) {
      return reply.status(400).send({
        error: 'Invalid input',
        message: issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
      });
    }
    if (typeof (err as { statusCode?: number }).statusCode === 'number') {
      return reply.status((err as { statusCode: number }).statusCode).send({ error: err.name, message: err.message });
    }
    return reply.status(500).send({ error: 'Internal Server Error', message: err.message, kind: (err as Error).constructor.name });
  });

  await app.register(
    async (api) => {
      await adminMgmtRoutes(api);
      await cmsRoutes(api);
      await patientRoutes(api);
      await prescriptionRoutes(api);
      await inventoryRoutes(api);
      await assistantRoutes(api);
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  const stamp = Date.now();
  const org = await prisma.organization.create({
    data: { slug: `bodyval-${stamp}`, name: 'Body Validation', timezone: 'Asia/Dhaka' },
  });

  const tokens: Record<string, string> = {};
  for (const [i, role] of ['admin', 'doctor'].entries()) {
    const u = await prisma.user.create({
      data: { organizationId: org.id, phone: `0195${stamp % 100000}${i}`, role: role as never, name: `${role} user` },
    });
    tokens[role] = app.jwt.sign({ sub: u.id, orgId: org.id, role: role as never, name: u.name });
  }

  // Two patients, so a dropped where-condition would have something to match.
  for (const [n, nm] of [['A', 'Alice First'], ['B', 'Bob Second']] as const) {
    await prisma.patient.create({
      data: {
        id: `P-${n}-${stamp}`, organizationId: org.id, name: nm, init: n,
        age: 30, sex: 'F', blood: 'A+', phone: `017${n === 'A' ? 1 : 2}${stamp % 1000000}`,
      },
    });
  }

  console.log('an empty body must be rejected with 400');
  for (const [method, url, role] of PROBES) {
    const res = await app.inject({
      method: method as never,
      url: `/api/v1${url}`,
      headers: { authorization: `Bearer ${tokens[role]}` },
      payload: {},
    });
    check(`${method} ${url}`, res.statusCode === 400, `got ${res.statusCode} ${res.body.slice(0, 90)}`);
  }

  console.log('\nand the silent one: a prescription must not land on an arbitrary patient');
  // Prescription has no organizationId column; this is a scratch database, so a
  // bare count is an exact before/after.
  const before = await prisma.prescription.count();
  const rx = await app.inject({
    method: 'POST',
    url: '/api/v1/prescriptions',
    headers: { authorization: `Bearer ${tokens.doctor}` },
    payload: { dx: 'no patientId supplied' },
  });
  const after = await prisma.prescription.count();
  check('POST /prescriptions without patientId is rejected', rx.statusCode === 400, `got ${rx.statusCode}`);
  check('no prescription row was created', after === before, `${before} -> ${after}`);

  console.log('\na well-formed body still works');
  const ok = await app.inject({
    method: 'POST',
    url: '/api/v1/patients',
    headers: { authorization: `Bearer ${tokens.doctor}` },
    // age as a string on purpose: the old cast passed it to Prisma unchanged,
    // so coercion keeps a caller that was previously working.
    payload: { name: 'Carol Third', age: '45', sex: 'F', blood: 'O+', phone: `0179${stamp % 1000000}` },
  });
  check('POST /patients accepts a valid body', ok.statusCode < 400, `got ${ok.statusCode} ${ok.body.slice(0, 90)}`);
  check('a numeric string age is coerced, not rejected', ok.statusCode !== 400);

  await app.close();
  await prisma.organization.delete({ where: { id: org.id } });
  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
