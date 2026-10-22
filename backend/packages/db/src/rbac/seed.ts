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
import { PrismaClient } from '@prisma/client';
import { PERMISSIONS } from './catalog.js';
import { PRESET_ROLES, LEGACY_ROLE_PRESETS } from './roles.js';

export async function seedRbac(prisma: PrismaClient): Promise<{
  permissions: number;
  roles: number;
}> {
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

  return { permissions: PERMISSIONS.length, roles: roles.length };
}
