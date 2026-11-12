# CHANGE_HISTORY.md — every change to this codebase

> **What this is:** the running record of **every** change to MyDocBD — code, schema and migrations, configuration, dependencies, documents, git operations and deployments. **Newest first.**
>
> **Who updates it:** everyone — people **and** AI agents (Claude, Codex, Cursor, Copilot, …). **Add your entry in the same commit as the change.**
>
> **Not the same as** `docs/COMPLETION-PLAN.md` (what is done and what is not) or `docs/feature-status.md` (what each module has and lacks). Those describe the state; this describes how it got there.

## Rules

1. **Log every change** — nothing is too small: added, modified, deleted, moved or renamed, cleaned up, configuration, dependency, git operation (merge, rebase, force push, branch deletion), deployment, rollback.
2. **Newest entry on top**, directly under **Log**.
3. **Same change, same commit** — never "log it later".
4. **Never rewrite or delete history.** Fix a wrong entry with a new entry that points to it.
5. **Highlight** — **bold** labels and key facts; `code` for paths, commands and SHAs; ⚠️ for risks and unfinished work.
6. **Times** are local with the UTC offset, e.g. `2026-11-11 10:47 (UTC+06:00)`.
7. This repository's own rules still apply to what you log about: commits end with `[skip ci]`, pushes go to the `resndevs` remote, and no test or check script is ever pointed at production (`CLAUDE.md`).

## Entry template (copy this)

```markdown
### YYYY-MM-DD HH:MM (UTC±hh:mm) — Short title

**Who:** name, or agent (model) · **Where:** `branch` @ `sha` (or _uncommitted_)

- ➕ **Added** `path` — what and why
- ✏️ **Modified** `path` — what changed
- 🗑️ **Deleted** `path` — why
- 🔀 **Moved** `old` → `new`
- 🧹 **Cleaned** — what was removed or tidied
- ⚙️ **Config** · 📦 **Dependency** · 🌿 **Git** · 🚀 **Deployed** · ↩️ **Reverted** · 🔎 **Diagnosed** — as needed
- ✅ **Verified** — commands run and results
- ⚠️ **Notes** — risks, follow-ups, known gaps
```

## Log

### 2026-11-12 14:55 (UTC+06:00) — 🚀 Production deploy of `dab080a` confirmed

**Who:** Claude Code (Claude Opus 5.5) · **Where:** `main` @ `dab080a` → Vercel `mydocbd-api`, `mydocbd`

- 🌿 **Git** — pushed `main` `a0d761a..dab080a` to `resndevs`.
- 🚀 **Deployed** — Vercel built `dab080a`; the API build ran migration `20261111000000_spo2_scale_stock_counts_tenders`.
- ✅ **Verified** — `GET /health` reports `revision: dab080a` and the database up; `/inventory/counts` and `/hr/tax/withholding` answer **401** unauthenticated (present and guarded).

### 2026-11-12 14:53 (UTC+06:00) — Tenders, stock counts, SpO2 scale 2, surgeon double-booking, withholding statement; what is left and how to build it

**Who:** Claude Code (Claude Fable 5.2, then Claude Opus 5.5 after the owner switched models), asked by the owner (ResnDevs) · **Where:** `main`, in the commit that adds this entry

**Built**

