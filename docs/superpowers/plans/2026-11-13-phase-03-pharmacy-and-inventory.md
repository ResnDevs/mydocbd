# Phase 3 — Dispensing by quantity, patient returns, stock transfers, goods-in inspection

> Step plan for Phase 3 of `2026-11-12-complete-what-is-left.md`. Written after reading `lib/stock.ts`, `routes/inventory.ts`, `routes/pharmacy.ts`, the receipt, return and supplier-performance handlers in `routes/procurement.ts`, the stock models, the stock integrity rules, `rbac/roles.ts`, and every client call to `/inventory` and `/pharmacy`.

**Goal:** What leaves the pharmacy is recorded as what was actually handed over, so it can come back; stock moves between a clinic's own locations without leaving the ledger; and goods refused at the door are recorded against the supplier instead of vanishing.

## What reading the code settled

- **A dispense deducts one unit per prescription line**, whatever was handed over, matched to stock by medicine name, in a loop of separate transactions after the order is already marked dispensed. A shortfall is silent: the order is dispensed and the shelf is short by less than was given. Nothing records which item or batch a patient received, so a return has nothing to return against.
- **`take()` knows which batches it drew from and returns only totals.** Returns and transfers both need the parts.
- **Every preset that holds `inventory:adjust` also holds `inventory:administer`** (system owner, chief pharmacist, inventory manager, and the admin, doctor, assistant and owner identities). Asking for `inventory:administer` on the catalogue fields of `PATCH /inventory/:id` therefore narrows nobody.
- **`pharmacy:dispense` without `inventory:adjust`** (the Pharmacist and Dispenser presets) hands medicine over without moving stock. That was decided on 2026-10-27 — dispensing and writing stock are two authorities — and is kept: the new dispense takes stock only from someone who holds both.
- `GoodsReceiptLine` has a CHECK `quantity > 0`, so a line refused whole cannot be recorded today.
- A clinic's stock at two locations is two `InventoryItem` rows (`chamberId`); a transfer is between two items of one clinic.

## Decisions

| | decision |
|---|---|
| Dispense | `POST /pharmacy/orders/:id/dispense` with the items and quantities handed over, in **one transaction**: the order is claimed, each quantity drawn first-expiry-first-out, and a short shelf **refuses the whole dispense**. One `PharmacyDispenseLine` per item and batch drawn. The old `PATCH … { status: 'dispensed', deductInventory: true }` keeps working for clients not yet updated — one unit per line, by name — and now records dispense lines too. |
| Patient return | `POST /pharmacy/orders/:id/returns`, against dispense lines, never more than was handed over less what already came back; into the batch it left from, **never an expired batch** (that is waste, written off, not stock); a reason required. Needs `pharmacy:dispense` and `inventory:adjust`. **A controlled drug is not returned to stock here**: it is destroyed or re-entered through a stock count someone else approves, as every other one-person change to its count already is. |
| Transfer | `POST /inventory/transfers` (`inventory:transfer`, unused until now): out of one item and into another of the same clinic in one transaction, batches keeping their number and expiry, refused whole if the source is short. Both items locked in id order. A controlled item transfers only to a controlled item. |
| Inspection | A receipt line carries `rejectedQty` and a reason beside the quantity accepted. Only accepted stock reaches the shelf, the payables and the order's received count; a rejection is recorded on the order line and shows in supplier performance as a rejection rate. A line may be refused whole. No separate inspector role: whoever may receive goods says what they refused. |
| Catalogue vs movement | `POST /inventory/:id/movements` (`inventory:adjust`) for a count or an adjustment, with a reason. `PATCH /inventory/:id` keeps accepting `quantity`/`delta` for old clients and now asks for `inventory:administer` when the body changes name, unit, SKU or reorder level. |

## Schema — migration `20261115000000_dispense_lines_returns_transfers_inspection`

- `PharmacyDispenseLine` (clinic, order, item, batch?, quantity, returnedQty); CHECK `quantity > 0`, `0 <= returnedQty <= quantity`.
- `PharmacyReturn` (clinic, order, reason, who), `PharmacyReturnLine` (return, dispense line, quantity > 0).
- `StockTransfer` (clinic, seq, from item, to item, quantity > 0, note, who); CHECK from ≠ to.
- `GoodsReceiptLine.rejectedQty`, `rejectReason`; the `quantity > 0` CHECK replaced by `quantity >= 0 AND rejectedQty >= 0 AND quantity + rejectedQty > 0`, and a rejection has a reason.
- `PurchaseOrderLine.rejectedQty` (≥ 0).

## Tasks

1. Migration and schema.
2. `lib/stock.ts`: `take()` returns its parts; `returnFromPatientIn`; `transferStockIn`. Tests first in `stock.test.ts`.
3. Dispense and returns in `routes/pharmacy.ts`; tests in a new `tests/db/pharmacy.test.ts` (shortfall refuses whole and leaves the order open; two dispenses at once; return bounds; expired batch; controlled drug; held-row).
4. Transfers in `routes/inventory.ts`; movements endpoint; catalogue gating.
5. Inspection in `routes/procurement.ts`; supplier performance rejection rate.
6. Integrity rules: `dispense-returns-add-up`, `transfer-in-equals-out`, `order-line-rejections-add-up`.
7. Web: pharmacy orders (dispense with quantities, return), inventory (movement, transfer), procurement (rejected quantity and reason on receipt; rejection rate).
8. Isolation cases, mutation pass, verification, documents, commit.

## Not in this phase

Crediting a patient's invoice for returned medicine (there is no link between a pharmacy order and an invoice yet — Phase 4 touches billing). A second inspector for goods-in. Android screens (Phase 12).
