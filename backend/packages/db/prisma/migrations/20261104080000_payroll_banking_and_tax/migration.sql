-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "annualTaxRebateBdt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "bankAccountName" TEXT,
ADD COLUMN     "bankAccountNumber" TEXT,
ADD COLUMN     "bankBranch" TEXT,
ADD COLUMN     "bankName" TEXT,
ADD COLUMN     "bankRoutingNumber" TEXT,
ADD COLUMN     "payMethod" TEXT NOT NULL DEFAULT 'cash',
ADD COLUMN     "taxCategory" TEXT NOT NULL DEFAULT 'general',
ADD COLUMN     "walletNumber" TEXT;

-- CreateTable
CREATE TABLE "TaxPolicy" (
    "organizationId" TEXT NOT NULL,
    "exemptDivisor" INTEGER NOT NULL,
    "exemptCapBdt" INTEGER NOT NULL,
    "generalThresholdBdt" INTEGER NOT NULL,
    "femaleSeniorThresholdBdt" INTEGER NOT NULL,
    "disabledThresholdBdt" INTEGER NOT NULL,
    "freedomFighterThresholdBdt" INTEGER NOT NULL,
    "bands" JSONB NOT NULL,
    "minimumTaxBdt" INTEGER NOT NULL,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxPolicy_pkey" PRIMARY KEY ("organizationId")
);

-- AddForeignKey
ALTER TABLE "TaxPolicy" ADD CONSTRAINT "TaxPolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: what schema.prisma cannot express.
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_payMethod_known" CHECK ("payMethod" IN ('bank', 'bkash', 'nagad', 'cash'));
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_taxCategory_known" CHECK ("taxCategory" IN ('general', 'female_or_senior', 'disabled', 'freedom_fighter'));
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_routing_number" CHECK ("bankRoutingNumber" IS NULL OR "bankRoutingNumber" ~ '^[0-9]{9}$');
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_rebate_nonnegative" CHECK ("annualTaxRebateBdt" >= 0);
ALTER TABLE "TaxPolicy" ADD CONSTRAINT "TaxPolicy_sane" CHECK ("exemptDivisor" >= 0 AND "exemptCapBdt" >= 0 AND "minimumTaxBdt" >= 0
  AND "generalThresholdBdt" >= 0 AND "femaleSeniorThresholdBdt" >= 0 AND "disabledThresholdBdt" >= 0 AND "freedomFighterThresholdBdt" >= 0);
