-- AlterTable
ALTER TABLE "JournalLine" ADD COLUMN     "costCentreId" TEXT;

-- CreateTable
CREATE TABLE "CostCentre" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CostCentre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankStatementLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "amountBdt" INTEGER NOT NULL,
    "importedById" TEXT NOT NULL,
    "importedByName" TEXT NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "matchedLineId" TEXT,
    "matchedByName" TEXT,
    "matchedAt" TIMESTAMP(3),

    CONSTRAINT "BankStatementLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CostCentre_organizationId_code_key" ON "CostCentre"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "BankStatementLine_matchedLineId_key" ON "BankStatementLine"("matchedLineId");

-- CreateIndex
CREATE INDEX "BankStatementLine_organizationId_accountId_date_idx" ON "BankStatementLine"("organizationId", "accountId", "date");

-- CreateIndex
CREATE INDEX "JournalLine_costCentreId_idx" ON "JournalLine"("costCentreId");

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_costCentreId_fkey" FOREIGN KEY ("costCentreId") REFERENCES "CostCentre"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostCentre" ADD CONSTRAINT "CostCentre_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankStatementLine" ADD CONSTRAINT "BankStatementLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankStatementLine" ADD CONSTRAINT "BankStatementLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankStatementLine" ADD CONSTRAINT "BankStatementLine_matchedLineId_fkey" FOREIGN KEY ("matchedLineId") REFERENCES "JournalLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Hand-written: what schema.prisma cannot express.
-- A statement line is money in or money out, never nothing.
ALTER TABLE "BankStatementLine" ADD CONSTRAINT "BankStatementLine_amount_nonzero" CHECK ("amountBdt" <> 0);
