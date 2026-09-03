import { prisma } from '@connected-care/db';

let ready = false;
let running = false;

const STATEMENTS = [
  `DO $$ BEGIN
     ALTER TYPE "AppointmentStatus" ADD VALUE IF NOT EXISTS 'no_show';
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `CREATE TABLE IF NOT EXISTS "MedicalCertificate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "doctorName" TEXT NOT NULL,
    "certType" TEXT NOT NULL DEFAULT 'sick_leave',
    "diagnosis" TEXT,
    "fromDate" TIMESTAMP(3),
    "toDate" TIMESTAMP(3),
    "days" INTEGER,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MedicalCertificate_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "MedicalCertificate_patientId_createdAt_idx" ON "MedicalCertificate"("patientId", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "MedicalCertificate_organizationId_createdAt_idx" ON "MedicalCertificate"("organizationId", "createdAt")`,
  `CREATE TABLE IF NOT EXISTS "PharmacyOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "note" TEXT,
    "fulfilledById" TEXT,
    "fulfilledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PharmacyOrder_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "PharmacyOrder_prescriptionId_key" ON "PharmacyOrder"("prescriptionId")`,
  `CREATE INDEX IF NOT EXISTS "PharmacyOrder_organizationId_status_idx" ON "PharmacyOrder"("organizationId", "status")`,
  `CREATE INDEX IF NOT EXISTS "PharmacyOrder_patientId_createdAt_idx" ON "PharmacyOrder"("patientId", "createdAt")`,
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

/** MedicalCertificate + PharmacyOrder when migrate deploy is unavailable. */
export async function ensureClinicOpsSchema() {
  if (ready || running) return;
  running = true;
  try {
    const probe = await withTimeout(
      prisma.$queryRawUnsafe<{ exists: boolean }[]>(
        `SELECT EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = 'MedicalCertificate'
        ) AS exists`,
      ),
      4000,
    );
    // Always try enum value (idempotent) — cheap and needed even if tables exist.
    await withTimeout(
      prisma.$executeRawUnsafe(`DO $$ BEGIN
        ALTER TYPE "AppointmentStatus" ADD VALUE IF NOT EXISTS 'no_show';
      EXCEPTION WHEN duplicate_object THEN NULL; END $$`),
      8000,
    ).catch(() => undefined);
    if (probe[0]?.exists) {
      ready = true;
      return;
    }
    for (const sql of STATEMENTS) {
      await withTimeout(prisma.$executeRawUnsafe(sql), 8000);
    }
    ready = true;
  } catch (e) {
    console.warn('[ClinicOps] ensureClinicOpsSchema failed:', e);
  } finally {
    running = false;
  }
}
