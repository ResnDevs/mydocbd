-- Stock batches (expiry, first-expiry-first-out) and a stock ledger. Additive:
-- two new tables, and one opening ledger row per existing item so that the
-- ledger's last balance equals the item's quantity from the start.

-- CreateTable
CREATE TABLE "StockBatch" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "quantity" INTEGER NOT NULL,
    "receivedQty" INTEGER NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supplier" TEXT,
    "unitCostBdt" INTEGER,

    CONSTRAINT "StockBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "batchId" TEXT,
    "delta" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "refType" TEXT,
    "refId" TEXT,
    "note" TEXT,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockBatch_organizationId_expiresAt_idx" ON "StockBatch"("organizationId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "StockBatch_itemId_batchNo_key" ON "StockBatch"("itemId", "batchNo");

-- CreateIndex
CREATE INDEX "StockMovement_itemId_seq_idx" ON "StockMovement"("itemId", "seq");

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_createdAt_idx" ON "StockMovement"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "StockBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- What is left of a delivery cannot go below nothing. On the new table only:
-- a constraint on InventoryItem could fail against rows already stored.
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_quantity_nonnegative" CHECK ("quantity" >= 0);

-- The ledger starts from what is on the shelf now.
INSERT INTO "StockMovement" ("id", "organizationId", "itemId", "delta", "balanceAfter", "reason", "note", "createdAt")
SELECT 'opening-' || i."id", i."organizationId", i."id", i."quantity", i."quantity", 'opening',
       'Balance when the stock ledger began', CURRENT_TIMESTAMP
FROM "InventoryItem" i;
