-- AlterTable
ALTER TABLE "CreditNote" ADD COLUMN     "decidedAt" TIMESTAMP(3),
ADD COLUMN     "decidedById" TEXT,
ADD COLUMN     "decidedByName" TEXT,
ADD COLUMN     "decisionNote" TEXT,
ADD COLUMN     "refundMethod" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'approved';


-- Hand-written: schema.prisma cannot express these.
-- First: every existing note was issued straight onto the bill, so its own
-- issuer decided it. This must run before the CHECK below, which a note with
-- no decision would fail.
UPDATE "CreditNote" SET "decidedById" = "issuedById", "decidedByName" = "issuedByName", "decidedAt" = "createdAt" WHERE "decidedAt" IS NULL;
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_status_check" CHECK ("status" IN ('approved', 'pending', 'rejected'));
-- Money goes back only on a credit that was approved.
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_refund_only_when_approved" CHECK ("refundPaymentId" IS NULL OR "status" = 'approved');
-- A decision says who made it and when; a pending note has neither.
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_decision_recorded" CHECK (("status" = 'pending') = ("decidedAt" IS NULL));
