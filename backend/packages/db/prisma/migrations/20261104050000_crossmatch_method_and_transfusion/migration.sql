-- AlterTable
ALTER TABLE "BloodCrossmatch" ADD COLUMN     "antibodyScreen" TEXT NOT NULL DEFAULT 'not_done',
ADD COLUMN     "method" TEXT NOT NULL DEFAULT 'immediate_spin';

-- CreateTable
CREATE TABLE "BloodTransfusion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "checkedByName" TEXT NOT NULL,
    "secondCheckerName" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "reaction" TEXT NOT NULL DEFAULT 'none',
    "reactionNotes" TEXT,
    "recordedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodTransfusion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BloodTransfusion_issueId_key" ON "BloodTransfusion"("issueId");

-- AddForeignKey
ALTER TABLE "BloodTransfusion" ADD CONSTRAINT "BloodTransfusion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodTransfusion" ADD CONSTRAINT "BloodTransfusion_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "BloodIssue"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "BloodCrossmatch" ADD CONSTRAINT "BloodCrossmatch_method" CHECK ("method" IN ('immediate_spin', 'antiglobulin') AND "antibodyScreen" IN ('negative', 'positive', 'not_done'));
-- A positive antibody screen is never passed as compatible on an immediate-spin crossmatch.
ALTER TABLE "BloodCrossmatch" ADD CONSTRAINT "BloodCrossmatch_positive_screen" CHECK (NOT ("result" = 'compatible' AND "antibodyScreen" = 'positive' AND "method" = 'immediate_spin'));
ALTER TABLE "BloodTransfusion" ADD CONSTRAINT "BloodTransfusion_values" CHECK (
  "reaction" IN ('none', 'febrile', 'allergic', 'haemolytic', 'taco', 'trali', 'other') AND ("completedAt" IS NULL OR "completedAt" >= "startedAt")
);
