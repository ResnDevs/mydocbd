-- AlterTable
ALTER TABLE "GoodsReceiptLine" ADD COLUMN     "rejectReason" TEXT,
ADD COLUMN     "rejectedQty" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "PurchaseOrderLine" ADD COLUMN     "rejectedQty" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PharmacyDispenseLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "batchId" TEXT,
    "quantity" INTEGER NOT NULL,
    "returnedQty" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PharmacyDispenseLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PharmacyReturn" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "returnedById" TEXT NOT NULL,
    "returnedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PharmacyReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PharmacyReturnLine" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "dispenseLineId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "PharmacyReturnLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockTransfer" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fromItemId" TEXT NOT NULL,
    "toItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "note" TEXT,
    "movedById" TEXT NOT NULL,
    "movedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PharmacyDispenseLine_orderId_idx" ON "PharmacyDispenseLine"("orderId");

-- CreateIndex
CREATE INDEX "PharmacyReturn_orderId_idx" ON "PharmacyReturn"("orderId");

-- CreateIndex
CREATE INDEX "PharmacyReturnLine_returnId_idx" ON "PharmacyReturnLine"("returnId");

-- CreateIndex
CREATE INDEX "PharmacyReturnLine_dispenseLineId_idx" ON "PharmacyReturnLine"("dispenseLineId");

-- CreateIndex
CREATE INDEX "StockTransfer_organizationId_createdAt_idx" ON "StockTransfer"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "PharmacyDispenseLine" ADD CONSTRAINT "PharmacyDispenseLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyDispenseLine" ADD CONSTRAINT "PharmacyDispenseLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PharmacyOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyDispenseLine" ADD CONSTRAINT "PharmacyDispenseLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyDispenseLine" ADD CONSTRAINT "PharmacyDispenseLine_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "StockBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyReturn" ADD CONSTRAINT "PharmacyReturn_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyReturn" ADD CONSTRAINT "PharmacyReturn_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PharmacyOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyReturnLine" ADD CONSTRAINT "PharmacyReturnLine_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "PharmacyReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyReturnLine" ADD CONSTRAINT "PharmacyReturnLine_dispenseLineId_fkey" FOREIGN KEY ("dispenseLineId") REFERENCES "PharmacyDispenseLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_fromItemId_fkey" FOREIGN KEY ("fromItemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_toItemId_fkey" FOREIGN KEY ("toItemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "PharmacyDispenseLine" ADD CONSTRAINT "PharmacyDispenseLine_quantities" CHECK ("quantity" > 0 AND "returnedQty" >= 0 AND "returnedQty" <= "quantity");
ALTER TABLE "PharmacyReturnLine" ADD CONSTRAINT "PharmacyReturnLine_quantity" CHECK ("quantity" > 0);
ALTER TABLE "PharmacyReturn" ADD CONSTRAINT "PharmacyReturn_reason" CHECK (btrim("reason") <> '');
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_quantity" CHECK ("quantity" > 0);
ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_two_items" CHECK ("fromItemId" <> "toItemId");

-- A receipt line may now be refused whole: nothing accepted, something rejected.
ALTER TABLE "GoodsReceiptLine" DROP CONSTRAINT "GoodsReceiptLine_quantity";
ALTER TABLE "GoodsReceiptLine" ADD CONSTRAINT "GoodsReceiptLine_quantity" CHECK ("quantity" >= 0 AND "rejectedQty" >= 0 AND "quantity" + "rejectedQty" > 0);
ALTER TABLE "GoodsReceiptLine" ADD CONSTRAINT "GoodsReceiptLine_rejection_reason" CHECK ("rejectedQty" = 0 OR btrim(coalesce("rejectReason", '')) <> '');
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_rejected" CHECK ("rejectedQty" >= 0);
