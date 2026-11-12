-- AlterTable
ALTER TABLE "EscalationAlert" ADD COLUMN     "remindedAt" TIMESTAMP(3),
ADD COLUMN     "reminderCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "InvoicePayment" ADD COLUMN     "shiftId" TEXT;

-- CreateTable
CREATE TABLE "ClinicalNote" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "signedAt" TIMESTAMP(3),
    "amendsId" TEXT,
    "amendReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicalNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PreOpAssessment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "asaGrade" INTEGER NOT NULL,
    "mallampati" INTEGER NOT NULL,
    "fastingSince" TIMESTAMP(3) NOT NULL,
    "allergies" TEXT NOT NULL,
    "anticoagulants" BOOLEAN NOT NULL,
    "consentConfirmed" BOOLEAN NOT NULL,
    "notes" TEXT,
    "assessedById" TEXT NOT NULL,
    "assessedByName" TEXT NOT NULL,
    "assessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PreOpAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "findings" TEXT NOT NULL,
    "impression" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashierShift" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "cashierId" TEXT NOT NULL,
    "cashierName" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openingFloatBdt" INTEGER NOT NULL,
    "closedAt" TIMESTAMP(3),
    "expectedCashBdt" INTEGER,
    "countedCashBdt" INTEGER,
    "closeNote" TEXT,

    CONSTRAINT "CashierShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientAlias" (
    "oldId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "mergedById" TEXT NOT NULL,
    "mergedByName" TEXT NOT NULL,
    "mergedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatientAlias_pkey" PRIMARY KEY ("oldId")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClinicalNote_amendsId_key" ON "ClinicalNote"("amendsId");

-- CreateIndex
CREATE INDEX "ClinicalNote_patientId_createdAt_idx" ON "ClinicalNote"("patientId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PreOpAssessment_caseId_key" ON "PreOpAssessment"("caseId");

-- CreateIndex
CREATE UNIQUE INDEX "ReportTemplate_organizationId_modality_name_key" ON "ReportTemplate"("organizationId", "modality", "name");

-- CreateIndex
CREATE INDEX "CashierShift_organizationId_openedAt_idx" ON "CashierShift"("organizationId", "openedAt");

-- CreateIndex
CREATE INDEX "PatientAlias_patientId_idx" ON "PatientAlias"("patientId");

-- AddForeignKey
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "CashierShift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_amendsId_fkey" FOREIGN KEY ("amendsId") REFERENCES "ClinicalNote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreOpAssessment" ADD CONSTRAINT "PreOpAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreOpAssessment" ADD CONSTRAINT "PreOpAssessment_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "SurgeryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportTemplate" ADD CONSTRAINT "ReportTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashierShift" ADD CONSTRAINT "CashierShift_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientAlias" ADD CONSTRAINT "PatientAlias_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientAlias" ADD CONSTRAINT "PatientAlias_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
-- One open shift per cashier: a second open shift would split the cash
-- between two drawers and neither would balance.
CREATE UNIQUE INDEX "CashierShift_one_open_per_cashier" ON "CashierShift"("organizationId", "cashierId") WHERE "closedAt" IS NULL;
ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_status_check" CHECK ("status" IN ('draft', 'signed', 'amended'));
-- A signed or amended note has a signature time; a draft does not.
ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_signed_has_time" CHECK (("status" = 'draft') = ("signedAt" IS NULL));
ALTER TABLE "PreOpAssessment" ADD CONSTRAINT "PreOpAssessment_asa_check" CHECK ("asaGrade" BETWEEN 1 AND 6);
ALTER TABLE "PreOpAssessment" ADD CONSTRAINT "PreOpAssessment_mallampati_check" CHECK ("mallampati" BETWEEN 1 AND 4);
ALTER TABLE "CashierShift" ADD CONSTRAINT "CashierShift_float_check" CHECK ("openingFloatBdt" >= 0);
-- Closed means counted: the close records both numbers or neither.
ALTER TABLE "CashierShift" ADD CONSTRAINT "CashierShift_close_complete" CHECK (("closedAt" IS NULL) = ("countedCashBdt" IS NULL) AND ("closedAt" IS NULL) = ("expectedCashBdt" IS NULL));
