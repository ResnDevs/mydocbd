import { prisma } from '@connected-care/db';

let ready = false;
let running = false;

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "LabOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT,
    "chamberId" TEXT,
    "orderedById" TEXT NOT NULL,
    "tests" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'requested',
    "homeCollection" BOOLEAN NOT NULL DEFAULT false,
    "preferredAt" TIMESTAMP(3),
    "note" TEXT,
    "resultNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LabOrder_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "LabOrder_organizationId_status_idx" ON "LabOrder"("organizationId", "status")`,
  `CREATE INDEX IF NOT EXISTS "LabOrder_patientId_createdAt_idx" ON "LabOrder"("patientId", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "LabOrder_doctorId_status_idx" ON "LabOrder"("doctorId", "status")`,
  `CREATE TABLE IF NOT EXISTS "InventoryItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "chamberId" TEXT,
    "name" TEXT NOT NULL,
    "generic" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "reorderAt" INTEGER NOT NULL DEFAULT 10,
    "sku" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "InventoryItem_organizationId_name_idx" ON "InventoryItem"("organizationId", "name")`,
  `CREATE INDEX IF NOT EXISTS "InventoryItem_organizationId_chamberId_idx" ON "InventoryItem"("organizationId", "chamberId")`,
];

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Creates LabOrder + InventoryItem when migrate deploy is unavailable on Vercel. */
export async function ensureLabInventorySchema() {
  if (ready || running) return;
  running = true;
  try {
    const probe = await withTimeout(
      prisma.$queryRawUnsafe<{ exists: boolean }[]>(
        `SELECT EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = 'LabOrder'
        ) AS exists`,
      ),
      4000,
    );
    if (probe[0]?.exists) {
      ready = true;
      return;
    }
    for (const sql of STATEMENTS) {
      await withTimeout(prisma.$executeRawUnsafe(sql), 8000);
    }
    ready = true;
  } catch (e) {
    console.warn('[LabInventory] ensureLabInventorySchema failed:', e);
  } finally {
    running = false;
  }
}
