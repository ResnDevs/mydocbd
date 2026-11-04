-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "monthlyTaxBdt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pfPercent" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "PayrollRun" ADD COLUMN     "pfBdt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "taxBdt" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payslip" ADD COLUMN     "pfBdt" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "taxBdt" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "LeavePolicy" (
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "daysPerYear" INTEGER NOT NULL,

    CONSTRAINT "LeavePolicy_pkey" PRIMARY KEY ("organizationId","kind")
);

-- AddForeignKey
ALTER TABLE "LeavePolicy" ADD CONSTRAINT "LeavePolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_deductions" CHECK ("pfPercent" BETWEEN 0 AND 50 AND "monthlyTaxBdt" >= 0);
ALTER TABLE "LeavePolicy" ADD CONSTRAINT "LeavePolicy_days" CHECK ("daysPerYear" BETWEEN 0 AND 366);
