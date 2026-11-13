# Phase 4 — Billing: standalone refunds, approval for large credits and discounts

> Step plan for Phase 4 of `2026-11-12-complete-what-is-left.md`. **Not started in code.** Written after reading `routes/billing.ts`, `lib/invoice-math.ts`, `lib/org-settings.ts`, the payment import in `routes/ledger.ts`, the billing presets in `rbac/roles.ts`, `components/InvoicesCard.tsx` and `tests/db/credit-controlled-reports.test.ts`, at `72b50d5`.

## What reading the code settled

- **"Voiding an invoice after its payment was imported needs a manual reversal" (feature-status row 12) is stale.** `POST /invoices/:id/void` has refused an invoice holding any payment since the first billing commit (`4ccc090`), the integrity rule `void-invoice-holds-no-money` checks it, and the import skips void invoices. Money comes back only through a credit note, whose negative payment the import already posts as money out. **No code needed; correct the document.**
- **Who holds what** (presets): `payment:refund` — system_owner, cfo, refund_approver. `discount:approve` — system_owner, cfo (no route uses it yet). `invoice:void` — system_owner, billing_officer, and the `admin` and `org_owner` identities. The `admin` identity does **not** hold `payment:refund`, so a clinic administrator cannot today issue a credit that returns money.
- **Discounts** are accepted from any `invoice:create` holder on `POST /invoices` (`discountBdt`, clamped to the subtotal) with no limit. No web page sends a discount today (`InvoicesCard` has none).
- Overpayment is refused (`acceptablePayment`), so money on an invoice beyond its total arises only from a credit note, which refunds in the same step. A standalone refund therefore has one real use: **returning money on an invoice that is not overpaid** — e.g. a patient paid ৳500 of a ৳1,000 bill and the clinic gives it back while the bill stands. That is a credit note in effect; decide whether to build it at all (see Q1).

## Decisions to confirm with the owner

| | question | proposed default |
|---|---|---|
| Q1 | Standalone refund without a credit note? Every refund today lowers the bill by the same amount, which keeps the books honest. A refund that leaves the bill standing makes the patient owe it again. | **Do not build.** Record the reasoning in `feature-status.md` instead. |
| Q2 | Approval threshold for credit notes | Clinic setting `billing.creditApprovalAboveBdt` (new editable settings key `billing`, written by `changeOrgSettings`). Off when unset. Above it a credit note is `pending` and changes nothing until someone other than the requester, holding `invoice:void` and (when it refunds) `payment:refund`, approves it under the invoice lock. |
| Q3 | Discount limit | Clinic setting `billing.discountLimitPercent`. Off when unset. A discount above it needs `discount:approve` on the request itself (no pending invoices: the desk asks someone who holds it). |

## Schema (if Q2 is built)

`CreditNote.status` (`approved | pending | rejected`, default `approved` so every existing note stays as it is), `requestedById`, `approvedById`, `approvedByName`, `decidedAt`, `decisionNote`, `refundMethod`; CHECK that only an approved note has a refund payment. `Invoice.totalBdt` and `creditedBdt` move only on approval.

## Tasks

1. Settings key `billing` in `EDITABLE_SETTINGS`, validated (non-negative integers), on the admin settings page.
2. Discount limit in `POST /invoices` (tests: under, at and over the limit; with and without `discount:approve`; no limit when unset).
3. Pending credit notes: create, `POST /invoices/:id/credit-notes/:noteId/approve` and `/reject`, separation of duties, held-lock test for two approvals, integrity rule `credit-note-moved-the-bill-once`.
4. `InvoicesCard`: discount field, pending credits with approve and reject.
5. `feature-status.md` row 11 and 12 corrections (Q1 reasoning; the stale void note).
6. Isolation cases for the new ids, mutation pass, full verification, `CHANGE_HISTORY.md`, commit.
