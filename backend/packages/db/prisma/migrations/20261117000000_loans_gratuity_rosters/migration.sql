-- AlterTable
ALTER TABLE "PayrollRun" ADD COLUMN     "loanBdt" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payslip" ADD COLUMN     "loanBdt" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "EmployeeLoan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'loan',
    "principalBdt" INTEGER NOT NULL,
    "instalmentBdt" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'requested',
    "payoutMethod" TEXT NOT NULL DEFAULT 'cash',
    "requestedById" TEXT NOT NULL,
    "requestedByName" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "repaidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeLoan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanRepayment" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "payslipId" TEXT NOT NULL,
    "amountBdt" INTEGER NOT NULL,

    CONSTRAINT "LoanRepayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GratuityPolicy" (
    "organizationId" TEXT NOT NULL,
    "daysPerYear" INTEGER NOT NULL DEFAULT 30,
    "longServiceYears" INTEGER NOT NULL DEFAULT 10,
    "longServiceDaysPerYear" INTEGER NOT NULL DEFAULT 45,
    "minYears" INTEGER NOT NULL DEFAULT 1,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GratuityPolicy_pkey" PRIMARY KEY ("organizationId")
);

-- CreateTable
CREATE TABLE "GratuityAccrual" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "amountBdt" INTEGER NOT NULL,
    "earnedToDateBdt" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GratuityAccrual_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GratuitySettlement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leftOn" DATE NOT NULL,
    "completedYears" INTEGER NOT NULL,
    "owedBdt" INTEGER NOT NULL,
    "providedBdt" INTEGER NOT NULL,
    "payoutMethod" TEXT NOT NULL,
    "settledById" TEXT NOT NULL,
    "settledByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GratuitySettlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftRoster" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "wardId" TEXT,
    "date" DATE NOT NULL,
    "shift" TEXT NOT NULL,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShiftRoster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeLoan_organizationId_status_idx" ON "EmployeeLoan"("organizationId", "status");

-- CreateIndex
CREATE INDEX "EmployeeLoan_employeeId_status_idx" ON "EmployeeLoan"("employeeId", "status");

-- CreateIndex
CREATE INDEX "LoanRepayment_payslipId_idx" ON "LoanRepayment"("payslipId");

-- CreateIndex
CREATE UNIQUE INDEX "LoanRepayment_loanId_payslipId_key" ON "LoanRepayment"("loanId", "payslipId");

-- CreateIndex
CREATE INDEX "GratuityAccrual_organizationId_idx" ON "GratuityAccrual"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "GratuityAccrual_employeeId_runId_key" ON "GratuityAccrual"("employeeId", "runId");

-- CreateIndex
CREATE UNIQUE INDEX "GratuitySettlement_employeeId_key" ON "GratuitySettlement"("employeeId");

-- CreateIndex
CREATE INDEX "ShiftRoster_organizationId_date_idx" ON "ShiftRoster"("organizationId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ShiftRoster_employeeId_date_shift_key" ON "ShiftRoster"("employeeId", "date", "shift");

-- AddForeignKey
ALTER TABLE "EmployeeLoan" ADD CONSTRAINT "EmployeeLoan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeLoan" ADD CONSTRAINT "EmployeeLoan_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanRepayment" ADD CONSTRAINT "LoanRepayment_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "EmployeeLoan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanRepayment" ADD CONSTRAINT "LoanRepayment_payslipId_fkey" FOREIGN KEY ("payslipId") REFERENCES "Payslip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuityPolicy" ADD CONSTRAINT "GratuityPolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuityAccrual" ADD CONSTRAINT "GratuityAccrual_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuityAccrual" ADD CONSTRAINT "GratuityAccrual_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuityAccrual" ADD CONSTRAINT "GratuityAccrual_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PayrollRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuitySettlement" ADD CONSTRAINT "GratuitySettlement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GratuitySettlement" ADD CONSTRAINT "GratuitySettlement_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftRoster" ADD CONSTRAINT "ShiftRoster_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftRoster" ADD CONSTRAINT "ShiftRoster_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftRoster" ADD CONSTRAINT "ShiftRoster_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE SET NULL ON UPDATE CASCADE;



-- Hand-written: schema.prisma cannot express these.
ALTER TABLE "EmployeeLoan" ADD CONSTRAINT "EmployeeLoan_kind" CHECK ("kind" IN ('loan', 'advance'));
ALTER TABLE "EmployeeLoan" ADD CONSTRAINT "EmployeeLoan_status" CHECK ("status" IN ('requested', 'active', 'repaid', 'rejected'));
ALTER TABLE "EmployeeLoan" ADD CONSTRAINT "EmployeeLoan_amounts" CHECK ("principalBdt" > 0 AND "instalmentBdt" > 0 AND "instalmentBdt" <= "principalBdt");
-- An advance comes back in one instalment.
ALTER TABLE "EmployeeLoan" ADD CONSTRAINT "EmployeeLoan_advance_one_instalment" CHECK ("kind" <> 'advance' OR "instalmentBdt" = "principalBdt");
ALTER TABLE "EmployeeLoan" ADD CONSTRAINT "EmployeeLoan_reason" CHECK (btrim("reason") <> '');
ALTER TABLE "EmployeeLoan" ADD CONSTRAINT "EmployeeLoan_decided" CHECK (("status" = 'requested') = ("decidedAt" IS NULL));
ALTER TABLE "LoanRepayment" ADD CONSTRAINT "LoanRepayment_amount" CHECK ("amountBdt" > 0);
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_loan" CHECK ("loanBdt" >= 0);
ALTER TABLE "GratuityPolicy" ADD CONSTRAINT "GratuityPolicy_numbers" CHECK ("daysPerYear" BETWEEN 0 AND 365 AND "longServiceDaysPerYear" BETWEEN 0 AND 365 AND "longServiceYears" BETWEEN 1 AND 60 AND "minYears" BETWEEN 0 AND 60);
ALTER TABLE "GratuitySettlement" ADD CONSTRAINT "GratuitySettlement_amounts" CHECK ("owedBdt" >= 0 AND "providedBdt" >= 0 AND "completedYears" >= 0);
ALTER TABLE "ShiftRoster" ADD CONSTRAINT "ShiftRoster_shift" CHECK ("shift" IN ('morning', 'evening', 'night'));
