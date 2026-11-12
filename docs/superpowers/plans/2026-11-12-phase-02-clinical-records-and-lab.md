# Phase 2 — Prescription amendments, lab release, report versions, quality control

> Step plan for Phase 2 of `2026-11-12-complete-what-is-left.md`. Written after reading `routes/prescriptions.ts`, `routes/lab.ts`, `routes/lab-orders.ts`, `routes/pharmacy.ts`, the lab and prescription models, `rbac/roles.ts`, and every consumer of the lab endpoints in the web app and Android.

**Goal:** A wrong prescription and a wrong lab report are each corrected by a new, signed record that names the old one — never by editing it; a verified lab report reaches people only once someone with authority releases it; and the bench keeps quality-control runs.

## What reading the code settled

- **Every reader of prescriptions filters `status: 'issued'`** (21 queries: patient lists, the public `/rx/:token` page, dashboards, record share, the AI context). An original moved to a new status `amended` therefore drops out of all of them with no query changed. The old SMS link is the exception: it must lead to the correction, not to a 404.
- **`MedicineDose` has no link to its prescription** — reminders are matched by medicine name. An amendment removes the patient's untaken doses for medicines the correction dropped and adds the ones it introduced.
- **Nothing outside the bench reads lab results.** `GET /patients/:id/lab-results` exists and no client calls it; the patient sees only an order's status. "Release" therefore needs a reader to mean anything: `GET /me/lab-results`, released reports only.
- **`result:release` is held by** the `lab_tech` identity, Laboratory Director, Pathologist and Lab Verifier — **not** by Microbiologist or Biochemist, who hold `result:verify`. Today their verification releases. After this phase it signs, and the report waits for someone who may release.
- **`PUT /lab/orders/:id/results`** deletes and recreates results in two statements outside a transaction, after a separate read of `verifiedAt`: a verification landing between them signs results that are then replaced. Fixed here, since amendment builds on the same rows.
- `Specimen.rejectedAt` / `rejectReason` exist and nothing writes them.

## Decisions

| | decision |
|---|---|
| Release | `POST /lab/orders/:id/verify` releases in the same step when the verifier also holds `result:release`, unless the body says `hold: true`. Otherwise the order is `verified` and waits for `POST /lab/orders/:id/release`. The migration marks every already-verified order released at its verification time, so nothing a clinic has already sent out is withdrawn. |
| Amended report | New result rows at `version + 1`, signed by the amender (`result:amend`); the previous version's rows get `supersededAt` and stay readable. Released at once if the report it corrects was released — a known-wrong report is not left standing while the correction waits. One `LabReportAmendment` row per version with the reason. |
| Amended prescription | A new prescription, issued in the same transaction that moves the original from `issued` to `amended`. Only the doctor who issued the original. The original keeps its share token so the old link can answer with the correction. An undispensed pharmacy order is re-pointed; a dispensed one stays with the original and the correction gets its own. An amended prescription cannot be voided — void the correction. |
| QC | Control lots per test and level with a target mean and SD; each run is scored against its lot's earlier runs by the Westgard rules 1-2s (warning), 1-3s, 2-2s, 4-1s, 10x (rejections). A rejected latest run is shown on that test's worksheet. **It does not block result entry**: whether it should is the laboratory director's policy, and the page says so. |
| Collection | `POST /lab/orders/:id/collect` (`specimen:collect`) records the draw and allocates the accession. Bench receipt (`specimen:receive`) then stamps `receivedAt` on that specimen, or — as today — creates one when the sample was not collected through the system. `POST /lab/specimens/:id/reject` (`specimen:receive`) records a rejection; results cannot be entered against an order whose only specimens are rejected. |

## Schema — migration `20261114000000_rx_amend_lab_release_qc`

- `ALTER TYPE "PrescriptionStatus" ADD VALUE 'amended'` (not used elsewhere in the migration: a new enum value cannot be used in the transaction that adds it).
- `Prescription.amendsId` (unique, self-FK, `ON DELETE SET NULL`), `amendReason`; CHECK: an amendment has a reason.
- `LabOrder.reportVersion` (default 1), `releasedById`; back-fill `deliveredAt = verifiedAt` where verified and not delivered.
- `LabResult.version` (default 1), `supersededAt`; CHECK `version >= 1`.
- `LabReportAmendment` (order, version, reason, who, when); unique `(orderId, version)`; CHECK `version >= 2`, reason not blank.
- `Specimen.receivedAt`, `receivedById`, `rejectedById`; CHECK: a rejection has a reason.
- `LabQcLot` (clinic, test, level 1–3, lot number, mean, sd > 0, expiry, active); unique `(organizationId, testId, level, lotNo)`.
- `LabQcRun` (clinic, lot, value, z, verdict `accept | warning | reject`, rule, who, when, note); CHECK on the verdict.

## Tasks

1. **Migration and schema.** `prisma migrate dev` against `cc_check` with shadow `cc_shadow`; `prisma migrate diff` empty.
2. **Prescription amendment.** `tests/db/prescription-amend.test.ts` first (fails: 404, no route). Then `POST /prescriptions/:id/amend`, the `/rx/:token` follow-through, the void refusal, the dose reconciliation, `GET /prescriptions/:id` returning `amends` / `amendedBy`. Held-row test: two amendments at once → one. Integrity rule `amended-prescription-has-its-amendment`.
3. **Lab: transaction for result entry; verify / release split; amend; collect, receive, reject; `/me/lab-results`.** `tests/db/lab-flow.test.ts` extended first. Integrity rules `released-report-is-verified`, `report-version-has-its-amendment`.
4. **Lab QC.** `tests/unit/lab-qc.test.ts` first (each rule at its edge), then `lib/lab-qc.ts`; `tests/db/lab-qc.test.ts`, then `routes/lab-qc.ts` (`GET/POST /lab/qc/lots`, `PATCH /lab/qc/lots/:id`, `GET/POST /lab/qc/runs`), registered in `index.ts`; the worksheet's `qcAlerts`.
5. **Web.** Doctor: "Correct this prescription" on an issued one (`PrescriptionPage`, `PreviousRxCard`), the amended badge on admin and platform prescription lists. Lab: release, amend with reason and version history, reject a specimen, QC alerts on `OrderPage`; "verified, awaiting release" on `WorklistPage`; new `pages/lab/QcPage.tsx` at `/lab/qc`. Patient: released results on the lab orders page.
6. **Checks.** `cross-tenant.test.ts` (every new id), `integrity-check.test.ts` (three plants), `check-route-guards.ts` / `check-guard-parity.ts` for the new permission-guarded routes, `check-body-validation`.
7. **Mutation pass**, full verification, regenerated inventory and coverage, documents, `CHANGE_HISTORY.md`, commit.

## Not in this phase

Analyser interface (Phase 11). Reagent-lot stock and calibration records — the control lot carries its own expiry, which is what the QC chart needs; reagent stock belongs with inventory. Android screens for these (Phase 12).
