import { prisma } from '@connected-care/db';

let bloodDonorSchemaReady = false;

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

/** Adds blood donor columns on first API boot — safe when migrate deploy is unavailable on Vercel. */
export async function ensureBloodDonorSchema() {
  if (bloodDonorSchemaReady) return;
  try {
    for (const sql of STATEMENTS) {
      await prisma.$executeRawUnsafe(sql);
    }
    bloodDonorSchemaReady = true;
  } catch (e) {
    console.warn('[BloodDonor] ensureBloodDonorSchema failed:', e);
  }
}
