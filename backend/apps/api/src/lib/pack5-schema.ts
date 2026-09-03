import { prisma } from '@connected-care/db';

let ready = false;
let running = false;

const STATEMENTS = [
  `ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "forFamilyName" TEXT`,
  `ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "forFamilyRelation" TEXT`,
  `ALTER TABLE "AppointmentRequest" ADD COLUMN IF NOT EXISTS "forFamilyName" TEXT`,
  `ALTER TABLE "AppointmentRequest" ADD COLUMN IF NOT EXISTS "forFamilyRelation" TEXT`,
  `CREATE TABLE IF NOT EXISTS "VaccinationRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "childName" TEXT NOT NULL,
    "childDob" TIMESTAMP(3),
    "vaccine" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "givenAt" TIMESTAMP(3),
    "givenById" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VaccinationRecord_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "VaccinationRecord_patientId_dueAt_idx" ON "VaccinationRecord"("patientId", "dueAt")`,
  `CREATE INDEX IF NOT EXISTS "VaccinationRecord_organizationId_dueAt_idx" ON "VaccinationRecord"("organizationId", "dueAt")`,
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

export async function ensurePack5Schema() {
  if (ready || running) return;
  running = true;
  try {
    const probe = await withTimeout(
      prisma.$queryRawUnsafe<{ exists: boolean }[]>(
        `SELECT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'Appointment' AND column_name = 'forFamilyName'
        ) AS exists`,
      ),
      4000,
    );
    if (probe[0]?.exists) {
      // Still ensure vaccination table
      const vax = await withTimeout(
        prisma.$queryRawUnsafe<{ exists: boolean }[]>(
          `SELECT EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'VaccinationRecord'
          ) AS exists`,
        ),
        4000,
      );
      if (!vax[0]?.exists) {
        for (const sql of STATEMENTS.slice(4)) {
          await withTimeout(prisma.$executeRawUnsafe(sql), 8000);
        }
      }
      ready = true;
      return;
    }
    for (const sql of STATEMENTS) {
      await withTimeout(prisma.$executeRawUnsafe(sql), 8000);
    }
    ready = true;
  } catch (e) {
    console.warn('[Pack5] ensurePack5Schema failed:', e);
  } finally {
    running = false;
  }
}
