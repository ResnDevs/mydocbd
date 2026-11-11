-- CreateTable
CREATE TABLE "Budget" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "accountId" TEXT NOT NULL,
    "costCentreId" TEXT,
    "amountBdt" INTEGER NOT NULL,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "arrivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handedOverByName" TEXT NOT NULL,
    "receivedByName" TEXT NOT NULL,
    "handoverNote" TEXT NOT NULL,
    "dischargedAt" TIMESTAMP(3),
    "dischargedByName" TEXT,
    "destination" TEXT,
    "dischargeNote" TEXT,

    CONSTRAINT "RecoveryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryScore" (
    "id" TEXT NOT NULL,
    "recoveryId" TEXT NOT NULL,
    "activity" INTEGER NOT NULL,
    "respiration" INTEGER NOT NULL,
    "circulation" INTEGER NOT NULL,
    "consciousness" INTEGER NOT NULL,
    "saturation" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "painScore" INTEGER,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "takenByName" TEXT NOT NULL,

    CONSTRAINT "RecoveryScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EscalationAlert" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "observationId" TEXT NOT NULL,
    "news2" INTEGER NOT NULL,
    "risk" TEXT NOT NULL,
    "notifiedUserIds" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedById" TEXT,
    "acknowledgedByName" TEXT,
    "response" TEXT,

    CONSTRAINT "EscalationAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WardOnCall" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "wardId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WardOnCall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierContract" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitCostBdt" INTEGER NOT NULL,
    "validFrom" DATE NOT NULL,
    "validTo" DATE NOT NULL,
    "reference" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierContract_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Budget_organizationId_year_idx" ON "Budget"("organizationId", "year");

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryRecord_caseId_key" ON "RecoveryRecord"("caseId");

-- CreateIndex
CREATE INDEX "RecoveryScore_recoveryId_takenAt_idx" ON "RecoveryScore"("recoveryId", "takenAt");

-- CreateIndex
CREATE UNIQUE INDEX "EscalationAlert_observationId_key" ON "EscalationAlert"("observationId");

-- CreateIndex
CREATE INDEX "EscalationAlert_organizationId_acknowledgedAt_idx" ON "EscalationAlert"("organizationId", "acknowledgedAt");

-- CreateIndex
CREATE INDEX "WardOnCall_wardId_startsAt_idx" ON "WardOnCall"("wardId", "startsAt");

-- CreateIndex
CREATE INDEX "SupplierContract_supplierId_itemId_idx" ON "SupplierContract"("supplierId", "itemId");

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_costCentreId_fkey" FOREIGN KEY ("costCentreId") REFERENCES "CostCentre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryRecord" ADD CONSTRAINT "RecoveryRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryRecord" ADD CONSTRAINT "RecoveryRecord_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "SurgeryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryScore" ADD CONSTRAINT "RecoveryScore_recoveryId_fkey" FOREIGN KEY ("recoveryId") REFERENCES "RecoveryRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationAlert" ADD CONSTRAINT "EscalationAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationAlert" ADD CONSTRAINT "EscalationAlert_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "Admission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscalationAlert" ADD CONSTRAINT "EscalationAlert_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "Observation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardOnCall" ADD CONSTRAINT "WardOnCall_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardOnCall" ADD CONSTRAINT "WardOnCall_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardOnCall" ADD CONSTRAINT "WardOnCall_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierContract" ADD CONSTRAINT "SupplierContract_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierContract" ADD CONSTRAINT "SupplierContract_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierContract" ADD CONSTRAINT "SupplierContract_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: what schema.prisma cannot express.
-- Modified Aldrete: five items of 0 to 2, and the total their sum.
ALTER TABLE "RecoveryScore" ADD CONSTRAINT "RecoveryScore_aldrete" CHECK (
  "activity" BETWEEN 0 AND 2 AND "respiration" BETWEEN 0 AND 2 AND "circulation" BETWEEN 0 AND 2
  AND "consciousness" BETWEEN 0 AND 2 AND "saturation" BETWEEN 0 AND 2
  AND "total" = "activity" + "respiration" + "circulation" + "consciousness" + "saturation"
  AND ("painScore" IS NULL OR "painScore" BETWEEN 0 AND 10));
ALTER TABLE "RecoveryRecord" ADD CONSTRAINT "RecoveryRecord_destination_known" CHECK ("destination" IS NULL OR "destination" IN ('ward', 'home', 'icu'));
ALTER TABLE "RecoveryRecord" ADD CONSTRAINT "RecoveryRecord_discharged_after_arrival" CHECK ("dischargedAt" IS NULL OR "dischargedAt" >= "arrivedAt");
ALTER TABLE "EscalationAlert" ADD CONSTRAINT "EscalationAlert_risk_known" CHECK ("risk" IN ('medium', 'high'));
ALTER TABLE "WardOnCall" ADD CONSTRAINT "WardOnCall_span" CHECK ("endsAt" > "startsAt");
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_month" CHECK ("month" BETWEEN 1 AND 12 AND "amountBdt" >= 0);
-- One budget per account, centre and month; a null centre (the whole clinic) counts as one.
CREATE UNIQUE INDEX "Budget_one_per_line" ON "Budget"("organizationId", "year", "month", "accountId", COALESCE("costCentreId", ''));
ALTER TABLE "SupplierContract" ADD CONSTRAINT "SupplierContract_sane" CHECK ("unitCostBdt" >= 0 AND "validTo" >= "validFrom");
