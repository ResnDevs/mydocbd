-- Lab diagnostic orders + clinic inventory stock

CREATE TABLE IF NOT EXISTS "LabOrder" (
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
);

CREATE INDEX IF NOT EXISTS "LabOrder_organizationId_status_idx" ON "LabOrder"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "LabOrder_patientId_createdAt_idx" ON "LabOrder"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "LabOrder_doctorId_status_idx" ON "LabOrder"("doctorId", "status");

DO $$ BEGIN
  ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_doctorId_fkey"
    FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "InventoryItem" (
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
);

CREATE INDEX IF NOT EXISTS "InventoryItem_organizationId_name_idx" ON "InventoryItem"("organizationId", "name");
CREATE INDEX IF NOT EXISTS "InventoryItem_organizationId_chamberId_idx" ON "InventoryItem"("organizationId", "chamberId");

DO $$ BEGIN
  ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
