import type { Prisma } from '@connected-care/db';

/**
 * The active users of one clinic who hold a permission: through the preset of
 * their identity role (`legacy_<role>`), or through an unexpired grant of an
 * active role. The same resolution as plugins/permissions.ts, as one query and
 * for everyone at once, so an alert reaches whoever may act on it. Ward and
 * department narrowing is ignored here: an alert goes to anyone who holds the
 * key at all.
 *
 * Takes the caller's client so it can run inside a transaction (the pool holds
 * one connection; the global client would wait on it).
 */
export async function holdersOf(db: Prisma.TransactionClient, organizationId: string, key: string): Promise<string[]> {
  const rows = await db.$queryRaw<Array<{ id: string }>>`
    SELECT u."id" FROM "User" u
    WHERE u."organizationId" = ${organizationId} AND u."active"
      AND (
        EXISTS (
          SELECT 1 FROM "AccessRole" r
          JOIN "AccessRolePermission" rp ON rp."roleId" = r."id" JOIN "Permission" p ON p."id" = rp."permissionId"
          WHERE r."preset" AND r."slug" = 'legacy_' || u."role"::text AND p."key" = ${key}
        )
        OR EXISTS (
          SELECT 1 FROM "UserAccessRole" g
          JOIN "AccessRole" r ON r."id" = g."roleId" AND r."active"
          JOIN "AccessRolePermission" rp ON rp."roleId" = r."id" JOIN "Permission" p ON p."id" = rp."permissionId"
          WHERE g."userId" = u."id" AND (g."expiresAt" IS NULL OR g."expiresAt" > now()) AND p."key" = ${key}
        )
      )`;
  return rows.map((r) => r.id);
}
