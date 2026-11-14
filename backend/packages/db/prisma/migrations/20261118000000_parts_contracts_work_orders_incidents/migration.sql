-- CreateTable
CREATE TABLE "EquipmentPartUse" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "serviceRecordId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "costBdt" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EquipmentPartUse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentContract" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "vendor" TEXT NOT NULL,
    "reference" TEXT,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "costBdt" INTEGER NOT NULL DEFAULT 0,
    "coversParts" BOOLEAN NOT NULL DEFAULT false,
    "endedOn" DATE,
    "endReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EquipmentContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "equipmentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'reported',
    "reportedById" TEXT NOT NULL,
    "reportedByName" TEXT NOT NULL,
    "assignedToName" TEXT,
    "doneById" TEXT,
    "doneByName" TEXT,
    "doneAt" TIMESTAMP(3),
    "doneNote" TEXT,
    "closedById" TEXT,
    "closedByName" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "location" TEXT NOT NULL,
    "narrative" TEXT NOT NULL,
    "patientId" TEXT,
    "equipmentId" TEXT,
    "transfusionId" TEXT,
    "reportedById" TEXT NOT NULL,
    "reportedByName" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "harm" TEXT,
    "findings" TEXT,
    "actions" TEXT,
    "reviewedById" TEXT,
    "reviewedByName" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EquipmentPartUse_serviceRecordId_idx" ON "EquipmentPartUse"("serviceRecordId");

-- CreateIndex
CREATE INDEX "EquipmentContract_organizationId_endsOn_idx" ON "EquipmentContract"("organizationId", "endsOn");

-- CreateIndex
CREATE INDEX "EquipmentContract_equipmentId_idx" ON "EquipmentContract"("equipmentId");

-- CreateIndex
CREATE INDEX "WorkOrder_organizationId_status_idx" ON "WorkOrder"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Incident_transfusionId_key" ON "Incident"("transfusionId");

-- CreateIndex
CREATE INDEX "Incident_organizationId_status_idx" ON "Incident"("organizationId", "status");

-- CreateIndex
CREATE INDEX "Incident_organizationId_occurredAt_idx" ON "Incident"("organizationId", "occurredAt");

-- AddForeignKey
ALTER TABLE "EquipmentPartUse" ADD CONSTRAINT "EquipmentPartUse_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentPartUse" ADD CONSTRAINT "EquipmentPartUse_serviceRecordId_fkey" FOREIGN KEY ("serviceRecordId") REFERENCES "EquipmentServiceRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentPartUse" ADD CONSTRAINT "EquipmentPartUse_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentContract" ADD CONSTRAINT "EquipmentContract_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentContract" ADD CONSTRAINT "EquipmentContract_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_transfusionId_fkey" FOREIGN KEY ("transfusionId") REFERENCES "BloodTransfusion"("id") ON DELETE SET NULL ON UPDATE CASCADE;



-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "EquipmentPartUse" ADD CONSTRAINT "EquipmentPartUse_quantity" CHECK ("quantity" > 0 AND "costBdt" >= 0);
ALTER TABLE "EquipmentContract" ADD CONSTRAINT "EquipmentContract_kind" CHECK ("kind" IN ('amc', 'cmc', 'warranty', 'calibration'));
ALTER TABLE "EquipmentContract" ADD CONSTRAINT "EquipmentContract_dates" CHECK ("endsOn" >= "startsOn" AND ("endedOn" IS NULL OR ("endedOn" >= "startsOn" AND "endedOn" <= "endsOn")));
ALTER TABLE "EquipmentContract" ADD CONSTRAINT "EquipmentContract_ended_with_reason" CHECK (("endedOn" IS NULL) = ("endReason" IS NULL));
ALTER TABLE "EquipmentContract" ADD CONSTRAINT "EquipmentContract_cost" CHECK ("costBdt" >= 0);
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_priority" CHECK ("priority" IN ('low', 'normal', 'urgent'));
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_status" CHECK ("status" IN ('reported', 'assigned', 'in_progress', 'done', 'closed', 'cancelled'));
-- Done means someone did it; closed means someone checked it.
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_done_recorded" CHECK ("status" NOT IN ('done', 'closed') OR "doneAt" IS NOT NULL);
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_closed_recorded" CHECK ("status" <> 'closed' OR "closedAt" IS NOT NULL);
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_kind" CHECK ("kind" IN ('clinical', 'medication', 'fall', 'transfusion', 'equipment', 'infection', 'security', 'other'));
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_status" CHECK ("status" IN ('open', 'reviewed'));
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_harm" CHECK ("harm" IS NULL OR "harm" IN ('none', 'minor', 'moderate', 'severe', 'death'));
-- A review records the harm found and who found it.
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_reviewed" CHECK (("status" = 'reviewed') = ("reviewedAt" IS NOT NULL AND "harm" IS NOT NULL));
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_narrative" CHECK (btrim("narrative") <> '');
