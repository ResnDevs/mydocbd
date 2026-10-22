/**
 * Seeds the permission catalogue and the preset roles.
 *
 * Idempotent, and run as part of the deploy: adding a permission or a role to
 * the catalogue must take effect without anyone editing production by hand.
 *
 * Presets are reconciled, not merely created — if a preset's permission set
 * changes in code, the seeded role is brought into line. Custom roles a
 * facility has defined are never touched.
 */
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PERMISSIONS } from './catalog.js';
import { PRESET_ROLES, LEGACY_ROLE_PRESETS } from './roles.js';

/**
 * Fingerprint of everything this seeder would write. Reconciling 98
 * permissions and 90 roles costs ~450 sequential round trips, which measured
 * at 2m10s against the production pooler - on every deploy, almost always to
 * write nothing. So we record the fingerprint and skip the whole pass when the
 * catalogue has not changed.
 *
 * Stored as a Permission row rather than a new table: it is catalogue
 * metadata, and a table for one value is not worth a migration. The `_meta`
 * resource is outside the resource:action vocabulary, so no role can hold it
 * and no guard can ask for it.
 */
const FINGERPRINT_KEY = '_meta:fingerprint';

function fingerprint(): string {
  const payload = JSON.stringify({
    permissions: PERMISSIONS.map((p) => [p.key, p.domain, p.label, p.sensitive ?? false]).sort(),
    roles: PRESET_ROLES.map((r) => [r.slug, r.name, r.description, r.baseRole, [...r.permissions].sort()]).sort(),
    legacy: Object.entries(LEGACY_ROLE_PRESETS).map(([k, v]) => [k, [...new Set(v)].sort()]).sort(),
  });
  return createHash('sha256').update(payload).digest('hex');
}

export async function seedRbac(
  prisma: PrismaClient,
  options: { force?: boolean } = {},
): Promise<{ permissions: number; roles: number; skipped: boolean }> {
  const fp = fingerprint();
  const roleTotal = PRESET_ROLES.length + Object.keys(LEGACY_ROLE_PRESETS).length;

  if (!options.force) {
    const seen = await prisma.permission.findUnique({ where: { key: FINGERPRINT_KEY } });
    if (seen?.label === fp) {
      return { permissions: PERMISSIONS.length, roles: roleTotal, skipped: true };
    }
  }

  for (const def of PERMISSIONS) {
    const [resource, action] = def.key.split(':');
    await prisma.permission.upsert({
      where: { key: def.key },
      create: { key: def.key, resource, action, domain: def.domain, label: def.label, sensitive: def.sensitive ?? false },
      update: { domain: def.domain, label: def.label, sensitive: def.sensitive ?? false },
    });
  }

  const byKey = new Map(
    (await prisma.permission.findMany({ select: { id: true, key: true } })).map((r) => [r.key, r.id]),
  );

  const roles: Array<{ slug: string; name: string; description: string | null; baseRole: string | null; keys: string[] }> = [
    ...PRESET_ROLES.map((r) => ({
      slug: r.slug,
      name: r.name,
      description: r.description,
      baseRole: r.baseRole,
      keys: r.permissions,
    })),
    // One preset per legacy identity role, which is what the resolver reads
    // for a caller who has been granted nothing explicitly.
    ...Object.entries(LEGACY_ROLE_PRESETS).map(([role, keys]) => ({
      slug: `legacy_${role}`,
      name: `${role} (identity role)`,
      description: 'Permissions implied by the UserRole enum value, for backward compatibility.',
      baseRole: role,
      keys,
    })),
  ];

  for (const r of roles) {
    const existing = await prisma.accessRole.findFirst({ where: { preset: true, slug: r.slug } });
    const role = existing
      ? await prisma.accessRole.update({
          where: { id: existing.id },
          data: { name: r.name, description: r.description, baseRole: r.baseRole as never },
        })
      : await prisma.accessRole.create({
          data: {
            slug: r.slug,
            name: r.name,
            description: r.description,
            baseRole: r.baseRole as never,
            preset: true,
          },
        });

    const want = new Set(r.keys.filter((k) => byKey.has(k)));
    const have = new Set(
      (await prisma.accessRolePermission.findMany({
        where: { roleId: role.id },
        select: { permission: { select: { key: true } } },
      })).map((x) => x.permission.key),
    );

    const toAdd = [...want].filter((k) => !have.has(k));
    const toDrop = [...have].filter((k) => !want.has(k));

    if (toAdd.length) {
      await prisma.accessRolePermission.createMany({
        data: toAdd.map((k) => ({ roleId: role.id, permissionId: byKey.get(k)! })),
        skipDuplicates: true,
      });
    }
    if (toDrop.length) {
      await prisma.accessRolePermission.deleteMany({
        where: { roleId: role.id, permissionId: { in: toDrop.map((k) => byKey.get(k)!) } },
      });
    }
  }

  // Written last, so an interrupted run leaves the fingerprint stale and the
  // next deploy reconciles again rather than skipping a half-applied change.
  await prisma.permission.upsert({
    where: { key: FINGERPRINT_KEY },
    create: { key: FINGERPRINT_KEY, resource: '_meta', action: 'fingerprint', domain: '_meta', label: fp },
    update: { label: fp },
  });

  return { permissions: PERMISSIONS.length, roles: roles.length, skipped: false };
}
