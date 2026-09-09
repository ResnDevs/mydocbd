-- Diagnostic portal: a real laboratory pipeline in place of a JSON list of test names.
--
-- LabOrder.tests was an array of strings drawn from a hard-coded frontend list.
-- That cannot be priced, cannot carry a reference range, and cannot be trended.
-- The existing column is left in place so historical orders still read.

ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'lab_tech';

CREATE TABLE IF NOT EXISTS "LabTest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT NOT NULL DEFAULT 'General',
    "specimen" TEXT,
    "unit" TEXT,
    "priceBdt" INTEGER NOT NULL DEFAULT 0,
    "tatHours" INTEGER NOT NULL DEFAULT 24,
    "parentId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LabTest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "LabTest_organizationId_code_key" ON "LabTest"("organizationId","code");
CREATE INDEX IF NOT EXISTS "LabTest_organizationId_department_idx" ON "LabTest"("organizationId","department");

CREATE TABLE IF NOT EXISTS "LabReferenceRange" (
    "id" TEXT NOT NULL,
    "testId" TEXT NOT NULL,
    "sex" TEXT,
    "ageMin" INTEGER,
    "ageMax" INTEGER,
    "low" DOUBLE PRECISION,
    "high" DOUBLE PRECISION,
    "text" TEXT,
    CONSTRAINT "LabReferenceRange_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LabReferenceRange_testId_idx" ON "LabReferenceRange"("testId");

CREATE TABLE IF NOT EXISTS "LabOrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "testId" TEXT,
    "name" TEXT NOT NULL,
    "priceBdt" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ordered',
    CONSTRAINT "LabOrderItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LabOrderItem_orderId_idx" ON "LabOrderItem"("orderId");

CREATE TABLE IF NOT EXISTS "Specimen" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "accession" TEXT NOT NULL,
    "specimenType" TEXT NOT NULL DEFAULT 'Blood',
    "collectedAt" TIMESTAMP(3),
    "collectedById" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Specimen_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Specimen_accession_key" ON "Specimen"("accession");
CREATE INDEX IF NOT EXISTS "Specimen_orderId_idx" ON "Specimen"("orderId");

CREATE TABLE IF NOT EXISTS "LabResult" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT,
    "testId" TEXT,
    "specimenId" TEXT,
    "analyte" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "numeric" DOUBLE PRECISION,
    "unit" TEXT,
    "refLow" DOUBLE PRECISION,
    "refHigh" DOUBLE PRECISION,
    "refText" TEXT,
    "abnormal" TEXT,
    "note" TEXT,
    "enteredById" TEXT,
    "enteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "LabResult_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LabResult_orderId_sortOrder_idx" ON "LabResult"("orderId","sortOrder");
CREATE INDEX IF NOT EXISTS "LabResult_testId_idx" ON "LabResult"("testId");

ALTER TABLE "LabOrder" ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3);
ALTER TABLE "LabOrder" ADD COLUMN IF NOT EXISTS "verifiedById" TEXT;
ALTER TABLE "LabOrder" ADD COLUMN IF NOT EXISTS "deliveredAt" TIMESTAMP(3);

ALTER TABLE "LabTest" DROP CONSTRAINT IF EXISTS "LabTest_organizationId_fkey";
ALTER TABLE "LabTest" ADD CONSTRAINT "LabTest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LabTest" DROP CONSTRAINT IF EXISTS "LabTest_parentId_fkey";
ALTER TABLE "LabTest" ADD CONSTRAINT "LabTest_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "LabTest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LabReferenceRange" DROP CONSTRAINT IF EXISTS "LabReferenceRange_testId_fkey";
ALTER TABLE "LabReferenceRange" ADD CONSTRAINT "LabReferenceRange_testId_fkey" FOREIGN KEY ("testId") REFERENCES "LabTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LabOrderItem" DROP CONSTRAINT IF EXISTS "LabOrderItem_orderId_fkey";
ALTER TABLE "LabOrderItem" ADD CONSTRAINT "LabOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "LabOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LabOrderItem" DROP CONSTRAINT IF EXISTS "LabOrderItem_testId_fkey";
ALTER TABLE "LabOrderItem" ADD CONSTRAINT "LabOrderItem_testId_fkey" FOREIGN KEY ("testId") REFERENCES "LabTest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Specimen" DROP CONSTRAINT IF EXISTS "Specimen_orderId_fkey";
ALTER TABLE "Specimen" ADD CONSTRAINT "Specimen_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "LabOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LabResult" DROP CONSTRAINT IF EXISTS "LabResult_orderId_fkey";
ALTER TABLE "LabResult" ADD CONSTRAINT "LabResult_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "LabOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LabResult" DROP CONSTRAINT IF EXISTS "LabResult_orderItemId_fkey";
ALTER TABLE "LabResult" ADD CONSTRAINT "LabResult_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "LabOrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LabResult" DROP CONSTRAINT IF EXISTS "LabResult_testId_fkey";
ALTER TABLE "LabResult" ADD CONSTRAINT "LabResult_testId_fkey" FOREIGN KEY ("testId") REFERENCES "LabTest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LabResult" DROP CONSTRAINT IF EXISTS "LabResult_specimenId_fkey";
ALTER TABLE "LabResult" ADD CONSTRAINT "LabResult_specimenId_fkey" FOREIGN KEY ("specimenId") REFERENCES "Specimen"("id") ON DELETE SET NULL ON UPDATE CASCADE;
