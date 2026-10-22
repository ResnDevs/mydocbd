/**
 * Seeds the permission catalogue and preset roles. Idempotent, and run as part
 * of the deploy: a permission added in code must exist in the database before
 * any guard asks about it, and reference data of this kind should never need a
 * human to edit production.
 *
 * Skips the whole pass when the catalogue is unchanged, which is almost every
 * deploy — reconciling it costs ~450 sequential round trips and measured at
 * 2m10s against the production pooler.
 */
import { prisma, seedRbac } from '@connected-care/db';

const t0 = Date.now();
const { permissions, roles, skipped } = await seedRbac(prisma);
const ms = Date.now() - t0;

console.log(
  skipped
    ? `rbac: catalogue unchanged (${permissions} permissions, ${roles} roles) — skipped in ${ms}ms`
    : `rbac: reconciled ${permissions} permissions and ${roles} preset roles in ${ms}ms`,
);

await prisma.$disconnect();
