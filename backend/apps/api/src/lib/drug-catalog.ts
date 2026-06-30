import { prisma } from '@connected-care/db';
import { seedCoreDrugs } from '@connected-care/db/seed-core-drugs';

let catalogReady = false;

/** Ensures global medicine catalog exists (core seed when empty). */
export async function ensureDrugCatalog(): Promise<{ total: number; seeded: boolean }> {
  if (catalogReady) {
    const total = await prisma.drug.count({ where: { organizationId: null } }).catch(() => 0);
    return { total, seeded: false };
  }

  try {
    const existing = await prisma.drug.count({ where: { organizationId: null } });
    if (existing > 0) {
      catalogReady = true;
      return { total: existing, seeded: false };
    }

    const { total } = await seedCoreDrugs(prisma);
    catalogReady = true;
    console.log(`[Drugs] Seeded core catalog: ${total} medicines`);
    return { total, seeded: true };
  } catch (e) {
    console.warn('[Drugs] ensureDrugCatalog failed:', e);
    return { total: 0, seeded: false };
  }
}
