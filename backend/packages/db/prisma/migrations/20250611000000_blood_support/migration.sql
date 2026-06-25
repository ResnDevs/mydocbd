-- CreateEnum
CREATE TYPE "BloodDonorAvailability" AS ENUM ('available', 'unavailable');

-- CreateEnum
CREATE TYPE "BloodRequestStatus" AS ENUM ('pending', 'approved', 'fulfilled', 'cancelled');

-- CreateEnum
CREATE TYPE "BloodUrgency" AS ENUM ('low', 'normal', 'high', 'critical');

-- CreateTable
CREATE TABLE "BloodDonor" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT,
    "mobile" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "address" TEXT,
    "area" TEXT,
    "district" TEXT,
    "division" TEXT,
    "gender" TEXT,
    "lastDonationAt" TIMESTAMP(3),
    "availability" "BloodDonorAvailability" NOT NULL DEFAULT 'available',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BloodDonor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloodRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientName" TEXT NOT NULL,
    "contactPerson" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "bagsNeeded" INTEGER NOT NULL,
    "hospitalName" TEXT NOT NULL,
    "hospitalAddress" TEXT,
    "reason" TEXT NOT NULL,
    "urgency" "BloodUrgency" NOT NULL DEFAULT 'normal',
    "notes" TEXT,
    "status" "BloodRequestStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BloodRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloodContactSubmission" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "email" TEXT,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodContactSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloodEmailLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "toAddress" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'sent',
    "relatedId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodEmailLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BloodDonor_organizationId_bloodGroup_idx" ON "BloodDonor"("organizationId", "bloodGroup");

-- CreateIndex
CREATE INDEX "BloodDonor_organizationId_district_idx" ON "BloodDonor"("organizationId", "district");

-- CreateIndex
CREATE INDEX "BloodDonor_organizationId_availability_idx" ON "BloodDonor"("organizationId", "availability");

-- CreateIndex
CREATE INDEX "BloodRequest_organizationId_status_idx" ON "BloodRequest"("organizationId", "status");

-- CreateIndex
CREATE INDEX "BloodRequest_organizationId_bloodGroup_idx" ON "BloodRequest"("organizationId", "bloodGroup");

-- CreateIndex
CREATE INDEX "BloodContactSubmission_organizationId_createdAt_idx" ON "BloodContactSubmission"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "BloodEmailLog_organizationId_createdAt_idx" ON "BloodEmailLog"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "BloodDonor" ADD CONSTRAINT "BloodDonor_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodRequest" ADD CONSTRAINT "BloodRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodContactSubmission" ADD CONSTRAINT "BloodContactSubmission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodEmailLog" ADD CONSTRAINT "BloodEmailLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
