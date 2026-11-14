# Phase 6 — Spare parts, maintenance contracts, facility work orders, incidents

> Step plan for Phase 6 of `2026-11-12-complete-what-is-left.md`. Written after reading `routes/equipment.ts`, the transfusion routes in `routes/blood-bank.ts`, how theatre draws stock (`routes/theatre.ts`), `lib/stock.ts`, and which presets hold the equipment and incident permissions.

## What reading the code settled

- **Theatre already draws stock under its own permission** (`/theatre/cases/:id/consumables`: the checklist permission, `takeStockIn(..., 'dispense')`, refused whole when short). Spare parts follow that: an engineer recording a repair takes the parts used under `equipment:administer`, through the stock ledger, against the service record.
- `incident:create` and `incident:review` exist and no route uses them. **Neither is held by the `admin` identity**; they sit in Patient Relations, Maintenance, Infection Control (create) and Medical Director, Quality Manager, Infection Control (review). Kept as the catalogue has it.
- A transfusion reaction is recorded on `BloodTransfusion` and nothing else sees it. Every reaction becomes an incident, which is the haemovigilance record Phase 7's report reads.
- `equipment:read` is held widely (the `admin` identity, theatre, stores, engineers); anyone who can see equipment can already report a fault. Facility work orders are reported the same way.

## Decisions

| | decision |
|---|---|
| Spare parts | `POST /equipment/:id/service` takes `parts: [{ itemId, quantity }]`, drawn first-expiry-first in the transaction that records the service, refused whole if any is short; a controlled drug is never a part. Each part is kept with its cost (the batch cost drawn) against the service record, and the record's cost includes them. |
| Contracts | Maintenance contracts per item (AMC, CMC, extended warranty, calibration): vendor, dates, cost, reference, whether parts are covered. Never two overlapping for one item (under the item's row lock). Shown as running, expiring within 30 days, or ended; endable early with a reason. `equipment:administer` writes, `equipment:read` reads. |
| Work orders | Facility faults that are not a registered item (a leaking tap, a broken door) or that are: reported by anyone with `equipment:read`; assigned, started and marked done by `equipment:administer`; closed by someone other than whoever marked it done, or reopened. Cancelled only before work starts. Priority low, normal, urgent. |
| Incidents | Reported with `incident:create`: kind, when, where, what happened, optionally the patient (this clinic's) and the equipment. Reviewed once with `incident:review`, never by the reporter: the harm found (none, minor, moderate, severe, death), findings and actions. Reporters see their own; reviewers see all. A transfusion reaction (recorded or added later) raises one automatically, once per transfusion. |

## Schema — migration `20261118000000_parts_contracts_work_orders_incidents`

`EquipmentPartUse`, `EquipmentContract`, `WorkOrder`, `Incident` (unique source per transfusion); CHECKs on statuses, kinds, dates, quantities.

## Tasks

1. Migration.
2. Parts on service; contracts.
3. Work orders.
4. Incidents; the transfusion hook.
5. Integrity rules: `part-use-in-the-stock-ledger`, `transfusion-reaction-has-an-incident`, `contracts-do-not-overlap`.
6. Web: Equipment page (parts on service, contracts card, work orders tab); a new Incidents page under the admin console.
7. Isolation cases, mutation pass, verification, documents, commit.
