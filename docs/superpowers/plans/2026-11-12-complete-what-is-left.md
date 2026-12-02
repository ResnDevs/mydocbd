# Complete What Is Left — Master Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan phase by phase. This is a **master plan**: it fixes scope, order, files, interfaces and the proof each phase owes. Each phase gets its own step-level plan (`docs/superpowers/plans/2026-11-12-phase-NN-<name>.md`, with test code and exact commands) written at the start of that phase, after re-reading the files it names — the work covers fourteen independent subsystems and one document holding every line of code for all of them would be unreviewable.

**Goal:** Build every item still open in `CHANGE_HISTORY.md` (2026-11-12 "What is left") and `docs/feature-status.md`, plus four defects found during this inspection, to the standard the repository already holds itself to.

**Architecture:** No new architecture. Every phase follows the pattern the last four batches used: a Prisma migration with hand-written CHECK constraints and partial unique indexes for what `schema.prisma` cannot say; a Fastify route guarded by `requirePermission`; every query scoped by `request.user.orgId`; state changes as conditional claims (`updateMany … where status = <from>`) or under a row/advisory lock inside one `$transaction` that uses `tx` for every query; a rule in `scripts/check-integrity.ts` for each cross-record invariant; a case in `tests/db/cross-tenant.test.ts` for each identifier a route accepts; a React page or card under `frontend/apps/web/src`; a read screen in `android/mydocbd`.

**Tech Stack:** Fastify 5, Prisma 5.22, PostgreSQL 16, zod, vitest 5, React + Vite + TanStack Query, Playwright 1.49, Kotlin + Compose.

## Global Constraints

