import { prisma } from '@connected-care/db';

let bloodDonorSchemaReady = false;
let bloodDonorSchemaRunning = false;

const STATEMENTS = [
  `ALTER TABLE "DoctorProfile" ADD COLUMN IF NOT EXISTS "blood" TEXT`,
  `ALTER TABLE "DoctorProfile" ADD COLUMN IF NOT EXISTS "district" TEXT`,
  `ALTER TABLE "DoctorProfile" ADD COLUMN IF NOT EXISTS "area" TEXT`,
  `ALTER TABLE "DoctorProfile" ADD COLUMN IF NOT EXISTS "lastDonationAt" TIMESTAMP(3)`,
  `ALTER TABLE "DoctorProfile" ADD COLUMN IF NOT EXISTS "donationCount" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "DoctorProfile" ADD COLUMN IF NOT EXISTS "isBloodDonor" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "AssistantProfile" ADD COLUMN IF NOT EXISTS "blood" TEXT`,
  `ALTER TABLE "AssistantProfile" ADD COLUMN IF NOT EXISTS "district" TEXT`,
  `ALTER TABLE "AssistantProfile" ADD COLUMN IF NOT EXISTS "area" TEXT`,
  `ALTER TABLE "AssistantProfile" ADD COLUMN IF NOT EXISTS "lastDonationAt" TIMESTAMP(3)`,
  `ALTER TABLE "AssistantProfile" ADD COLUMN IF NOT EXISTS "donationCount" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "AssistantProfile" ADD COLUMN IF NOT EXISTS "isBloodDonor" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "district" TEXT`,
  `ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "area" TEXT`,
  `ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "lastDonationAt" TIMESTAMP(3)`,
  `ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "donationCount" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "isBloodDonor" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "BloodDonor" ADD COLUMN IF NOT EXISTS "donationCount" INTEGER NOT NULL DEFAULT 0`,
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

/** Adds blood donor columns on first API boot — safe when migrate deploy is unavailable on Vercel. */
export async function ensureBloodDonorSchema() {
  if (bloodDonorSchemaReady || bloodDonorSchemaRunning) return;
  bloodDonorSchemaRunning = true;
  try {
    // Skip if already migrated (cheap probe).
    const probe = await withTimeout(
      prisma.$queryRawUnsafe<{ exists: boolean }[]>(
        `SELECT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'DoctorProfile' AND column_name = 'blood'
        ) AS exists`,
      ),
      4000,
    );
    if (probe[0]?.exists) {
      bloodDonorSchemaReady = true;
      return;
    }
    for (const sql of STATEMENTS) {
      await withTimeout(prisma.$executeRawUnsafe(sql), 8000);
    }
    bloodDonorSchemaReady = true;
  } catch (e) {
    console.warn('[BloodDonor] ensureBloodDonorSchema failed:', e);
  } finally {
    bloodDonorSchemaRunning = false;
  }
}
