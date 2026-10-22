/**
 * Seeds the permission catalogue and preset roles. Idempotent, and run as part
 * of the deploy: a permission added in code must exist in the database before
 * any guard asks about it, and reference data of this kind should never need a
 * human to edit production.
 */
import { prisma, seedRbac } from '@connected-care/db';

const counts = await seedRbac(prisma);
console.log(`rbac: ${counts.permissions} permissions, ${counts.roles} preset roles reconciled`);
await prisma.$disconnect();
