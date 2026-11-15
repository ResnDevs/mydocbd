-- AlterTable
ALTER TABLE "Patient" ADD COLUMN     "nameKey" TEXT,
ADD COLUMN     "nameKeyFor" TEXT;

-- CreateIndex
CREATE INDEX "Patient_organizationId_nameKey_idx" ON "Patient"("organizationId", "nameKey");

