-- CreateTable
CREATE TABLE "AnaesthesiaRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "technique" TEXT NOT NULL,
    "asaGrade" INTEGER NOT NULL,
    "emergency" BOOLEAN NOT NULL DEFAULT false,
    "airway" TEXT,
    "agents" TEXT,
    "fluidsMl" INTEGER,
    "bloodLossMl" INTEGER,
    "urineMl" INTEGER,
    "notes" TEXT,
    "recordedByName" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnaesthesiaRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnaesthesiaReading" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "heartRate" INTEGER NOT NULL,
    "systolicBp" INTEGER NOT NULL,
    "diastolicBp" INTEGER NOT NULL,
    "spo2" INTEGER NOT NULL,
    "etco2" INTEGER,
    "note" TEXT,
    "recordedByName" TEXT NOT NULL,

    CONSTRAINT "AnaesthesiaReading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurgeryConsumable" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SurgeryConsumable_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AnaesthesiaRecord_caseId_key" ON "AnaesthesiaRecord"("caseId");

-- CreateIndex
CREATE INDEX "AnaesthesiaReading_recordId_takenAt_idx" ON "AnaesthesiaReading"("recordId", "takenAt");

-- CreateIndex
CREATE INDEX "SurgeryConsumable_caseId_idx" ON "SurgeryConsumable"("caseId");

-- AddForeignKey
ALTER TABLE "AnaesthesiaRecord" ADD CONSTRAINT "AnaesthesiaRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnaesthesiaRecord" ADD CONSTRAINT "AnaesthesiaRecord_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "SurgeryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnaesthesiaReading" ADD CONSTRAINT "AnaesthesiaReading_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "AnaesthesiaRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurgeryConsumable" ADD CONSTRAINT "SurgeryConsumable_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurgeryConsumable" ADD CONSTRAINT "SurgeryConsumable_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "SurgeryCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurgeryConsumable" ADD CONSTRAINT "SurgeryConsumable_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "AnaesthesiaRecord" ADD CONSTRAINT "AnaesthesiaRecord_values" CHECK (
  "technique" IN ('general', 'spinal', 'epidural', 'regional', 'local', 'sedation') AND "asaGrade" BETWEEN 1 AND 6
);
ALTER TABLE "SurgeryConsumable" ADD CONSTRAINT "SurgeryConsumable_quantity" CHECK ("quantity" > 0);