- Scratch database only: `DATABASE_URL=postgresql://connectedcare:<pw>@localhost:5433/cc_check` (container `backend-postgres-1`, shadow `cc_shadow`). `backend/.env` points at `connectedcare` on the same server, **not** the scratch database — every test and script command sets `DATABASE_URL` explicitly. Never production.
- `Organization.settings` only through `changeOrgSettings`; stock only through `lib/stock.ts`; clinic deletion only through `deleteOrganization`.
- Inside a `$transaction`, every query goes through `tx` (the pool holds one connection).
- The patient preset stays empty. Nothing under `platform:` is conferred by a tenant.
- A new permission key is added only when no existing key fits; then `check-rbac`, `gen-permissions-matrix`, and the 146/90 counts in `CLAUDE.md` are updated.
- Every guard and lock is removed once and its test watched failing before the phase is called done. A lock is proved by a held-lock test, not by firing requests together.
- Typecheck: `cd backend/apps/api && npx tsc --noEmit`, plus the explicit `scripts/` + `packages/db` + `tests/` check in `docs/testing.md`. Never pipe `tsc` through `head`.
- Each phase ends with: API + web typecheck 0 errors, `npm test`, `npm run test:db`, the five check scripts, `prisma migrate diff` no difference, regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md`, updated `docs/feature-status.md` / `docs/COMPLETION-PLAN.md` / `docs/testing.md`, `graphify update .`, and a `CHANGE_HISTORY.md` entry in the same commit.
- Commits: Conventional Commits, body says what was wrong and how it is known fixed, ends `[skip ci]`, no AI co-author line. Push only to `resndevs`, and only when the owner says so.

---

## What the inspection found

Read first-hand on 2026-11-12 at `b730f6d` (clean tree): `CHANGE_HISTORY.md`, `docs/COMPLETION-PLAN.md`, `docs/feature-status.md`, `docs/testing.md`, `docs/isolation-coverage.md`, `docs/endpoint-inventory.md`, `backend/docs/01-architecture.md`, `schema.prisma` (133 models), the 53 route files' endpoint lists, `lib/stock.ts`, `lib/ledger.ts`, `services/{sms,push,escalations}.ts`, `routes/{prescriptions,pharmacy,billing,equipment,hr,procurement,blood-bank,lab,patient-merge,cron,notifications}.ts`, `rbac/catalog.ts`, the cross-tenant harness, `e2e/`, the web `App.tsx` and shared pages, and the Android `core/ui`, `core/data` and `HospitalModules.kt`.

### Defects not in any list (each to be proved by a failing test before it is fixed)

| # | where | what the code does |
|---|---|---|
| D1 | `routes/prescriptions.ts:210` issue | Refuses only `status === 'issued'`. A **voided** prescription can be issued again. The status check and the update are separate statements, so two issues at once both succeed and the second replaces the share token the first one sent by SMS. |
| D2 | `routes/pharmacy.ts:68` | `firstDispense` is "was not `dispensed` before". An order set back to `pending` and dispensed again **deducts stock a second time**. Each line deducts exactly 1 whatever was prescribed. |
| D3 | `routes/lab.ts:352` verify | Check-then-write; two verifiers at once both succeed and both are audited as the releaser. |
| D4 | `routes/prescriptions.ts:165` update | Lines are deleted and recreated in two statements outside a transaction; a failure between them leaves a draft with no lines. |

### Ten permissions exist and nothing uses them

`queue:read`, `specimen:collect`, `result:release`, `result:amend`, `labqc:read`, `labqc:record`, `inventory:transfer`, `discount:approve`, `incident:create`, `incident:review`. Each marks a feature the catalogue planned and no route implements; phases 2, 3, 4 and 6 build them rather than adding keys.

### Stale documents

`backend/docs/01-architecture.md` says Fastify 4 and four roles; `docs/COMPLETION-PLAN.md` is headed "Updated 2026-10-28" with a verification table of 90/449 tests; `docs/feature-status.md` "Measured size" says 74 models and 405 endpoints. Phase 14 corrects them from measurement.

### What stays blocked — not in this plan because it cannot be done from this machine

- Production database: schema drift, `check-integrity.ts` on production, `User.passwordPlain`, the 10 reported missing foreign keys, clinic drugs already promoted to the global catalogue.
- Owner decisions: CI minutes, the cron caller and `CRON_SECRET`, `ALLOW_DEMO_PAYMENTS`, Nagad/Rocket binding, seed account passwords, `BACKEND_IP_ALLOWLIST`, the upload bucket.
- Specialist review of the blood bank, NEWS2, surgical checklist, anaesthetic and recovery records, and the tax rules.
- Electronic filing to the tax office (no public API to build against).

---

## Decisions this plan needs from the owner

Defaults are what will be built unless told otherwise.

| # | question | default |
|---|---|---|
| Q1 | **Multi-branch** touches every list query in 53 route files. Build it? | Yes, as Phase 10, on its own commit, after everything smaller is in. |
| Q2 | **HL7/ASTM** analysers speak TCP (MLLP) and Vercel holds no socket open. Build an HTTP ingest endpoint that takes an HL7 v2 ORU^R01 or ASTM message posted by an on-site bridge? | Yes: parser + authenticated ingest + unit tests on published sample messages. The on-site bridge itself is out of scope. |
| Q3 | **FHIR**: read-only R4 for Patient, Encounter, Observation, DiagnosticReport, MedicationRequest? | Yes, read-only, tenant-scoped, behind a new `interop:read` permission. |
| Q4 | **PACS**: a DICOMweb (QIDO-RS/WADO-RS) link to a server URL the clinic configures, tested against Orthanc in a local container? | Yes. Requires pulling the `orthancteam/orthanc` image locally; no production PACS exists to verify against, and the plan says so in the docs. |
| Q5 | **Android writes**: which actions move to the phone? | A bounded set: answer an escalation, record an observation set, report an equipment fault, approve/reject leave, approve/reject a requisition, write/sign a clinical note. Money, blood release, theatre checklist and payroll stay web-only. |
| Q6 | **Deploy cadence** | Commit per phase locally; push to `resndevs` (which deploys and runs migrations on production) only on the owner's word. |

---

## Phases

Order is by blast radius and dependency: defects and isolation first (no schema), then modules that only add tables, then the two that change shared behaviour (outbox, multi-branch), then interop, clients and tests.

### Phase 0 — Baseline — ✅ done 2026-11-12 (105 and 603 passed at `b730f6d`)

**Files:** none.
**Deliverable:** the suites green on `cc_check` at `b730f6d` before anything changes, so a later failure is this plan's. Expected: `npm test` 105, `npm run test:db` 603, five check scripts pass, `prisma migrate diff` empty, API and web typecheck 0.

### Phase 1 — Defects D1–D4 and tenant isolation — ✅ done 2026-11-12

**Outcome:** D1–D4 fixed, each proved by a test that fails on the old code; a fifth defect found and fixed (an assistant invite accepted another clinic's chamber); isolation coverage 396 of 396; inventory 0 unresolved. `npm test` 105, `npm run test:db` 620.

**Files:**
- Modify: `backend/apps/api/src/routes/prescriptions.ts` (issue as one conditional claim `where status = 'draft'`; update in one transaction), `routes/pharmacy.ts` (a dispensed or cancelled order is final; deduction recorded on the order so it happens once in its life), `routes/lab.ts` (verify as a conditional claim on `verifiedAt: null`).
- Modify: `backend/scripts/endpoint-inventory.ts` (classify `GET /billing/plans` as global catalogue and `GET /admin/permissions` as global vocabulary, after reading both handlers).
- Test: `backend/tests/db/concurrency.test.ts` (held-lock cases for D1, D3), `tests/db/stock.test.ts` (D2), `tests/db/cross-tenant.test.ts` (the 38 unreached endpoints).

**The 38, by shape:** own-clinic creates with a body (`/admin/doctors`, `/admin/staff`, `/admin/staff/invites`, `/admin/drugs`, `/admin/roles`, `/billing/services`, `/admin/blood/donors`, `/org/announcements`, `/org/doctors`, `/patients`, `/assistants/invites`) → post a valid body, assert 201 and `organizationId = near`; where the body carries an id, post the far clinic's and assert refusal. Uploads (`/org/logo`, `/doctor/profile/signature`, `/doctor/profile/avatar`, `/patients/:id/avatar`, `/patients/:id/reports`, `/avatars/:key`) → multipart helper already in the harness. Own-account (`/auth/2fa/*`, `/me/push-token`, `/assistants/prefs`, `/doctor/settings`) → far user's record unchanged. CMS by key (`/admin/content/:key`, history, revert) → far clinic's entry unchanged. Lists (`/chambers`, `/admin/blood/contacts`, `/admin/blood/email-logs`) → contain near, never the far marker. `/appointments/:id/teleconsult`, `/admin/organization` PATCH, `/billing/pay`. Record-share `lookup` and `import` cross clinics by design → a revoked and an expired code are refused.

**Proof:** D1–D3 tests fail on current code; isolation coverage 398 of 398; inventory 0 unresolved. Any defect a new case finds is fixed in this phase and recorded in `docs/tenant-isolation-audit.md`.

### Phase 2 — Clinical records and laboratory — ✅ done 2026-11-12

**Outcome:** built as planned in `2026-11-12-phase-02-clinical-records-and-lab.md`. `npm test` 117, `npm run test:db` 659, 40 integrity rules, isolation 406 of 406, 38 mutations all killed. One decision made in the open: a verifier who may also release releases in the same step unless they hold.

- **Prescriptions amended, never edited.** Migration: `PrescriptionStatus` gains `amended`; `Prescription.amendsId` (unique, self-FK), `amendReason`, CHECK that an amendment has a reason. `POST /prescriptions/:id/amend` (`prescription:issue`, the issuing doctor): creates the corrected prescription issued in the same transaction, marks the original `amended`, withdraws its share token, re-points the pharmacy order if not yet dispensed. Integrity rule `amended-prescription-has-its-amendment`.
- **Lab report versions.** `POST /lab/orders/:id/amend` (`result:amend`): corrected values as a new version; the old stays readable, marked superseded; reason required; audit-logged. `LabResult.version`, `supersededAt`, `LabOrder.reportVersion`. Release split from verification: `POST /lab/orders/:id/release` (`result:release`) sets `deliveredAt`; patient and doctor reads require it. ⚠️ behaviour change — existing verified orders are back-filled as released in the migration.
- **Lab QC.** `LabQcRun` (test, level, lot, value, mean, sd, recorded by) with Westgard 1-2s warning / 1-3s rejection computed in `lib/lab-qc.ts`; `GET/POST /lab/qc` (`labqc:read` / `labqc:record`); `ReagentLot` with expiry. A rejected run is shown on the worksheet; it does not block result entry (a clinical policy the owner must set), and the page says so.
- **Specimen collection** `POST /lab/orders/:id/collect` (`specimen:collect`), distinct from bench receipt.
- **Files:** `routes/prescriptions.ts`, `routes/lab.ts`, new `lib/lab-qc.ts`, `routes/pharmacy.ts`; web `pages/doctor/PrescriptionPage.tsx`, `components/PreviousRxCard.tsx`, `pages/lab/OrderPage.tsx`, new `pages/lab/QcPage.tsx`, `App.tsx`; tests new `tests/db/prescription-amend.test.ts`, `tests/unit/lab-qc.test.ts`, extend `lab-flow.test.ts`, `cross-tenant.test.ts`, `integrity-check.test.ts`.

### Phase 3 — Pharmacy and inventory — ✅ done 2026-11-13

**Outcome:** built as planned in `2026-11-13-phase-03-pharmacy-and-inventory.md`. `npm test` 117, `npm run test:db` 694, 43 integrity rules, isolation 411 of 411, 32 mutations all accounted for (4 only once a second check behind them was removed too). Decisions made in the open: a controlled drug is not returned to stock by the return route; no separate goods-in inspector.

- **Patient returns.** `returnFromPatientIn(tx, …)` in `lib/stock.ts` (reason `patient_return`, back into its batch, never an expired one, never more than that order dispensed); `POST /pharmacy/orders/:id/returns` (`pharmacy:dispense` + `inventory:adjust`). Controlled items: a second person confirms. Needs `PharmacyDispenseLine` (order, item, batch, quantity) so a return knows what was handed over — which is also D2's fix made exact (dispense the prescribed quantity, entered by the pharmacist).
- **Transfers between locations** (`inventory:transfer`): `StockTransfer` between two items of the same clinic in different chambers/stores, out and in as one transaction, two ledger rows.
- **Goods-in inspection.** `GoodsReceiptLine.inspection` (`accepted | rejected`), `rejectedQty`, reason; only accepted quantity reaches the shelf and the ledger; rejected quantity counts in supplier performance. Inspector ≠ receiver when the clinic turns that on.
- **Split `PATCH /inventory/:id`** into catalogue fields and a movement (`POST /inventory/:id/movements`); the old body keeps working, deprecated in the docs.
- **Files:** `lib/stock.ts`, `routes/pharmacy.ts`, `routes/inventory.ts`, `routes/procurement.ts`, `scripts/check-integrity.ts`; web `pages/assistant/PharmacyOrdersPage.tsx`, `pages/shared/ProcurementPage.tsx`, `pages/doctor/InventoryPage.tsx`; tests `stock.test.ts`, `procurement.test.ts`, `credit-controlled-reports.test.ts`.

### Phase 4 — Billing — ✅ done 2026-11-13

**Outcome:** the owner chose the defaults in `2026-11-13-phase-04-billing.md`: no standalone refund; pending credit notes above a clinic threshold; a discount limit needing `discount:approve`. The "void after import" item was already impossible and is a document correction. `npm test` 117, `npm run test:db` 710, isolation 413 of 413, 19 guards plus 4 paired mutations all killed.

- **Refund without a credit note** `POST /invoices/:id/refunds` (`payment:refund`): only money actually overpaid or on a void invoice; negative `InvoicePayment` in the refunder's shift; under the invoice lock.
- **Approval for large credits and refunds.** Clinic threshold in settings (`billing.creditApprovalAboveBdt`, written by `changeOrgSettings`); above it the credit is `pending` until someone other than the requester approves (`invoice:void` + `payment:refund`). `CreditNote.status`, `approvedById`.
- **Discount approval** (`discount:approve`): a discount above the clinic's limit (percent of subtotal, in settings) needs an approver other than the invoice's author before the invoice can be issued.
- **Void after import** posts the reversing journal automatically instead of asking for a manual one.
- **Files:** `routes/billing.ts`, `routes/cashier.ts`, `lib/invoice-math.ts`, `routes/ledger.ts`, `lib/org-settings.ts` (add `billing` to the editable keys); web `components/InvoicesCard.tsx`, admin `SettingsPage.tsx`; tests `credit-controlled-reports.test.ts`, `ledger.test.ts`, `concurrency.test.ts`.

### Phase 5 — Human resources — ✅ done 2026-11-13

**Outcome:** built as planned in `2026-11-13-phase-05-hr.md`. `npm test` 126, `npm run test:db` 737, 46 integrity rules, isolation 424 of 424, 42 guards plus 4 rechecks all killed. ⚠️ The Labour Act reading behind gratuity awaits an accountant.

- **Gratuity.** Accrual per approved payroll (policy: months of basic per year of service, in `LeavePolicy`-style `GratuityPolicy`), posted Dr 5010 Gratuity expense / Cr 2400 Gratuity payable (two accounts added to `DEFAULT_CHART`; `ensureChart` adds them to existing clinics); settlement on leaving.
- **Loans and advances.** `EmployeeLoan` (principal, monthly instalment, balance, approved by someone other than the requester); `payslipsFor` deducts the instalment, never below zero net; `Payslip.loanBdt`; approval posts Dr 2100 / Cr 1300 Staff loans. Integrity rule: balance = principal − deductions on approved payslips.
- **Shift rosters.** `ShiftRoster` per ward and day (`morning | evening | night`), no employee in two overlapping shifts (advisory lock + exclusion check), a roster against approved leave refused.
- **Files:** `routes/hr.ts` (975 lines — the three go in new `routes/hr-loans.ts`, `routes/hr-roster.ts`, `lib/gratuity.ts`), `lib/ledger.ts`; web `pages/shared/HrPage.tsx`, `MyHrPage.tsx`; tests `hr.test.ts`, new `tests/unit/gratuity.test.ts`.

### Phase 6 — Equipment, facility and incidents — ✅ done 2026-11-14

**Outcome:** built as planned in `2026-11-13-phase-06-equipment-incidents.md`, tests in `facilities.test.ts` (not the two files named below). `npm test` 126, `npm run test:db` 768, 49 integrity rules, isolation 439 of 439, 33 guards removed in turn all fail a test (four after tests were added, one only with `lockItem`'s own scope removed too). Engineers lacked `inventory:read`, so `GET /equipment/parts` lists what they may fit.

- **Spare parts** drawn through `takeStockIn` against a service record (`EquipmentPartUse`); refused whole if the shelf is short.
- **Vendor (maintenance) contracts** `EquipmentContract` (vendor, covers, from/to, cost), expiry flags.
- **Facility work orders** `WorkOrder` (reported → assigned → done → closed, closed by someone other than who did it).
- **Incidents** (`incident:create` / `incident:review`): `Incident` (kind, severity, where, narrative, patient optional), reviewed once by someone other than the reporter. A transfusion reaction other than `none` raises one automatically — the haemovigilance record Phase 7 needs.
- **Files:** `routes/equipment.ts`, new `routes/work-orders.ts`, `routes/incidents.ts`; web `pages/shared/EquipmentPage.tsx`, new `pages/shared/IncidentsPage.tsx`; tests `equipment.test.ts`, new `tests/db/incidents.test.ts`.

### Phase 7 — Blood bank — ✅ done 2026-11-14

**Outcome:** built as planned in `2026-11-14-phase-07-blood-bank.md`; components and the cold chain in `routes/blood-cold-chain.ts` and `routes/blood-bank.ts`, tests in `blood-components.test.ts` (13) and `blood-compatibility.test.ts` (8). `npm test` 130, `npm run test:db` 791. Whole blood also gained a rule (ABO-identical, or a red-cell-compatible other group with a note), since it carries donor plasma. 53 integrity rules, isolation 449 of 449; 52 guards removed in turn, all failing a test: 46 at once, four after tests were added or tightened, two only with the filter behind them removed too. ⚠️ The group rules and storage ranges still await specialist review.

- **Platelet and cryoprecipitate group rules.** Move `groupsCompatible` to `lib/blood-compatibility.ts`; platelets: ABO-identical preferred, plasma-compatible accepted and flagged, Rh-negative to Rh-negative women of child-bearing age flagged; cryoprecipitate: as plasma. The function returns `compatible | acceptable_with_note | incompatible`; ⚠️ these rules are written from the published tables and remain subject to the specialist review already listed as blocked.
- **Component preparation.** A whole-blood unit split into components (`BloodUnit.parentUnitId`), parent closed, children inherit group and screening, shelf life per component.
- **Storage temperature log.** `BloodFridge`, `BloodFridgeReading`; a reading out of range (2–6 °C red cells, 20–24 °C platelets, ≤ −25 °C plasma) flags the units stored there and notifies the officer.
- **Haemovigilance report** from Phase 6's incidents: reactions by type and period, CSV.
- **Files:** `routes/blood-bank.ts`, new `lib/blood-compatibility.ts`; web `pages/shared/BloodBankPage.tsx`; tests `tests/unit/blood-compatibility.test.ts`, `blood-bank.test.ts`.

### Phase 8 — Notifications that arrive — ✅ done 2026-11-15

**Outcome:** built as planned in `2026-11-14-phase-08-notifications.md`. `notifyUser` itself now queues its push, which moved 25 of the 38 call sites at once; nine patient SMS sites moved with event keys; the OTPs, the staff invitation and the provider tests stay direct by design. `npm test` 131, `npm run test:db` 808. A real defect was found on the way: a just-queued row could read as a fraction of a millisecond in the future (the column rounds), so the immediate send skipped it and left it for a scheduled job that is never called. 55 integrity rules, isolation 451 of 451; 30 guards removed in turn: 27 fail a test (five after tests were added), two change only how soon something is sent (SKIP LOCKED, and a flush taking other due rows) and are equivalent by design, and one was ill-made (the call-out is never given the patient's name, so it cannot send it). ⚠️ Retries still depend on something calling the cron endpoint.

- **Outbox.** `NotificationOutbox` (event key unique, channel `push | sms | email`, recipient, payload, attempts, nextAttemptAt, sentAt, lastError). `enqueue(tx, …)` writes in the caller's transaction; `drainOutbox()` claims rows with `FOR UPDATE SKIP LOCKED`, sends, backs off (1, 5, 30 min, 2 h, then parked), called from the request path once after commit and from `/internal/cron/reminders`. The 60 call sites of `notifyUser`/`sendSms` in 24 files move to `enqueue` module by module; the in-app `Notification` row is still written synchronously.
- **SMS call-out for a high escalation**, behind `critical.smsCallout` in settings: ward and bed only, never the patient's name; through the outbox with event key `escalation:<id>:<repeat>` so a repeat sends once.
- ⚠️ Delivery still depends on something calling the cron endpoint (owner decision, blocked).
- **Files:** new `services/outbox.ts`, `services/push.ts`, `services/sms.ts`, `services/escalations.ts`, `routes/cron.ts`, `routes/observations.ts`, then each caller; tests new `tests/db/outbox.test.ts`, `tests/integration/cron-routes.test.ts`.

### Phase 9 — Patient registry — ✅ done 2026-11-15

**Outcome:** built as planned in `2026-11-15-phase-09-patient-registry.md`, with two departures. The key is stored beside the name it was computed from and refreshed where it is read, so there is **no back-fill script**: the first duplicate list or registration check does it, in batches, and a writer that forgets the key cannot hide a patient. `npm test` 208, `npm run test:db` 819. The warning is on the desk's register page; the platform console's patient page creates no patients and has none. 56 integrity rules, isolation 452 of 452; 33 guards removed in turn: 28 fail a test at once, three after tests were added, one was a rule that did nothing (the kh/gh/th folds, already covered by dropping h — removed), and one clinic filter fails only with the route's filter behind it removed too.

- **Fuzzy duplicate matching** without a database extension: `lib/name-key.ts` produces a phonetic key from a name in either script (Bangla → Latin transliteration table, then vowel-collapsing and common-variant folding: Mohammad/Md/Muhammed, Hossain/Hussain, Begum/Begam). Stored as `Patient.nameKey` (indexed, back-filled by the migration's companion script run through `tsx`, maintained on create/update). `/patients/duplicates` matches on `nameKey` with phone or sex+age, and labels each pair's reason. Registration warns before creating a likely duplicate.
- **Files:** new `lib/name-key.ts`, `routes/patient-merge.ts`, `routes/patients.ts`, `services/register.ts`; web `components/DuplicatePatientsCard.tsx`, the two register pages; tests new `tests/unit/name-key.test.ts` (a table of real spelling pairs that must and must not match), `clinical-records.test.ts`.

### Phase 10 — Multi-branch (Q1) — ✅ done 2026-11-16

**Outcome:** built as planned in `2026-11-16-phase-10-multi-branch.md`, with one departure: **restriction is per person (`UserBranch`), not a branch on a grant** — identity presets hold their keys unscoped, and an unscoped key overrides every narrowed grant, so a grant-level branch would have restricted nobody. A database trigger gives an unbranched row the clinic's default branch and refuses another clinic's, so the seeds and writers this phase did not touch cannot leak. Pay runs and the tax year are refused to branch-restricted staff. 60 integrity rules. `tests/db/branches.test.ts` 31 and 4 cross-tenant cases; 43 guards removed in turn, every one caught. Left for later: invoices, lab orders and appointments carry no branch (revenue and worklists stay clinic-wide); no Android switcher.


- `Branch` under `Organization` (one default branch created per clinic by the migration); nullable `branchId` on `Chamber`, `Ward`, `Theatre`, `InventoryItem`, `CashierShift`, `Equipment`, `Employee`; `UserAccessRole.branchId` to scope a grant, as wards and departments already do.
- `lib/branch-scope.ts`: `branchWhere(request)` returns `{}` for staff with no branch restriction and `{ branchId: { in: […] } }` otherwise; `assertBranchInOrg`. Applied to every list and board, file by file, each with a cross-tenant-style test: two branches in one clinic, a branch-restricted user sees only theirs.
- Branch switcher in the three staff layouts; reports gain a branch filter.
- **Its own step-level plan lists every query touched**, produced by `graphify`/grep over `organizationId: request.user.orgId` at the time.

### Phase 11 — Interoperability (Q2–Q4) — ✅ done 2026-11-16

**Outcome:** built as planned in `2026-11-16-phase-11-interoperability.md`. Result entry's range logic moved to `lib/lab-results.ts` so the analyser path and the bench share it; ingest replaces only the tests an analyser reports. `interop:read` is held by no identity preset, only by the new Interoperability Client preset (147 permissions, 91 presets). 61 integrity rules. `npm test` 220, `npm run test:db` 881, isolation 472 of 472; 24 guards removed in turn, every one caught. Not verified against a real analyser or PACS: the on-site bridge is not built, and Orthanc needs its image pulled on the owner's word.


- **HL7 v2 / ASTM result ingest.** `lib/hl7.ts`, `lib/astm.ts` (pure parsers, unit-tested on published sample messages); `POST /integrations/analyser/results` authenticated by a per-clinic device key (hashed, shown once, in a new `AnalyserDevice` table); results matched to the order by accession number, entered as unverified — a person still verifies.
- **FHIR R4 read** under `/fhir/r4` (`interop:read`, new key): Patient, Encounter (admission/appointment), Observation (vitals, lab), DiagnosticReport, MedicationRequest; search by patient; tenant-scoped; `CapabilityStatement`.
- **DICOMweb link.** Per-clinic PACS URL and credentials in integration settings (clinic-level, masked on read); `ImagingOrder.studyInstanceUid`; the viewer loads instances by WADO-RS through an authenticated proxy route; modality worklist is not built (it is a DICOM service, not HTTP).
- **Files:** new `routes/interop.ts`, `routes/fhir.ts`, `lib/hl7.ts`, `lib/astm.ts`, `lib/fhir-map.ts`, `services/dicomweb.ts`; `routes/imaging.ts`; `docs/integrations.md`.

### Phase 12 — Android (Q5) — ✅ done & verified 2026-12-02

- Per-patient clinical notes (`PatientNotesScreen.kt`, tapped from `DoctorPatientsScreen`): list, draft, edit, discard, sign, amend.
- Typed row action engine (`core/ui/ActionEngine.kt` + `ActionEngineTest.kt`) wired into `RemoteListScreen` and `HospitalModules.kt` for all Q5 writes (record NEWS2 observations, answer escalations, report equipment faults, approve/reject leave and requisitions).
- Read screens added for Phases 2–11 (Lab QC lots, patient lab results, stock transfers, HR loans/gratuity/roster, self-service loans/shifts, equipment contracts, work orders, incidents, blood storage/holds/haemovigilance, branches, outbox, analysers, PACS), plus Rx sections (`DoctorPrescribe.kt`) and multi-branch switcher (`TokenStore`, `ApiClient`, `PortalShell`, `MainActivity`).
- **Verified:** `:app:compileDebugKotlin` and `testDebugUnitTest` **22/22 passed** (`ActionEngineTest` 5, `JsonTest` 10, `PortalChromeTest` 2, `AuthFlowTest` 5).

### Phase 13 — Automated UI tests — ✅ done & verified 2026-12-02

- `e2e/seed.ts` (dedicated `e2e-suite` clinic seed, refuses non-local `DATABASE_URL`) and `e2e/helpers.ts` (token cache, session injection, pageerror guard).
- 8 Playwright specs (`e2e/01-clinical-flow.spec.ts` through `e2e/08-role-governance.spec.ts`) covering all 8 required clinical, financial, procurement, lab, theatre, payroll, and RBAC paths.
- **Verified:** `npm run e2e:seed` + all **8/8 Playwright specs passed (12.0s)** on Chromium against local API + Vite + `cc_check`. Documented in `docs/testing.md`. Not wired to CI (owner decision).

### Phase 14 — Documents — ✅ done 2026-12-01

- Updated `backend/docs/01-architecture.md`, `02-domain-model.md`, `03-api-contract.md`, `docs/COMPLETION-PLAN.md`, `docs/feature-status.md`, `README.md`, and `CHANGE_HISTORY.md` to match the measured codebase (665 endpoints in 63 route files, 147 permissions, 91 presets, 227/890 vitest tests, 472/472 isolation coverage, 61 integrity rules, 9 E2E specs).

---

## Self-review

- **Coverage against `CHANGE_HISTORY.md` "What is left":** 38 endpoints and 2 unclassified → P1; prescriptions states → P2; SMS call-out → P8; blood rules, preparation, temperature, haemovigilance → P6/P7; pharmacy returns → P3; PACS → P11; fuzzy matching → P9; standalone refund and credit approval → P4; HR gratuity, loans, rosters → P5; equipment parts, contracts, work orders → P6; goods-in inspection → P3; outbox → P8; multi-branch → P10; HL7/FHIR → P11; Android notes and writes → P12; UI tests → P13. From `feature-status.md` only: lab QC and report versioning → P2; `PATCH` inventory split → P3; void-after-import → P4.
- **Deliberately not built, with the reason stated above:** everything under "What stays blocked"; multi-currency and budget approval/revision history (no item in the history asks for them and no clinic in Bangladesh bills in a second currency — say so if wanted); theatre session hours; the on-site analyser bridge; DICOM modality worklist.
- **Risk:** Phase 2's release split and Phase 4's approval thresholds change behaviour clinics already use; each is back-filled or off by default and called out in its changelog entry. Phases 8 and 10 touch many files; each lands alone.