- ✏️ **Modified** `backend/apps/api/src/routes/theatre.ts` — **a surgeon is not booked into two theatres at once.** The surgeon's name is free text, so the match ignores case and spacing; it takes its own advisory lock (`surgeon:<org>:<name>`) after the theatre's, so the lock order is always theatre then surgeon. A cancelled case frees the surgeon.
- ✏️ **Modified** `routes/observations.ts` — **NEWS2 on SpO2 scale 2.** `PUT /admissions/:id/spo2-scale` (`encounter:create`, a clinician's decision, audit-logged) puts a current admission on scale 2 (target 88-92%). Every observation set now records the scale it was scored on, so earlier sets keep theirs. On scale 2 a saturation above the target scores only on oxygen, as the RCP chart has it.
- ✏️ **Modified** `routes/inventory.ts`, `lib/stock.ts` — **physical stock counts.** `POST /inventory/counts` (`stockcount:submit`) records what was found against what the system held; `…/:id/approve` and `…/:id/reject` (`stockcount:approve`) are for someone other than the counter, once. Approval moves each **difference found** (not the number counted) through the stock ledger with the new `adjustStockIn`, in one transaction, and refuses whole if the shelf can no longer give it. The two `stockcount:*` permissions existed and were unused until now.
- ✏️ **Modified** `routes/procurement.ts` — **sealed tenders.** `POST /procurement/requisitions/:id/tender` sets a closing time (only before any quote is in). Until it closes the quote list shows who quoted, never what, and nothing can be accepted; after it no quote is taken. The award is made by someone other than whoever recorded the winning quote, and needs a reason when it is not the cheapest; who awarded it and why are stored.
- ✏️ **Modified** `routes/hr.ts` — **the employer's statement of tax withheld** for a tax year, by month and employee, approved payroll only: `GET /hr/tax/withholding` (`payroll:approve`), as figures or CSV. It is what the withholding return is filled in from, not the return.
- ➕ **Added** migration `20261111000000_spo2_scale_stock_counts_tenders` — `Admission.spo2Scale`, `Observation.spo2Scale`, `StockCount`, `StockCountLine`, `PurchaseRequisition.quotesDueAt`, award fields on `SupplierQuotation`; CHECK constraints on the scales, the count status and the quantities.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — rule `approved-count-is-in-the-stock-ledger` (32 in all).
- ✏️ **Modified** `frontend/apps/web/src/pages/shared/ProcurementPage.tsx` (Stock counts tab; tender opening, sealed list, award reason), `CriticalCarePage.tsx` (scale switch and badge), `HrPage.tsx` (withholding statement with CSV download).

**Tests**

- ✏️ **Modified** `theatre.test.ts` (10), `observations.test.ts` (11), `stock.test.ts` (7), `procurement.test.ts` (19), `hr.test.ts` (19), `tests/unit/news2.test.ts` (52), `integrity-check.test.ts`, `cross-tenant.test.ts` (**346**; isolation coverage **338 of 376**).
- 🔎 **Diagnosed** — one mutation survived: the closed-tender check, because the test's late quote came from a supplier who had already quoted and was refused for that instead. The test now uses a fresh supplier and kills it.
- ✅ **Verified** — API, web, scripts and tests typecheck with **0 errors**; `npm test` **105 passed**; `npm run test:db` **556 passed**; the five check scripts pass; `prisma migrate diff` **no difference**; **22 mutations** across this batch, each killed; the four new screens opened in the browser against the scratch database.

### 2026-11-11 17:55 (UTC+06:00) — 🚀 Production deploy of `a0d761a` confirmed

**Who:** Claude Code (Claude Fable 5.2) · **Where:** `main` @ `a0d761a` → Vercel `mydocbd-api`, `mydocbd`

- 🚀 **Deployed** — Vercel built `a0d761a` from the push to `resndevs`. The API build ran migrations `20261105000000_recovery_escalation_budgets_contracts` and `20261105010000_clinic_drugs_go_with_the_clinic`.
- ✅ **Verified** — `GET /health` reports `revision: a0d761a` and the database up; `/ledger/budgets`, `/procurement/contracts`, `/observations/escalations` and `/me/tax-certificate` answer **401** unauthenticated (present and guarded); the web app answers 200.
- ⚠️ **Notes** — the first check was interrupted by the owner, so this entry was written a day later from a single read-only probe.

### 2026-11-12 — What is left, and how to build it

**Who:** Claude Code (Claude Opus 5.5) · **Where:** reference, not a change

Everything below is **not built**. Each item says where it goes and how to do it the way this codebase does everything else: a migration with CHECK constraints for what the schema cannot say, a route guarded by an existing permission (`backend/packages/db/src/rbac/catalog.ts`; add a key only if none fits, and run `check-rbac`), every query scoped by `request.user.orgId`, a case in `backend/tests/db/cross-tenant.test.ts` for every identifier the route takes, an integrity rule in `scripts/check-integrity.ts` for any cross-record invariant, and every guard removed once to watch its test fail.

**Blocked on the owner (cannot be done from this machine)**

- ⚠️ **Production database checks.** Schema drift, `scripts/check-integrity.ts`, `User.passwordPlain` and the 10 reported missing foreign keys all need a connection to the production Supabase database. The Supabase connector here is signed in to another account. *How:* sign the connector in to the account that owns the MyDocBD project, or run `DATABASE_URL=<production, read-only role> npx tsx backend/scripts/check-integrity.ts` yourself; `check-integrity` is the only script that may touch production.
- ⚠️ **Drugs already promoted to the global catalogue.** If a clinic was ever deleted in production, its drugs are now catalogue entries. *How:* `SELECT id, name, manufacturer, "priceBdt" FROM "Drug" WHERE "organizationId" IS NULL AND "medexBrandId" IS NULL;` — remove what was a clinic's own (nothing in the code can tell).
- ⚠️ **Decisions:** CI (GitHub Actions minutes), the cron caller and `CRON_SECRET`, `ALLOW_DEMO_PAYMENTS`, Nagad/Rocket confirmation.
- ⚠️ **Specialist review before real use:** blood bank, NEWS2 and escalations, surgical checklist, anaesthetic and recovery records, tax rules, certificate and withholding statement.

**Tenant isolation — 38 endpoints the harness never reaches** (`docs/isolation-coverage.md` lists them)

- *How:* most create a record in the caller's own clinic from a body (staff, doctors, invites, drugs, roles, patients, services, announcements). Add them to the `creates each clinic record in the caller's clinic` test at the end of `cross-tenant.test.ts`: post a valid body, assert 201 and that the row's `organizationId` is the near clinic; where the body carries an identifier (a chamber, a role), also post the far clinic's and assert it is refused. Uploads (logo, signature, avatar) need the multipart helper used by `attaches an image only to the caller's clinic's study`. The 2FA and push-token routes are the caller's own account: one case each asserting the far user's record is untouched. Record-share lookup and import cross clinics **by design**; test that a revoked or expired code is refused instead.
- Two endpoints the inventory cannot classify (`GET /billing/plans`, `GET /admin/permissions`): read each handler, decide, and teach `scripts/endpoint-inventory.ts` the shape.

**Clinical**

- **Repeat alert for an unanswered escalation.** *Where:* `routes/observations.ts`. *How:* there is no long-running process on Vercel, so do it in the cron route (`GET /api/v1/internal/cron/reminders`, `routes/cron.ts`): find `EscalationAlert` rows with `acknowledgedAt` null older than N minutes, notify the same recipients again plus the ward's on-call doctor, and record `remindedAt` (new column) so each is repeated once per interval. Needs the owner to wire a caller (see Deployment in `CLAUDE.md`).
- **SMS call-out** for a high escalation. *How:* reuse the SMS provider behind OTP login (`services/`), behind an organisation setting written through `changeOrgSettings`; never put the patient's name in the SMS, only ward and bed.
- **Draft, signed and amended clinical notes.** *Where:* `routes/clinical-docs.ts`. *How:* a `status` column (`draft | signed | amended`), sign as a conditional `updateMany … where status = 'draft'` (`note:sign`), amend by a new row pointing at the old (`amendsId`, unique) — never edit a signed note, exactly as ledger reversals work.
- **Pre-operative assessment** on a surgical case. *How:* a `PreOpAssessment` row 1:1 with `SurgeryCase` (ASA grade, airway, fasting, consent), required before the sign-in phase in `routes/theatre.ts`.
- **Radiology:** report templates (a `ReportTemplate` table per modality, `imaging:report` to manage) and a PACS/DICOM link. PACS needs a server to talk to (Orthanc is the usual open-source one); the in-page viewer only shows exported images and says so.
- **Blood bank:** platelet and cryoprecipitate group rules (extend `lib/blood-compatibility.ts` and its unit test), component preparation, a storage temperature log, haemovigilance reporting.
- **Pharmacy:** a controlled-drug register (every movement of a scheduled drug signed by two people, a running balance checked by an integrity rule) and patient returns (through `lib/stock.ts`, never a direct write).

**Operations and finance**

- **Patient merge and duplicate detection.** *Where:* `routes/patients.ts`. *How:* find candidates by phone and name; a merge moves every child row (appointments, prescriptions via patient, invoices, admissions, observations, lab orders, imaging, reports) to the surviving id in one transaction, records the merge in `AuditLog`, and keeps the old `Patient.id` as an alias row so printed IDs still resolve.
- **Multi-branch clinics.** A `Branch` under `Organization`, a `branchId` on chambers, wards and theatres, and a branch filter on the boards. Large: every list query gains an optional branch scope.
- **Cashier shifts, reconciliation and credit notes.** *Where:* `routes/billing.ts`. A `CashierShift` (opened, counted, closed) that every payment records, and a credit note as a negative invoice line that never edits the original — then post both to the ledger as `importPayments` does.
- **HR:** gratuity (a yearly accrual posted to a new liability account), loans and advances (a balance repaid from payroll as another deduction in `writePayslips`), shift rosters (like the on-call rota, per ward).
- **Equipment:** spare parts as `InventoryItem`s drawn through `lib/stock.ts` against a repair, vendor contracts like supplier contracts, facility work orders.
- **Procurement:** supplier performance (on-time and short deliveries from `GoodsReceipt` against `expectedAt`), goods-in quality inspection before stock is received.
- **Notifications:** delivery, retry and idempotency (an outbox table written in the same transaction as the event, drained by the cron route).
- **Integrations:** HL7 v2 / ASTM for lab analysers, FHIR for exchange — each a separate project.

**Platform**

- **Android app.** Every module built since 2026-11-03 exists on the web only. `android/mydocbd` would need screens for each; the API is ready for them.
- **Automated UI tests.** There are none; `e2e/` has one Playwright spec. The browser checks in these entries were done by hand.

### 2026-11-11 10:47 (UTC+06:00) — Recovery room, on-call rota and answered escalations, budgets, tax certificate, supplier contracts; three leaks closed

**Who:** Claude Code (Claude Fable 5.2; the first half of the work on Claude Opus 5.5, before the owner switched models), asked by the owner (ResnDevs) · **Where:** `main`, in the commit that adds this entry

**Security — found while reaching unreached endpoints, each proved by removing the fix and watching a test fail**

- ✏️ **Modified** `backend/apps/api/src/routes/patients.ts` — `GET /reports/:id/file` checked the clinic and not the owner, so **a patient could read another patient's report** by its id. A patient is now narrowed to their own reports (`ownPatientNarrowing`).
- ✏️ **Modified** `backend/apps/api/src/routes/patients.ts` — `GET /avatars/:key` served **any uploaded file to anyone signed in, in any clinic**, a report or a film included. It now serves a key only if the caller's own clinic settings reference it (every avatar, logo and signature key is written there on upload), or the caller is the platform. `GET` and `POST /patients/:id/reports` no longer return `storageKey`.
- ✏️ **Modified** `backend/packages/db/prisma/schema.prisma`, ➕ **Added** migration `20261105010000_clinic_drugs_go_with_the_clinic` — `Drug.organizationId` was `ON DELETE SET NULL`, and null is the global catalogue: **deleting a clinic promoted its private drugs, names and prices, to every clinic**. The key now cascades.

**Features**

- ➕ **Added** `backend/apps/api/src/lib/aldrete.ts`; ✏️ **Modified** `routes/theatre.ts` — the **recovery room**: `POST /theatre/cases/:id/recovery` (once, from a completed operation, with a named handover), `…/recovery/scores` (Modified Aldrete), `…/recovery/discharge` (ward or home only on a latest score of 9 or more; critical care at any score; once).
- ✏️ **Modified** `routes/observations.ts` — an escalation is now a record (`EscalationAlert`): the admitting doctor **and whoever is on call for the ward** are notified; `GET /observations/escalations`, `POST …/:id/acknowledge` (held to `encounter:create`; once); the board shows an open escalation. The **on-call rota**: `GET`/`POST /wards/:id/on-call`, `DELETE /wards/:id/on-call/:entryId` (`ward:administer`; this clinic's doctors only).
- ✏️ **Modified** `routes/ledger.ts` — **budgets**: `PUT /ledger/budgets` (month by month, income and expense accounts, whole clinic or one cost centre), `GET /ledger/budgets`, `GET /ledger/budgets/report` (budget against actual, variance, percent used).
- ✏️ **Modified** `routes/hr.ts` — the **salary and tax deducted certificate**: `GET /hr/employees/:id/tax-certificate` and `GET /me/tax-certificate`, from approved payroll only.
- ✏️ **Modified** `routes/procurement.ts` — **supplier contracts**: `GET`/`POST /procurement/contracts`, `POST …/:id/end`; no two running at once for a supplier and item (advisory lock), and **no order to that supplier, drafted or accepted from a quote, above the contract price** while it runs.
- ➕ **Added** migration `20261105000000_recovery_escalation_budgets_contracts` — `RecoveryRecord`, `RecoveryScore`, `EscalationAlert`, `WardOnCall`, `Budget`, `SupplierContract`, with hand-written CHECK constraints and the `Budget_one_per_line` unique index (a null cost centre counts as one).
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — four rules (31 in all): `recovery-discharge-met-criteria`, `escalation-matches-its-observation`, `order-within-contract`, `budget-in-its-clinic`.
- ✏️ **Modified** `frontend/apps/web/src/pages/shared/TheatrePage.tsx` (recovery panel), `CriticalCarePage.tsx` (escalations card, on-call rota, open-escalation badge), `ProcurementPage.tsx` (Contracts tab), `HrPage.tsx` and `MyHrPage.tsx` (certificate), `pages/admin/LedgerPage.tsx` (Budgets tab); ➕ **Added** `components/TaxCertificate.tsx` (prints from its own window: the app's print stylesheet hides the portal).
- ✏️ **Modified** `frontend/apps/web/src/pages/shared/ImagingPage.tsx` — someone without `imaging:read` was shown "No imaging ordered yet"; the page now says they may not look.

**Tests**

- ✏️ **Modified** `backend/tests/db/cross-tenant.test.ts` — **339 cases (was 310)**: every new endpoint, and by hand the routes with no ordinary near control (report files, extraction, the AI assistant and scribe, slots by doctor, image upload, payroll preparation, payment import and period close, blood expiry, settings, theme and flags, drug aggregates, creates). The harness now registers multipart and the AI routes. **Isolation coverage 331 of 369 endpoints (was 285 of 353); 38 unreached (was 68).**
- ✏️ **Modified** `theatre.test.ts` (9), `observations.test.ts` (10), `ledger.test.ts` (19), `hr.test.ts` (18), `procurement.test.ts` (16), `record-ownership.test.ts` (21), `organization-delete.test.ts` (3), `integrity-check.test.ts`; ➕ **Added** `tests/unit/aldrete.test.ts` (3).
- 🔎 **Diagnosed**, ✏️ **Modified** `ledger.test.ts`, `hr.test.ts` — two ledger tests **failed only between 00:00 and 06:00 Dhaka**: the helpers built "today" in UTC while the ledger judges it in the clinic's time zone, so a close "through today" was really through yesterday. The helpers use clinic time now. Test fault, not a code fault.
- 🔎 **Diagnosed**, ✏️ **Modified** `routes/procurement.ts` — the contract check first read the clinic's date through the global Prisma client **inside** a transaction; the pool holds one connection, so every order hung to the five-second timeout. Caught by the suite before it shipped; it reads through the transaction now.

**Documents**

- ➕ **Added** `CHANGE_HISTORY.md` (this file) and `AGENTS.md` (pointer to it and to `CLAUDE.md`).
- ✏️ **Modified** `CLAUDE.md` (555 endpoints; the one-connection pool and the nullable-tenant-key traps; the change-history rule), `README.md`, `docs/COMPLETION-PLAN.md`, `docs/feature-status.md`, `docs/testing.md`, `docs/tenant-isolation-audit.md` (defects 7 and 8); regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md`.

- ✅ **Verified** — `npx tsc --noEmit` for the API and the web app, and the explicit check of `scripts/`, `packages/db` and `tests/`: **0 errors**. `npm test`: **101 passed**. `npm run test:db` on the scratch database: **541 passed**, also run inside the 00:00–06:00 window. `check-rbac`, `check-roles-api`, `check-route-guards`, `check-guard-parity` (168 mappings), `check-body-validation`: all pass. `prisma migrate diff`: **no difference**. Mutation checks: **every new guard removed in turn and its test watched failing** (39 mutations); one survivor, the contract lock, got a held-lock test that kills it. Every new screen used in the browser against the scratch database.
- ⚙️ **Config (owner's machine, outside this repo)** — started Docker Desktop and the `backend-postgres-1` container (the scratch database had stopped). On the **scratch database only**: seeded a few rows for the browser checks, and deleted 965 drugs left in the global catalogue by earlier test runs through the defect above.
- ⚠️ **Notes**
  - ⚠️ **Production may already hold a deleted clinic's drugs in the global catalogue.** Code cannot tell them from real entries. The owner should read `SELECT name, manufacturer FROM "Drug" WHERE "organizationId" IS NULL AND "medexBrandId" IS NULL` on production and remove what was a clinic's own.
  - ⚠️ Still blocked: production schema drift and the integrity checker on production. The Supabase connector in this session is signed in to another account (it lists `twin-queen` and `vowly`, not this database).
  - ⚠️ Not built: tender committee and sealed bids, the employer's withholding return, a PACS/DICOM link, NEWS2 on SpO2 scale 2, a surgeon double-booking check, physical stock counts with approval (`stockcount:*` is unused). `docs/feature-status.md` has the full list per module.
  - ⚠️ The recovery record, the escalation workflow and the tax certificate need review by a clinician and an accountant before they are relied on.

### 2026-11-04 — History before this file

**Who:** resndevs (commits authored with Claude Code) · **Where:** `main`, 285 commits up to `4760e2d`

This file starts on 2026-11-11. Everything before it is in `git log`; the fourteen most recent commits, for orientation:

- `4760e2d` 2026-11-04 — implants, infusions and escalation, quotations and returns, payroll bank file and income tax, cost centres and bank reconciliation, image viewer
- `222edb0` 2026-11-04 — procurement, and the second pass over every module
- `afb01dc` 2026-11-03 — theatre schedule with the surgical safety checklist, NEWS2 observation charts
- `03782f0` 2026-11-03 — blood bank: units from collection to transfusion
- `77621d7` 2026-11-03 — HR pages, tenant isolation proof and integrity rules for HR and payroll
- `70a524e` 2026-11-03 — employees, attendance, leave and payroll that posts to the ledger
- `6491c0e` 2026-11-03 — a general ledger with balanced journals, reversals and period close
- `4f706c6` 2026-11-03 — imaging orders from request to signed report
- `a3cd27d` 2026-11-03 — equipment register, service schedule, faults and repairs
- `0d5b0f0` 2026-11-03 — batches with expiry, first-expiry-first-out dispensing, a stock ledger
- `2d4d669` 2026-11-02 — concurrent writes to organisation settings erased each other
- `17c2f4c` 2026-10-30 — a lab order creates its items, so panels expand and orders bill
- `6a323b8` 2026-10-30 — clinics with admissions or appointments could not be deleted
- `c685d80` 2026-10-30 — requests arriving together decided on the same stale read

- ⚠️ **Notes** — the defects those commits fixed, each with how it was proved, are in `docs/COMPLETION-PLAN.md` ("What was fixed, with proof") and `docs/tenant-isolation-audit.md`.
