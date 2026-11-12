-- AlterTable
ALTER TABLE "InventoryItem" ADD COLUMN     "controlled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "controlledSince" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "creditedBdt" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CreditNote" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "amountBdt" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "refundPaymentId" TEXT,
    "issuedById" TEXT NOT NULL,
    "issuedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CreditNote_refundPaymentId_key" ON "CreditNote"("refundPaymentId");

-- CreateIndex
CREATE INDEX "CreditNote_invoiceId_idx" ON "CreditNote"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "CreditNote_organizationId_number_key" ON "CreditNote"("organizationId", "number");

-- AddForeignKey
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_amount_check" CHECK ("amountBdt" > 0);
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_credited_check" CHECK ("creditedBdt" >= 0);
-- A controlled item says since when, so the register's rule knows where it starts.
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_controlled_since" CHECK (NOT "controlled" OR "controlledSince" IS NOT NULL);
