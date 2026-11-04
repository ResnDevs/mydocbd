-- CreateTable
CREATE TABLE "SurgeryImplant" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "lotNumber" TEXT NOT NULL,
    "serialNumber" TEXT,
    "expiresAt" TIMESTAMP(3),
    "site" TEXT,
    "recordedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SurgeryImplant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Infusion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "drug" TEXT NOT NULL,
    "concentration" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedByName" TEXT NOT NULL,
    "stoppedAt" TIMESTAMP(3),
    "stoppedByName" TEXT,
    "notes" TEXT,

    CONSTRAINT "Infusion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InfusionRate" (
    "id" TEXT NOT NULL,
    "infusionId" TEXT NOT NULL,
    "rateMlPerHour" DOUBLE PRECISION NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedByName" TEXT NOT NULL,

    CONSTRAINT "InfusionRate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SurgeryImplant_organizationId_lotNumber_idx" ON "SurgeryImplant"("organizationId", "lotNumber");

-- CreateIndex
CREATE INDEX "SurgeryImplant_caseId_idx" ON "SurgeryImplant"("caseId");

-- CreateIndex
CREATE INDEX "Infusion_admissionId_startedAt_idx" ON "Infusion"("admissionId", "startedAt");

-- CreateIndex
CREATE INDEX "InfusionRate_infusionId_changedAt_idx" ON "InfusionRate"("infusionId", "changedAt");

-- AddForeignKey
ALTER TABLE "SurgeryImplant" ADD CONSTRAINT "SurgeryImplant_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurgeryImplant" ADD CONSTRAINT "SurgeryImplant_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "SurgeryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Infusion" ADD CONSTRAINT "Infusion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Infusion" ADD CONSTRAINT "Infusion_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "Admission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InfusionRate" ADD CONSTRAINT "InfusionRate_infusionId_fkey" FOREIGN KEY ("infusionId") REFERENCES "Infusion"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "InfusionRate" ADD CONSTRAINT "InfusionRate_rate" CHECK ("rateMlPerHour" >= 0 AND "rateMlPerHour" <= 1000);
ALTER TABLE "Infusion" ADD CONSTRAINT "Infusion_times" CHECK ("stoppedAt" IS NULL OR "stoppedAt" >= "startedAt");
