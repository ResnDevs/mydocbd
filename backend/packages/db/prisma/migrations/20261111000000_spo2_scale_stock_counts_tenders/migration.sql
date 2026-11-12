-- AlterTable
ALTER TABLE "Admission" ADD COLUMN     "spo2Scale" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Observation" ADD COLUMN     "spo2Scale" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "PurchaseRequisition" ADD COLUMN     "quotesDueAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SupplierQuotation" ADD COLUMN     "acceptedById" TEXT,
ADD COLUMN     "acceptedByName" TEXT,
ADD COLUMN     "awardReason" TEXT;

-- CreateTable
CREATE TABLE "StockCount" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "note" TEXT,
    "countedById" TEXT NOT NULL,
    "countedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,

    CONSTRAINT "StockCount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockCountLine" (
    "id" TEXT NOT NULL,
    "countId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "systemQty" INTEGER NOT NULL,
    "countedQty" INTEGER NOT NULL,

    CONSTRAINT "StockCountLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockCount_organizationId_status_idx" ON "StockCount"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StockCountLine_countId_itemId_key" ON "StockCountLine"("countId", "itemId");

-- AddForeignKey
ALTER TABLE "StockCount" ADD CONSTRAINT "StockCount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountLine" ADD CONSTRAINT "StockCountLine_countId_fkey" FOREIGN KEY ("countId") REFERENCES "StockCount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountLine" ADD CONSTRAINT "StockCountLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: what schema.prisma cannot express.
ALTER TABLE "Admission" ADD CONSTRAINT "Admission_spo2Scale" CHECK ("spo2Scale" IN (1, 2));
ALTER TABLE "Observation" ADD CONSTRAINT "Observation_spo2Scale" CHECK ("spo2Scale" IN (1, 2));
ALTER TABLE "StockCount" ADD CONSTRAINT "StockCount_status_known" CHECK ("status" IN ('submitted', 'approved', 'rejected'));
ALTER TABLE "StockCountLine" ADD CONSTRAINT "StockCountLine_nonnegative" CHECK ("systemQty" >= 0 AND "countedQty" >= 0);
