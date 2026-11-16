/**
 * Finds stored data that breaks a rule another module relies on.
 *
 * Tests prove a handler keeps an invariant from now on; they say nothing about
 * rows written before it did, by a race that has since been closed, or by hand.
 * This reads the database and lists every row that breaks one of the rules
 * below. It is READ-ONLY -- SELECT statements only -- so unlike every other
 * check script here it is safe to point at production, and that is what it is
 * for.
 *
 *   DATABASE_URL=... npx tsx scripts/check-integrity.ts            # every organisation
 *   DATABASE_URL=... npx tsx scripts/check-integrity.ts <orgId>    # one
 *
 * Exits 1 when anything is found, and prints ids, never patient details.
 */
import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export type Violation = { rule: string; id: string; detail: string };

type Rule = { rule: string; why: string; query: (org: string | null) => Promise<Array<{ id: string; detail: string }>> };

export function rules(prisma: PrismaClient): Rule[] {
  // `$1 IS NULL OR ... = $1` keeps one statement per rule for both modes.
  return [
    {
      rule: 'invoice-paid-matches-payments',
      why: 'the due ledger and every receipt read paidBdt, which must be the sum of the payments taken',
      query: (org) => prisma.$queryRaw`
        SELECT i."id", 'paidBdt ' || i."paidBdt" || ' vs payments ' || COALESCE(SUM(p."amountBdt"), 0) AS detail
        FROM "Invoice" i LEFT JOIN "InvoicePayment" p ON p."invoiceId" = i."id"
        WHERE ${org}::text IS NULL OR i."organizationId" = ${org}
        GROUP BY i."id" HAVING i."paidBdt" <> COALESCE(SUM(p."amountBdt"), 0)`,
    },
    {
      rule: 'invoice-not-overpaid',
      why: 'a payment beyond the total is refused at the counter; one stored means the refusal was bypassed',
      query: (org) => prisma.$queryRaw`
        SELECT "id", 'paid ' || "paidBdt" || ' of ' || "totalBdt" AS detail FROM "Invoice"
        WHERE ("paidBdt" > "totalBdt") AND (${org}::text IS NULL OR "organizationId" = ${org})`,
    },
    {
      rule: 'void-invoice-holds-no-money',
      why: 'voiding is refused once money is taken; a void invoice with payments is money the day-end cannot see',
      query: (org) => prisma.$queryRaw`
        SELECT i."id", COUNT(p."id") || ' payment(s) on a void invoice' AS detail
        FROM "Invoice" i JOIN "InvoicePayment" p ON p."invoiceId" = i."id"
        WHERE i."voidedAt" IS NOT NULL AND (${org}::text IS NULL OR i."organizationId" = ${org})
        GROUP BY i."id"`,
    },
    {
      rule: 'invoice-status-follows-money',
      why: 'status is derived from the money (lib/invoice-math.ts statusFor); a stored status that disagrees misfiles the invoice',
      query: (org) => prisma.$queryRaw`
        SELECT "id", 'status ' || "status" || ', paid ' || "paidBdt" || ' of ' || "totalBdt" AS detail FROM "Invoice"
        WHERE (${org}::text IS NULL OR "organizationId" = ${org})
          AND "status" <> 'draft'
          AND "status" <> CASE
            WHEN "voidedAt" IS NOT NULL THEN 'void'
            WHEN "totalBdt" = 0 OR "paidBdt" >= "totalBdt" THEN 'paid'
            WHEN "paidBdt" > 0 THEN 'partly_paid'
            ELSE 'issued' END`,
    },
    {
      rule: 'occupied-bed-has-a-patient',
      why: 'the bed board shows an occupied bed as unavailable; with no open admission it is lost capacity nobody can release',
      query: (org) => prisma.$queryRaw`
        SELECT b."id", 'occupied, no open admission' AS detail FROM "Bed" b
        WHERE b."status" = 'occupied' AND (${org}::text IS NULL OR b."organizationId" = ${org})
          AND NOT EXISTS (SELECT 1 FROM "Admission" a WHERE a."bedId" = b."id" AND a."status" = 'admitted')`,
    },
    {
      rule: 'admitted-patient-has-an-occupied-bed',
      why: 'a bed shown free while a patient is admitted to it gets a second patient',
      query: (org) => prisma.$queryRaw`
        SELECT a."id", 'admitted to a bed marked ' || b."status" AS detail
        FROM "Admission" a JOIN "Bed" b ON b."id" = a."bedId"
        WHERE a."status" = 'admitted' AND b."status" <> 'occupied' AND (${org}::text IS NULL OR a."organizationId" = ${org})`,
    },
    {
      rule: 'one-appointment-per-time',
      why: 'two live appointments with one doctor, chamber and time are a double booking',
      query: (org) => prisma.$queryRaw`
        SELECT MIN(a."id") AS id, COUNT(*) || ' live appointments at ' || to_char(a."slotAt", 'YYYY-MM-DD HH24:MI') AS detail
        FROM "Appointment" a JOIN "Chamber" c ON c."id" = a."chamberId"
        WHERE a."status" IN ('pending', 'confirmed') AND (${org}::text IS NULL OR c."organizationId" = ${org})
        GROUP BY a."doctorId", a."chamberId", a."slotAt" HAVING COUNT(*) > 1`,
    },
    {
      rule: 'stock-not-negative',
      why: 'a negative quantity cannot be counted on a shelf',
      query: (org) => prisma.$queryRaw`
        SELECT "id", 'quantity ' || "quantity" AS detail FROM "InventoryItem"
        WHERE "quantity" < 0 AND (${org}::text IS NULL OR "organizationId" = ${org})`,
    },
    {
      rule: 'stock-ledger-balances',
      why: 'every stock change writes a ledger row; a count the ledger does not add up to changed without one',
      query: (org) => prisma.$queryRaw`
        SELECT i."id", 'quantity ' || i."quantity" || ', ledger sums to ' || SUM(m."delta") || ', last balance ' ||
               (SELECT m2."balanceAfter" FROM "StockMovement" m2 WHERE m2."itemId" = i."id" ORDER BY m2."seq" DESC LIMIT 1) AS detail
        FROM "InventoryItem" i JOIN "StockMovement" m ON m."itemId" = i."id"
        WHERE ${org}::text IS NULL OR i."organizationId" = ${org}
        GROUP BY i."id"
        HAVING SUM(m."delta") <> i."quantity"
            OR (SELECT m2."balanceAfter" FROM "StockMovement" m2 WHERE m2."itemId" = i."id" ORDER BY m2."seq" DESC LIMIT 1) <> i."quantity"`,
    },
    {
      rule: 'batches-within-stock',
      why: 'batches are part of the count; batches holding more than the item says is on the shelf means one of them is wrong',
      query: (org) => prisma.$queryRaw`
        SELECT i."id", 'batches hold ' || SUM(b."quantity") || ' of a count of ' || i."quantity" AS detail
        FROM "InventoryItem" i JOIN "StockBatch" b ON b."itemId" = i."id"
        WHERE ${org}::text IS NULL OR i."organizationId" = ${org}
        GROUP BY i."id" HAVING SUM(b."quantity") > i."quantity"`,
    },
    {
      rule: 'verified-order-has-verified-results',
      why: 'nothing is released to a patient until verified; an order signed off with unsigned results releases them unchecked',
      query: (org) => prisma.$queryRaw`
        SELECT o."id", COUNT(r."id") || ' unverified result(s) on a verified order' AS detail
        FROM "LabOrder" o JOIN "LabResult" r ON r."orderId" = o."id"
        WHERE o."verifiedAt" IS NOT NULL AND r."verifiedAt" IS NULL AND (${org}::text IS NULL OR o."organizationId" = ${org})
        GROUP BY o."id"`,
    },
    {
      rule: 'journal-entry-balances',
      why: 'double entry: an entry whose debits and credits differ, or that has one side only, puts the trial balance out',
      query: (org) => prisma.$queryRaw`
        SELECT e."id", 'debits ' || COALESCE(SUM(l."debitBdt"), 0) || ', credits ' || COALESCE(SUM(l."creditBdt"), 0) || ', ' || COUNT(l."id") || ' line(s)' AS detail
        FROM "JournalEntry" e LEFT JOIN "JournalLine" l ON l."entryId" = e."id"
        WHERE ${org}::text IS NULL OR e."organizationId" = ${org}
        GROUP BY e."id"
        HAVING COALESCE(SUM(l."debitBdt"), 0) <> COALESCE(SUM(l."creditBdt"), 0) OR COUNT(l."id") < 2`,
    },
    {
      rule: 'journal-line-account-in-clinic',
      why: "a line posted to another clinic's account moves money between two sets of books",
      query: (org) => prisma.$queryRaw`
        SELECT l."id", 'entry ' || e."id" || ' posts to an account of another organisation' AS detail
        FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId" JOIN "LedgerAccount" a ON a."id" = l."accountId"
        WHERE a."organizationId" <> e."organizationId" AND (${org}::text IS NULL OR e."organizationId" = ${org})`,
    },
    {
      rule: 'nothing-posted-into-a-closed-period',
      why: 'a closed period is final; an entry dated inside it but posted after the close changes figures already reported',
      query: (org) => prisma.$queryRaw`
        SELECT e."id", 'dated ' || e."entryDate" || ', posted ' || e."createdAt" || ', books closed through ' || p."closedThrough" || ' at ' || p."closedAt" AS detail
        FROM "JournalEntry" e JOIN "LedgerPeriod" p ON p."organizationId" = e."organizationId"
        WHERE e."entryDate" <= p."closedThrough" AND e."createdAt" > p."closedAt" AND (${org}::text IS NULL OR e."organizationId" = ${org})`,
    },
    {
      rule: 'approved-payroll-is-in-the-ledger',
      why: "approving payroll posts what was earned to Salaries; an approved run the ledger does not match is a cost the books do not show",
      query: (org) => prisma.$queryRaw`
        SELECT r."id", 'payroll ' || r."period" || ' approved at a cost of ' || (r."grossBdt" - r."deductionsBdt") || ', ledger has ' || COALESCE(SUM(l."debitBdt"), 0) AS detail
        FROM "PayrollRun" r
        LEFT JOIN "JournalEntry" e ON e."organizationId" = r."organizationId" AND e."source" = 'payroll' AND e."sourceRef" = r."id"
        LEFT JOIN "JournalLine" l ON l."entryId" = e."id"
        WHERE r."status" = 'approved' AND (${org}::text IS NULL OR r."organizationId" = ${org})
        GROUP BY r."id"
        HAVING COALESCE(SUM(l."debitBdt"), 0) <> r."grossBdt" - r."deductionsBdt"`,
    },
    {
      rule: 'hr-records-in-employees-clinic',
      why: "attendance, leave and payslips belong to their employee's clinic; one filed under another clinic is seen and paid by the wrong one",
      query: (org) => prisma.$queryRaw`
        SELECT a."id", 'attendance under another organisation than its employee' AS detail
        FROM "AttendanceRecord" a JOIN "Employee" e ON e."id" = a."employeeId"
        WHERE a."organizationId" <> e."organizationId" AND (${org}::text IS NULL OR a."organizationId" = ${org})
        UNION ALL
        SELECT lr."id", 'leave under another organisation than its employee'
        FROM "LeaveRequest" lr JOIN "Employee" e ON e."id" = lr."employeeId"
        WHERE lr."organizationId" <> e."organizationId" AND (${org}::text IS NULL OR lr."organizationId" = ${org})
        UNION ALL
        SELECT ps."id", 'payslip in a run of another organisation than its employee'
        FROM "Payslip" ps JOIN "PayrollRun" r ON r."id" = ps."runId" JOIN "Employee" e ON e."id" = ps."employeeId"
        WHERE r."organizationId" <> e."organizationId" AND (${org}::text IS NULL OR r."organizationId" = ${org})`,
    },
    {
      rule: 'issued-blood-was-screened-and-matched',
      why: 'a unit goes to a patient only after every screening test came back negative and a compatible crossmatch for that patient',
      query: (org) => prisma.$queryRaw`
        SELECT i."id", 'unit ' || u."unitNo" || ' issued' ||
               CASE WHEN NOT COALESCE(u."screening"->>'hiv' = 'negative' AND u."screening"->>'hbsag' = 'negative' AND u."screening"->>'hcv' = 'negative'
                                      AND u."screening"->>'syphilis' = 'negative' AND u."screening"->>'malaria' = 'negative', false)
                    THEN ' without a clean screen' ELSE '' END ||
               CASE WHEN NOT EXISTS (SELECT 1 FROM "BloodCrossmatch" c WHERE c."unitId" = u."id" AND c."patientId" = i."patientId" AND c."result" = 'compatible')
                    THEN ' without a compatible crossmatch' ELSE '' END AS detail
        FROM "BloodIssue" i JOIN "BloodUnit" u ON u."id" = i."unitId"
        WHERE (${org}::text IS NULL OR i."organizationId" = ${org})
          AND (NOT COALESCE(u."screening"->>'hiv' = 'negative' AND u."screening"->>'hbsag' = 'negative' AND u."screening"->>'hcv' = 'negative'
                            AND u."screening"->>'syphilis' = 'negative' AND u."screening"->>'malaria' = 'negative', false)
               OR NOT EXISTS (SELECT 1 FROM "BloodCrossmatch" c WHERE c."unitId" = u."id" AND c."patientId" = i."patientId" AND c."result" = 'compatible'))`,
    },
    {
      rule: 'blood-records-in-units-clinic',
      why: "a crossmatch or issue belongs to the unit's clinic and to one of its patients; anything else moves blood between clinics on paper",
      query: (org) => prisma.$queryRaw`
        SELECT c."id", 'crossmatch across organisations' AS detail
        FROM "BloodCrossmatch" c JOIN "BloodUnit" u ON u."id" = c."unitId" JOIN "Patient" p ON p."id" = c."patientId"
        WHERE (c."organizationId" <> u."organizationId" OR p."organizationId" <> u."organizationId") AND (${org}::text IS NULL OR c."organizationId" = ${org})
        UNION ALL
        SELECT i."id", 'issue across organisations'
        FROM "BloodIssue" i JOIN "BloodUnit" u ON u."id" = i."unitId" JOIN "Patient" p ON p."id" = i."patientId"
        WHERE (i."organizationId" <> u."organizationId" OR p."organizationId" <> u."organizationId") AND (${org}::text IS NULL OR i."organizationId" = ${org})`,
    },
    {
      rule: 'theatre-bookings-do-not-overlap',
      why: 'one theatre holds one operation at a time; two live bookings that overlap put two teams in the same room',
      query: (org) => prisma.$queryRaw`
        SELECT a."id", 'overlaps case ' || b."id" || ' in the same theatre' AS detail
        FROM "SurgeryCase" a JOIN "SurgeryCase" b
          ON b."theatreId" = a."theatreId" AND b."id" > a."id"
         AND b."scheduledStart" < a."scheduledEnd" AND b."scheduledEnd" > a."scheduledStart"
        WHERE a."status" IN ('scheduled', 'in_progress') AND b."status" IN ('scheduled', 'in_progress')
          AND (${org}::text IS NULL OR a."organizationId" = ${org})`,
    },
    {
      rule: 'operation-followed-the-checklist',
      why: 'an operation starts only after sign in and time out, and is completed only after sign out',
      query: (org) => prisma.$queryRaw`
        SELECT "id", "status" || ' without ' ||
               concat_ws(', ', CASE WHEN "signInAt" IS NULL THEN 'sign in' END, CASE WHEN "timeOutAt" IS NULL THEN 'time out' END,
                         CASE WHEN "status" = 'completed' AND "signOutAt" IS NULL THEN 'sign out' END) AS detail
        FROM "SurgeryCase"
        WHERE ("status" IN ('in_progress', 'completed') AND ("signInAt" IS NULL OR "timeOutAt" IS NULL)
               OR "status" = 'completed' AND "signOutAt" IS NULL)
          AND (${org}::text IS NULL OR "organizationId" = ${org})`,
    },
    {
      rule: 'observation-matches-its-admission',
      why: "an observation set is charted against one admission; a different patient or clinic puts one person's vital signs on another's chart",
      query: (org) => prisma.$queryRaw`
        SELECT o."id", 'observation for another patient or clinic than its admission' AS detail
        FROM "Observation" o JOIN "Admission" a ON a."id" = o."admissionId"
        WHERE (o."patientId" <> a."patientId" OR o."organizationId" <> a."organizationId")
          AND (${org}::text IS NULL OR o."organizationId" = ${org})`,
    },
    {
      rule: 'purchase-order-adds-up',
      why: "an order's received, returned and paid figures are the sums of its receipts, returns and payments; a line has received and returned what they say",
      query: (org) => prisma.$queryRaw`
        SELECT o."id", 'received ' || o."receivedBdt" || ' vs receipts ' || COALESCE((SELECT SUM(r."valueBdt") FROM "GoodsReceipt" r WHERE r."orderId" = o."id"), 0) ||
               ', returned ' || o."returnedBdt" || ' vs returns ' || COALESCE((SELECT SUM(x."valueBdt") FROM "PurchaseReturn" x WHERE x."orderId" = o."id"), 0) ||
               ', paid ' || o."paidBdt" || ' vs payments ' || COALESCE((SELECT SUM(p."amountBdt") FROM "SupplierPayment" p WHERE p."orderId" = o."id"), 0) AS detail
        FROM "PurchaseOrder" o
        WHERE (${org}::text IS NULL OR o."organizationId" = ${org})
          AND (o."receivedBdt" <> COALESCE((SELECT SUM(r."valueBdt") FROM "GoodsReceipt" r WHERE r."orderId" = o."id"), 0)
            OR o."returnedBdt" <> COALESCE((SELECT SUM(x."valueBdt") FROM "PurchaseReturn" x WHERE x."orderId" = o."id"), 0)
            OR o."paidBdt" <> COALESCE((SELECT SUM(p."amountBdt") FROM "SupplierPayment" p WHERE p."orderId" = o."id"), 0)
            OR EXISTS (SELECT 1 FROM "PurchaseOrderLine" l WHERE l."orderId" = o."id"
                        AND (l."receivedQty" <> COALESCE((SELECT SUM(g."quantity") FROM "GoodsReceiptLine" g WHERE g."orderLineId" = l."id"), 0)
                          OR l."returnedQty" <> COALESCE((SELECT SUM(g."quantity") FROM "PurchaseReturnLine" g WHERE g."orderLineId" = l."id"), 0))))`,
    },
    {
      rule: 'procurement-in-the-ledger',
      why: 'every goods receipt with a value and every supplier payment posts to the ledger; one that did not is stock or cash the books do not show',
      query: (org) => prisma.$queryRaw`
        SELECT r."id", 'goods receipt of ' || r."valueBdt" || ' not in the ledger' AS detail
        FROM "GoodsReceipt" r
        WHERE r."valueBdt" > 0 AND (${org}::text IS NULL OR r."organizationId" = ${org})
          AND NOT EXISTS (SELECT 1 FROM "JournalEntry" e JOIN "JournalLine" l ON l."entryId" = e."id"
                          WHERE e."source" = 'goodsReceipt' AND e."sourceRef" = r."id" AND l."debitBdt" = r."valueBdt")
        UNION ALL
        SELECT p."id", 'supplier payment of ' || p."amountBdt" || ' not in the ledger'
        FROM "SupplierPayment" p
        WHERE (${org}::text IS NULL OR p."organizationId" = ${org})
          AND NOT EXISTS (SELECT 1 FROM "JournalEntry" e JOIN "JournalLine" l ON l."entryId" = e."id"
                          WHERE e."source" = 'supplierPayment' AND e."sourceRef" = p."id" AND l."debitBdt" = p."amountBdt")
        UNION ALL
        SELECT x."id", 'return to supplier of ' || x."valueBdt" || ' not in the ledger'
        FROM "PurchaseReturn" x
        WHERE x."valueBdt" > 0 AND (${org}::text IS NULL OR x."organizationId" = ${org})
          AND NOT EXISTS (SELECT 1 FROM "JournalEntry" e JOIN "JournalLine" l ON l."entryId" = e."id"
                          WHERE e."source" = 'purchaseReturn' AND e."sourceRef" = x."id" AND l."creditBdt" = x."valueBdt")`,
    },
    {
      rule: 'recovery-discharge-met-criteria',
      why: 'a patient leaves recovery for a ward or home on a latest Modified Aldrete of 9 or more; one who left on less, or unscored, left before they were fit to',
      query: (org) => prisma.$queryRaw`
        SELECT r."id", 'left for ' || r."destination" || ' on ' || COALESCE((SELECT s."total"::text FROM "RecoveryScore" s WHERE s."recoveryId" = r."id" AND s."takenAt" <= r."dischargedAt" ORDER BY s."takenAt" DESC LIMIT 1), 'no score') AS detail
        FROM "RecoveryRecord" r
        WHERE r."dischargedAt" IS NOT NULL AND r."destination" IN ('ward', 'home') AND (${org}::text IS NULL OR r."organizationId" = ${org})
          AND COALESCE((SELECT s."total" FROM "RecoveryScore" s WHERE s."recoveryId" = r."id" AND s."takenAt" <= r."dischargedAt" ORDER BY s."takenAt" DESC LIMIT 1), -1) < 9`,
    },
    {
      rule: 'escalation-matches-its-observation',
      why: "an escalation is raised by one observation set on its own admission in its own clinic; any other pairing alerts a doctor about the wrong patient",
      query: (org) => prisma.$queryRaw`
        SELECT x."id", 'escalation for another admission or clinic than its observation' AS detail
        FROM "EscalationAlert" x JOIN "Observation" o ON o."id" = x."observationId" JOIN "Admission" a ON a."id" = x."admissionId"
        WHERE (o."admissionId" <> x."admissionId" OR a."organizationId" <> x."organizationId" OR o."organizationId" <> x."organizationId")
          AND (${org}::text IS NULL OR x."organizationId" = ${org})`,
    },
    {
      rule: 'order-within-contract',
      why: "no order prices an item above the supplier's contract running when it was raised; one that does paid more than was agreed",
      query: (org) => prisma.$queryRaw`
        SELECT l."id", 'PO ' || o."seq" || ' at ' || l."unitCostBdt" || ' against a contract of ' || c."unitCostBdt" AS detail
        FROM "PurchaseOrderLine" l JOIN "PurchaseOrder" o ON o."id" = l."orderId"
        JOIN "SupplierContract" c ON c."supplierId" = o."supplierId" AND c."itemId" = l."itemId" AND c."organizationId" = o."organizationId"
        WHERE c."active" AND c."createdAt" <= o."createdAt" AND o."createdAt"::date BETWEEN c."validFrom" AND c."validTo"
          AND l."unitCostBdt" > c."unitCostBdt" AND (${org}::text IS NULL OR o."organizationId" = ${org})`,
    },
    {
      rule: 'budget-in-its-clinic',
      why: "a budget line is set on its own clinic's income or expense account and cost centre; another clinic's, or a balance sheet account, is measured against the wrong books",
      query: (org) => prisma.$queryRaw`
        SELECT b."id", 'budget on ' || a."code" || CASE WHEN a."organizationId" <> b."organizationId" THEN ' of another clinic' WHEN a."type" NOT IN ('income', 'expense') THEN ' (a ' || a."type" || ' account)' ELSE ' with another clinic''s cost centre' END AS detail
        FROM "Budget" b JOIN "LedgerAccount" a ON a."id" = b."accountId" LEFT JOIN "CostCentre" c ON c."id" = b."costCentreId"
        WHERE (a."organizationId" <> b."organizationId" OR a."type" NOT IN ('income', 'expense') OR (c."id" IS NOT NULL AND c."organizationId" <> b."organizationId"))
          AND (${org}::text IS NULL OR b."organizationId" = ${org})`,
    },
    {
      rule: 'approved-count-is-in-the-stock-ledger',
      why: 'an approved stock count moved each difference it found through the stock ledger; a difference with no movement behind it changed the books and not the shelf, or the reverse',
      query: (org) => prisma.$queryRaw`
        SELECT l."id", 'count ' || c."seq" || ': variance ' || (l."countedQty" - l."systemQty") || ' vs ledger ' ||
               COALESCE((SELECT SUM(m."delta") FROM "StockMovement" m WHERE m."refType" = 'stockCount' AND m."refId" = c."id" AND m."itemId" = l."itemId"), 0) AS detail
        FROM "StockCountLine" l JOIN "StockCount" c ON c."id" = l."countId"
        WHERE c."status" = 'approved' AND (${org}::text IS NULL OR c."organizationId" = ${org})
          AND (l."countedQty" - l."systemQty") <> COALESCE((SELECT SUM(m."delta") FROM "StockMovement" m WHERE m."refType" = 'stockCount' AND m."refId" = c."id" AND m."itemId" = l."itemId"), 0)`,
    },
    {
      rule: 'invoice-credited-matches-credit-notes',
      why: "creditedBdt is what credit notes took off the bill, and the total is already net of it; a figure that disagrees with the notes changed the bill without one",
      query: (org) => prisma.$queryRaw`
        SELECT i."id", 'creditedBdt ' || i."creditedBdt" || ' vs credit notes ' || COALESCE(SUM(c."amountBdt"), 0) AS detail
        -- Approved notes only: a pending or rejected credit has not touched the bill.
        FROM "Invoice" i LEFT JOIN "CreditNote" c ON c."invoiceId" = i."id" AND c."status" = 'approved'
        WHERE ${org}::text IS NULL OR i."organizationId" = ${org}
        GROUP BY i."id" HAVING i."creditedBdt" <> COALESCE(SUM(c."amountBdt"), 0)`,
    },
    {
      rule: 'credit-refund-is-on-its-invoice',
      why: 'a credit note that returned money names the refund, a negative payment on the same invoice; any other link is money out with no bill behind it',
      query: (org) => prisma.$queryRaw`
        SELECT c."id", c."number" || CASE WHEN p."id" IS NULL THEN ': refund missing' WHEN p."invoiceId" <> c."invoiceId" THEN ': refund on another invoice' ELSE ': refund is not money out' END AS detail
        FROM "CreditNote" c LEFT JOIN "InvoicePayment" p ON p."id" = c."refundPaymentId"
        WHERE c."refundPaymentId" IS NOT NULL AND (${org}::text IS NULL OR c."organizationId" = ${org})
          AND (p."id" IS NULL OR p."invoiceId" <> c."invoiceId" OR p."amountBdt" >= 0)`,
    },
    {
      rule: 'controlled-drug-moves-by-the-rules',
      why: "a controlled drug's count changes only by receipt, dispensing, return or an approved stock count; a one-person adjustment or an expiry sweep after it was marked is a gap in the register",
      query: (org) => prisma.$queryRaw`
        SELECT m."id", i."name" || ': ' || m."reason" || ' of ' || m."delta" || COALESCE(' (' || m."refType" || ')', '') AS detail
        FROM "StockMovement" m JOIN "InventoryItem" i ON i."id" = m."itemId"
        WHERE i."controlled" AND m."createdAt" >= i."controlledSince" AND (${org}::text IS NULL OR m."organizationId" = ${org})
          AND (m."reason" = 'expire' OR (m."reason" = 'adjust' AND COALESCE(m."refType", '') <> 'stockCount'))`,
    },
    {
      rule: 'closed-shift-balances-to-its-payments',
      why: "a closed cashier shift expected its float plus the cash taken in it; a payment attached after the count, or a total that does not add up, hides a short or long drawer",
      query: (org) => prisma.$queryRaw`
        SELECT s."id", s."cashierName" || ': expected ' || s."expectedCashBdt" || ', float + cash ' ||
               (s."openingFloatBdt" + COALESCE((SELECT SUM(p."amountBdt") FROM "InvoicePayment" p WHERE p."shiftId" = s."id" AND p."method" = 'cash'), 0)) AS detail
        FROM "CashierShift" s
        WHERE s."closedAt" IS NOT NULL AND (${org}::text IS NULL OR s."organizationId" = ${org})
          AND s."expectedCashBdt" <> s."openingFloatBdt" + COALESCE((SELECT SUM(p."amountBdt") FROM "InvoicePayment" p WHERE p."shiftId" = s."id" AND p."method" = 'cash'), 0)`,
    },
    {
      rule: 'amended-note-has-its-amendment',
      why: 'a note marked amended is corrected by a signed note on the same patient that names it; one without, or an amendment on another patient, leaves the record saying something nobody signed',
      query: (org) => prisma.$queryRaw`
        SELECT n."id", 'note ' || n."status" || CASE WHEN a."id" IS NULL THEN ' with no amendment' ELSE ' amended on another patient' END AS detail
        FROM "ClinicalNote" n LEFT JOIN "ClinicalNote" a ON a."amendsId" = n."id"
        WHERE (${org}::text IS NULL OR n."organizationId" = ${org})
          AND ((n."status" = 'amended' AND a."id" IS NULL) OR (a."id" IS NOT NULL AND (a."patientId" <> n."patientId" OR n."status" <> 'amended')))`,
    },
    {
      rule: 'amended-prescription-has-its-amendment',
      why: 'a prescription marked amended has left every list of what the patient is taking; it must have a correction, on the same patient, that names it, or the patient is left with no prescription at all',
      query: (org) => prisma.$queryRaw`
        SELECT rx."id", 'prescription ' || rx."status" || CASE WHEN a."id" IS NULL THEN ' with no correction' WHEN a."patientId" <> rx."patientId" THEN ' corrected on another patient' ELSE ' has a correction but is not marked amended' END AS detail
        FROM "Prescription" rx JOIN "Patient" p ON p."id" = rx."patientId" LEFT JOIN "Prescription" a ON a."amendsId" = rx."id"
        WHERE (${org}::text IS NULL OR p."organizationId" = ${org})
          AND ((rx."status" = 'amended' AND a."id" IS NULL) OR (a."id" IS NOT NULL AND (a."patientId" <> rx."patientId" OR rx."status" <> 'amended')))`,
    },
    {
      rule: 'released-report-is-verified',
      why: 'a lab report reaches the patient and the referring doctor only once released, and every result on the version that stands must have been signed; an unsigned result on a released report is one nobody answered for',
      query: (org) => prisma.$queryRaw`
        SELECT o."id", count(*) || ' unsigned result(s) on a released report' AS detail
        FROM "LabOrder" o JOIN "LabResult" r ON r."orderId" = o."id"
        WHERE (${org}::text IS NULL OR o."organizationId" = ${org})
          AND o."deliveredAt" IS NOT NULL AND r."supersededAt" IS NULL AND r."verifiedAt" IS NULL
        GROUP BY o."id"`,
    },
    {
      rule: 'report-version-has-its-amendment',
      why: 'each version of a lab report after the first exists because someone corrected it and said why; the results that stand are those of the latest version and no other',
      query: (org) => prisma.$queryRaw`
        SELECT o."id",
               CASE WHEN o."reportVersion" <> 1 + (SELECT count(*) FROM "LabReportAmendment" a WHERE a."orderId" = o."id")
                    THEN 'version ' || o."reportVersion" || ' with ' || (SELECT count(*) FROM "LabReportAmendment" a WHERE a."orderId" = o."id") || ' amendment(s)'
                    ELSE 'results standing that are not of version ' || o."reportVersion" END AS detail
        FROM "LabOrder" o
        WHERE (${org}::text IS NULL OR o."organizationId" = ${org})
          AND (o."reportVersion" <> 1 + (SELECT count(*) FROM "LabReportAmendment" a WHERE a."orderId" = o."id")
               OR EXISTS (SELECT 1 FROM "LabResult" r WHERE r."orderId" = o."id" AND ((r."supersededAt" IS NULL) <> (r."version" = o."reportVersion"))))`,
    },
    {
      rule: 'dispense-returns-add-up',
      why: 'what a patient brought back is counted on the dispense line it was handed over on, and went back onto the shelf once; a line that says more returned than its returns record put stock back that no return accounts for',
      query: (org) => prisma.$queryRaw`
        SELECT d."id", 'dispense line says ' || d."returnedQty" || ' returned, its returns add up to ' || COALESCE((SELECT SUM(r."quantity") FROM "PharmacyReturnLine" r WHERE r."dispenseLineId" = d."id"), 0) AS detail
        FROM "PharmacyDispenseLine" d
        WHERE (${org}::text IS NULL OR d."organizationId" = ${org})
          AND d."returnedQty" <> COALESCE((SELECT SUM(r."quantity") FROM "PharmacyReturnLine" r WHERE r."dispenseLineId" = d."id"), 0)`,
    },
    {
      rule: 'transfer-in-equals-out',
      why: 'a transfer takes its quantity from one item and gives the same to the other; a ledger that shows less out than in, or the reverse, has made or lost stock in the move',
      query: (org) => prisma.$queryRaw`
        SELECT t."id", 'transfer of ' || t."quantity" || ': ' || x."out" || ' left, ' || x."in" || ' arrived' AS detail
        FROM "StockTransfer" t
        CROSS JOIN LATERAL (
          SELECT COALESCE(-SUM(m."delta") FILTER (WHERE m."itemId" = t."fromItemId"), 0) AS "out",
                 COALESCE(SUM(m."delta") FILTER (WHERE m."itemId" = t."toItemId"), 0) AS "in"
          FROM "StockMovement" m WHERE m."refType" = 'stockTransfer' AND m."refId" = t."id"
        ) x
        WHERE (${org}::text IS NULL OR t."organizationId" = ${org}) AND (x."out" <> t."quantity" OR x."in" <> t."quantity")`,
    },
    {
      rule: 'order-line-rejections-add-up',
      why: "the units refused at the door on an order line are the supplier's record; they must be the sum of what its receipts say was rejected",
      query: (org) => prisma.$queryRaw`
        SELECT l."id", 'order line says ' || l."rejectedQty" || ' rejected, its receipts add up to ' || COALESCE((SELECT SUM(g."rejectedQty") FROM "GoodsReceiptLine" g WHERE g."orderLineId" = l."id"), 0) AS detail
        FROM "PurchaseOrderLine" l JOIN "PurchaseOrder" o ON o."id" = l."orderId"
        WHERE (${org}::text IS NULL OR o."organizationId" = ${org})
          AND l."rejectedQty" <> COALESCE((SELECT SUM(g."rejectedQty") FROM "GoodsReceiptLine" g WHERE g."orderLineId" = l."id"), 0)`,
    },
    {
      rule: 'loan-repaid-within-principal',
      why: 'approved payroll takes a loan back no further than its principal, and a loan is marked repaid exactly when it has all come back; anything else is pay taken for nothing, or a debt forgotten',
      query: (org) => prisma.$queryRaw`
        SELECT l."id", l."kind" || ' of ' || l."principalBdt" || ' is ' || l."status" || ' with ' || x."repaid" || ' repaid' AS detail
        FROM "EmployeeLoan" l
        CROSS JOIN LATERAL (
          SELECT COALESCE(SUM(r."amountBdt"), 0) AS "repaid"
          FROM "LoanRepayment" r JOIN "Payslip" s ON s."id" = r."payslipId" JOIN "PayrollRun" pr ON pr."id" = s."runId"
          WHERE r."loanId" = l."id" AND pr."status" = 'approved'
        ) x
        WHERE (${org}::text IS NULL OR l."organizationId" = ${org})
          AND (x."repaid" > l."principalBdt" OR ((l."status" = 'repaid') <> (x."repaid" = l."principalBdt")) OR (l."status" IN ('requested', 'rejected') AND x."repaid" > 0))`,
    },
    {
      rule: 'loan-paid-out-on-the-ledger',
      why: 'a loan paid out is money that left the clinic; an active or repaid loan with no staff-loan entry for its principal is money out the books never saw',
      query: (org) => prisma.$queryRaw`
        SELECT l."id", l."status" || ' loan of ' || l."principalBdt" || ' with ' || COALESCE(x."debited", 0) || ' on the loan account' AS detail
        FROM "EmployeeLoan" l
        LEFT JOIN LATERAL (
          SELECT SUM(jl."debitBdt" - jl."creditBdt") AS "debited"
          FROM "JournalEntry" e JOIN "JournalLine" jl ON jl."entryId" = e."id" JOIN "LedgerAccount" a ON a."id" = jl."accountId"
          WHERE e."organizationId" = l."organizationId" AND e."source" = 'staffLoan' AND e."sourceRef" = l."id" AND a."code" = '1300'
        ) x ON true
        WHERE (${org}::text IS NULL OR l."organizationId" = ${org}) AND l."status" IN ('active', 'repaid')
          AND COALESCE(x."debited", 0) <> l."principalBdt"`,
    },
    {
      rule: 'gratuity-provision-in-the-ledger',
      why: "each payroll's gratuity accruals are posted as one entry to Gratuity payable; accruals that disagree with it leave the provision the books show different from what the clinic owes",
      query: (org) => prisma.$queryRaw`
        SELECT r."id", 'accruals ' || x."accrued" || ' vs ledger ' || COALESCE(y."posted", 0) AS detail
        FROM "PayrollRun" r
        CROSS JOIN LATERAL (SELECT COALESCE(SUM(g."amountBdt"), 0) AS "accrued" FROM "GratuityAccrual" g WHERE g."runId" = r."id") x
        LEFT JOIN LATERAL (
          SELECT SUM(jl."creditBdt" - jl."debitBdt") AS "posted"
          FROM "JournalEntry" e JOIN "JournalLine" jl ON jl."entryId" = e."id" JOIN "LedgerAccount" a ON a."id" = jl."accountId"
          WHERE e."organizationId" = r."organizationId" AND e."source" = 'gratuity' AND e."sourceRef" = r."id" AND a."code" = '2400'
        ) y ON true
        WHERE (${org}::text IS NULL OR r."organizationId" = ${org}) AND x."accrued" <> COALESCE(y."posted", 0)`,
    },
    {
      rule: 'bank-match-agrees',
      why: 'a statement line is matched to a book line on the same account, of the same clinic, for the same amount; any other match reconciles what does not agree',
      query: (org) => prisma.$queryRaw`
        SELECT s."id", 'statement ' || s."amountBdt" || ' matched to a book line of ' || (l."debitBdt" - l."creditBdt") ||
               CASE WHEN l."accountId" <> s."accountId" THEN ' on another account' ELSE '' END ||
               CASE WHEN e."organizationId" <> s."organizationId" THEN ' in another clinic' ELSE '' END AS detail
        FROM "BankStatementLine" s JOIN "JournalLine" l ON l."id" = s."matchedLineId" JOIN "JournalEntry" e ON e."id" = l."entryId"
        WHERE (${org}::text IS NULL OR s."organizationId" = ${org})
          AND (l."accountId" <> s."accountId" OR l."debitBdt" - l."creditBdt" <> s."amountBdt" OR e."organizationId" <> s."organizationId")`,
    },
    {
      rule: 'cost-centre-in-the-clinic',
      why: "a journal line's cost centre is one of its own clinic's, on an income or expense account; another clinic's puts this clinic's money in their report",
      query: (org) => prisma.$queryRaw`
        SELECT l."id", 'cost centre ' || c."code" || CASE WHEN c."organizationId" <> e."organizationId" THEN ' of another clinic' ELSE ' on a ' || a."type" || ' account' END AS detail
        FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId" JOIN "CostCentre" c ON c."id" = l."costCentreId" JOIN "LedgerAccount" a ON a."id" = l."accountId"
        WHERE (${org}::text IS NULL OR e."organizationId" = ${org})
          AND (c."organizationId" <> e."organizationId" OR a."type" NOT IN ('income', 'expense'))`,
    },
    {
      rule: 'accepted-quotation-is-its-order',
      why: "an accepted quote became one order, from that supplier, for that requisition and at the quoted total; any other order was not the price chosen",
      query: (org) => prisma.$queryRaw`
        SELECT q."id", CASE WHEN o."id" IS NULL THEN 'accepted without an order'
                            ELSE 'order ' || o."seq" || ' differs from the quote (supplier, requisition or total)' END AS detail
        FROM "SupplierQuotation" q LEFT JOIN "PurchaseOrder" o ON o."id" = q."orderId"
        WHERE q."status" = 'accepted' AND (${org}::text IS NULL OR q."organizationId" = ${org})
          AND (o."id" IS NULL OR o."supplierId" <> q."supplierId" OR o."requisitionId" IS DISTINCT FROM q."requisitionId" OR o."totalBdt" <> q."totalBdt"
               OR o."organizationId" <> q."organizationId")`,
    },
    {
      rule: 'part-use-in-the-stock-ledger',
      why: "a spare part fitted in a repair is drawn from stock with the service record; a part with no matching draw is stock the count still shows, or a draw nobody can explain",
      query: (org) => prisma.$queryRaw`
        SELECT p."id", 'part of ' || p."quantity" || ', ' || COALESCE(-SUM(m."delta"), 0) || ' drawn for its service record' AS detail
        FROM "EquipmentPartUse" p
        LEFT JOIN "StockMovement" m ON m."refType" = 'equipmentService' AND m."refId" = p."serviceRecordId" AND m."itemId" = p."itemId"
        WHERE (${org}::text IS NULL OR p."organizationId" = ${org})
        GROUP BY p."id" HAVING COALESCE(-SUM(m."delta"), 0) <> p."quantity"`,
    },
    {
      rule: 'transfusion-reaction-has-an-incident',
      why: 'every transfusion reaction raises an incident in the same transaction; a reaction without one is missing from the haemovigilance record and nobody reviews it',
      query: (org) => prisma.$queryRaw`
        SELECT t."id", t."reaction" || ' reaction with no incident' AS detail
        FROM "BloodTransfusion" t LEFT JOIN "Incident" i ON i."transfusionId" = t."id" AND i."organizationId" = t."organizationId"
        WHERE (${org}::text IS NULL OR t."organizationId" = ${org}) AND t."reaction" <> 'none' AND i."id" IS NULL`,
    },
    {
      rule: 'contracts-do-not-overlap',
      why: 'one item has one maintenance contract at a time (checked under its row lock); two covering the same day leave nobody sure which vendor to call or which to pay',
      query: (org) => prisma.$queryRaw`
        SELECT a."id", 'overlaps contract ' || b."id" || ' with ' || b."vendor" AS detail
        FROM "EquipmentContract" a JOIN "EquipmentContract" b ON b."equipmentId" = a."equipmentId" AND b."id" > a."id"
        WHERE (${org}::text IS NULL OR a."organizationId" = ${org})
          AND a."startsOn" <= COALESCE(b."endedOn", b."endsOn") AND b."startsOn" <= COALESCE(a."endedOn", a."endsOn")`,
    },
    {
      rule: 'component-matches-its-parent',
      why: 'a component is prepared from one whole-blood unit, which is closed as processed; a component of another group, donor or collection, or more volume than the whole, breaks the traceability from donor to patient',
      query: (org) => prisma.$queryRaw`
        SELECT c."id", 'component ' || c."unitNo" || ' of ' || p."unitNo" || ': ' ||
               CASE WHEN p."component" <> 'whole_blood' THEN 'parent is ' || p."component"
                    WHEN p."status" <> 'processed' THEN 'parent is ' || p."status"
                    WHEN p."organizationId" <> c."organizationId" THEN 'parent in another clinic'
                    ELSE 'group, donor or collection differs' END AS detail
        FROM "BloodUnit" c JOIN "BloodUnit" p ON p."id" = c."parentUnitId"
        WHERE (${org}::text IS NULL OR c."organizationId" = ${org})
          AND (p."component" <> 'whole_blood' OR p."status" <> 'processed' OR p."organizationId" <> c."organizationId"
               OR p."bloodGroup" <> c."bloodGroup" OR p."donorId" IS DISTINCT FROM c."donorId" OR p."collectedAt" <> c."collectedAt")
        UNION ALL
        SELECT p."id", 'processed ' || p."unitNo" || ' with ' || COALESCE(SUM(c."volumeMl"), 0) || ' ml of components from ' || p."volumeMl" || ' ml' AS detail
        FROM "BloodUnit" p LEFT JOIN "BloodUnit" c ON c."parentUnitId" = p."id"
        WHERE (${org}::text IS NULL OR p."organizationId" = ${org}) AND p."status" = 'processed'
        GROUP BY p."id" HAVING COUNT(c."id") = 0 OR SUM(c."volumeMl") > p."volumeMl"`,
    },
    {
      rule: 'held-unit-not-issued',
      why: 'an out-of-range fridge reading holds the units inside until the officer decides; a held unit issued, or one the officer chose to discard still in stock, went to a patient or stayed on the shelf after the cold chain failed',
      query: (org) => prisma.$queryRaw`
        SELECT h."id", 'unit ' || u."unitNo" || ' is ' || u."status" ||
               CASE WHEN h."decidedAt" IS NULL THEN ' while held' ELSE ' after the officer chose discard' END AS detail
        FROM "BloodColdChainHold" h JOIN "BloodUnit" u ON u."id" = h."unitId"
        WHERE (${org}::text IS NULL OR h."organizationId" = ${org})
          AND ((h."decidedAt" IS NULL AND u."status" = 'issued') OR (h."decision" = 'discard' AND u."status" <> 'discarded'))`,
    },
    {
      rule: 'unit-stored-in-a-fridge-of-its-kind',
      why: 'each fridge keeps one kind of component at its temperature; platelets in a red-cell fridge, or a unit in another clinic’s fridge, is stored out of range by construction and escapes its fridge’s alerts',
      query: (org) => prisma.$queryRaw`
        SELECT u."id", u."component" || ' ' || u."unitNo" || ' in ' || f."kind" || ' fridge ' || f."name" ||
               CASE WHEN f."organizationId" <> u."organizationId" THEN ' of another clinic' ELSE '' END AS detail
        FROM "BloodUnit" u JOIN "BloodFridge" f ON f."id" = u."fridgeId"
        WHERE (${org}::text IS NULL OR u."organizationId" = ${org})
          AND (f."organizationId" <> u."organizationId" OR f."kind" <> CASE u."component" WHEN 'platelets' THEN 'platelets' WHEN 'plasma' THEN 'plasma' WHEN 'cryoprecipitate' THEN 'plasma' ELSE 'red_cells' END)`,
    },
    {
      rule: 'fridge-reading-flag-matches-its-range',
      why: 'a reading’s in-range flag is what decided whether units were held; one that disagrees with its temperature hid a breach, or held stock for nothing',
      query: (org) => prisma.$queryRaw`
        SELECT r."id", f."kind" || ' fridge ' || f."name" || ' read ' || r."celsius" || ' flagged ' || CASE WHEN r."inRange" THEN 'in range' ELSE 'out of range' END AS detail
        FROM "BloodFridgeReading" r JOIN "BloodFridge" f ON f."id" = r."fridgeId"
        WHERE (${org}::text IS NULL OR r."organizationId" = ${org})
          AND r."inRange" <> CASE f."kind" WHEN 'red_cells' THEN r."celsius" BETWEEN 2 AND 6 WHEN 'platelets' THEN r."celsius" BETWEEN 20 AND 24 ELSE r."celsius" <= -25 END`,
    },
    {
      rule: 'outbox-recipient-in-its-clinic',
      why: "a clinic's push goes to its own staff and patients; one queued under a clinic for another clinic's user puts this clinic's message on someone else's phone, and its delivery log in the wrong clinic",
      query: (org) => prisma.$queryRaw`
        SELECT o."id", o."eventKey" || ' queued for a user ' || CASE WHEN u."id" IS NULL THEN 'who does not exist' ELSE 'of another clinic' END AS detail
        FROM "NotificationOutbox" o LEFT JOIN "User" u ON u."id" = o."recipient"
        WHERE o."channel" = 'push' AND o."organizationId" IS NOT NULL AND (${org}::text IS NULL OR o."organizationId" = ${org})
          AND (u."id" IS NULL OR u."organizationId" <> o."organizationId")`,
    },
    {
      rule: 'outbox-not-stalled',
      why: 'a message still waiting a day after it was due means nothing is draining the outbox (the scheduled job is not being called) and a failed reminder or call-out was never retried',
      query: (org) => prisma.$queryRaw`
        SELECT "id", "channel" || ' ' || split_part("eventKey", ':', 1) || ' due since ' || to_char("nextAttemptAt", 'YYYY-MM-DD HH24:MI') || ', ' || "attempts" || ' attempt(s)' AS detail
        FROM "NotificationOutbox"
        WHERE "status" = 'pending' AND "nextAttemptAt" < now() - interval '1 day' AND (${org}::text IS NULL OR "organizationId" = ${org})`,
    },
    {
      rule: 'patient-name-key-current',
      why: "a patient's phonetic key is stored beside the name it was computed from; a key for another name means a writer changed the name without it, and until the key is refreshed that patient is missing from the duplicate proposals",
      query: (org) => prisma.$queryRaw`
        SELECT "id", 'key computed from an earlier name' AS detail FROM "Patient"
        WHERE "nameKey" IS NOT NULL AND "nameKeyFor" IS DISTINCT FROM "name" AND (${org}::text IS NULL OR "organizationId" = ${org})`,
    },
    {
      rule: 'branch-assigned',
      why: "every chamber, ward, theatre, stock item, cashier shift, piece of equipment and employee belongs to a branch; one without is in no branch's lists and every restricted member of staff loses sight of it",
      query: (org) => prisma.$queryRaw`
        SELECT "id", detail FROM (
        SELECT "id", 'no branch (Chamber)' AS detail, "organizationId" FROM "Chamber" WHERE "branchId" IS NULL
        UNION ALL SELECT "id", 'no branch (Ward)' AS detail, "organizationId" FROM "Ward" WHERE "branchId" IS NULL
        UNION ALL SELECT "id", 'no branch (Theatre)' AS detail, "organizationId" FROM "Theatre" WHERE "branchId" IS NULL
        UNION ALL SELECT "id", 'no branch (InventoryItem)' AS detail, "organizationId" FROM "InventoryItem" WHERE "branchId" IS NULL
        UNION ALL SELECT "id", 'no branch (CashierShift)' AS detail, "organizationId" FROM "CashierShift" WHERE "branchId" IS NULL
        UNION ALL SELECT "id", 'no branch (Equipment)' AS detail, "organizationId" FROM "Equipment" WHERE "branchId" IS NULL
        UNION ALL SELECT "id", 'no branch (Employee)' AS detail, "organizationId" FROM "Employee" WHERE "branchId" IS NULL
        ) x WHERE (${org}::text IS NULL OR "organizationId" = ${org})`,
    },
    {
      rule: 'branch-same-clinic',
      why: "a row in another clinic's branch is listed to that clinic's staff and hidden from its own",
      query: (org) => prisma.$queryRaw`
        SELECT "id", detail FROM (
        SELECT t."id", 'branch of another clinic (Chamber)' AS detail, t."organizationId" FROM "Chamber" t JOIN "Branch" b ON b."id" = t."branchId" WHERE b."organizationId" <> t."organizationId"
        UNION ALL SELECT t."id", 'branch of another clinic (Ward)' AS detail, t."organizationId" FROM "Ward" t JOIN "Branch" b ON b."id" = t."branchId" WHERE b."organizationId" <> t."organizationId"
        UNION ALL SELECT t."id", 'branch of another clinic (Theatre)' AS detail, t."organizationId" FROM "Theatre" t JOIN "Branch" b ON b."id" = t."branchId" WHERE b."organizationId" <> t."organizationId"
        UNION ALL SELECT t."id", 'branch of another clinic (InventoryItem)' AS detail, t."organizationId" FROM "InventoryItem" t JOIN "Branch" b ON b."id" = t."branchId" WHERE b."organizationId" <> t."organizationId"
        UNION ALL SELECT t."id", 'branch of another clinic (CashierShift)' AS detail, t."organizationId" FROM "CashierShift" t JOIN "Branch" b ON b."id" = t."branchId" WHERE b."organizationId" <> t."organizationId"
        UNION ALL SELECT t."id", 'branch of another clinic (Equipment)' AS detail, t."organizationId" FROM "Equipment" t JOIN "Branch" b ON b."id" = t."branchId" WHERE b."organizationId" <> t."organizationId"
        UNION ALL SELECT t."id", 'branch of another clinic (Employee)' AS detail, t."organizationId" FROM "Employee" t JOIN "Branch" b ON b."id" = t."branchId" WHERE b."organizationId" <> t."organizationId"
        ) x WHERE (${org}::text IS NULL OR "organizationId" = ${org})`,
    },
    {
      rule: 'user-branch-same-clinic',
      why: "a member of staff assigned to another clinic's branch is confined to rows their own clinic does not have",
      query: (org) => prisma.$queryRaw`
        SELECT ub."id", 'user and branch in different clinics' AS detail FROM "UserBranch" ub
        JOIN "User" u ON u."id" = ub."userId" JOIN "Branch" b ON b."id" = ub."branchId"
        WHERE u."organizationId" IS DISTINCT FROM b."organizationId" AND (${org}::text IS NULL OR u."organizationId" = ${org})`,
    },
    {
      rule: 'one-default-branch',
      why: 'rows written without a branch go to the clinic default; a clinic with branches and no default branch refuses them',
      query: (org) => prisma.$queryRaw`
        SELECT o."id", 'branches but no default' AS detail FROM "Organization" o
        WHERE EXISTS (SELECT 1 FROM "Branch" b WHERE b."organizationId" = o."id")
          AND NOT EXISTS (SELECT 1 FROM "Branch" b WHERE b."organizationId" = o."id" AND b."isDefault")
          AND (${org}::text IS NULL OR o."id" = ${org})`,
    },
    {
      rule: 'device-result-same-clinic',
      why: "a result an analyser posted belongs to an order of the analyser's own clinic; one on another clinic's order means a device key reached across clinics",
      query: (org) => prisma.$queryRaw`
        SELECT r."id", 'result from another clinic''s analyser' AS detail FROM "LabResult" r
        JOIN "LabOrder" o ON o."id" = r."orderId"
        JOIN "AnalyserDevice" d ON 'device:' || d."id" = r."enteredById"
        WHERE d."organizationId" <> o."organizationId" AND (${org}::text IS NULL OR o."organizationId" = ${org})`,
    },
    {
      rule: 'successful-payment-is-dated',
      why: 'a subscription payment marked successful without paidAt has no date to renew from',
      query: (org) => prisma.$queryRaw`
        SELECT "id", 'success without paidAt' AS detail FROM "Payment"
        WHERE "status" = 'success' AND "paidAt" IS NULL AND (${org}::text IS NULL OR "organizationId" = ${org})`,
    },
  ];
}

export async function findViolations(prisma: PrismaClient, organizationId: string | null = null): Promise<Violation[]> {
  const found: Violation[] = [];
  for (const r of rules(prisma)) {
    for (const row of await r.query(organizationId)) found.push({ rule: r.rule, id: row.id, detail: row.detail });
  }
  return found;
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const prisma = new PrismaClient();
  const org = process.argv[2] ?? null;
  const violations = await findViolations(prisma, org);
  await prisma.$disconnect();
  const byRule = new Map<string, Violation[]>();
  for (const v of violations) byRule.set(v.rule, [...(byRule.get(v.rule) ?? []), v]);
  for (const r of rules(prisma)) {
    const hits = byRule.get(r.rule) ?? [];
    console.log(`  ${hits.length ? 'FAIL' : 'ok  '}  ${r.rule}${hits.length ? ` — ${hits.length}` : ''}`);
    for (const v of hits.slice(0, 20)) console.log(`          ${v.id}  ${v.detail}`);
    if (hits.length > 20) console.log(`          … ${hits.length - 20} more`);
  }
  console.log(violations.length ? `\n${violations.length} violation(s)` : '\nno violations');
  process.exit(violations.length ? 1 : 0);
}
