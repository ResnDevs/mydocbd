/**
 * Invariant checks for the RBAC layer, in the style of check-hospital-invariant.
 *
 * The one that matters most is the superset check: introducing permissions must
 * not revoke access that requireRole grants today. Everything else guards
 * against failing open.
 *
 * Run against a scratch database: DATABASE_URL=... npx tsx scripts/check-rbac.ts
 */
import { PrismaClient } from '@prisma/client';
import { PERMISSIONS, PRESET_ROLES, LEGACY_ROLE_PRESETS, seedRbac } from '@connected-care/db';
import { effectivePermissions } from '../apps/api/src/plugins/permissions.js';

const prisma = new PrismaClient();
let failures = 0;

function check(name: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

/** effectivePermissions only reads request.user and a symbol cache. */
const asRequest = (sub: string, orgId: string, role: string) =>
  ({ user: { sub, orgId, role, name: 'check' } }) as never;

async function main() {
  console.log('seeding…');
  const counts = await seedRbac(prisma);
  check('seed reports the catalogue size', counts.permissions === PERMISSIONS.length, `${counts.permissions}`);

  // Excludes the fingerprint row, which is catalogue metadata, not a permission.
  const permCount = await prisma.permission.count({ where: { NOT: { resource: '_meta' } } });
  check('every catalogue permission is a row', permCount === PERMISSIONS.length, `${permCount} rows`);

  const presetCount = await prisma.accessRole.count({ where: { preset: true } });
  const expected = PRESET_ROLES.length + Object.keys(LEGACY_ROLE_PRESETS).length;
  check('every preset role is a row', presetCount === expected, `${presetCount} of ${expected}`);

  // Re-running must not duplicate or drift.
  await seedRbac(prisma);
  check('seed is idempotent', (await prisma.accessRole.count({ where: { preset: true } })) === expected);
  check('permissions not duplicated', (await prisma.permission.count({ where: { NOT: { resource: '_meta' } } })) === PERMISSIONS.length);

  // The second run above must have short-circuited on the fingerprint.
  const again = await seedRbac(prisma);
  check('an unchanged catalogue is skipped', again.skipped === true);
  const forced = await seedRbac(prisma, { force: true });
  check('force reconciles anyway', forced.skipped === false);

  // No role can hold the metadata row.
  const metaHeld = await prisma.accessRolePermission.count({ where: { permission: { resource: '_meta' } } });
  check('no role holds the fingerprint row', metaHeld === 0);

  // The superset property, stated explicitly per legacy role.
  for (const [role, keys] of Object.entries(LEGACY_ROLE_PRESETS)) {
    const got = new Set(
      (await prisma.accessRole
        .findFirst({
          where: { preset: true, slug: `legacy_${role}` },
          select: { permissions: { select: { permission: { select: { key: true } } } } },
        })
        .then((r) => r?.permissions ?? []))
        .map((x) => x.permission.key),
    );
    const missing = [...new Set(keys)].filter((k) => !got.has(k));
    check(`legacy ${role} preset is complete`, missing.length === 0, missing.slice(0, 3).join(', '));
  }

  // Resolution against a real user.
  const org = await prisma.organization.create({
    data: { slug: `rbac-check-${Date.now()}`, name: 'RBAC Check', timezone: 'Asia/Dhaka' },
  });
  const user = await prisma.user.create({
    data: { organizationId: org.id, phone: `0190${Date.now() % 10000000}`, role: 'assistant', name: 'Checker' },
  });

  const base = await effectivePermissions(asRequest(user.id, org.id, 'assistant'));
  check('identity role alone resolves permissions', base.permissions.size > 0, `${base.permissions.size}`);
  check('assistant can book an appointment', base.permissions.has('appointment:create'));
  check('assistant cannot verify a lab result', !base.permissions.has('result:verify'));
  check('assistant cannot post to the ledger', !base.permissions.has('ledger:post'));

  // A grant adds authority.
  const verifier = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'lab_verifier' } });
  await prisma.userAccessRole.create({ data: { userId: user.id, roleId: verifier.id } });
  const granted = await effectivePermissions(asRequest(user.id, org.id, 'assistant'));
  check('a grant adds result:verify', granted.permissions.has('result:verify'));
  check('a grant does not remove existing permissions', granted.permissions.has('appointment:create'));

  // An expired grant must not count.
  const cfo = await prisma.accessRole.findFirstOrThrow({ where: { preset: true, slug: 'cfo' } });
  await prisma.userAccessRole.create({
    data: { userId: user.id, roleId: cfo.id, expiresAt: new Date(Date.now() - 60_000), reason: 'expired delegation' },
  });
  const afterExpiry = await effectivePermissions(asRequest(user.id, org.id, 'assistant'));
  check('an expired grant confers nothing', !afterExpiry.permissions.has('ledger:post'));

  // A future expiry still counts.
  await prisma.userAccessRole.create({
    data: { userId: user.id, roleId: cfo.id, expiresAt: new Date(Date.now() + 3_600_000), reason: 'cover' },
  });
  const live = await effectivePermissions(asRequest(user.id, org.id, 'assistant'));
  check('an unexpired grant confers its permissions', live.permissions.has('ledger:post'));

  // An inactive role confers nothing. Pick a permission nothing granted so far
  // holds, and assert that first - otherwise this passes for the wrong reason,
  // which is exactly what happened when it was written against payment:refund
  // while the CFO grant above already carried it.
  const PROBE = 'patient:merge';
  check(`${PROBE} is not already held`, !live.permissions.has(PROBE));
  const custom = await prisma.accessRole.create({
    data: { organizationId: org.id, name: 'Temp Role', active: false },
  });
  const probePerm = await prisma.permission.findFirstOrThrow({ where: { key: PROBE } });
  await prisma.accessRolePermission.create({ data: { roleId: custom.id, permissionId: probePerm.id } });
  await prisma.userAccessRole.create({ data: { userId: user.id, roleId: custom.id } });
  const withInactive = await effectivePermissions(asRequest(user.id, org.id, 'assistant'));
  check('a deactivated role confers nothing', !withInactive.permissions.has(PROBE));

  // …and activating it does confer, so the filter is the thing being tested.
  await prisma.accessRole.update({ where: { id: custom.id }, data: { active: true } });
  const withActive = await effectivePermissions(asRequest(user.id, org.id, 'assistant'));
  check('activating that role confers it', withActive.permissions.has(PROBE));

  // The partial unique index must stop a duplicate preset slug.
  let slugGuarded = false;
  try {
    await prisma.accessRole.create({ data: { slug: 'cfo', name: 'Duplicate CFO', preset: true } });
  } catch {
    slugGuarded = true;
  }
  check('duplicate preset slug is rejected by the database', slugGuarded);

  // Unknown permission keys must be held by nobody.
  const unknown = await prisma.permission.findFirst({ where: { key: 'nonexistent:action' } });
  check('an unknown permission key does not exist', unknown === null);

  // A patient identity preset must hold nothing: the permission vocabulary has
  // no notion of "my own record", so any read permission here is facility-wide.
  const patientPreset = await prisma.accessRole.findFirst({
    where: { preset: true, slug: 'legacy_patient' },
    include: { _count: { select: { permissions: true } } },
  });
  check('the patient identity preset holds no permissions', patientPreset?._count.permissions === 0, `${patientPreset?._count.permissions} held`);

  // Separation of duties: nobody but the platform superuser holds everything.
  const sensitive = PERMISSIONS.filter((p) => p.sensitive).map((p) => p.key);
  const broad = await prisma.accessRole.findMany({
    where: { preset: true, slug: { notIn: ['system_owner', 'legacy_backend_admin'] } },
    select: { slug: true, permissions: { select: { permission: { select: { key: true } } } } },
  });
  const holdsAll = broad.filter((r) => {
    const keys = new Set(r.permissions.map((x) => x.permission.key));
    return sensitive.every((k) => keys.has(k));
  });
  check('no ordinary role holds every sensitive permission', holdsAll.length === 0, holdsAll.map((r) => r.slug).join(', '));

  await prisma.organization.delete({ where: { id: org.id } });
  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
