-- Family booking fields + EPI vaccination records

ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "forFamilyName" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "forFamilyRelation" TEXT;
ALTER TABLE "AppointmentRequest" ADD COLUMN IF NOT EXISTS "forFamilyName" TEXT;
ALTER TABLE "AppointmentRequest" ADD COLUMN IF NOT EXISTS "forFamilyRelation" TEXT;

CREATE TABLE IF NOT EXISTS "VaccinationRecord" (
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
);

CREATE INDEX IF NOT EXISTS "VaccinationRecord_patientId_dueAt_idx" ON "VaccinationRecord"("patientId", "dueAt");
CREATE INDEX IF NOT EXISTS "VaccinationRecord_organizationId_dueAt_idx" ON "VaccinationRecord"("organizationId", "dueAt");

DO $$ BEGIN
  ALTER TABLE "VaccinationRecord" ADD CONSTRAINT "VaccinationRecord_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "VaccinationRecord" ADD CONSTRAINT "VaccinationRecord_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
