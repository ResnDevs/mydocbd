-- Phase 11: analyser devices, PACS connection, DICOM study UID.
-- AlterTable
ALTER TABLE "ImagingOrder" ADD COLUMN     "studyInstanceUid" TEXT;

-- CreateTable
CREATE TABLE "AnalyserDevice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "AnalyserDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PacsConnection" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "username" TEXT,
    "password" TEXT,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PacsConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AnalyserDevice_keyHash_key" ON "AnalyserDevice"("keyHash");

-- CreateIndex
CREATE INDEX "AnalyserDevice_organizationId_active_idx" ON "AnalyserDevice"("organizationId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "PacsConnection_organizationId_key" ON "PacsConnection"("organizationId");

-- AddForeignKey
ALTER TABLE "AnalyserDevice" ADD CONSTRAINT "AnalyserDevice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PacsConnection" ADD CONSTRAINT "PacsConnection_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

