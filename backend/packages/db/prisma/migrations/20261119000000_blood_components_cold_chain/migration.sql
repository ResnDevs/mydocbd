-- AlterTable
ALTER TABLE "BloodCrossmatch" ADD COLUMN     "groupNote" TEXT;

-- AlterTable
ALTER TABLE "BloodUnit" ADD COLUMN     "fridgeId" TEXT,
ADD COLUMN     "parentUnitId" TEXT;

-- CreateTable
CREATE TABLE "BloodFridge" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "location" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodFridge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloodFridgeReading" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fridgeId" TEXT NOT NULL,
    "celsius" DOUBLE PRECISION NOT NULL,
    "inRange" BOOLEAN NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "recordedById" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodFridgeReading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BloodColdChainHold" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "readingId" TEXT NOT NULL,
    "decision" TEXT,
    "note" TEXT,
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BloodColdChainHold_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BloodFridge_organizationId_name_key" ON "BloodFridge"("organizationId", "name");

-- CreateIndex
CREATE INDEX "BloodFridgeReading_fridgeId_readAt_idx" ON "BloodFridgeReading"("fridgeId", "readAt");

-- CreateIndex
CREATE INDEX "BloodColdChainHold_organizationId_decidedAt_idx" ON "BloodColdChainHold"("organizationId", "decidedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BloodColdChainHold_unitId_readingId_key" ON "BloodColdChainHold"("unitId", "readingId");

-- AddForeignKey
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_parentUnitId_fkey" FOREIGN KEY ("parentUnitId") REFERENCES "BloodUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_fridgeId_fkey" FOREIGN KEY ("fridgeId") REFERENCES "BloodFridge"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodFridge" ADD CONSTRAINT "BloodFridge_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodFridgeReading" ADD CONSTRAINT "BloodFridgeReading_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodFridgeReading" ADD CONSTRAINT "BloodFridgeReading_fridgeId_fkey" FOREIGN KEY ("fridgeId") REFERENCES "BloodFridge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodColdChainHold" ADD CONSTRAINT "BloodColdChainHold_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodColdChainHold" ADD CONSTRAINT "BloodColdChainHold_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "BloodUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodColdChainHold" ADD CONSTRAINT "BloodColdChainHold_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "BloodFridgeReading"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: what schema.prisma cannot say.
-- A whole-blood unit split into its components is closed as processed.
ALTER TABLE "BloodUnit" DROP CONSTRAINT "BloodUnit_status";
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_status" CHECK ("status" IN ('quarantine', 'available', 'reserved', 'issued', 'discarded', 'expired', 'processed'));
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_processed_whole" CHECK ("status" <> 'processed' OR "component" = 'whole_blood');
ALTER TABLE "BloodUnit" ADD CONSTRAINT "BloodUnit_parent_not_self" CHECK ("parentUnitId" IS NULL OR "parentUnitId" <> "id");
ALTER TABLE "BloodFridge" ADD CONSTRAINT "BloodFridge_kind" CHECK ("kind" IN ('red_cells', 'platelets', 'plasma'));
ALTER TABLE "BloodFridge" ADD CONSTRAINT "BloodFridge_name" CHECK (length(trim("name")) > 0);
ALTER TABLE "BloodFridgeReading" ADD CONSTRAINT "BloodFridgeReading_celsius" CHECK ("celsius" BETWEEN -90 AND 60);
ALTER TABLE "BloodColdChainHold" ADD CONSTRAINT "BloodColdChainHold_decision" CHECK ("decision" IS NULL OR "decision" IN ('keep', 'discard'));
-- Decided whole or not at all.
ALTER TABLE "BloodColdChainHold" ADD CONSTRAINT "BloodColdChainHold_decided" CHECK (("decision" IS NULL) = ("decidedAt" IS NULL) AND ("decision" IS NULL) = ("decidedById" IS NULL));
