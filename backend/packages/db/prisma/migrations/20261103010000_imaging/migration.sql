-- Radiology: imaging orders from order to signed report. Additive: one new table.

-- CreateTable
CREATE TABLE "ImagingOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "studyName" TEXT NOT NULL,
    "bodyPart" TEXT,
    "clinicalNotes" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'routine',
    "status" TEXT NOT NULL DEFAULT 'ordered',
    "orderedById" TEXT NOT NULL,
    "orderedByName" TEXT NOT NULL,
    "performedAt" TIMESTAMP(3),
    "performedById" TEXT,
    "performedByName" TEXT,
    "technicianNotes" TEXT,
    "studyRef" TEXT,
    "findings" TEXT,
    "impression" TEXT,
    "reportedAt" TIMESTAMP(3),
    "reportedById" TEXT,
    "reportedByName" TEXT,
    "signedAt" TIMESTAMP(3),
    "signedById" TEXT,
    "signedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImagingOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ImagingOrder_organizationId_status_createdAt_idx" ON "ImagingOrder"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ImagingOrder_patientId_createdAt_idx" ON "ImagingOrder"("patientId", "createdAt");

-- AddForeignKey
ALTER TABLE "ImagingOrder" ADD CONSTRAINT "ImagingOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImagingOrder" ADD CONSTRAINT "ImagingOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

