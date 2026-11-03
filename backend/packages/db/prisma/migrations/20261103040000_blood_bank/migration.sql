-- CreateTable
CREATE TABLE "BloodUnit" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "unitNo" TEXT NOT NULL,
    "donorId" TEXT,
    "donorName" TEXT,
    "bloodGroup" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "volumeMl" INTEGER NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'quarantine',
    "screening" JSONB,
    "screenedAt" TIMESTAMP(3),
    "screenedById" TEXT,
    "screenedByName" TEXT,
    "reservedForPatientId" TEXT,
    "discardReason" TEXT,
    "receivedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloodCrossmatch" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "notes" TEXT,
    "testedById" TEXT NOT NULL,
    "testedByName" TEXT NOT NULL,
    "testedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodCrossmatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloodIssue" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "crossmatchId" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "issuedByName" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,

    CONSTRAINT "BloodIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BloodUnit_organizationId_status_bloodGroup_idx" ON "BloodUnit"("organizationId", "status", "bloodGroup");

-- CreateIndex
CREATE UNIQUE INDEX "BloodUnit_organizationId_unitNo_key" ON "BloodUnit"("organizationId", "unitNo");

-- CreateIndex
CREATE INDEX "BloodCrossmatch_unitId_idx" ON "BloodCrossmatch"("unitId");

-- CreateIndex
CREATE INDEX "BloodCrossmatch_patientId_idx" ON "BloodCrossmatch"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "BloodIssue_unitId_key" ON "BloodIssue"("unitId");

-- CreateIndex
CREATE INDEX "BloodIssue_patientId_idx" ON "BloodIssue"("patientId");

-- AddForeignKey
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "BloodDonor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_reservedForPatientId_fkey" FOREIGN KEY ("reservedForPatientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodCrossmatch" ADD CONSTRAINT "BloodCrossmatch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodCrossmatch" ADD CONSTRAINT "BloodCrossmatch_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BloodUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodCrossmatch" ADD CONSTRAINT "BloodCrossmatch_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodIssue" ADD CONSTRAINT "BloodIssue_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodIssue" ADD CONSTRAINT "BloodIssue_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BloodUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodIssue" ADD CONSTRAINT "BloodIssue_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_status" CHECK ("status" IN ('quarantine', 'available', 'reserved', 'issued', 'discarded', 'expired'));
-- A reserved unit is reserved for someone; no other status names a patient.
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_reservation" CHECK (("status" = 'reserved') = ("reservedForPatientId" IS NOT NULL) OR "status" = 'issued');
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_volume" CHECK ("volumeMl" > 0);
ALTER TABLE "BloodCrossmatch" ADD CONSTRAINT "BloodCrossmatch_result" CHECK ("result" IN ('compatible', 'incompatible'));
