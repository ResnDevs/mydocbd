-- Structured extraction of uploaded lab reports, plus the human review that
-- makes it usable. Only confirmed values are allowed to feed trend charts:
-- an unreviewed model reading is a draft, not a clinical fact.
CREATE TABLE IF NOT EXISTS "ReportExtraction" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "model" TEXT,
    "rawText" TEXT,
    "error" TEXT,
    "extractedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReportExtraction_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ReportExtraction_reportId_key" ON "ReportExtraction"("reportId");
CREATE INDEX IF NOT EXISTS "ReportExtraction_status_idx" ON "ReportExtraction"("status");

CREATE TABLE IF NOT EXISTS "ReportValue" (
    "id" TEXT NOT NULL,
    "extractionId" TEXT NOT NULL,
    "analyte" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "numeric" DOUBLE PRECISION,
    "unit" TEXT,
    "refLow" DOUBLE PRECISION,
    "refHigh" DOUBLE PRECISION,
    "refText" TEXT,
    "abnormal" TEXT,
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "originalValue" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ReportValue_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ReportValue_extractionId_sortOrder_idx" ON "ReportValue"("extractionId", "sortOrder");

ALTER TABLE "ReportExtraction" DROP CONSTRAINT IF EXISTS "ReportExtraction_reportId_fkey";
ALTER TABLE "ReportExtraction" ADD CONSTRAINT "ReportExtraction_reportId_fkey"
  FOREIGN KEY ("reportId") REFERENCES "ReportUpload"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReportValue" DROP CONSTRAINT IF EXISTS "ReportValue_extractionId_fkey";
ALTER TABLE "ReportValue" ADD CONSTRAINT "ReportValue_extractionId_fkey"
  FOREIGN KEY ("extractionId") REFERENCES "ReportExtraction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
