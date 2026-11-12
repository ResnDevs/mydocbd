-- AlterEnum
ALTER TYPE "PrescriptionStatus" ADD VALUE 'amended';

-- AlterTable
ALTER TABLE "LabOrder" ADD COLUMN     "releasedById" TEXT,
ADD COLUMN     "reportVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "LabResult" ADD COLUMN     "supersededAt" TIMESTAMP(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Prescription" ADD COLUMN     "amendReason" TEXT,
ADD COLUMN     "amendsId" TEXT;

-- AlterTable
ALTER TABLE "Specimen" ADD COLUMN     "receivedAt" TIMESTAMP(3),
ADD COLUMN     "receivedById" TEXT,
ADD COLUMN     "rejectedById" TEXT;

-- CreateTable
CREATE TABLE "LabReportAmendment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "amendedById" TEXT NOT NULL,
    "amendedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LabReportAmendment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LabQcLot" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "testId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "lotNo" TEXT NOT NULL,
    "mean" DOUBLE PRECISION NOT NULL,
    "sd" DOUBLE PRECISION NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LabQcLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LabQcRun" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "organizationId" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "z" DOUBLE PRECISION NOT NULL,
    "verdict" TEXT NOT NULL,
    "rule" TEXT,
    "note" TEXT,
    "recordedById" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LabQcRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LabReportAmendment_orderId_version_key" ON "LabReportAmendment"("orderId", "version");

-- CreateIndex
CREATE INDEX "LabQcLot_organizationId_active_idx" ON "LabQcLot"("organizationId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "LabQcLot_organizationId_testId_level_lotNo_key" ON "LabQcLot"("organizationId", "testId", "level", "lotNo");

-- CreateIndex
CREATE INDEX "LabQcRun_lotId_seq_idx" ON "LabQcRun"("lotId", "seq");

-- CreateIndex
CREATE INDEX "LabQcRun_organizationId_createdAt_idx" ON "LabQcRun"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Prescription_amendsId_key" ON "Prescription"("amendsId");

-- AddForeignKey
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_amendsId_fkey" FOREIGN KEY ("amendsId") REFERENCES "Prescription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabReportAmendment" ADD CONSTRAINT "LabReportAmendment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "LabOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabQcLot" ADD CONSTRAINT "LabQcLot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabQcLot" ADD CONSTRAINT "LabQcLot_testId_fkey" FOREIGN KEY ("testId") REFERENCES "LabTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabQcRun" ADD CONSTRAINT "LabQcRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabQcRun" ADD CONSTRAINT "LabQcRun_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "LabQcLot"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Hand-written: schema.prisma cannot express these.

-- A correction says why. (Nothing here names the new 'amended' status: a value
-- added to an enum cannot be used in the transaction that adds it.)
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_amendment_reason" CHECK ("amendsId" IS NULL OR btrim(coalesce("amendReason", '')) <> '');
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_not_its_own_amendment" CHECK ("amendsId" IS NULL OR "amendsId" <> "id");

ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_report_version_check" CHECK ("reportVersion" >= 1);
-- Released means verified first.
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_released_is_verified" CHECK ("deliveredAt" IS NULL OR "verifiedAt" IS NOT NULL);
ALTER TABLE "LabResult" ADD CONSTRAINT "LabResult_version_check" CHECK ("version" >= 1);
-- Version 1 is the report as first verified; only later versions are amendments.
ALTER TABLE "LabReportAmendment" ADD CONSTRAINT "LabReportAmendment_version_check" CHECK ("version" >= 2);
ALTER TABLE "LabReportAmendment" ADD CONSTRAINT "LabReportAmendment_reason_check" CHECK (btrim("reason") <> '');
ALTER TABLE "Specimen" ADD CONSTRAINT "Specimen_rejection_reason" CHECK ("rejectedAt" IS NULL OR btrim(coalesce("rejectReason", '')) <> '');

ALTER TABLE "LabQcLot" ADD CONSTRAINT "LabQcLot_level_check" CHECK ("level" BETWEEN 1 AND 3);
ALTER TABLE "LabQcLot" ADD CONSTRAINT "LabQcLot_sd_check" CHECK ("sd" > 0);
ALTER TABLE "LabQcRun" ADD CONSTRAINT "LabQcRun_verdict_check" CHECK ("verdict" IN ('accept', 'warning', 'reject'));
ALTER TABLE "LabQcRun" ADD CONSTRAINT "LabQcRun_rule_check" CHECK (("verdict" = 'accept') = ("rule" IS NULL));

-- Until now verifying a report released it. Every report already verified has
-- therefore been released, at that moment and by that person; say so, so that
-- separating the two acts withdraws nothing a clinic has already sent out.
UPDATE "LabOrder" SET "deliveredAt" = "verifiedAt", "releasedById" = "verifiedById" WHERE "verifiedAt" IS NOT NULL AND "deliveredAt" IS NULL;
