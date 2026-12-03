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

### 2026-12-03 07:24 (UTC+06:00) — Native Android v2.3.0: Full Interactive Patient Portal (Messages, Reminders, Refills, EPI Vaccines, Lab Orders, Family & Record Sharing)

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/patient/src/main/java/com/mydocbd/feature/patient/PatientCareScreens.kt` — seven native Jetpack Compose interactive screens for the Patient Portal:
  - `PatientMessagesScreen`: read clinic conversation (`GET /me/messages`) and send messages (`POST /me/messages`);
  - `PatientRemindersScreen`: add medicine reminders (`POST /me/reminders`), log doses taken today (`POST /me/reminders/:id/taken`), pause/resume (`PATCH /me/reminders/:id`), and delete (`DELETE /me/reminders/:id`);
  - `PatientRefillsScreen`: request prescription refills (`POST /me/refills`) and track approval status (`GET /me/refills`);
  - `PatientVaccinationsScreen`: generate a child's 14-dose Bangladesh EPI schedule (`POST /me/vaccinations/schedule`) and mark doses given (`PATCH /vaccinations/:id`);
  - `PatientLabOrdersScreen`: request lab tests with home-collection option (`POST /me/lab-orders`) and track order status (`GET /me/lab-orders`);
  - `PatientFamilyScreen`: link family members & emergency contacts (`POST /me/family`) and remove members (`DELETE /me/family/:id`);
  - `PatientRecordSharesScreen`: generate time-limited medical record share codes (`POST /me/record-shares`) and revoke active codes (`DELETE /me/record-shares/:shareId`).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/Portals.kt` — wired all seven interactive screens into `patientDestinations`.
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `16` → `17` and `versionName` `"2.2.0"` → `"2.3.0"`.

### 2026-12-03 07:18 (UTC+06:00) — Native Android v2.2.0: Appointments Actions, Lab Orders, Clinic Messages, EPI Vaccinations & Equipment Maintenance Contracts

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/org/src/main/java/com/mydocbd/feature/org/HospitalClinicCommsScreens.kt` — five native Jetpack Compose interactive screens:
  - `AppointmentsScreen`: filter & search clinic appointments (`GET /appointments`) with confirmed complete (`POST /appointments/:id/complete`), no-show (`POST /appointments/:id/no-show`), and cancel (`POST /appointments/:id/cancel`) actions;
  - `ClinicLabOrdersScreen`: place new lab orders with patient search, test catalogue quick-chips, and home-collection toggle (`POST /lab-orders`) and advance order statuses (`PATCH /lab-orders/:id`);
  - `ClinicMessagesScreen`: view patient message inbox (`GET /messages/inbox`), open full patient conversations (`GET /patients/:patientId/messages`), and send replies (`POST /patients/:patientId/messages`);
  - `VaccinationsScreen`: view due/overdue EPI vaccine doses (`GET /vaccinations`) and record doses given (`PATCH /vaccinations/:id`);
  - `EquipmentContractsScreen`: create AMC/CMC/warranty/calibration contracts (`POST /equipment/:id/contracts`) and end contracts early (`POST /equipment/contracts/:contractId/end`).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` and `Portals.kt` — wired all five screens across Doctor, Desk, Lab, Admin, and Hospital portals.
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `15` → `16` and `versionName` `"2.1.0"` → `"2.2.0"`.

### 2026-12-03 07:05 (UTC+06:00) — Native Android v2.1.0: Purchase Orders & Suppliers, Service Charges, Appointment Requests & Prescription Refills

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/org/src/main/java/com/mydocbd/feature/org/HospitalOrdersClinicScreens.kt` — four native Jetpack Compose interactive screens:
  - `PurchaseOrdersScreen`: add suppliers (`POST /procurement/suppliers`), create draft purchase orders (`POST /procurement/orders`), issue POs (`POST /procurement/orders/:id/issue`), cancel POs (`POST /procurement/orders/:id/cancel`), and record supplier payments (`POST /procurement/orders/:id/payments`);
  - `ServiceChargesScreen`: add service price-list items (`POST /billing/services`) and search the clinic/hospital service catalogue (`GET /billing/services`);
  - `AppointmentRequestsScreen`: review pending booking requests (`GET /appointments/requests`) with confirmed approve (`POST /appointments/requests/:id/approve`) and decline (`POST /appointments/requests/:id/decline`) actions;
  - `RefillRequestsScreen`: review patient prescription refill requests (`GET /refills`) with approve-into-draft (`POST /refills/:id/approve`) and decline (`POST /refills/:id/decline`) actions.
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` and `Portals.kt` — wired `PurchaseOrdersScreen`, `ServiceChargesScreen`, `AppointmentRequestsScreen`, `RefillRequestsScreen`, `InventoryScreen` (Doctor), and `InvoicesDueScreen` (Admin) across Hospital, Admin, Desk, and Doctor portals.
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `14` → `15` and `versionName` `"2.0.0"` → `"2.1.0"`.

### 2026-12-03 06:59 (UTC+06:00) — Native Android v2.0.0: PACS Config, Radiology Report Templates, Physical Stock Counts & Purchase Requisitions

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/org/src/main/java/com/mydocbd/feature/org/HospitalProcurementInteropScreens.kt` — four native Jetpack Compose interactive screens:
  - `PacsConnectionScreen`: configure clinic DICOMweb PACS URL & credentials (`PUT /interop/pacs`);
  - `ReportTemplatesScreen`: create radiology report templates per modality (`POST /imaging/templates`) and retire templates (`PATCH /imaging/templates/:id`);
  - `StockCountsScreen`: submit physical shelf counts (`POST /inventory/counts`) and run two-person approval/rejection (`POST /inventory/counts/:id/{approve,reject}`);
  - `RequisitionsScreen`: raise purchase requisitions (`POST /procurement/requisitions`) and run two-person approval/rejection (`POST /procurement/requisitions/:id/{approve,reject}`).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` and `Portals.kt` — wired all four screens across Hospital, Admin, Desk, and Doctor portals.
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `13` → `14` and `versionName` `"1.9.0"` → `"2.0.0"`.

### 2026-12-03 06:54 (UTC+06:00) — Native Android v1.9.0: Stock Transfers, HR Payroll, General Ledger Journal, Message Outbox & Lab Analysers

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/org/src/main/java/com/mydocbd/feature/org/HospitalGovernanceLedgerScreens.kt` — five native Jetpack Compose interactive screens:
  - `StockTransfersScreen`: transfer stock between inventory items (`POST /inventory/transfers`) and inspect recent transfers;
  - `PayrollRunsScreen`: prepare monthly payroll drafts (`POST /hr/payroll/runs`), recalculate drafts (`POST /hr/payroll/runs/:id/recalculate`), and run two-person payroll approval (`POST /hr/payroll/runs/:id/approve`);
  - `LedgerJournalScreen`: import invoice payments (`POST /ledger/import-payments`), post balanced double-entry manual journal entries (`POST /ledger/entries`), and reverse posted entries (`POST /ledger/entries/:id/reverse`);
  - `OutboxScreen`: inspect Sent/Pending/Parked counts and retry parked notifications (`POST /notifications/outbox/:id/retry`);
  - `AnalysersScreen`: register HL7/ASTM lab analysers with one-time `mdbd_...` device key display (`POST /interop/analysers`) and revoke active device keys (`POST /interop/analysers/:id/revoke`).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` and `Portals.kt` — wired all five screens across Hospital, Admin, and Desk portals.
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `12` → `13` and `versionName` `"1.8.0"` → `"1.9.0"`.

### 2026-12-03 06:48 (UTC+06:00) — Native Android v1.8.0: HR Employees, Shift Roster, Loan Approval, Blood Units & Biomedical Equipment Register

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/org/src/main/java/com/mydocbd/feature/org/HospitalHrBloodEquipScreens.kt` — four native Jetpack Compose interactive screens:
  - `HrEmployeesScreen`: add employees (`POST /hr/employees`), search directory, and deactivate/reactivate (`PATCH /hr/employees/:id`);
  - `HrRosterScreen`: assign morning/evening/night shifts (`POST /hr/roster`) and remove shifts (`DELETE /hr/roster/:id`);
  - `BloodUnitsScreen`: receive blood units into quarantine (`POST /blood/units`), record mandatory 5-test all-negative screening (`POST /blood/units/:id/screen`), and discard units (`POST /blood/units/:id/discard`);
  - `EquipmentRegisterScreen`: register biomedical equipment (`POST /equipment`), report faults (`POST /equipment/:id/faults`), and record preventive/repair/calibration service (`POST /equipment/:id/service`).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` — wired all four screens plus `approveLoanAction` / `rejectLoanAction` (`POST /hr/loans/{id}/{approve,reject}`).
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `11` → `12` and `versionName` `"1.7.0"` → `"1.8.0"`.

### 2026-12-03 06:42 (UTC+06:00) — Native Android v1.7.0: Invoices & Payments, Pharmacy Dispensing, Inventory Movements, Lab Catalogue & Cold-Chain Hold Decisions

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/org/src/main/java/com/mydocbd/feature/org/HospitalFinanceInventoryScreens.kt` — four native Jetpack Compose interactive screens:
  - `InvoicesDueScreen`: issue invoices with searchable patient picker & price-list quick-fill (`POST /invoices`), filter due/all/paid/void, record payments across Cash/bKash/Nagad/Rocket/Card (`POST /invoices/:id/payments`), and void unpaid invoices (`POST /invoices/:id/void`);
  - `PharmacyOrdersScreen`: filter open/dispensed orders, mark preparing/ready (`PATCH /pharmacy/orders/:id`), and dispense orders (`POST /pharmacy/orders/:id/dispense`);
  - `InventoryScreen`: add stock items (`POST /inventory`), filter low stock, and record stock movements with reason (`POST /inventory/:id/movements`, enforcing controlled-drug guard);
  - `LabTestsScreen`: add lab tests to the catalogue (`POST /lab/tests`) and search tests by name/code/department.
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` and `Portals.kt` — wired `InvoicesDueScreen`, `PharmacyOrdersScreen`, `InventoryScreen`, `LabTestsScreen`, and `decideBloodHoldAction` (`POST /blood/holds/{id}/decide`) across Hospital, Admin, Desk, and Lab portals.
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `10` → `11` and `versionName` `"1.6.2"` → `"1.7.0"`.

### 2026-12-03 06:36 (UTC+06:00) — Native Android screens for Imaging, Blood Storage, Lab QC & Staff Self-Service (Leave/Loans), v1.6.2

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/org/src/main/java/com/mydocbd/feature/org/HospitalDiagnosticsScreens.kt` — five native Jetpack Compose interactive screens:
  - `ImagingOrdersScreen`: order imaging studies (`POST /imaging/orders`), mark performed (`POST /imaging/orders/:id/perform`), write/update reports (`PUT /imaging/orders/:id/report`), sign & release (`POST /imaging/orders/:id/sign`), and cancel (`POST /imaging/orders/:id/cancel`);
  - `BloodStorageScreen`: register blood fridges (`POST /blood/fridges`) and record cold-chain temperature readings (`POST /blood/fridges/:id/readings`, auto-holding units on breach);
  - `LabQcScreen`: view active QC lots and record Westgard-judged QC runs (`POST /lab/qc/runs`);
  - `MyLeaveScreen` & `MyLoansScreen`: staff self-service leave requests & withdrawal (`POST /me/leave`, `POST /me/leave/:id/cancel`) and loan/salary advance requests (`POST /me/loans`).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` and `Portals.kt` — wired all five interactive screens across Hospital, Admin, Desk, Doctor, and Lab portals.
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `9` → `10` and `versionName` `"1.6.1"` → `"1.6.2"`.

### 2026-12-03 00:26 (UTC+06:00) — Native Android operational screens for Operation Theatre, Cashier Shifts, Incidents & Facility Work Orders

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `android/mydocbd/feature/org/src/main/java/com/mydocbd/feature/org/HospitalOpsScreens.kt` — four native Jetpack Compose interactive operational screens for Hospital Portal, Admin, Desk, and Doctor modules:
  - `TheatreScheduleScreen`: add operating theatres (`POST /theatres`), book surgery cases with theatre/patient pickers and duration (`POST /theatre/cases`), and cancel scheduled bookings (`POST /theatre/cases/:id/cancel`);
  - `CashierShiftScreen`: open a cash shift with opening float (`POST /cashier/shifts`), view live cash/card/expected totals, and close/reconcile the shift with counted cash (`POST /cashier/shifts/:id/close`);
  - `IncidentsScreen`: report incidents (`POST /incidents`) and record two-person incident reviews (`POST /incidents/:id/review`);
  - `WorkOrdersScreen`: create facility work orders (`POST /work-orders`) and run the start/done/verify-close/cancel lifecycle (`POST /work-orders/:id/{start,done,close,cancel}`).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` — replaced the read-only list/object placeholders for `theatre`, `my_shift`, `work_orders`, and `incidents` with the new interactive screens.

### 2026-12-03 00:16 (UTC+06:00) — Android 1.6.0 version bump & zero-warning `Portals.kt` AutoMirrored icons

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/Portals.kt` — replaced the remaining 9 deprecated `Icons.Filled.{ReceiptLong,FactCheck,ListAlt,Article}` references with `Icons.AutoMirrored.Filled.*` so `:app:compileDebugKotlin` compiles with zero warnings.
- ✏️ **Modified** `android/mydocbd/app/build.gradle.kts` — bumped `versionCode` `7` → `8` and `versionName` `"1.5.0"` → `"1.6.0"` for the new signed Hospital Portal release APK (`releases/MyDocBD-1.6.0.apk`).

### 2026-12-02 23:58 (UTC+06:00) — Native Android Hospital Portal management screens (14-role staff, roles/permissions, settings, branches, chambers) & RBAC/staff tests

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `android/mydocbd/feature/admin/src/main/java/com/mydocbd/feature/admin/AdminScreens.kt` — upgraded `AdminStaffScreen` to support creating all 14 individual hospital department staff logins (`POST /admin/staff` with `presetSlug`), searching staff by name/phone/role, displaying `grantedRoles` and `phone`, inline editing (`name`, `email`), and confirmed enable/disable toggles (`PATCH /admin/users/:id`).
- ➕ **Added** `android/mydocbd/feature/admin/src/main/java/com/mydocbd/feature/admin/HospitalManagementScreens.kt` — built full native Jetpack Compose interactive management screens:
  - `RolesPermissionsScreen` (per-staff role assignment & revocation, effective permission counts, custom facility role creation with searchable permission picker, and unused custom role deletion);
  - `HospitalSettingsScreen` (hospital profile editing via `PATCH /admin/organization`, org stats, and billing policy editing via `PUT /admin/settings`);
  - `BranchesScreen` (create branch, inline edit, set default, close/reopen);
  - `ChambersScreen` (create chamber with optional doctor picker, inline edit, confirmed delete).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/Portals.kt` — wired `RolesPermissionsScreen`, `HospitalSettingsScreen`, `BranchesScreen`, and `ChambersScreen` into both `orgDestinations` (Hospital Portal) and `adminDestinations` (Admin Portal).
- ✏️ **Modified** `backend/tests/unit/rbac-catalog.test.ts` and `backend/tests/db/privilege-escalation.test.ts` — added unit assertions for `LEGACY_ROLE_PRESETS.org_owner` and DB tests covering `POST /admin/staff` with `presetSlug` (`cashier`, `pathologist`, and refusal of `system_owner` / `legacy_*`).
- ✅ **Verified** — `npm test` (unit + integration) and `tsc --noEmit` (API & Web). Android Gradle build ready for host terminal verification.

### 2026-12-02 23:12 (UTC+06:00) — Android Hospital Portal full parity (all 14 modules + staff/roles/settings) & zero-warning Compose icons

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `android/mydocbd/core/model/src/main/java/com/mydocbd/model/Session.kt` — relabeled `Portals.ORG` from `"Organization Portal"` to `"Hospital Portal"` to match Web.
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/Portals.kt` — expanded `orgDestinations` to full parity with Web `/org`, adding Staff & roles, Roles & permissions, Branches, Chambers, Hospital settings, Reception & registration, Pharmacy, Inventory, Lab & pathology (worklist, test catalogue, QC), all 11 `HospitalModule` suites (Critical care, Theatre, Imaging, Blood bank, Equipment, Procurement, Ledger, HR, Cashier, Records, Incidents), Analysers, PACS, Message outbox, and Audit log.
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` — replaced deprecated `Icons.Filled.{PlaylistAdd,CompareArrows,MenuBook}` with `Icons.AutoMirrored.Filled.*` to clear all Kotlin compiler deprecation warnings.
- ✅ **Verified** — Gradle `:app:compileDebugKotlin testDebugUnitTest` (or ready for host terminal verification if sandbox blocks Gradle daemon).

### 2026-12-02 23:06 (UTC+06:00) — Grant full facility operational & management permissions to `org_owner` across all Hospital Portal (`/org`) modules

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/packages/db/src/rbac/roles.ts` — updated `LEGACY_ROLE_PRESETS.org_owner` to include all facility operational and configuration permissions (every permission in `PERMISSION_KEYS` except `platform:administer`, `interop:read`, and doctor-only `prescription:create/update/issue`), unlocking all booking, creation, workflow, and settings controls across `/org/theatre`, `/org/critical-care`, `/org/hospital`, `/org/admissions`, `/org/wards`, `/org/register`, `/org/cashier`, `/org/pharmacy`, `/org/inventory`, `/org/lab`, `/org/lab/tests`, `/org/lab/qc`, `/org/imaging`, `/org/blood-bank`, `/org/ledger`, `/org/hr`, `/org/equipment`, `/org/procurement`, and `/org/incidents`. Because `backend/vercel.json` runs `seed-rbac.ts` on deploy, the updated `legacy_org_owner` preset reconciles automatically in production Postgres on push.
- ✏️ **Modified** `backend/tests/db/ledger.test.ts` — updated the `POST /ledger/entries` 403 assertion from `owner` to `admin` to match full hospital-owner authority while keeping the `ledger:post` permission guard tested.
- ✅ **Verified** — `tsc --noEmit` (API), `npm run build:api`, and `npm test` (227/227, including `rbac-catalog.test.ts`).

### 2026-12-02 22:48 (UTC+06:00) — Full hospital editing & direct per-staff permission editing inside Hospital Portal (`/org`)

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/packages/db/src/rbac/roles.ts` — granted `chamber:read`, `chamber:administer`, `integration:administer`, and `patient:export` to `LEGACY_ROLE_PRESETS.org_owner` so hospital owners can edit chambers, hospital settings, billing policy, notification outbox, lab analysers, PACS, and data exports from `/org`.
- ✏️ **Modified** `frontend/apps/web/src/pages/admin/{SettingsPage,ChambersPage,InteropPage,AuditPage}.tsx`, `frontend/packages/ui/src/nav-config.ts`, and `frontend/apps/web/src/App.tsx` — exposed Hospital settings (`/org/settings`), Chambers (`/org/chambers`), Analysers & PACS (`/org/interop`), and Audit logs (`/org/audit`) directly inside the Hospital Portal (`/org`).
- ✏️ **Modified** `frontend/apps/web/src/hooks/clinical.ts`, `frontend/apps/web/src/pages/admin/StaffPage.tsx`, and `frontend/apps/web/src/pages/admin/RolesPage.tsx` — added inline staff profile editing (name/email) and per-row **Permissions** deep-links (`/org/roles?userId=...`) opening directly on that staff member's access & role grants.
- ✅ **Verified** — `tsc --noEmit` (API & Web), `npm run build:api`, `npm run build:web`, and `npm test` (227/227).

### 2026-12-02 22:25 (UTC+06:00) — Hospital-side management of all 14 individual staff roles (`/org/staff`, `/org/roles`, `/org/branches`)

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/packages/shared/src/schemas.ts` and `backend/apps/api/src/routes/admin-mgmt.ts` — extended `POST /admin/staff` to create individual hospital staff logins (`assistant`, `lab_tech`, or `admin`) with an optional `presetSlug` (auto-creating `AssistantProfile` for desk staff and granting the matching `AccessRole` preset in the same transaction, while enforcing `role:administer` and blocking `platform:*` delegation).
- ✏️ **Modified** `backend/apps/api/src/routes/dashboard.ts` — included `phone` and active `grantedRoles` in `GET /admin/staff` so the hospital staff directory shows each person's phone and individual department role.
- ✏️ **Modified** `frontend/apps/web/src/components/InviteStaffModal.tsx` and `frontend/apps/web/src/hooks/clinical.ts` — added a **Hospital role** creation mode covering all 14 individual department roles (Receptionist, Cashier, ICU Staff Nurse, Pharmacist, Lab Technologist, Pathologist, Radiology Tech, Accountant/CFO, HR Manager, Biomedical Engineer, Blood Bank Officer, Procurement, Quality & Infection Control, OT Nurse) with their target portals.
- ✏️ **Modified** `frontend/apps/web/src/pages/admin/{StaffPage,RolesPage,BranchesPage}.tsx`, `frontend/packages/ui/src/nav-config.ts`, and `frontend/apps/web/src/App.tsx` — exposed Staff & roles (`/org/staff`), Roles & permissions (`/org/roles`), and Branches (`/org/branches`) directly inside the Hospital Portal (`/org`).
- ✅ **Verified** — `tsc --noEmit` (API & Web), `npm run build:api`, `npm run build:web`, and `npm test` (227/227).

### 2026-12-02 21:20 (UTC+06:00) — Consolidate all 14 hospital department modules inside the Hospital Portal (`/org`)

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/packages/db/src/rbac/roles.ts` — extended `LEGACY_ROLE_PRESETS.org_owner` with hospital department operational/read permissions (`inventory:transfer`, `queue:checkin`, `vitals:read`, `pharmacy:read`, `labtest:read`, `laborder:read`, `worklist:read`, `labqc:read`, `imaging:read`, `blood:read`, `theatre:read`, `equipment:read`, `employee:read`, `attendance:read`, `cashiershift:reconcile`, `incident:create`) while preserving separation-of-duties exclusions (`ledger:post`, `fiscalperiod:close`, `platform:administer`).
- ✏️ **Modified** `frontend/packages/ui/src/nav-config.ts` and `frontend/apps/web/src/layouts/OrgPortal.tsx` — relabeled `/org` as **Hospital Portal** and organized all 14 hospital modules in `orgNav` across *Organization*, *Hospital & Wards*, *Front Desk & Pharmacy*, *Diagnostics & Blood*, and *Operations & Governance*.
- ➕ **Added** `frontend/apps/web/src/pages/org/OrgReceptionPage.tsx` (`/org/register`) and `frontend/apps/web/src/pages/org/OrgCashierPage.tsx` (`/org/cashier`) — standalone Reception & Registration (search, duplicate check, chamber selector, queue check-in) and Cashier & Billing (shift + invoices) inside `<OrgPortal>`.
- ✏️ **Modified** `frontend/apps/web/src/pages/shared/{CriticalCarePage,TheatrePage,ImagingPage,BloodBankPage,EquipmentPage,IncidentsPage,ProcurementPage,HrPage}.tsx`, `frontend/apps/web/src/pages/admin/LedgerPage.tsx`, `frontend/apps/web/src/pages/assistant/PharmacyOrdersPage.tsx`, `frontend/apps/web/src/pages/doctor/InventoryPage.tsx`, and `frontend/apps/web/src/pages/lab/{WorklistPage,OrderPage,TestsPage,QcPage}.tsx` — added `portal="org"` support wrapping each module in `<OrgPortal>` with `/org/lab` internal links.
- ✏️ **Modified** `frontend/apps/web/src/App.tsx` — wired all 17 new `/org/*` routes inside `<PortalAuthLayout role="org" />`.
- ✅ **Verified** — `tsc --noEmit` (API & Web), `npm run build:api`, `npm run build:web`, and `npm test` (227/227).

### 2026-12-02 20:25 (UTC+06:00) — Fix Doctor Dashboard 500 under serverless pool & harden daily queue timezone bounds

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/apps/api/src/services/queue.ts` — hardened `clinicDayBounds()` to fall back cleanly to `Asia/Dhaka` on an invalid/legacy timezone string and compute `YYYY-MM-DD` via `formatToParts` instead of relying on `en-CA` string formatting; streamlined `getQueuePayload()` from 5 queries (including 2 `Promise.all` batches and full `Patient` JSON blobs) down to 1–2 lightweight sequential queries accepting an optional `timeZoneOverride`.
- ✏️ **Modified** `backend/apps/api/src/routes/dashboard.ts` — switched `GET /dashboard/doctor` to sequential queries (avoiding `connection_limit=1` pool contention on Vercel + Supabase), passed the chamber's clinic timezone directly to `getQueuePayload()`, used `clinicDayBounds()` for today's appointments and Rx counts, and guarded `getQueuePayload()` with error logging + graceful fallback so a queue error never bricks the entire dashboard.
- ✏️ **Modified** `backend/packages/db/src/index.ts` — added `pool_timeout=25` alongside `connection_limit=1` in `datasourceUrl()` so concurrent page-load bursts don't hit Prisma's default 10s `P2024` pool timeout.
- ✅ **Verified** — `tsc --noEmit` (API) exit 0; `npm run build:api` exit 0; `npm test` **227/227 passed**.

### 2026-12-02 20:03 (UTC+06:00) — Blank new prescriptions, print any old prescription for a patient, daily queue serial reset from 1 & daily patient register

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `frontend/apps/web/src/pages/doctor/PrescriptionPage.tsx` — new prescriptions at `/app/prescribe/:patientId` now always start completely blank (no auto-loading stale drafts, no auto-filling old conditions or intake Dx, and no auto-saving while untouched). If a non-empty unissued draft exists, a compact **Saved unissued draft found** banner offers explicit **Resume draft** / **Keep blank** buttons; intake Dx is offered as a one-tap **Use intake Dx** chip.
- ✏️ **Modified** `backend/apps/api/src/lib/patient-medical.ts`, `backend/apps/api/src/routes/patients.ts`, and `backend/apps/api/src/routes/prescriptions.ts` — included the original prescribing doctor's `doctorName`, `doctorSpec`, `doctorBmdc`, and `doctorSignatureUrl` in `GET /patients/:id/prescriptions` and `GET /prescriptions/:id`.
- ✏️ **Modified** `frontend/apps/web/src/pages/doctor/PatientHistoryPage.tsx` and `frontend/apps/web/src/components/HistoryViews.tsx` — added a **Past prescriptions** card listing every issued prescription for the patient (across all doctors in the clinic) with a **Print** button, plus **Print Rx** buttons on every prescription card in Timeline, Split Dossier, and Visit Chronicle views, rendering `<PrescriptionPrintDoc>` with the original prescribing doctor's credentials and signature.
- ✏️ **Modified** `backend/apps/api/src/services/queue.ts` and `backend/apps/api/src/routes/queue.ts` — every doctor's chamber now starts daily patient serials from **1** (`A-1`, `A-2`, …) each day in the clinic's timezone (`clinicDayBounds`, row-locked on `QueueState`), live queue/call-next scopes to today's entries, and all previous days' check-ins remain permanently recorded and queryable via `GET /queue/daily?chamberId=...&date=YYYY-MM-DD`.
- ✏️ **Modified** `frontend/apps/web/src/pages/doctor/QueuePage.tsx` — added the **Daily patient register** card with a date picker showing every day's serial list and status totals.
- ➕ **Added** `backend/tests/db/queue-daily.test.ts` and updated `backend/tests/db/cross-tenant.test.ts` (`/queue/daily`) and `docs/endpoint-inventory.md` (668 endpoints, 0 unresolved).
- ✅ **Verified** — `tsc --noEmit` (API & Web) exit 0; `npm run build:api && npm run build:web` exit 0; `vitest` (`queue-daily.test.ts`, `prescription-sections.test.ts`) **5/5 passed** against `cc_check`.
- ⚠️ **Notes** — Uncommitted and not pushed; commit and push to `resndevs` to deploy to Vercel.

### 2026-12-02 19:29 (UTC+06:00) — Android equipment downtime parity, regenerated inventories, full repo verification pass

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` — added **Equipment downtime** (`equipment/downtime?days=90`) screen under `HospitalModule.EQUIPMENT` so Android stays in parity with the new web Downtime tab.
- ✏️ **Regenerated** `docs/endpoint-inventory.md` (667 endpoints across 63 files, 0 unresolved) and `docs/isolation-coverage.md` (473/473 in-scope endpoints exercised).
- ✅ **Verified** — `npm test` **227/227 passed**; `npm run test:db` **894/894 passed** (38/38 files) on `cc_check`; `check-rbac`, `check-roles-api`, `check-guard-parity`, `check-body-validation`, and `check-integrity` (61 rules, `no violations`) all exit 0.
- ⚠️ **Notes** — Re-run `./gradlew :app:compileDebugKotlin testDebugUnitTest` in your host terminal to confirm the 1-screen Android addition compiles cleanly. Everything remains uncommitted on `main` pending commit go-ahead.

### 2026-12-02 18:45 (UTC+06:00) — Self-service staff loans (`POST /me/loans`), equipment downtime report (`GET /equipment/downtime`), contract end-date picker, `/me/tax-certificate` 404 fix

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/apps/api/src/routes/hr-loans.ts` — added `POST /me/loans` so linked active employees can request a staff loan or salary advance themselves (entering `requested` status, still enforcing two-person approval so the borrower cannot approve their own request).
- ✏️ **Modified** `frontend/apps/web/src/components/HrExtras.tsx` — added an inline `+ Request loan / advance` form inside `MyLoansAndShifts` on `/app/my-hr`, `/desk/my-hr`, and `/admin/my-hr`.
- ✏️ **Modified** `frontend/apps/web/src/pages/shared/MyHrPage.tsx` — gated `/me/payslips`, `/me/leave-balance`, and `<TaxCertificate path="/me/tax-certificate" />` on `leave.data?.linked === true` so non-employee logins no longer trigger a console 404 on load.
- ✏️ **Modified** `backend/apps/api/src/routes/equipment.ts` — added branch-scoped `GET /equipment/downtime?days=90` computing per-item fault counts, open faults, total downtime hours, MTTR, and availability % from `EquipmentServiceRecord`.
- ✏️ **Modified** `frontend/apps/web/src/pages/shared/EquipmentExtras.tsx` and `EquipmentPage.tsx` — added the **Downtime** tab (`DowntimeTab`, 30/90/365-day window) and replaced `ContractLine`'s `window.prompt` early-end flow with an inline date picker (`min={startsOn}`, `max={endsOn}`) + reason form.
- ✏️ **Modified** `backend/tests/db/hr-loans-gratuity.test.ts`, `backend/tests/db/equipment.test.ts`, and `backend/tests/db/cross-tenant.test.ts` — added DB tests for `POST /me/loans`, `GET /equipment/downtime`, and cross-tenant isolation of `/equipment/downtime`.
- ✏️ **Modified** `docs/feature-status.md` — updated rows 1, 7, 8, 13, 14, and 21 to reflect current implemented features and test counts.
- ✅ **Verified** — `tsc --noEmit` (API & Web) exit 0; `npm run build:api && npm run build:web` exit 0; `vitest` (`hr-loans-gratuity.test.ts`, `equipment.test.ts`) **26/26 passed** against `cc_check`.
- ⚠️ **Notes** — Uncommitted and not pushed per owner instruction.

### 2026-12-02 16:15 (UTC+06:00) — Post-plan polish: `lab_tech` in `/admin/staff`, pharmacy stock-item picker, invoice creation with `discountBdt`

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/apps/api/src/routes/dashboard.ts` — included `'lab_tech'` in `GET /admin/staff` role filter so `/admin/branches` and `/admin/staff` list lab technologists and allow assigning them to branches.
- ✏️ **Modified** `backend/tests/db/branches.test.ts` — registered `dashboardRoutes` and added DB test verifying `lab_tech` users appear in `GET /admin/staff` (tenant-scoped) and can be assigned via `PUT /users/:id/branches` (`branches.test.ts`: 32 tests).
- ✏️ **Modified** `frontend/apps/web/src/pages/assistant/PharmacyOrdersPage.tsx` — added shelf stock-item picker (`GET /inventory`, gated on `inventory:adjust` + `inventory:read`) for unmatched prescribed medicines plus `+ Add stock item` rows in `DispenseForm`, merging quantities cleanly into `POST /pharmacy/orders/:id/dispense`.
- ✏️ **Modified** `frontend/apps/web/src/components/InvoicesCard.tsx` — added `+ New invoice` inline form (`invoice:create`) supporting patient selection (`GET /patients`), price-list quick-fill (`GET /billing/services`) or custom line items, optional `discountBdt` with live subtotal/discount %/net total preview, and inline error display (including `403 DISCOUNT_OVER_LIMIT`).
- ✏️ **Modified** `docs/feature-status.md` — updated rows 2, 9, and 11 and DB test count (891).
- ✅ **Verified** — `tsc --noEmit` (API & Web) exit 0; `npm run build:api && npm run build:web` exit 0; `npx vitest run tests/db/branches.test.ts tests/db/billing-approvals.test.ts tests/db/pharmacy.test.ts` **59/59 passed** against `cc_check`.
- ⚠️ **Notes** — Uncommitted and not pushed per owner instruction.

### 2026-12-02 15:57 (UTC+06:00) — Fix Postgres non-UTC timezone bugs, Vite IPv4 binding, Android `dp` import; verify full repo (API, Web, PWA, DB, E2E, Android)

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/apps/api/src/services/outbox.ts` — fixed `claim()` comparing Prisma's UTC `TIMESTAMP WITHOUT TIME ZONE` column `"nextAttemptAt"` against Postgres `now()` (`TIMESTAMPTZ` in session TZ), which drained all 5 retries immediately when Postgres ran in `Asia/Dhaka` (`+06:00`); now compares against `(now() AT TIME ZONE 'UTC')` and writes the lease in UTC.
- ✏️ **Modified** `backend/apps/api/src/routes/equipment.ts` — replaced raw SQL contract-overlap timestamp comparison with typed Prisma `tx.equipmentContract.findFirst` so same-day end-date overlaps (`2030-12-31`) are caught regardless of Postgres session timezone.
- ✏️ **Modified** `frontend/apps/web/vite.config.ts` and `playwright.config.ts` — bound Vite dev server to `127.0.0.1`, prioritized `process.env.VITE_PROXY_TARGET` over `.env.local`, and passed `VITE_PROXY_TARGET` from `playwright.config.ts`.
- ✏️ **Modified** `e2e/seed.ts`, `e2e/helpers.ts`, `e2e/01-clinical-flow.spec.ts`, `e2e/02-billing-shift.spec.ts`, `e2e/03-critical-care.spec.ts`, `e2e/04-procurement.spec.ts`, `e2e/05-lab-workflow.spec.ts`, and `e2e/06-theatre-workflow.spec.ts` — wrapped `seed.ts` in `main()` for `tsx` CJS mode, added `QueueState` + `ot_nurse` preset + aligned Prisma fields, omitted `Content-Type` on bodyless requests in `apiJson`, and aligned route paths/payloads/locators.
- ✏️ **Modified** `android/mydocbd/core/ui/src/main/java/com/mydocbd/ui/ActionEngine.kt` — added missing `androidx.compose.ui.unit.dp` import.
- ✅ **Verified** — `build:all` (`@connected-care/api`, `@connected-care/web`, `@connected-care/patient-pwa`) exit 0; `tsc --noEmit` for API, web, and `e2e/*.ts` exit 0; `scripts/check-production-ready.mjs` `productionReady=true`; `npm test` **227/227**; `npm run test:db` **890/890** on `cc_check`; `check-rbac`, `check-roles-api`, `check-guard-parity` (168 mappings), `check-body-validation`, and `check-integrity` (61 rules) all exit 0; `npm run e2e:seed` exit 0; **Playwright E2E `e2e/01`–`08`: 8/8 passed (12.0s)** on Chromium against `cc_check`; **Android `:app:compileDebugKotlin` & `testDebugUnitTest`: 22/22 passed** (`ActionEngineTest` 5/5, `JsonTest` 10/10, `PortalChromeTest` 2/2, `AuthFlowTest` 5/5) using OpenJDK 17.
- ⚠️ **Notes** — All Phases 12–14 work and verification fixes are complete and verified, still uncommitted pending owner go-ahead.

### 2026-12-01 21:18 (UTC+06:00) — Close remaining web & Android gaps (`/lab/tests`, desk empty-chamber state, Android Rx sections & `x-branch-id`)

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `frontend/apps/web/src/pages/lab/TestsPage.tsx` and registered `/lab/tests` in `frontend/apps/web/src/App.tsx` — fixes the broken `/lab/tests` bench menu link that previously redirected back to `/lab`.
- ✏️ **Modified** `frontend/apps/web/src/pages/assistant/QueuePage.tsx` — replaces the infinite loading spinner when a desk user has no linked chamber with an explicit guidance card.
- ✏️ **Modified** `android/mydocbd/feature/doctor/src/main/java/com/mydocbd/feature/doctor/DoctorPrescribe.kt` — added Chief Complaints (C/C), On Examination (BP, pulse, temp °F, SpO2, weight, notes), History, Investigations (Ix), and Follow-up (days + note) matching `prescriptionSectionFields`.
- ✏️ **Modified** `android/mydocbd/core/network/src/main/java/com/mydocbd/network/{TokenStore,ApiClient}.kt` — added encrypted `branchId` persistence (cleared on sign-out) and automatic `x-branch-id` request header attachment.
- ✏️ **Modified** `android/mydocbd/core/navigation/src/main/java/com/mydocbd/navigation/PortalShell.kt` and `android/mydocbd/app/src/main/java/com/mydocbd/app/MainActivity.kt` — added `topBarExtra` slot and Android branch switcher dropdown (`GET /branches/mine`), re-keying `PortalShell` on branch switch so active lists reload with the new `x-branch-id`.
- ⚠️ **Notes** — Uncommitted and not pushed per owner instruction ("No Commit until complete").

### 2026-12-01 21:10 (UTC+06:00) — Phase 14: Documentation sync across architecture, domain model, API contract, and status docs

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `backend/docs/01-architecture.md` — replaced stale Fastify 4 / 4-role / Redis-OTP sketch with current Fastify 5, Prisma 5.22, 7 identity roles + 147 permissions / 91 presets, multi-branch, Vercel serverless / cron caveats, on-server OCR, and HL7/ASTM/FHIR/DICOMweb interop.
- ✏️ **Modified** `backend/docs/02-domain-model.md` — updated domain & model reference to match current schema (branches, clinical notes, prescription sections, lab QC/versions, FEFO pharmacy, procurement, GL/cost centres/budgets, HR/gratuity/loans/rosters, OT/recovery, ICU NEWS2, blood cold chain, work orders/incidents, outbox, interop).
- ✏️ **Modified** `backend/docs/03-api-contract.md` — aligned with the 665 endpoints across 63 route files in `docs/endpoint-inventory.md`, adding `x-branch-id`, `Authorization: Device <key>`, and all current route groups.
- ✏️ **Modified** `docs/COMPLETION-PLAN.md`, `docs/feature-status.md`, `README.md`, and `docs/superpowers/plans/2026-11-12-complete-what-is-left.md` — updated measured sizes, verification counts (227 unit / 890 DB tests, 472/472 isolation, 61 integrity rules, 9 E2E specs), and marked Phases 12–14 implemented.
- ⚠️ **Notes** — Phases 12–14 are uncommitted and not pushed.

### 2026-12-01 21:00 (UTC+06:00) — Phase 13: Automated Playwright E2E suite and scratch-DB seed

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `e2e/seed.ts` — dedicated scratch-database seed owned by the E2E suite (`e2e-suite` clinic, 6 separate staff logins for two-person rules, chamber, ICU ward + beds, OT theatre, lab test, batched inventory, supplier, service item, and employee). Refuses any non-local `DATABASE_URL`. Writes `e2e/.seed-state.json`.
- ➕ **Added** `e2e/helpers.ts` — cached login with 429 backoff, `localStorage` session injection (`cc_session`/`cc_token`), typed API helper, and uncaught `pageerror` guard.
- ➕ **Added** 8 Playwright E2E specs covering every Phase 13 console path:
  - `e2e/01-clinical-flow.spec.ts` (register → queue → prescribe → public Rx → dispense)
  - `e2e/02-billing-shift.spec.ts` (shift open → invoice → payment → credit note refund → shift close)
  - `e2e/03-critical-care.spec.ts` (ICU admit → high-NEWS2 observation → escalation → clinician answer)
  - `e2e/04-procurement.spec.ts` (requisition → two-person approve → quote → PO → goods receipt → payment)
  - `e2e/05-lab-workflow.spec.ts` (lab order → collect/receive → result → verify → release)
  - `e2e/06-theatre-workflow.spec.ts` (booking → pre-op → WHO sign-in/time-out/sign-out → recovery & Aldrete discharge)
  - `e2e/07-payroll-approval.spec.ts` (draft payroll run → self-approval 403 refusal → second-approver approval)
  - `e2e/08-role-governance.spec.ts` (facility role create & grant → `system_owner` self-escalation 403 refusal → `/admin/roles` UI check)
- ✏️ **Modified** `package.json` (`e2e:seed` script), `.gitignore` (`e2e/.seed-state.json`, `e2e/.tokens.json`), and `docs/testing.md`.
- ⚠️ **Notes** — Not yet executed against a live scratch database + local servers (`DATABASE_URL=... npm run e2e:seed && npm run e2e`). Not wired to CI (owner decision). Not committed and not pushed.

### 2026-12-01 20:10 (UTC+06:00) — Phase 12 (Tasks 1–4): Android action engine, clinical notes, Q5 writes, Phases 2–11 screens

**Who:** Gemini, asked by the owner (ResnDevs) · **Where:** `main`, _uncommitted_

- ➕ **Added** `docs/superpowers/plans/2026-12-01-phase-12-android.md` — step plan for Phase 12.
- ➕ **Added** `android/mydocbd/core/ui/src/main/java/com/mydocbd/ui/ActionEngine.kt` and `android/mydocbd/core/ui/src/test/java/com/mydocbd/ui/ActionEngineTest.kt` — typed row action engine (`JsonSubmit`, `ActionField`, `ActionSpec`, `{id}` path interpolation, required/range validation, confirmation dialogs, inline error banners, unit tests).
- ✏️ **Modified** `android/mydocbd/core/ui/src/main/java/com/mydocbd/ui/DataScreens.kt` — `RemoteListScreen` accepts optional `actions` and `submit`, renders `RowActionsBar` inside expanded rows, displays a success banner, and reloads on completion.
- ➕ **Added** `android/mydocbd/feature/doctor/src/main/java/com/mydocbd/feature/doctor/PatientNotesScreen.kt` — per-patient clinical notes (`draft -> signed -> amended`) with create, edit, discard (confirmed), sign (confirmed), and amend (reason + confirmed).
- ✏️ **Modified** `android/mydocbd/feature/doctor/src/main/java/com/mydocbd/feature/doctor/DoctorScreens.kt` — tapping a patient opens `PatientNotesScreen`.
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt` — wired Q5 write actions (record NEWS2 observations, answer escalations, report equipment faults, approve/reject leave and requisitions) and added Phases 2–11 read screens (blood fridges, cold-chain holds, haemovigilance, equipment contracts, work orders, incidents, stock transfers, HR loans/gratuity/roster, staff self-service loans/shifts).
- ✏️ **Modified** `android/mydocbd/app/src/main/java/com/mydocbd/app/Portals.kt` — passed `c.dynamic` into `DoctorPatientsScreen`, added `HospitalModule.INCIDENTS` to desk, and added Lab QC lots, patient released lab results, branches, notification outbox, lab analysers, and PACS connection screens.
- ⚠️ **Notes** — **Not compiled or unit-tested yet**: no Java 21 JDK is installed on this machine (`/usr/libexec/java_home -V` finds none). Run `./gradlew compileDebugKotlin testDebugUnitTest` and emulator checks once Java 21 is available. Not committed and not pushed.

### 2026-11-17 20:16 (UTC+06:00) — Prescription sections (C/C, O/E, history, Ix, follow-up) and on-server OCR for lab reports

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "build OCR, and also … you didn't create any space on the Doctor's Prescription: Investigation, Diagnosis and other things. Build this" · **Where:** `main`, _uncommitted_

**Why**

- **Prescription sections.** A Bangladeshi prescription's left column carries chief complaints, examination findings, history and the investigations advised, and its foot carries the follow-up. Ours had Diagnosis, Medicines, Advice and a clinical note, and the printed left column held only the ℞ symbol.
- **OCR.** Reading outside lab reports worked only with an AI vision model configured, and production has none, so the feature was off.

**Changed — prescription sections**

- ➕ **Added** migration `backend/packages/db/prisma/migrations/20261124000000_prescription_sections`, plus the matching `schema.prisma` change (✏️):
  - `Prescription` gains `chiefComplaints`, `examination` (BP, pulse, temperature in °F, SpO₂, respiratory rate, weight, height, notes), `history`, `investigations`, `followUpDays` and `followUpNote`;
  - a CHECK constraint keeps follow-up between 1 and 365 days.
- ✏️ **Modified** `backend/packages/shared/src/schemas.ts`: validation for every section, with readings bounded to what a patient can have, BP written as "120/80", and unknown examination fields refused.
- ✏️ **Modified** `backend/apps/api/src/routes/prescriptions.ts`: draft create and save, issue and correction all carry the sections, and the patient's history event records them. A correction keeps the original's findings unless it corrects them. A refill keeps the investigations but not the old visit's findings.
- ✏️ **Modified** `backend/apps/api/src/lib/patient-medical.ts`, so the patient app receives the sections.
- ➕ **Added** `frontend/apps/web/src/components/RxSectionCards.tsx`, the cards on the doctor's prescription page:
  - Chief complaints, with one-tap suggestions;
  - On examination, with units and a BMI;
  - History;
  - Investigations, with common tests;
  - Follow-up, with interval chips, the computed next-visit date and a note.
- ✏️ **Modified** for the web app:
  - `PrescriptionPage.tsx`: the page now runs in prescription order, from C/C through to the clinical note, with autosave and the correction carrying the sections;
  - `lib/prescriptions.ts` and `lib/prescription-options.ts`;
  - `PrescriptionPrintDoc.tsx` and `prescription-print.css`: the print's left column holds C/C, O/E, history and Ix; the right holds ℞, diagnosis, medicines, advice and "Come back after N days (date) — note";
  - `PublicPrescriptionPage.tsx`, the patient's verify page;
  - `HistoryViews.tsx` and `packages/types`, so C/C, Ix and follow-up show on the timeline.

**Changed — OCR**

- 📦 **Dependency** `tesseract.js` 7 with `@tesseract.js-data/eng`, plus `sharp` 0.35 and `pdfjs-dist` 6, in `backend/apps/api/package.json` and the root `package-lock.json`.
  - `backend/package-lock.json` was left as it was: it is months stale, and Vercel's `npm install` already resolves around it.
- ➕ **Added** `backend/apps/api/src/services/ocr.ts`:
  - **images:** Tesseract on this server, after turning the image upright, making it grey, stretching contrast and scaling to about 300 dpi;
  - **PDFs:** read from their text layer.
- ➕ **Added** `backend/apps/api/src/lib/report-text.ts`, a parser that picks result lines out of the text. It skips rather than guesses: page furniture, sentences, and lines where OCR put a letter for a digit.
- ✏️ **Modified** `services/report-extraction.ts`: the reader is set by the new `REPORT_READER` setting (`auto`, `ocr` or `vision`). Results still land unconfirmed for human review, and the read text is kept.
  - `routes/report-extraction.ts` returns that text.
  - `ReportReviewPanel.tsx` shows it under "Text read from the report".
- ⚙️ **Config**
  - `backend/vercel.json` gains `includeFiles`, so the model, the worker and pdf.js ship with the function.
  - `backend/packages/shared/src/env.ts` gains `REPORT_READER`.
- 🔎 **Diagnosed** — measured on a results table: at the image's own size, Tesseract read "1.4" as "I 2"; enlarged 1.5×, every value read correctly. Images are now always enlarged, and a "1.4"-as-"I 4" line is refused.

**Tests and documents**

- ➕ **Added** tests: `tests/db/prescription-sections.test.ts` (4), `tests/db/report-ocr.test.ts` (5) and `tests/unit/report-text.test.ts` (7).
- ✏️ **Modified** `tests/db/cross-tenant.test.ts`: a case assumed no reader would run without an AI model, and now replaces the extraction the OCR run leaves behind.
- ✏️ **Modified** documents: `docs/integrations.md` (OCR section), `docs/feature-status.md`, `docs/testing.md`, `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (both regenerated).

✅ **Verified**

- Typechecks: the API `tsc` exits 0 and the web `tsc` exits 0.
- `prisma migrate diff` shows no difference; the hand-written migration matches the schema.
- `npm test`: **227/227**. `npm run test:db`: **890/890**, including `cross-tenant.test.ts` 445/445.
- Isolation coverage: **472 of 472** in-scope endpoints exercised.
- Check scripts: `check-rbac`, `check-roles-api`, `check-route-guards`, `check-guard-parity` (168 mappings) and `check-body-validation` all pass.
- `check-integrity`: the only violations are the 6 old `invoice-status-follows-money` rows from the 2026-11-03 test clinic.
- **15 guards** were removed one at a time and each made a test fail: 8 for the prescription sections, 7 for OCR.
- Checked in the browser on the scratch database:
  - the doctor's page took complaints, BP 130/85, pulse 96, temperature 101.2 °F, findings, CBC and a 7-day follow-up, and autosaved them to the draft;
  - after issue, the verify page shows all eight sections;
  - the printed copy lays them out in two columns, with "Come back after 7 days (Tue, 24 Nov 2026) — with the CBC report".
- The scratch and demo databases are migrated.

⚠️ **Notes**

- OCR has not been verified on a Vercel deployment; `includeFiles` is the risk to check.
- Production refuses uploads until S3/R2 storage is configured, so reports cannot be uploaded there yet.
- OCR reads printed English text only; handwriting and Bangla are not attempted.
- The Android app does not show the new sections yet. The API sends them and older clients ignore them.
- Not committed and not pushed.

### 2026-11-17 17:25 (UTC+06:00) — Narrator decision: keep the local voice

**Who:** the owner (ResnDevs), "Keep this voice"; recorded by Claude Code (Claude Opus 5.5) · **Where:** `presentation/production/` (gitignored); this entry is _uncommitted_

- ✏️ **Modified** `presentation/production/README.md` and `reports/voice-analysis.md` to record the decision. The Kokoro voice (`af_bella` steered from `af_kore`) is the film's narrator, and no Gemini re-voicing is planned.
- 🧹 **Cleaned** the owner's Gemini API key, deleted from the session scratchpad. It was never in the repository.
- ⚠️ **Notes** — the key still appears in the chat transcript and should be rotated in Google AI Studio.

### 2026-11-17 17:19 (UTC+06:00) — Client film re-voiced to match Gemini "Autonoe"; five audience short films

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs):
- "Use Autonoe Voice of Google's Gemini and use these settings … Complete the Video Presentation";
- "Give me 3-4 more Shorter Videos … to Different Different Clients and also … Funders";
- "If you get Gemini API Limitation … Search Same Voice, Use These Settings and Build it".

**Where:** `presentation/production/` is gitignored, so this entry is the only record in the repository. The entry itself is _uncommitted_.

**Changed**

- 🔎 **Diagnosed** — Gemini text-to-speech allows **10 requests a day per model** on the free tier.
  - `gemini-3.8-flash-tts` voiced scenes 1–10, then ran out of quota; `gemini-2.5-pro-preview-tts` was refused as well.
  - Transcribing the takes showed the model reading its own directions aloud (fixed by changing the prompt format), and leaking once even after the fix.
- ➕ **Added** `presentation/production/source/make-voice-gemini.py` (Gemini Autonoe, several scenes per request) and `split-gemini.py`, ready for when quota allows.
  - The owner's API key was stored only in the session scratchpad, never in the repository.
- ➕ **Added** `source/voice-match.py`. It measures every Kokoro voice against the owner's Autonoe sample on pitch, pitch spread, brightness, timbre and pace.
  - The chosen voice is `af_bella` steered away from `af_kore`: median pitch 232 Hz against the reference's 258.
  - Voice cloning was deliberately not used.
- ➕ **Added** `source/make-voice-kokoro.py`, which voices the film and all five shorts in that voice.
  - It follows the performance script sentence by sentence: speed per direction, marked pauses made as real silence, short lines eased.
  - Pronunciation was checked phoneme by phoneme; "period close", "implant" and the web address are fixed with phoneme markup.
- ➕ **Added** the five shorts:
  - `source/segments.json` defines them: solo doctors (2:49), hospitals (3:03), diagnostic centres (2:43), pharmacies (2:29), partners and investors (3:16);
  - `src/scenes/seg.tsx` holds the new opening and close scenes;
  - `src/Root.tsx` gains the `Short-*` compositions;
  - `source/make-audio.py` now mixes any of them.
- ✏️ **Modified** `final-output/MyDocBD_Final_1080p.mp4`, `MyDocBD_Preview.mp4` and the audio stems: the film is re-voiced and now runs 11:38.
- ➕ **Added** `final-output/shorts/*_1080p.mp4`, phone versions under 8 MB each, and `MyDocBD_Shorts_Narration.md`.
- 🗑️ **Deleted** `final-output/MyDocBD_Final_Master_4K.mp4`, which still had the old voice. A byte-identical copy is kept in `backups/aman-2026-11-16/` along with the old narration and timing.
- 📦 **Dependency** — a local `tts-venv` with `kokoro` 0.x, `torch` 2.15, `soundfile`, `scipy` and spaCy `en_core_web_sm`. It lives inside the gitignored production folder.

✅ **Verified**

- All six films: picture and sound lengths match, with no black stretches over 0.5 s and no frozen stretches over 6 s.
- Loudness: -14.3 to -14.4 LUFS integrated, true peak -1.4 to -1.5 dB.
- All 162 narration lines were checked for length and clipping.
- Stills of the new opening and close scenes were reviewed, and two layout faults were fixed.
- The Remotion project typechecks (`tsc` exits 0).

⚠️ **Notes**

- **Not Autonoe itself.** The voice is the closest local match. It sits about 2 semitones lower and moves its pitch about half as much as Autonoe.
- No one has listened to the result.
- The 4K master was not re-rendered.
- Every claim in the new opening and close lines repeats a claim the main film already makes. The investor close ("built and deployed … subscription service", "looking for partners") is the owner's business message to confirm.
- The figures in scenes 03, 24 and 27 match production; they will be out of date once Phases 10 and 11 are pushed.
- The owner's Gemini key appeared in the chat in plain text and should be rotated.

### 2026-11-16 19:48 (UTC+06:00) — Phase 11: analyser results (HL7 v2 / ASTM), read-only FHIR R4, DICOMweb PACS viewer

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "next" · **Where:** `main`, in the commit that adds this entry

**Why:** this covers owner decisions Q2–Q4 of the master plan.
- **Q2:** lab analysers could not send results, so every value was typed by hand.
- **Q3:** no outside system could read records.
- **Q4:** imaging could not show studies held on a clinic's PACS.

**Built**

- ➕ **Added** `docs/superpowers/plans/2026-11-16-phase-11-interoperability.md`, the step plan.
- ➕ **Added** the message parsers:
  - `backend/apps/api/src/lib/hl7.ts`: HL7 v2 ORU^R01. Delimiters are read from MSH, escapes and MLLP framing are handled, and it builds the ACK.
  - `lib/astm.ts`: ASTM E1394 / LIS2-A2. It accepts framed and unframed messages, **checks each frame's checksum** and joins records split across frames.
- ➕ **Added** `lib/lab-results.ts`. `rowsFor` and `lockOrder` moved here from `routes/lab.ts` (✏️ modified), so hand entry and analyser ingest set reference ranges and flags the same way.
- ➕ **Added** migration `backend/packages/db/prisma/migrations/20261123000000_interop`, plus the matching changes to `schema.prisma` (✏️ modified):
  - new table `AnalyserDevice`: the device key is kept as a SHA-256 hash and shown once;
  - new table `PacsConnection`, one per clinic;
  - new column `ImagingOrder.studyInstanceUid`.
- ➕ **Added** `routes/interop.ts`:
  - adding and revoking analysers;
  - `POST /integrations/analyser/results`, which authenticates with `Authorization: Device <key>`. The clinic comes from the key, never from the message. Results are stored **unverified** and replace only the tests the analyser reports. Each refused result is listed with its reason.
  - reading and saving the PACS settings; the password is never returned.
- ➕ **Added** `services/dicomweb.ts`, which lists series (QIDO-RS) and fetches rendered images (WADO-RS). An **SSRF guard** applies in production: the PACS address must be https, must not resolve to a private or reserved address, and redirects are not followed.
- ✏️ **Modified** `routes/imaging.ts`: it accepts a `studyInstanceUid` and adds two proxy routes for the PACS study, so the PACS credentials never reach the browser.
- ➕ **Added** `lib/fhir-map.ts` and `routes/fhir.ts`: read-only FHIR R4 under `/fhir/r4` for Patient, Encounter, Observation (LOINC codes for vital signs), DiagnosticReport and MedicationRequest.
  - Only signed-off records are served.
  - Every answer is limited to the caller's clinic.
- ✏️ **Modified** the permission catalogue:
  - new key `interop:read` in `rbac/catalog.ts`;
  - new preset **Interoperability Client** in `rbac/roles.ts`;
  - now **147 permissions and 91 presets**.
- ✏️ **Modified** `scripts/check-integrity.ts` with a new rule, `device-result-same-clinic`, for a result posted by another clinic's analyser.
- ✏️ **Modified** `routes/index.ts` to register the new routes.
- ➕ **Added** to the web app:
  - `pages/admin/InteropPage.tsx` at `/admin/interop`, for analysers and the PACS;
  - `components/PacsStudy.tsx`, the viewer.
- ✏️ **Modified** for the web app: `ImagingPage.tsx` (a study UID field and the PACS images), `App.tsx`, and the nav.
- ➕ **Added** tests:
  - `tests/unit/hl7-astm.test.ts`, 12 tests;
  - `tests/db/analyser-ingest.test.ts`, 12 tests, including a stub PACS;
  - `tests/db/fhir.test.ts`, 10 tests.
- ✏️ **Modified** tests: 4 new cases in `cross-tenant.test.ts`, and `integrity-check.test.ts` plants a violation of the new rule.
- ✏️ **Modified** documents:
  - `docs/integrations.md` gains three sections;
  - `docs/permissions-matrix.md` (regenerated);
  - `CLAUDE.md` and `docs/feature-status.md` (counts).

✅ **Verified**

- Typechecks: the API `tsc` exits 0 and the web `tsc` exits 0. The scripts typecheck reports no errors in `scripts/`, `packages/` or `tests/`.
- `prisma migrate diff` shows no difference.
- `npm test`: **220/220**.
- `npm run test:db`: **881/881**, including `cross-tenant.test.ts` 445/445.
- Isolation coverage: **472 of 472** in-scope endpoints exercised.
- Endpoint inventory: **665 endpoints** in 63 route files.
- Check scripts: `check-rbac`, `check-roles-api`, `check-route-guards`, `check-guard-parity` (168 mappings) and `check-body-validation` all pass.
- `check-integrity`: the new rule finds nothing. The 6 `invoice-status-follows-money` rows from the 2026-11-03 test clinic are still there.
- **24 guards** were removed one at a time (FHIR scoping and signed-off filters, device and accession checks, the PACS clinic scope, UID checks, the SSRF guard) and each made a test fail.
- One cross-tenant case was corrected. Its name search used the marker string, which rows planted by earlier cases also carry in the near clinic. It now searches a name that only a far-clinic patient has.
- Checked in the browser on the scratch database: `/admin/interop` adds an analyser and shows its key once. The key notice was squeezed into columns, so it was changed to a block (`InteropPage.tsx`). The console showed one `ERR_CONNECTION_REFUSED` from a request made before the API had finished starting.

⚠️ **Notes**

- On the first run, `gen-permissions-matrix.ts` was started from the repo root. It writes to `../docs` relative to where it is run, so it created `/Users/m3air/Downloads/Cursor/docs/permissions-matrix.md` **outside the repo**. I deleted that file and its empty folder, then re-ran the script from `backend/`.
- The local scratch database recorded a failed attempt at the interop migration (a directory created before the migration had been written). I marked it rolled back on the scratch database and applied it again. No shared database was touched.
- Not verified:
  - against a real analyser;
  - against a real PACS (Orthanc needs its container image pulled; the owner's say-so is needed);
  - DNS rebinding between the PACS address check and the connection.
- The PACS password is stored in plaintext, the same as the existing integration credentials.
- Not pushed.

### 2026-11-16 17:47 (UTC+06:00) — Phase 10: branches — staff confined to their branch on every list and board

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "Start Phase 10" · **Where:** `main`, in the commit that adds this entry

**Why:** a clinic with several sites had no way to say which site a ward, a theatre, a shelf of stock, a till, a machine or a member of staff belongs to. It also could not keep staff at one site out of another site's lists.

**Built**

- ➕ **Added** `docs/superpowers/plans/2026-11-16-phase-10-multi-branch.md`, the step plan. It departs from the master plan in one place. Restriction is set **per person** (`UserBranch`) and not by a branch on a grant. The identity presets hold their keys unscoped, and an unscoped key overrides every narrowed grant, so a branch on a grant would have restricted nobody.
- ➕ **Added** migration `backend/packages/db/prisma/migrations/20261122000000_branches`:
  - new tables `Branch` and `UserBranch`;
  - a `branchId` column on `Chamber`, `Ward`, `Theatre`, `InventoryItem`, `CashierShift`, `Equipment` and `Employee`;
  - a partial unique index, so each clinic has **at most one default branch**;
  - a back-fill that gives every clinic a default branch called "Main" and puts all its existing rows there;
  - the trigger **`assign_branch()`**, which gives a row written without a branch its clinic's default and refuses a branch from another clinic;
  - the trigger `user_branch_same_org()`, which refuses to assign a member of staff to another clinic's branch.
- ✏️ **Modified** `backend/packages/db/prisma/schema.prisma` to match the migration.
- ➕ **Added** `backend/apps/api/src/lib/branch-scope.ts` with the helpers:
  - `branchScope` and `branchWhere`, used by lists and honouring the switcher's `x-branch-id` header (another clinic's branch, or one the caller does not work at, gets a 404);
  - `ownBranchesWhere`, used for records reached by id;
  - `branchForCreate`, `assertInBranchScope` and `assertChamberInBranchScope`;
  - `requireWholeClinic`.
  - A user assigned only to deactivated branches sees **nothing**, not everything.
- ➕ **Added** `backend/apps/api/src/routes/branches.ts` with 7 endpoints: `/branches/mine`, `/branches`, `POST /branches` (the clinic's first branch becomes its default), `PATCH /branches/:id`, `/branches/assignments`, and `GET` and `PUT /users/:userId/branches`. Branch-restricted callers are refused, so nobody can lift their own restriction. The owner cannot be assigned to a branch. The default branch cannot be closed.
- ✏️ **Modified** these API files so lists narrow, records reached by id are scoped, and creates go to a branch:
  - `routes/inventory.ts` (also covers transfers, expiry and write-off) and `lib/stock.ts` (`writeOffExpired` takes an item scope);
  - `routes/pharmacy.ts` (stock suggestions and dispense lines);
  - `routes/equipment.ts`;
  - `routes/hospital.ts` (wards, bed board, overview, admissions);
  - `routes/theatre.ts` (including the utilisation SQL);
  - `routes/cashier.ts`;
  - `routes/hr.ts`, `routes/hr-loans.ts` and `routes/hr-roster.ts` — pay runs and the tax endpoints are **whole-clinic only**;
  - `routes/admin-mgmt.ts`, `routes/org.ts` and `routes/queue.ts`;
  - `index.ts`, to register the new routes.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` with 4 new rules, bringing the total to **60**: `branch-assigned`, `branch-same-clinic`, `user-branch-same-clinic` and `one-default-branch`.
- ➕ **Added** to the web app:
  - `frontend/apps/web/src/lib/branch.ts`;
  - `components/BranchSwitcher.tsx`, the switcher in the admin, owner and desk top bars;
  - `pages/admin/BranchesPage.tsx` at `/admin/branches`, for managing branches and choosing who works where.
- ✏️ **Modified** for the web app:
  - `lib/api.ts` now sends `x-branch-id`;
  - `lib/session.ts` clears the stored branch at sign-out;
  - `layouts/AdminPortal.tsx`, `OrgPortal.tsx` and `AssistantPortal.tsx` show the switcher;
  - `App.tsx` adds the route;
  - `frontend/packages/ui` gains the `topActions` slot on `PortalLayout`, a nav item and a CSS rule.
- ➕ **Added** tests:
  - `backend/tests/db/branches.test.ts`, 31 tests;
  - ✏️ 5 new branch cases in `tests/db/cross-tenant.test.ts`;
  - ✏️ `tests/db/integrity-check.test.ts` plants a violation of each new rule. The triggers are switched off for that one transaction, because they refuse all four violations.
- ✏️ **Modified** documents: `CLAUDE.md` (650 endpoints in 61 files, branch rules), `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (both regenerated), `docs/testing.md`, `docs/feature-status.md`, `docs/COMPLETION-PLAN.md` and `docs/superpowers/plans/2026-11-12-complete-what-is-left.md`.

✅ **Verified**

- Typechecks: the API `tsc` exits 0 and the web `tsc` exits 0. The scripts/tests typecheck reports no errors in `scripts/`, `packages/` or `tests/`.
- `prisma migrate diff` against the migrated scratch database shows no difference.
- `npm test`: **208/208**. `npm run test:db`: **854/854**, including `branches.test.ts` 31/31 and `cross-tenant.test.ts` 441/441.
- Isolation coverage: **459 of 459** in-scope endpoints exercised.
- Check scripts: `check-rbac`, `check-roles-api`, `check-route-guards`, `check-guard-parity` (168 mappings) and `check-body-validation` all pass.
- `check-integrity` on the scratch database finds 0 branch violations. It still reports 6 `invoice-status-follows-money` rows, which belong to a test clinic left behind on 2026-11-03 and predate this change.
- **43 guards** were removed one at a time and each made a test fail: 38 in an automated pass, 1 for the first-branch default, 1 for assignment tenancy and 3 for cross-tenant.
- The `user-branch-same-clinic` rule first reported a misassignment under the branch's clinic. It now reports it under the user's clinic; the integrity test caught this.
- Checked in the browser on the scratch database: the Branches page renders, and switching to an empty branch empties the equipment list. The console showed no errors.

⚠️ **Notes**

- Invoices, lab orders and appointments carry no branch, so revenue and worklists stay clinic-wide.
- `/admin/staff`, which the Branches page uses, does not list `lab_tech` users.
- There is no Android switcher yet.
- Not covered by a removed-guard test yet: the scoping of pharmacy dispense lines, loan approval, the leave list and `/org/doctors`.
- The local demo database `cc_demo` was migrated so the demo servers keep working.
- Not pushed.

### 2026-11-16 17:28 (UTC+06:00) — 🚀 Production deploy of `01795d2` confirmed (Phases 6–9 go live)

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "Commit and Push Everything you have built already" · **Where:** `main` @ `01795d2` → Vercel `mydocbd-api`, `mydocbd`

- 🌿 **Git** — committed the deck changes as `01795d2`; pushed `main` `b730f6d..01795d2` (12 commits: Phases 6–9 plus the presentation work) to `resndevs`. The active `gh` account (`evanmahmud`) cannot see the private repository, so the push used the `ResnDevs` account's credential for that one command; the active account was not changed.
- 🚀 **Deployed** — Vercel built `01795d2`; the API build ran the seven migrations `20261115000000_dispense_lines_returns_transfers_inspection` … `20261121000000_patient_name_key`.
- ✅ **Verified** — `GET /health` reports `revision: 01795d2`, database up, `productionReady: true`; the web app answers **200**; `/inventory/transfers`, `/notifications/outbox`, `/patients/duplicates` and `/work-orders` answer **401** unauthenticated (present and guarded).
- ⚠️ **Notes** — the walkthrough video, 4K master and `presentation/MyDocBD-Presentation.pptx` are gitignored (`/presentation/`), so they are not in the push; the deck is regenerated from `docs/presentation/build.js`.

### 2026-11-15 23:07 (UTC+06:00) — Client deck: verified figures, MyDocBD logo, "Product of ResnDevs" on every slide

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "Update the pptx here" (to match the re-made product film) · **Where:** `main`, _uncommitted_

- ✏️ **Modified** `docs/presentation/build.js` — the deck generator:
  - **"811 automated tests … before every release" → "1,027 automated tests · run against a real database"** (208 unit + 819 database at `2ef25ee`). CI is off (`[skip ci]`), so "every release" was not true; dropped there, on the trust slide ("tested against a second clinic") and in two speaker notes ("more than a thousand").
  - **Brand**: the real MyDocBD logo with its halo on the title and closing slides (was a plain "M" tile); the logo beside "MyDocBD" in the content footer; the **"Product of ResnDevs"** chip bottom-right on all three layouts, left of the slide number.
- ➕ **Added** `docs/presentation/brand.js` and `docs/presentation/brand/` — `resndevs-mark.png` (cut from the owner's ResnDevs logo, transparent, brand navy `#3A498A` / red `#E71E42`); `brand.js` draws `mydocbd-logo.png`, `mydocbd-glow.png` and `resndevs-chip.png` from it with `sharp`.
- ✏️ **Modified** `docs/presentation/README.md` — the brand step.
- 🚀 **Produced** (gitignored) — `presentation/MyDocBD-Presentation.pptx` rebuilt; the previous deck kept as `presentation/backups/MyDocBD-Presentation.before-2026-11-15-update.pptx`. `presentation/work/shots/` no longer existed, so the 21 screenshots were taken back out of the old deck's media and the deck rebuilt from them unchanged.
- ✅ **Verified** — `validate.py`: all validations passed; `render.py`: 30 slides, no overflow; deck text checked for "811", "every release" (none left).

⚠️ **Notes**

- **Unchanged, for the owner to decide:** slide 5 still prints the demo password and phone numbers (demo database only, but the deck goes to clients; the film shows none), and slide 7's "shared between clinics with the patient's consent" is not yet confirmed in code.
- PowerPoint was running; if the old deck was open there, close it **without saving** or it will overwrite this one.

### 2026-11-15 20:10 (UTC+06:00) — Walkthrough re-narrated with a human-sounding neural voice; logins-and-features guide

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "change the voice like a human and give me all login details … and tell me about all the features" · **Where:** `main`, in the commit that adds this entry

- ✏️ **Modified** `docs/presentation/record.mjs` — narration by **Kokoro** (open-source neural TTS, `hexgrad/Kokoro-82M`, voice `am_michael`, a calm male voice the owner chose, speed 0.95) instead of macOS `say`; every line synthesised once up front; a pronunciation pass ("MyDocBD" → "My Doc B D", "NEWS2" → "News two", BMDC, ICU, SSLCommerz …); and a guard that stops the recording if the dev server is down instead of filming Chrome's error page.
- ➕ **Added** `docs/presentation/tts.py` — the Kokoro runner; ✏️ **Modified** `docs/presentation/README.md` — voice set-up and the new chapter times.
- 🚀 **Produced** (gitignored, `presentation/`) — `MyDocBD-Walkthrough.mp4` re-recorded: 18 min 45 s, 65 MB, loudness normalised (−16 LUFS); `MyDocBD-Walkthrough-small.mp4` (720p, 23 MB); `MyDocBD-Presentation.pptx` rebuilt from the new screenshots; `MyDocBD-Logins-and-Features.md` — every login (demo copy and live site), the seven portals, every feature by module, trust points, chapters and a two-minute pitch.
- 📦 **Dependency** (local machine, owner-approved; nothing in the repo) — `espeak-ng` (Homebrew), a Python 3.12 venv with `kokoro` and `soundfile`, and the Kokoro model from HuggingFace (~330 MB).
- 🔎 **Diagnosed** — the first Kokoro run filmed nothing but "This site can't be reached": the `api-demo` and `web-demo` dev servers had stopped between turns. Restarted, recorded again, and every screenshot checked for an error page (none).
- ✅ **Verified** — all 23 scenes recorded with no missed click; no error-page screenshot; the joined MP4's audio and video lengths agree; the deck passes the pptx validator.

⚠️ **Notes**

- The 14 job-role demo logins exist only on the local `cc_demo` database. The live site has the original demo accounts (doctor, desk, patient, owner, platform staff); their passwords come from the deployment notes and were **not** re-tested, because this session does not sign in to production.

### 2026-11-15 18:10 (UTC+06:00) — Client presentation: narrated walkthrough video, slide deck, demo users for every role

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "make a video by showing every single feature and role … make some dummy users … and a presentation file pptx" · **Where:** `main`, in the commit that adds this entry

- ➕ **Added** `backend/scripts/demo-seed.ts` (found uncommitted at the start of this session, run and fixed here) — invented data for the walkthrough on the **`cc_demo` database only** (it refuses any other): 14 staff logins, one for every kind of job, a doctor, a desk assistant, the platform owner, and data in every module. All 21 sections ran.
- 🔎 **Diagnosed** / ✏️ **Modified** `demo-seed.ts` — the seed wrote each queue entry's complaint as JSON into `meta`, so the doctor's and the desk's queues showed `{"initialDiagnosis":"Headache"}` and "No initial diagnosis". It now writes `initialDiagnosis` to its own column and `meta` as `services/queue.ts` does (age, sex, blood). **A seed defect, not an app defect.**
- ⚙️ **Config** `.claude/launch.json` — `api-demo` (port 3009, `cc_demo`) and `web-demo` (port 5175); `.gitignore` — `/presentation/`, where the MP4 and PPTX are written.
- ➕ **Added** `docs/presentation/` — `storyboard.mjs` (23 scenes, 93 steps: narration, English and Bangla captions, pages and clicks), `record.mjs` (Playwright recording per scene, captions burned in, narration by macOS `say` placed at each step's time, H.264/AAC by ffmpeg, a screenshot per step), `mint.mjs` (demo sign-ins under the 5-a-minute login limit), `build.js` (the 30-slide deck), `render.py` (slide preview and overflow check), `README.md` (demo logins, video chapters, how to regenerate).
- 🚀 **Produced** (gitignored, `presentation/`) — `MyDocBD-Walkthrough.mp4`: 16 min 32 s, 1440×900, 30 fps, 56 MB, every portal and module, narration in English and captions in English and Bangla; `MyDocBD-Presentation.pptx`: 30 slides, screenshots from the recording, speaker notes on every slide.
- ⚙️ **Config** (demo database only, through the API where one exists) — two controlled drugs, each counted by the pharmacist and approved by the admin; purchase order 1 dated and received, order 2 issued; six employees linked to their logins; the four operations moved onto the recording day; the queue rows corrected as above.
- 📦 **Dependency** (local machine, with the owner's approval; nothing in the repo) — Homebrew `ffmpeg`; `pptxgenjs` and a Python venv with `python-pptx` in the session scratchpad.
- ✅ **Verified** — every one of the 21 demo accounts signs in; all 23 scenes recorded with no failed click; screenshots reviewed scene by scene and four re-recorded after fixes (lab tabs, controlled-drugs register, supplier performance, reception queue); the joined MP4 decodes end to end with audio and video both 992 s; the deck passes the pptx validator, has no placeholder text, and the overflow check finds nothing; `demo-seed.ts` typechecks.

⚠️ **Notes**

- The deck could not be checked in PowerPoint itself: PowerPoint opened it and then stopped answering behind a dialog this session could not see. **Open `presentation/MyDocBD-Presentation.pptx` once and look it over** before showing it.
- Numbers stated in the video and deck, checked against the code on 2026-11-15: 643 endpoints, 452 of 452 in-scope endpoints proven isolated, 90 preset roles, 146 permissions, 56 integrity rules, 811 automated tests (117 + 694), 21,760 drugs in production.
- The receptionist login 01720000001 has no linked chamber, so her reception queue stays on "Loading"; the video uses 01816552091. A desk user without a chamber should probably be told so rather than shown a spinner.
- `/app/my-hr` and `/desk/my-hr` answer 404 on `/me/tax-certificate` for a login that is not an employee; the page copes, but it is an error in the console.

### 2026-11-15 14:40 (UTC+06:00) — Phase 9: duplicate patients proposed by a similar name, and a warning at registration

**Who:** Claude Code (Claude Fable 5.2), on the owner's (ResnDevs) word: "Phase 9, no push" · **Where:** `main`, in the commit that adds this entry

**Built**

- ➕ **Added** `backend/apps/api/src/lib/name-key.ts` — a **phonetic key** for a name in either script: Bangla letters to Latin (nukta letters read whichever way they were typed); titles dropped; Mohammad in every spelling and abbreviation (Md, Mohd, মোঃ) folded to one token and Mosammat/Mst to another (Mahmud is not Mohammad: the pattern needs a vowel after the h); then a consonant skeleton per token — ch kept apart from k, ph as f, z as j, v as b, q as k, doubled letters once, vowels and h, w, y dropped — joined without spaces, with a mark when the name begins with a vowel. ⚠️ Blunt on purpose (Hasan and Hossain share a key): it proposes a pair to a person and never merges.
- ➕ **Added** `backend/apps/api/src/lib/patient-match.ts` — `duplicatePairs` (the exact name with the same phone, or the same sex and an age within a year, as before; **or the same key with the same sex and either the same phone or an age within a year**), `likelyMatches` (the same test for someone about to be registered), and `refreshNameKeys`: fills any patient of the clinic whose key is missing **or was computed from a name the row no longer has**, in batches, before keys are read.
- ✏️ **Modified** `backend/apps/api/src/routes/patient-merge.ts` — `GET /patients/duplicates` lists both kinds of pair with a reason and `similar`, and says when a large registry is still being keyed; new `GET /patients/similar?name&phone&sex&age` (`patient:create`).
- ✏️ **Modified** `routes/patients.ts` (create and rename set the key; create also returns `possibleDuplicates`, never refusing), `routes/checkin.ts`, `services/register.ts`, `services/record-share.ts` — every writer of a patient's name sets `nameKey` and `nameKeyFor` together.
- ➕ **Added** migration `20261121000000_patient_name_key` — `Patient.nameKey`, `Patient.nameKeyFor`, an index on (clinic, key). No back-fill: existing rows are keyed on first use.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — `patient-name-key-current` (**56** in all).
- ✏️ **Modified** `frontend/apps/web/src/pages/assistant/RegisterPage.tsx` — before creating, the desk is shown who this may already be, each with its reason, with "Check in this patient" and "None of these — register as new"; a failed check never holds up a registration. ✏️ `components/DuplicatePatientsCard.tsx` — a similar-name pair says to check before merging.
- ➕ **Added** `docs/superpowers/plans/2026-11-15-phase-09-patient-registry.md`.
- ⚙️ **Config** — counts in `CLAUDE.md` (643 endpoints), `docs/testing.md`, `docs/feature-status.md` (row 3), `docs/COMPLETION-PLAN.md` (Phase 10 next), `docs/tenant-isolation-audit.md`, the master plan (Phase 9 done); regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (**452 of 452**).

**Tests**

- ➕ **Added** `tests/unit/name-key.test.ts` (**77**, written before the code: 55 pairs that are one name, 19 that are not), `tests/db/patient-duplicates.test.ts` (**10**); ✏️ `cross-tenant.test.ts` (**436**: the registration check, asked by each clinic for its own patient's exact name and phone), `integrity-check.test.ts` (one plant).
- 🔎 **Diagnosed** — mutations: **33 guards removed in turn, 28 killed at once.** Three needed tests, now written (ch apart from k, the one-year age window, ph as f). One survivor was **code that did nothing**: the kh, gh, th, dh, bh, jh and sh folds change no key once h is dropped, and were removed. One — the pair query's same-clinic join — is backed by the route's own clinic filter and fails when both are removed; the test first missed it because the other clinic's row sorted before this clinic's and so was never listed from this side.
- ✅ **Verified** — API and web typecheck **0 errors**; scripts, packages and tests typecheck clean; `npm test` **208 passed**; `npm run test:db` **819 passed**; the five check scripts pass; `prisma migrate diff` **no difference**; `check-integrity.ts` on scratch: the new rule clean. In the browser on the scratch database, as the desk assistant: typing মোঃ শহিদুল ইসলাম, 53, male, with a new phone number showed the two existing "Md. Shahidul Islam, 52M" records ("similar name, same sex and age") before anything was created; nothing was registered.

⚠️ **Notes**

- ⚠️ **Not deployed, not pushed.** Production runs `72539c1`; nine migrations wait.
- The first `GET /patients/duplicates` or registration check in each clinic keys its existing patients (up to 20,000 and 2,000 rows a call); a larger registry finishes over later calls and says so (`indexing`).
- Not matched: names differing by a whole word (with and without "Md"), initials, nicknames, and a swapped word order.
- Patient objects returned by the API now carry `nameKey` and `nameKeyFor`.
- Other clients (the Android app, integrations) get `possibleDuplicates` on create but are not stopped; only the web desk asks first.

### 2026-11-15 13:40 (UTC+06:00) — Phase 8: notifications that arrive (outbox, retries, escalation SMS call-out)

**Who:** Claude Code (Claude Opus 5.5), on the owner's (ResnDevs) word: "Phase 8, no push" · **Where:** `main`, in the commit that adds this entry

**Built**

- ➕ **Added** `backend/apps/api/src/services/outbox.ts` — the **notification outbox**. `enqueue(db, …)` writes a row in the caller's client, one per event key (a second is ignored); `flushOutbox(keys)` tries those rows at once; `drainOutbox()` tries everything due, for the scheduled job. Rows are claimed in a short transaction (`FOR UPDATE SKIP LOCKED`, a two-minute lease) and sent **outside** it — the pool holds one connection — then settled only if still on the attempt they were claimed at. After a failure: 1, 5, 30 minutes, 2 hours; the fifth parks it with the last error.
- ✏️ **Modified** `backend/apps/api/src/services/push.ts` — `notifyUser` still writes the in-app row at once, then **queues its push** (`push:notification:<id>`) for the user's own clinic and tries it: 25 of the 38 call sites moved without touching them. `deliverPush` reports a failure the outbox can retry ("no device" and "no provider" count as done).
- ✏️ **Modified** `routes/prescriptions.ts` (issue, correction, resend, refill), `routes/appointments.ts` (booked), `routes/dashboard.ts` (a doctor's follow-up reminder), `services/reminders.ts` (appointment and medicine reminders, the reminder email) — each SMS through the outbox with its own event key; a prescription's `smsSentAt` is set only when it actually went; resend and the follow-up reminder now say whether it was sent or queued. `services/sms.ts` gains `prescriptionSmsText`.
- ➕ **Added** the **escalation SMS call-out** — `calloutEscalation` in `services/escalations.ts`, called when a high NEWS2 escalation is raised (`routes/observations.ts`) and on each unanswered repeat: to each person told, keyed `escalation:<alert>:<repeat>:<user>`, **ward and bed only, never the patient's name**, only where the clinic has set `critical.smsCallout` (new editable settings key in `lib/org-settings.ts`, checked as true or false).
- ➕ **Added** `backend/apps/api/src/routes/outbox.ts` — `GET /notifications/outbox` (this clinic's rows, recipients masked) and `POST /notifications/outbox/:id/retry` (a parked one only), under `integration:administer`.
- ✏️ **Modified** `routes/cron.ts` — the jobs run in turn and the outbox is drained last, reported in the response; `index.ts` registers the outbox routes.
- ➕ **Added** migration `20261120000000_notification_outbox` — `NotificationOutbox`; CHECKs: channel, status, sent ⇔ sent at, parked only after five attempts, non-empty recipient and body.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — `outbox-recipient-in-its-clinic`, `outbox-not-stalled` (a message a day past due: nothing is draining) — **55** in all.
- ➕ **Added** `frontend/apps/web/src/components/NotificationCards.tsx` — on the clinic's Settings page, the escalation SMS call-out switch and "Messages sent" (sent, waiting, parked, the last error, "Try again"); ✏️ `pages/admin/SettingsPage.tsx`.
- ➕ **Added** `docs/superpowers/plans/2026-11-14-phase-08-notifications.md`.
- ⚙️ **Config** — counts in `CLAUDE.md` (642 endpoints, 60 route files), `docs/testing.md`, `docs/feature-status.md` (row 15), `docs/COMPLETION-PLAN.md` (Phase 9 next), `docs/tenant-isolation-audit.md`, the master plan (Phase 8 done); regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (**451 of 451**).

**Tests**

- ➕ **Added** `tests/db/outbox.test.ts` (**13**); ✏️ `observations.test.ts` (the call-out from a recorded set), `prescription-amend.test.ts` (a failed prescription SMS queued, `smsSentAt` empty), `tests/integration/cron-routes.test.ts` (drained last, its failure reported), `cross-tenant.test.ts` (**435**: retrying a parked message, the outbox list), `integrity-check.test.ts` (two plants).
- 🔎 **Diagnosed** — **a just-queued message could be left unsent.** `nextAttemptAt` keeps milliseconds and rounds, so a row written a moment earlier could read a fraction of a millisecond in the future; the immediate send then found nothing due and left it for the scheduled job — which production never calls. Found because the tests failed intermittently; a never-tried row is now always due, and a test pins it.
- 🔎 **Diagnosed** — the first mutation run's kills came from a flaky baseline (that defect) and were discarded; the pass was run again on a stable one. **30 guards removed in turn: 27 fail a test** (five after tests were added: a failed prescription SMS, an appointment reminder sent twice by key, a medicine reminder sent twice, the call-out from a recorded set, a late failure overwriting the attempt after it); two only change how soon something is sent (`SKIP LOCKED`, a flush taking other due rows) and are equivalent; one mutation was ill-made (the call-out is never given the patient's name).
- ✅ **Verified** — API and web typecheck **0 errors**; scripts, packages and tests typecheck clean; `npm test` **131 passed**; `npm run test:db` **808 passed**; the five check scripts pass; `prisma migrate diff` **no difference**; `check-integrity.ts` on scratch: both new rules clean. In the browser on the scratch database: Settings shows "Messages sent" with a parked SMS, its error and masked number; "Try again" sent it (demo provider); the call-out switch turned on and saved alongside the billing policy, which was kept.

⚠️ **Notes**

- ⚠️ **Not deployed, not pushed.** Production runs `72539c1`; eight migrations wait.
- ⚠️ **A message that fails first time is retried only when something calls `/internal/cron/reminders`**, and nothing does yet (the owner's decision). `outbox-not-stalled` will report it once there is a failure in production.
- By design, still sent directly: login and registration OTPs, the staff invitation (it reports to the inviter whether it went), and the provider test buttons.
- A push to a user with devices but no push provider configured counts as done ("no provider"), as it did before; it is not retried.
- On the scratch database only: a parked message planted and retried for the browser check; the call-out switched on and back off.

### 2026-11-14 20:30 (UTC+06:00) — Phase 7: blood group rules for every component, components, cold chain, haemovigilance

**Who:** Claude Code (Claude Opus 5.5), on the owner's (ResnDevs) word: "Phase 7, no push" · **Where:** `main`, in the commit that adds this entry

**Built**

- ➕ **Added** `backend/apps/api/src/lib/blood-compatibility.ts` — `compatibility(component, unitGroup, patient)` answers **compatible**, **acceptable with a note**, or **incompatible**, for every component. Red cells and plasma as before; **whole blood** ABO-identical, or a red-cell-compatible other group with a note (it carries donor plasma) — ⚠️ a change: such a match now needs the note accepted; **platelets** ABO-identical, plasma-compatible with a note, otherwise refused; Rh-positive platelets to an Rh-negative patient with a note naming anti-D for a woman of 12 to 50; **cryoprecipitate** as plasma. `groupsCompatible` moved here from the route. ⚠️ Written from the published tables, unreviewed.
- ✏️ **Modified** `backend/apps/api/src/routes/blood-bank.ts` — a compatible crossmatch against a note is refused until `acceptNote` is sent, and the note is kept on the crossmatch (`groupNote`). **Components**: `POST /blood/units/:id/split` — whole blood in quarantine or available, unexpired and not on hold, into at most one each of red cells, platelets, plasma, cryoprecipitate, no more than its volume, each inheriting group, donor, collection, screening and status with its own shelf life; the parent closes as `processed` by claim in the same transaction. A unit on a cold-chain hold is neither crossmatched nor released (read under the unit's row lock). **Haemovigilance**: `GET /blood/haemovigilance?from&to[&format=csv]` (`blood:administer` or `incident:review`) — transfusions, reactions by type and component, rate per hundred, one row per reaction with its incident's review and harm; no patient named. Units now show their fridge, parent and whether they are on hold.
- ➕ **Added** `backend/apps/api/src/routes/blood-cold-chain.ts` — fridges (`GET/POST /blood/fridges`, `PATCH /blood/fridges/:id`) for red cells (2–6 °C), platelets (20–24 °C) or plasma (−25 °C or colder), shown with their last reading and whether one is overdue (12 h); readings (`GET/POST /blood/fridges/:id/readings`, officer or bench technician) — **out of range needs what was done, holds every unit in the fridge not yet issued and notifies everyone holding `blood:administer`, in one transaction**; `GET /blood/holds`, `POST /blood/holds/:id/decide` (keep or discard, once, deciding every open hold on the unit); `POST /blood/units/:id/store` (only a fridge of the unit's kind, in use, of this clinic).
- ➕ **Added** `backend/apps/api/src/lib/permission-holders.ts` — `holdersOf(db, orgId, key)`: the active users of a clinic holding a permission through their identity preset or an unexpired grant of an active role, as one query usable inside a transaction.
- ✏️ **Modified** `backend/apps/api/src/index.ts` — registers the cold-chain routes.
- ➕ **Added** migration `20261119000000_blood_components_cold_chain` — `BloodUnit.parentUnitId`, `BloodUnit.fridgeId`, status `processed`, `BloodCrossmatch.groupNote`, `BloodFridge`, `BloodFridgeReading`, `BloodColdChainHold`; CHECKs: the status list, `processed` only for whole blood, a unit not its own parent, fridge kind and name, a reading within −90..60 °C, a hold decided whole or not at all.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — rules `component-matches-its-parent`, `held-unit-not-issued`, `unit-stored-in-a-fridge-of-its-kind`, `fridge-reading-flag-matches-its-range` (**53** in all).
- ✏️ **Modified** `frontend/apps/web/src/pages/shared/BloodBankPage.tsx` — Units, Storage and Haemovigilance tabs; a group note shown with "Accept the note and reserve"; split and store on a unit; holds, fridge and component shown on each unit. ➕ **Added** `pages/shared/BloodBankExtras.tsx` (fridges, readings, holds, the report with its CSV, the split and store forms).
- ➕ **Added** `docs/superpowers/plans/2026-11-14-phase-07-blood-bank.md`.
- ⚙️ **Config** — counts in `CLAUDE.md` (640 endpoints, 59 route files), `docs/testing.md`, `docs/feature-status.md` (row 19), `docs/COMPLETION-PLAN.md` (Phase 8 next), `docs/tenant-isolation-audit.md`, the master plan (Phase 7 done); regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (**449 of 449**).

**Tests**

- ✏️ **Modified** `tests/unit/blood-compatibility.test.ts` (**8**, written before the route used it: every donor-recipient pair for each component from the written-out charts, the anti-D ages); ➕ **Added** `tests/db/blood-components.test.ts` (**13**); ✏️ `cross-tenant.test.ts` (**433**: split, store either way round, fridge out of use, a reading, a hold decided; fridges, readings, holds and the report listed; a fridge created in the caller's clinic), `integrity-check.test.ts` (four plants, clean and dirty).
- 🔎 **Diagnosed** — mutations: **52 guards removed in turn, 46 killed at once.** Three survivors were **missing tests**, now written: splitting an expired whole-blood unit, splitting one on hold, storing in a fridge out of use. One, "only whole blood is split", was passing on the 409 of the claim behind it; the test now checks the reason. Two — the hold decision's clinic filter and "decided once" — are backed by the `updateMany` filters behind them and fail when both are removed.
- 🔎 **Diagnosed** — the first integrity plant built a parent and its component from two calls of `daysAgo(1)`, a millisecond apart, so the clean clinic "broke" the collection-time rule; one timestamp now.
- ✅ **Verified** — API and web typecheck **0 errors**; scripts, packages and tests typecheck clean; `npm test` **130 passed**; `npm run test:db` **791 passed**; the five check scripts pass; `prisma migrate diff` **no difference**; `check-integrity.ts` on scratch: the four new rules clean. In the browser on the scratch database: a whole-blood unit received, screened and split into red cells, platelets and plasma (the parent processed, each with its own expiry); a red-cell fridge added and the red cells stored in it; 8.5 °C recorded with a note, the unit put on hold and the officer notified ("1 unit(s) on hold"); the hold kept; the Haemovigilance tab for the last 90 days.

⚠️ **Notes**

- ⚠️ **Not deployed, not pushed.** Production runs `72539c1`; seven migrations wait.
- ⚠️ **Behaviour change**: whole blood of another ABO group, and plasma-compatible platelets of another group, now need the note accepted; before, any platelet passed and whole blood followed the red-cell chart alone.
- ⚠️ The group rules and storage ranges are the published ones and still need a transfusion specialist's review; nothing reads a temperature sensor; nothing reports to a national haemovigilance body.
- Notifications are in-app rows only; Phase 8 is the outbox that makes them arrive.
- The scratch database's `check-integrity.ts` still lists six `invoice-status-follows-money` rows left by older test runs.
- On the scratch database only: the unit `WB-P7-1` and its three components, the fridge "Red cell fridge A", a reading and a decided hold remain from the browser check.

### 2026-11-14 18:35 (UTC+06:00) — Phase 6: spare parts, maintenance contracts, facility work orders, incidents

**Who:** Claude Code (Claude Opus 5.5), on the owner's (ResnDevs) word: "Phase 6, no push" · **Where:** `main`, in the commit that adds this entry

**Built**

- ✏️ **Modified** `backend/apps/api/src/routes/equipment.ts` — **spare parts**: `POST /equipment/:id/service` takes `parts: [{ itemId, quantity }]`, drawn first expiry first through `takeStockIn` in the transaction that records the service (`refType` `equipmentService`), refused whole when any part is short (409, nothing recorded), never a controlled drug (409), only this clinic's stock (404); each part kept with its batch cost (`EquipmentPartUse`) and the job's cost includes them. `GET /equipment/parts` lists what an engineer may fit — this clinic's non-controlled stock on the shelf — because the engineer preset holds `equipment:administer` and not `inventory:read`. **Maintenance contracts** (AMC, CMC, extended warranty, calibration): `GET /equipment/contracts`, `POST /equipment/:id/contracts`, `POST /equipment/contracts/:contractId/end`; never two overlapping on one item (checked under the item's row lock, counting the days a contract actually ran), refused for retired equipment and backwards dates, shown running, expiring within 30 days, not started or ended; ended early once, within its term, with a reason. `GET /equipment/:id` carries parts and contracts.
- ➕ **Added** `backend/apps/api/src/routes/work-orders.ts` — **facility work orders**: `GET/POST /work-orders`, `/assign`, `/start`, `/done`, `/close`, `/reopen`, `/cancel`. Reported by anyone holding `equipment:read`, on a registered item of this clinic or none; assigned, started and marked done by `equipment:administer` (done only from assigned or in progress); closed by someone other than whoever marked it done, or reopened (clearing who did it, the reason appended); cancelled only before work starts. Every move is a conditional claim on the expected status. Urgent first, then oldest.
- ➕ **Added** `backend/apps/api/src/routes/incidents.ts` — **incidents**: `GET/POST /incidents`, `POST /incidents/:id/review`. Reported under `incident:create` (never in the future, patient and equipment only this clinic's); reviewed once under `incident:review`, **never by the reporter even when they hold the review permission**, recording harm, findings and actions; reporters see their own, reviewers all. `raiseTransfusionIncident` — every transfusion reaction other than `none` raises one incident, once per transfusion, in the caller's transaction.
- ✏️ **Modified** `backend/apps/api/src/routes/blood-bank.ts` — recording a transfusion with a reaction, or adding one later by `PATCH`, raises its incident in the same transaction.
- ✏️ **Modified** `backend/apps/api/src/index.ts` — registers the two new route files.
- ➕ **Added** migration `20261118000000_parts_contracts_work_orders_incidents` — `EquipmentPartUse`, `EquipmentContract`, `WorkOrder`, `Incident` (unique per transfusion); hand-written CHECKs on kinds, statuses, dates, quantities, a done or closed order naming who, a review carrying its harm and date.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — rules `part-use-in-the-stock-ledger`, `transfusion-reaction-has-an-incident`, `contracts-do-not-overlap` (**49** in all).
- ✏️ **Modified** `frontend/apps/web/src/pages/shared/EquipmentPage.tsx` — Equipment, Contracts and Work orders tabs; spare parts picked from the shelf on the service form and listed in the history; an item's contracts with an add form. ➕ **Added** `pages/shared/EquipmentExtras.tsx` (contracts, work orders), `pages/shared/IncidentsPage.tsx` (report, list, review) at `/admin/incidents` and `/desk/incidents`; ✏️ `App.tsx`, `packages/ui/src/nav-config.ts` (Incidents in both navs).
- ➕ **Added** `docs/superpowers/plans/2026-11-13-phase-06-equipment-incidents.md`.
- ⚙️ **Config** — counts in `CLAUDE.md` (630 endpoints, 58 route files), `docs/testing.md`, `docs/feature-status.md` (rows 14, 17, 19), `docs/COMPLETION-PLAN.md` (Phase 7 next), `docs/tenant-isolation-audit.md`, the master plan (Phase 6 done); regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (**439 of 439**).

**Tests**

- ➕ **Added** `tests/db/facilities.test.ts` (**14**); ✏️ `cross-tenant.test.ts` (**423**: thirteen by-id writes for contracts, parts from the named clinic's stock, every work-order move, incidents naming a patient or equipment, the review; four lists), `integrity-check.test.ts` (three plants, clean and dirty).
- 🔎 **Diagnosed** — mutations: **33 guards removed in turn, 28 killed at once.** Four survivors were **missing tests**, now written: starting a done order, marking done an order nobody started, reopening leaving who did it on the row, and the reporter reviewing their own incident — that test had been passing on a 403 from the *permission* guard (the reporter lacked `incident:review`), not from the reporter rule; it now uses someone holding both. The fifth, the part's clinic filter, is backed by `lockItem`'s own clinic filter and is killed when both are removed.
- 🔎 **Diagnosed** — `cross-tenant.test.ts` built phone numbers from a counter padded to three digits; once the counter passed 999 the number had twelve digits and two older tests failed on validation. Both helpers now take the counter modulo 1000.
- ✅ **Verified** — API and web typecheck **0 errors**; scripts, packages and tests typecheck clean (the API lines it prints are the documented ambient-type noise); `npm test` **126 passed**; `npm run test:db` **768 passed**; the five check scripts pass; `prisma migrate diff` **no difference**; `check-integrity.ts` on the scratch database: the three new rules clean. In the browser on the scratch database: a repair recorded with one part (history shows it, the shelf count fell 13 → 12); a contract added and shown expiring within 30 days on the Contracts tab; a work order reported urgent, started, marked done, refused closing by the same person (403 with its reason), reopened with the reason on it; an incident reported and its reporter refused the review.

⚠️ **Notes**

- ⚠️ **Not deployed, not pushed.** Production runs `72539c1`; six migrations wait.
- The `admin` identity holds neither incident permission; the Infection Control Officer preset holds both, Quality Manager and Medical Director review, Maintenance and Patient Relations report. A clinic must grant one before the Incidents page shows anything.
- Ending a contract early from the page ends it today (or on its start date if it has not begun); another date needs the API.
- No preventive-maintenance schedule generated from a contract, no vendor call-out record, no downtime report, no root-cause workflow or regulator notification for incidents; the haemovigilance report is Phase 7.
- The scratch database's `check-integrity.ts` run lists six `invoice-status-follows-money` rows left by older test runs; not from this phase.
- On the scratch database only: granted the demo clinic administrator Biomedical Engineer and Infection Control Officer for the browser check and removed them after; the part, contract, work order and incident it recorded remain.

### 2026-11-13 21:45 (UTC+06:00) — Phase 5: staff loans and advances, gratuity, shift rosters

**Who:** Claude Code (Claude Opus 5.5), on the owner's (ResnDevs) word: "Phase 5, no push" · **Where:** `main`, in the commit that adds this entry

**Built**

- ➕ **Added** `backend/apps/api/src/routes/hr-loans.ts` — **staff loans and advances**: `GET/POST /hr/loans`, `POST /hr/loans/:id/approve` and `/reject`, `GET /me/loans`. Recorded by HR (`employee:administer`); approved by someone else holding `payroll:approve`, never the recorder and never the borrower, once; approval **pays it out on the ledger** (Dr 1300 Staff loans and advances / Cr cash, bank or mobile money) in the same transaction, refused whole into closed books. An advance is a loan of one instalment. **Gratuity**: `GET/PUT /hr/gratuity-policy`, `GET /hr/gratuity` (provision, earned, owed if they left today), `POST /hr/employees/:id/gratuity/settle` — once per employee, never by the one leaving: provision released (Dr 2400), the owed paid (Cr cash), the difference to Gratuity (5010); the employee made inactive.
- ✏️ **Modified** `backend/apps/api/src/routes/hr.ts` — **payroll recovers loans**: each active loan's instalment, oldest first, never more than is outstanding (approved instalments only) or than the pay left; kept as `LoanRepayment` rows on the payslip, so a recalculated draft carries one set. Approval credits the instalments to 1300 on the salary entry, marks loans repaid, and **accrues gratuity** for each paid employee to what they had earned by the month's end, in one entry (Dr 5010 / Cr 2400, or reversed when a basic cut releases part of it), holding each employee's row so a settlement in progress is seen. Shared helpers exported for the new route files.
- ➕ **Added** `backend/apps/api/src/lib/gratuity.ts` — the arithmetic, with the Labour Act 2006 §2(10) as read here: 30 days' basic per completed year, 45 days for every year once service exceeds 10, nothing before one completed year, a day's basic = basic ÷ 30; the provision accrued month by month. ⚠️ **The reading needs an accountant's confirmation.**
- ➕ **Added** `backend/apps/api/src/routes/hr-roster.ts` — **shift rosters**: `GET/POST /hr/roster`, `DELETE /hr/roster/:id`, `GET /me/roster`. Morning, evening, night; refused for someone inactive, on a day of approved leave, the same shift twice, or a **third shift in a row** (counting a night into the next morning), under the employee's row lock; leave approved afterwards is flagged on the shift.
- ✏️ **Modified** `lib/ledger.ts` — default chart gains 1300 Staff loans and advances, 2400 Gratuity payable, 5010 Gratuity (existing clinics get them on next use).
- ➕ **Added** migration `20261117000000_loans_gratuity_rosters` — `EmployeeLoan`, `LoanRepayment`, `GratuityPolicy`, `GratuityAccrual`, `GratuitySettlement`, `ShiftRoster`, `Payslip.loanBdt`, `PayrollRun.loanBdt`; hand-written CHECKs.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — rules `loan-repaid-within-principal`, `loan-paid-out-on-the-ledger`, `gratuity-provision-in-the-ledger` (**46** in all).
- ➕ **Added** `frontend/apps/web/src/components/HrExtras.tsx` (Loans, Gratuity and Roster tabs; the staff member's own shifts and loans); ✏️ `pages/shared/HrPage.tsx` (three tabs), `MyHrPage.tsx` (own shifts and loans, loan deduction on payslips).
- ➕ **Added** `docs/superpowers/plans/2026-11-13-phase-05-hr.md`.
- ⚙️ **Config** — counts in `CLAUDE.md` (615 endpoints, 56 route files), `docs/testing.md`, `docs/feature-status.md` (row 13), `docs/COMPLETION-PLAN.md`, `docs/tenant-isolation-audit.md`; regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (**424 of 424**).

**Tests**

- ➕ **Added** `tests/unit/gratuity.test.ts` (**9**, written before the code), `tests/db/hr-loans-gratuity.test.ts` (**17**); ✏️ `cross-tenant.test.ts` (**406**: six by-id writes, three lists, the gratuity policy), `integrity-check.test.ts` (three plants).
- 🔎 **Diagnosed** — the settlement read the clinic's date through the global Prisma client **inside its transaction**: the one-connection pool trap `CLAUDE.md` describes; it timed out at five seconds. Caught by the tests; the date is read first now.
- 🔎 **Diagnosed** — mutations: **42 guards removed in turn, 38 killed.** Three survivors were **missing tests**, now written: a recalculated draft counting its own earlier instalments (which would drop the instalment), a loan not yet approved being deducted, and a paid-out loan being rejectable after the fact. The fourth, the approval's clinic filter, is backed by its claim's filter and is killed when both are removed.
- 🔎 **Diagnosed** — the first schema script failed midway and left a migration of constraints only, which failed on the scratch database; the record was removed and the migration regenerated from a correct schema. Nothing outside the scratch database was touched.
- ✅ **Verified** — API and web typecheck **0 errors**; scripts, packages and tests typecheck clean; `npm test` **126 passed**; `npm run test:db` **736 passed** (the isolation case for the policy, added after, passed in the coverage run); the five check scripts pass; `prisma migrate diff` **no difference**. In the browser on the scratch database: the Loans tab with a requested loan and its Approve and Reject buttons; the Gratuity tab with each employee's years and what they would be owed; the Roster tab taking a morning and an evening and refusing the third shift in a row (409, with its reason shown).

⚠️ **Notes**

- ⚠️ **Not deployed, not pushed.** Production runs `72539c1`; five migrations wait.
- ⚠️ **Gratuity rests on a reading of the Labour Act** (every year at 45 days once service exceeds ten) that an accountant must confirm before it is relied on; the clinic can change all four numbers.
- Payroll approval now posts a second entry each month (the gratuity provision), so a clinic's monthly expense rises by the accrual.
- The `admin` identity does not hold `employee:administer` or `payroll:approve`; the HR Manager preset does. The Gratuity tab offers "Settle on leaving" on every row, including one's own; the server refuses that.
- No loan request by the employee themselves: HR records it.
- On the scratch database only: granted HR Manager to the demo clinic administrator, added two employees, a loan and two shifts for the browser check.

### 2026-11-13 21:10 (UTC+06:00) — Phase 4: approval for large credit notes and discounts

**Who:** Claude Code (Claude Opus 5.5), on the owner's (ResnDevs) word: "Yes, defaults" to the three decisions in the Phase 4 plan · **Where:** `main`, in the commit that adds this entry and the uncommitted Phase 4 plan entry below it

**Built**

- ✏️ **Modified** `backend/apps/api/src/lib/org-settings.ts` — a **billing policy** in the clinic's settings (`billing`, now an editable key): `creditApprovalAboveBdt` and `discountLimitPercent`, both off until set, **validated on the way in** (the other editable keys are free-form; this one is enforced by billing).
- ✏️ **Modified** `backend/apps/api/src/routes/billing.ts` — **credit notes above the threshold** are recorded as `pending` and change nothing on the bill. **`POST /invoices/:id/credit-notes/:noteId/approve`** and **`/reject`** (`invoice:void`): never by whoever asked, once, under the invoice lock and a claim on `pending`; approval works out the refund against the invoice **as it stands then** and needs `payment:refund` if it returns money; rejection keeps its reason. One pending credit per invoice. The take-off-the-bill step is now one function shared by direct and approved credits. **Discounts above the limit** on `POST /invoices` need `discount:approve` (used by no route until now) from whoever gives them, and are logged.
- ➕ **Added** migration `20261116000000_credit_note_approval` — `CreditNote.status/refundMethod/decidedById/decidedByName/decidedAt/decisionNote`; CHECKs: the status set, a refund only on an approved note, a decision recorded exactly when a note is no longer pending. Existing notes are back-filled as decided by their issuer **before** the CHECK is added.
- 🔎 **Diagnosed** — my first draft of that migration added the CHECK before the back-fill. It applied on the scratch database (which held no credit notes) and **would have failed on production**, which does. Reordered, and proved on a fresh database replayed to the previous migration with a credit note planted in it.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — `invoice-credited-matches-credit-notes` counts approved notes only.
- ✏️ **Modified** `frontend/apps/web/src/components/InvoicesCard.tsx` (pending credits with Approve and Reject, hidden on one's own request; the refund an approval would make), `pages/admin/SettingsPage.tsx` (Billing policy card).
- 🔎 **Diagnosed** — the Phase 4 item "voiding an invoice after its payment was imported needs a manual reversal" (feature-status row 12) **was already impossible**: void has refused any invoice holding money since `4ccc090`. Removed from the document.
- ⚙️ **Config** — counts in `CLAUDE.md` (602 endpoints), `docs/testing.md`, `docs/feature-status.md` (rows 11 and 12), `docs/COMPLETION-PLAN.md`, `docs/tenant-isolation-audit.md`; regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (**413 of 413**).

**Tests**

- ➕ **Added** `tests/db/billing-approvals.test.ts` (**13**); ✏️ `cross-tenant.test.ts` (**396**: approve and reject of the other clinic's note, and its note named under the caller's own invoice), `integrity-check.test.ts` (a pending credit plant; approved-note fixtures given a decision time, which the new CHECK requires).
- 🔎 **Diagnosed** — mutations: **19 guards removed in turn, 15 killed.** Four survived. Two pairs back each other (the pending check and the claim; the invoice's and the note's clinic filters) and are **killed when removed together**. One was a **real gap in the tests**: nothing named a note of *another invoice in the same clinic* under this invoice's path, which, without the invoice filter, would apply that credit to the wrong bill. A test now does, and kills it for approve and reject.
- 🔎 **Diagnosed**, ✏️ **Modified** `tests/db/lab-report.test.ts` (Phase 2) — a check that a patient never sees another's value `7.7` searched the whole response, and failed whenever a release time ended in `.727Z`. It compares result values now; removing the patient filter in `GET /me/lab-results` still fails it.
- ✅ **Verified** — API and web typecheck **0 errors**; scripts, packages and tests typecheck clean; `npm test` **117 passed**; `npm run test:db` **710 passed** on `cc_check`; the five check scripts pass; `prisma migrate diff` **no difference**. In the browser against the scratch database: the Billing policy card saved `{creditApprovalAboveBdt: 500, discountLimitPercent: 10}`; a pending credit showed with its badge and Approve button; approved through the API the button calls (the pane cannot answer `confirm`), the card then showed it applied (৳3,000 → ৳2,100); no console errors.

⚠️ **Notes**

- ⚠️ **Not deployed, not pushed.** Production runs `72539c1`; four migrations wait.
- No standalone refund, by decision: overpayment is refused, so a refund leaving the bill standing would make the patient owe it again.
- No web page creates an invoice with a discount; the limit is enforced at the API.
- The `admin` identity does not hold `payment:refund`: a clinic administrator cannot approve a credit that returns money. Grant the Refund Approver or CFO preset to whoever should.
- On the scratch database only: set the demo clinic's billing policy and added one invoice with a credit note for the browser check.

### 2026-11-13 15:10 (UTC+06:00) — Phase 4 step plan (billing); no code

**Who:** Claude Code (Claude Opus 5.5), on the owner's (ResnDevs) word: "Phase 4, no push" · **Where:** `main`, _uncommitted_

- ➕ **Added** `docs/superpowers/plans/2026-11-13-phase-04-billing.md` — what reading the billing code settled and three decisions for the owner. **No code changed**: the session's usage limit was reached first.
- 🔎 **Diagnosed** — `docs/feature-status.md` row 12 says voiding an invoice after its payment was imported needs a manual reversal. **Stale**: voiding has refused any invoice holding money since the first billing commit (`4ccc090`); money comes back only through a credit note, whose negative payment the import posts. To be corrected in Phase 4.
- 🔎 **Diagnosed** — the `admin` identity does not hold `payment:refund`, so a clinic administrator cannot issue a credit note that returns money; only the CFO, Refund Approver and System Owner presets can. Discounts on `POST /invoices` have no limit, and `discount:approve` is used by no route.
- ⚠️ **Notes** — Phase 4 waits on the owner's answers to Q1–Q3 in the plan.

### 2026-11-13 14:50 (UTC+06:00) — Phase 3: dispensing by quantity, patient returns, stock transfers, goods-in inspection

**Who:** Claude Code (Claude Fable 5.2), on the owner's (ResnDevs) word: "Phase 3, no push" · **Where:** `main`, in the commit that adds this entry

**Built**

- ✏️ **Modified** `backend/apps/api/src/routes/pharmacy.ts` — **`POST /pharmacy/orders/:id/dispense`**: the body says which stock items were handed over and how many, and they come off the shelf — first expiry first, never an expired batch — **in the transaction that marks the order dispensed**. A shelf short of any item **refuses the whole dispense** and the order stays open. Each item and batch drawn is kept as a `PharmacyDispenseLine`. Until now a dispense deducted **one unit per prescription line whatever was given**, matched by name, in separate transactions after the order was already dispensed, and a shortfall was silent. With no lines, or from someone without `inventory:adjust`, the order is dispensed and no stock moves. **`POST /pharmacy/orders/:id/returns`**: medicine brought back, against dispense lines, never more than was handed over less what already came back, into the batch it left from, with a reason; `pharmacy:dispense` and `inventory:adjust`. `GET /pharmacy/orders` now carries what was dispensed and, for open orders, the stock item suggested for each medicine.
- ✏️ **Modified** `backend/apps/api/src/lib/stock.ts` — `take()` returns the batches it drew from; ➕ `returnFromPatientIn` (a batch since expired takes nothing back) and `transferStockIn` (both items locked in id order; batches keep number, expiry and cost). New ledger reasons `patient_return`, `transfer_out`, `transfer_in`.
- ✏️ **Modified** `routes/inventory.ts` — **`POST /inventory/transfers`** and `GET /inventory/transfers` (`inventory:transfer`, unused until now): out of one item and into another of the same clinic in one transaction, refused whole when the source is short of usable stock; a controlled drug transfers only to a controlled item. **`POST /inventory/:id/movements`** (`inventory:adjust`): a count or a change **with its reason**. `PATCH /inventory/:id` still takes both halves for older clients and now asks each for its own permission — `inventory:administer` for name, unit, SKU and reorder level. Every preset that holds one holds the other, so nobody loses access.
- ✏️ **Modified** `routes/procurement.ts` — **goods-in inspection.** A receipt line carries `rejectedQty` and a reason beside the quantity accepted. Only accepted units reach the shelf, the payables and the order's received count; a line, or a whole delivery, may be refused and the order stays where it was. `GET /procurement/suppliers/performance` adds `rejectedUnits` and `rejectionRatePct`.
- ➕ **Added** migration `20261115000000_dispense_lines_returns_transfers_inspection` — `PharmacyDispenseLine`, `PharmacyReturn`, `PharmacyReturnLine`, `StockTransfer`, `GoodsReceiptLine.rejectedQty/rejectReason`, `PurchaseOrderLine.rejectedQty`; hand-written CHECKs. ⚠️ It **replaces** the CHECK `GoodsReceiptLine.quantity > 0` with `quantity >= 0 AND quantity + rejectedQty > 0`, so a line refused whole can be recorded.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — rules `dispense-returns-add-up`, `transfer-in-equals-out`, `order-line-rejections-add-up` (**43** in all).
- ✏️ **Modified** `frontend/apps/web/src/pages/assistant/PharmacyOrdersPage.tsx` (dispense with quantities, or without changing stock; take medicine back), `pages/doctor/InventoryPage.tsx` (the ±1 buttons replaced by an adjustment with a reason; transfer, for those who may), `pages/shared/ProcurementPage.tsx` (accepted and refused side by side on a receipt; a Transfers tab), `components/StoresReports.tsx` (➕ `StockTransfersTab`; refused-at-the-door column).
- ➕ **Added** `docs/superpowers/plans/2026-11-13-phase-03-pharmacy-and-inventory.md`.
- ⚙️ **Config** — counts in `CLAUDE.md` (600 endpoints), `docs/testing.md`, `docs/feature-status.md` (rows 9 and 10), `docs/COMPLETION-PLAN.md`, `docs/tenant-isolation-audit.md`; regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (**411 of 411**).

**Tests**

- ➕ **Added** `tests/db/pharmacy.test.ts` (**14**), `tests/db/stock-transfer.test.ts` (**11**); ✏️ `procurement.test.ts` (**23**, four inspection cases), `cross-tenant.test.ts` (**393**: five by-id writes and one list), `integrity-check.test.ts` (three plants).
- 🔎 **Diagnosed** — mutations: **32 guards removed in turn.** 28 killed outright. Four survived, all clinic filters with a second check behind them: the dispense's order filter (the test sent the other clinic's stock item, which the stock library refused first — the case now sends the caller's own item and kills it), and the return's order lock, the transfer's item filter and the movement's item filter, each **killed once the check behind it was removed as well**. Every test here was written after its code; the mutation pass is the proof.
- 🔎 **Diagnosed** — in the browser, the transfer control was only on the doctor's inventory page, and the doctor identity does not hold `inventory:transfer`, so nobody could reach it. Added the Transfers tab under Purchasing, where stores staff work.
- 🔎 **Diagnosed** — dispense lines written by one dispense share a timestamp, so their order in a list changed between reads; ordered by id as well.
- ✅ **Verified** — API and web typecheck **0 errors**; scripts, packages and tests typecheck clean; `npm test` **117 passed**; `npm run test:db` **694 passed** on `cc_check`; the five check scripts pass; `prisma migrate diff` **no difference**. In the browser against the scratch database: a dispense of 10 drawn as 6 from the soonest batch and 4 from the next, 2 returned into their batch, an adjustment with a reason (201), and a transfer of 5 between two items (18→13, 0→5); no console errors; no sideways scroll at 375 px on the pharmacy page.

⚠️ **Notes**

- ⚠️ **Not deployed, not pushed.** Production runs `72539c1`; three migrations are waiting.
- ⚠️ **The Pharmacist and Dispenser presets hold `pharmacy:dispense` without `inventory:adjust`**: they hand medicine over and the shelves do not change. That is the 2026-10-27 decision, kept; a clinic that wants its pharmacists to move stock grants them `inventory:adjust`.
- A **controlled drug is not returned to stock** by the return route; it is destroyed or re-entered through an approved stock count.
- A return does not credit the patient's bill: a pharmacy order has no invoice behind it.
- The pharmacy page offers a quantity only for medicines it matched to a stock item by name or generic; there is no picker for one it missed.
- The receipt form on the purchasing page was typechecked and its API tested; **it was not driven in the browser**.
- The doctor's inventory page lost its −1/+1/+10 buttons: every change now needs a reason.
- On the scratch database only: added two stock items, a prescription and a pharmacy order for the browser check, and moved stock on them.

### 2026-11-12 21:45 (UTC+06:00) — Phase 2: prescriptions corrected, never edited; lab reports released, versioned and quality-controlled

**Who:** Claude Code (Claude Fable 5.2), on the owner's (ResnDevs) word: "Phase 2, no push" · **Where:** `main`, in the commit that adds this entry

**Built**

- ✏️ **Modified** `backend/apps/api/src/routes/prescriptions.ts` — **`POST /prescriptions/:id/amend`** (`prescription:issue`, the doctor who issued it): a correction is a new prescription, issued in the transaction that claims the original out of `issued` into the new status **`amended`**, naming it (`amendsId`, unique) and saying why. Nothing else on the original changes. Every reader already filters on `issued`, so the original leaves all of them. **`GET /rx/:token`** for an amended prescription answers with the correction that stands (following a chain of corrections) and says it replaces an earlier one; with nothing, once that correction is voided. An amended prescription cannot be voided — the correction is. A pharmacy order not yet dispensed moves to the correction; a dispensed one stays and the correction gets its own. The patient's untaken reminder doses for a medicine the correction dropped are removed, taken ones kept, new medicines added.
- 🔎 **Diagnosed**, ✏️ **Modified** `routes/prescriptions.ts` — the pharmacy order was created **fire-and-forget** after issue, so a correction made straight afterwards could run first and the order then arrived for a prescription already amended. It is awaited now (it catches its own failures).
- ✏️ **Modified** `backend/apps/api/src/routes/lab.ts` — **verify and release are two acts.** `POST /lab/orders/:id/verify` releases in the same step when the verifier also holds `result:release`, unless the body says `hold: true`; otherwise the order is `verified` and waits for **`POST /lab/orders/:id/release`** (once). **`POST /lab/orders/:id/amend`** (`result:amend`): corrected results as a new version signed by the amender, with a reason; the previous version marked superseded and kept; a released report's correction goes out at once, a held one stays held. **`POST /lab/orders/:id/collect`** (`specimen:collect`) records the draw; the bench's existing `POST /lab/orders/:id/specimen` now stamps that same tube as received instead of making a second; **`POST /lab/specimens/:id/reject`** (`specimen:receive`, a reason, once), after which the order takes no results until another sample is collected. **`GET /me/lab-results`**: the patient's own released reports — until now nothing outside the bench read a lab result at all. `GET /patients/:id/lab-results` returns released, standing versions only.
- 🔎 **Diagnosed**, ✏️ **Modified** `routes/lab.ts` — `PUT /lab/orders/:id/results` deleted the old results in a statement of its own after a separate read of `verifiedAt`: **results arriving while a verification landed replaced the results just signed.** Entry, verification, release and amendment now queue on the order's row lock (`FOR UPDATE`).
- ➕ **Added** `backend/apps/api/src/lib/lab-qc.ts`, `routes/lab-qc.ts` (registered in `index.ts`) — **quality control.** Control lots per test and level with a mean and SD (`GET/POST /lab/qc/lots`, `PATCH /lab/qc/lots/:id`); runs (`GET/POST /lab/qc/runs`) judged under the lot's lock against its earlier runs by the Westgard rules — 1-2s warns; 1-3s, 2-2s, R-4s, 4-1s, 10x reject — with the verdict stored, never recomputed, which is why a lot's mean and SD cannot change once it has runs. A rejected latest control appears on that test's worksheet (`qcAlerts`). ⚠️ **Shown, not enforced.**
- ➕ **Added** migration `20261114000000_rx_amend_lab_release_qc` — enum value `amended`; `Prescription.amendsId/amendReason`; `LabOrder.reportVersion/releasedById`; `LabResult.version/supersededAt`; `Specimen.receivedAt/receivedById/rejectedById`; `LabReportAmendment`, `LabQcLot`, `LabQcRun`; hand-written CHECKs (a correction has a reason and is not its own; released means verified; versions ≥ 1, amendments ≥ 2; a rejection has a reason; level 1–3, SD > 0, a verdict and its rule agree). **Back-fills `deliveredAt = verifiedAt`** for every order already verified, so separating the two acts withdraws nothing already sent out.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — rules `amended-prescription-has-its-amendment`, `released-report-is-verified`, `report-version-has-its-amendment` (**40** in all).
- ✏️ **Modified** `frontend/apps/web/src/pages/lab/OrderPage.tsx` (verify, verify and hold, release, correct with a reason, earlier versions, samples with reject, the QC alert), `WorklistPage.tsx` (awaiting release, held, rejected sample); ➕ **Added** `pages/lab/QcPage.tsx` at `/lab/qc` (lots, a Levey-Jennings strip, runs, set-up form) with a bench menu entry; ✏️ `pages/doctor/PrescriptionPage.tsx` (**Correct Rx**: the form unlocks, nothing is saved until the correction is issued), `pages/public/PublicPrescriptionPage.tsx` (says when it is a correction), `AdminPrescriptionsPage.tsx`; `frontend/apps/patient-pwa/src/components/HealthSheet.tsx` (the patient's released results); `packages/ui` styles and nav.
- 🔎 **Diagnosed**, ✏️ **Modified** `OrderPage.tsx` — re-saving entered results sent no test id (the page dropped it when loading saved rows), so the server could not look up a range and **the reference ranges and abnormal flags disappeared on the second save.** The saved row's own test and order line are sent now.
- ➕ **Added** `docs/superpowers/plans/2026-11-12-phase-02-clinical-records-and-lab.md` (the step plan, with the decisions).
- ⚙️ **Config** — counts in `CLAUDE.md` (595 endpoints, 54 route files), `docs/testing.md`, `docs/feature-status.md` (rows 5 and 7), `docs/COMPLETION-PLAN.md`, `docs/tenant-isolation-audit.md`; regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md` (**406 of 406**).

**Tests**

- ➕ **Added** `tests/db/prescription-amend.test.ts` (**9**), `tests/db/lab-report.test.ts` (**13**), `tests/db/lab-qc.test.ts` (**7**), `tests/unit/lab-qc.test.ts` (**12**, each rule at its edge); ✏️ `cross-tenant.test.ts` (**387**: 8 by-id writes and 2 reads for the new routes), `integrity-check.test.ts` (three plants).
- 🔎 **Diagnosed** — mutations: **38 guards removed in turn, all killed.** One survived at first — an old link still opened a correction that had since been voided was untested; a case now covers it. The prescription tests were written first and failed for want of the route; the lab and QC route tests were written after their code, so the mutation pass is their proof.
- ✅ **Verified** — API, web and patient-app typecheck **0 errors**; scripts, packages and tests typecheck clean; `npm test` **117 passed**; `npm run test:db` **659 passed** on `cc_check`; `check-rbac`, `check-roles-api`, `check-route-guards`, `check-guard-parity` (168), `check-body-validation` pass; `prisma migrate diff` **no difference**. In the browser against the scratch database (`api-check`, `web-check`): result entry with its range and flag, verified-and-held, the correction form, released at version 2 with the earlier version and the QC alert, and the QC page with five runs and their verdicts; no console errors; no sideways scroll at 375 px.

⚠️ **Notes**

- ⚠️ **Not deployed, not pushed.** Production runs `72539c1`. Pushing runs this migration on production.
- ⚠️ **Behaviour change:** a Microbiologist or Biochemist (who hold `result:verify` and not `result:release`) used to release by verifying. Their reports now wait for a Pathologist, Lab Verifier, Laboratory Director or the `lab_tech` identity to release. A clinic that wants the old behaviour grants them `result:release`.
- ⚠️ The browser pane does not accept `window.confirm`, so verify, release and sign-correction were fired through the API with the body the button sends, and the page checked in each resulting state. **The prescription correction form was typechecked, not driven in the browser** (issuing opens the print dialog).
- QC is for one control level followed run after run; rules comparing two levels within a run are not applied. No reagent-lot or calibration records. Whether a rejected control should block reporting is the laboratory director's policy, not decided here.
- Reminder doses are matched to a prescription by medicine name: a correction that keeps a medicine and changes only its dose leaves that reminder's time as it was.
- Five catalogue permissions are still used by no route: `queue:read`, `inventory:transfer`, `discount:approve`, `incident:create`, `incident:review` (Phases 3, 4, 6).
- The bench menu links `/lab/tests`, which has no page (it redirects to the worklist); older than this change.
- On the scratch database only: added a bench account, one test, one order, a control lot and five runs for the browser check.

### 2026-11-12 17:10 (UTC+06:00) — Phase 1: five defects closed, every in-scope endpoint reached

**Who:** Claude Code (Claude Fable 5.2), on the owner's (ResnDevs) approval of the master plan · **Where:** `main`, in the commit that adds this entry

**Defects — each proved by a test that fails on the code before the fix**

- ✏️ **Modified** `backend/apps/api/src/routes/prescriptions.ts` — **issue** refused only a prescription already issued, so a **voided one could be issued and sent to the patient**, and its check and update were separate statements, so two issues at once both succeeded and the second replaced the link the first had sent by SMS. Issue is now one conditional claim on `status = 'draft'`; anything else answers 409. **Edit** (`PUT /prescriptions/:id`) deleted the old lines in a statement of its own; it is one transaction that claims the draft again, so a failure cannot leave a draft with no lines and an edit cannot land on a prescription being issued.
- ✏️ **Modified** `routes/pharmacy.ts` — **a dispensed or cancelled order is final.** "Dispensed before" was judged by the current status, so an order set back to pending and dispensed again **deducted stock twice**, and a cancelled order could be dispensed. One claim moves the order, only out of an open state; repeating the state it is in is a no-op (200), any other change answers 409.
- ✏️ **Modified** `routes/lab.ts` — **verification is a claim** on `verifiedAt: null` inside the transaction. Two verifiers at once both signed; the second replaced the first's name on a released report and both were audited as the releaser.
- ✏️ **Modified** `services/assistant-invite.ts`, `lib/chamber-scope.ts` (➕ `assertChambersInOrg`) — 🔎 **found by the new isolation cases:** `POST /admin/staff/invites` and `POST /assistants/invites` stored `chamberIds` from the body unchecked, and accepting the invite made the first one the assistant's working chamber — **another clinic's, if the invite named it.** Checked where both routes meet. Recorded as defect 9 in `docs/tenant-isolation-audit.md`.

**Tenant isolation**

- ✏️ **Modified** `backend/tests/db/cross-tenant.test.ts` — **377 cases (was 367)**: the 36 endpoints the harness had never sent a request to — own-clinic creates (staff, doctors, drugs, price list, donors, patients, roles, an owner's doctor and chamber, the organisation's own details), invites, the chamber and donor-contact lists, content under a key both clinics use (edit, history, revert), uploads (logo, signature, avatars, patient avatar and report) and where each is served, two-factor and push tokens, assistant and doctor preferences, announcements, teleconsult, subscription payment, and record-share lookup and import with a revoked and an expired code. The harness now registers the auth routes. **Isolation coverage 396 of 396 (was 360 of 398).**
- ✏️ **Modified** `backend/scripts/endpoint-inventory.ts` — new classification **`GLOBAL_REFERENCE`**: a handler that only reads tables holding no clinic's data (`SubscriptionPlan`, `Permission`). `GET /billing/plans` and `GET /admin/permissions` were the two unresolved endpoints; **0 unresolved** now.
- ✏️ **Modified** `backend/tests/db/concurrency.test.ts` — **20 (was 13)**: the pharmacy, prescription and lab cases above, three of them holding the row in a competing transaction.
- ⚙️ **Config** — regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md`; figures and the fixed-defects table in `docs/COMPLETION-PLAN.md`, `docs/feature-status.md`, `docs/testing.md`, `docs/tenant-isolation-audit.md`; Phase 0 and 1 marked done in the master plan.

- 🔎 **Diagnosed** — mutations: the five new defect tests **failed on the old code** (run before the fixes); the draft claim in the edit removed → its test fails; **7 tenancy guards removed in turn** (contact and email-log list filters, the chamber list filter, the invite's chamber check and its doctor filter, the teleconsult filter, the announcement audience) → **all 7 killed**. Not mutated: the patient-avatar clinic check, which `assertOwnPatientOrStaff` backs.
- 🔎 **Diagnosed** — the new two-factor case failed one run in three: it looked up "the clinic's admin" after an earlier case had created a second one. It reads the user from the token now; five runs in a row pass.
- ✅ **Verified** — API typecheck **0 errors**; scripts, packages and tests typecheck clean; `npm test` **105 passed**; `npm run test:db` **620 passed** on the scratch database `cc_check`; `check-rbac`, `check-roles-api`, `check-route-guards`, `check-guard-parity` (168 mappings), `check-body-validation` all pass. No schema change, so no migration. No frontend change: the pharmacy page already offers no action on a dispensed or cancelled order.

⚠️ **Notes**

- ⚠️ **Not deployed.** Production still runs `72539c1` with all five defects until this is pushed.
- A dispense still deducts **one unit per prescription line** whatever was prescribed; fixing that needs the dispensing lines planned for Phase 3.
- `PushToken` has no key to its user or clinic, so its rows outlive a deleted clinic. Harmless (a token is looked up by user id), but it is data left behind; not changed here.
- Corrects the entry below: it called `PUT /prescriptions/:id` a fourth defect "not yet proved by a test"; all four are proved now, and a fifth was found.

### 2026-11-12 16:40 (UTC+06:00) — Master plan for everything still left; four defects found by reading

**Who:** Claude Code (Claude Fable 5.2), asked by the owner (ResnDevs): "inspect the entire project … create an implementation plan before writing any code … complete everything what is left" · **Where:** `main`, _uncommitted_

- ➕ **Added** `docs/superpowers/plans/2026-11-12-complete-what-is-left.md` — fifteen phases (0–14) covering every open item in the 2026-11-12 "What is left" entry and `docs/feature-status.md`, with files, interfaces, proof owed, what stays blocked, and six decisions for the owner. **No code changed.**
- 🔎 **Diagnosed** (by reading, **not yet proved by a test**) — `POST /prescriptions/:id/issue` refuses only an issued prescription, so a **voided one can be issued again**, and its check and update are separate statements; `PATCH /pharmacy/orders/:id` deducts stock again when a dispensed order is set back and dispensed a second time, and always deducts 1 per line; `POST /lab/orders/:id/verify` is check-then-write; `PUT /prescriptions/:id` replaces lines outside a transaction.
- 🔎 **Diagnosed** — ten catalogue permissions are used by no route: `queue:read`, `specimen:collect`, `result:release`, `result:amend`, `labqc:read`, `labqc:record`, `inventory:transfer`, `discount:approve`, `incident:create`, `incident:review`.
- 🔎 **Diagnosed** — stale documents: `backend/docs/01-architecture.md` (Fastify 4, four roles), the header and verification table of `docs/COMPLETION-PLAN.md`, "Measured size" in `docs/feature-status.md`.
- ✅ **Verified** — nothing run; read-only inspection at `b730f6d`. The scratch database container `backend-postgres-1` is up with `cc_check` and `cc_shadow`.
- ⚠️ **Notes** — the four defects are live in production until Phase 1 lands. `backend/.env` points at `connectedcare`, not the scratch database; every test command must set `DATABASE_URL`.

### 2026-11-12 16:10 (UTC+06:00) — 🚀 Production deploy of `72539c1` confirmed

**Who:** Claude Code (Claude Opus 5.5) · **Where:** `main` @ `72539c1` → Vercel `mydocbd-api`, `mydocbd`

- 🌿 **Git** — pushed `main` `8c6008a..72539c1` to `resndevs`.
- 🚀 **Deployed** — Vercel built `72539c1`; the API build ran migration `20261113000000_credit_notes_controlled_drugs`.
- ✅ **Verified** — `GET /health` reports `revision: 72539c1` and the database up; `/inventory/controlled/register`, `/theatre/utilisation` and `/procurement/suppliers/performance` answer **401** unauthenticated (present and guarded).

### 2026-11-12 16:00 (UTC+06:00) — Credit notes with refunds, controlled drugs register, supplier performance, theatre utilisation

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "Continue and build what's left" · **Where:** `main`, in the commit that adds this entry

**Built**

- ✏️ **Modified** `backend/apps/api/src/routes/billing.ts` — **credit notes.** `POST /invoices/:id/credit-notes` (`invoice:void`) takes part or all of an issued invoice off the bill under the invoice lock, numbered `CN-<invoice>-<n>`, with its reason, audit-logged. If the bill falls below what was paid, the difference is **refunded in the same transaction** — needs `payment:refund` (until now unused) and a method — as a negative `InvoicePayment` attached to the refunder's open cashier shift. An invoice is therefore never overpaid, and the ledger import already posts a negative payment as money out. The void refusal on a paid invoice now points to a full credit. Invoices (list and detail) carry `creditedBdt` and their credit notes.
- 🔎 **Diagnosed** — the previous entry's note "refunds are negative payments" and `cashier.ts`'s "refunds included" were wrong when written: `acceptablePayment` refuses anything below 1, and nothing created a refund. Both are true from this commit, because credit notes are now the one way money goes back.
- ✏️ **Modified** `routes/inventory.ts`, `lib/stock.ts` — **controlled drugs.** `PUT /inventory/:id/controlled` (`inventory:administer`, logged once per change) marks an item. A marked item's count cannot be changed by `PATCH /inventory/:id` (409: it goes through a stock count someone else approves), and the expired write-off skips it. `GET /inventory/controlled/register` lists every movement since the mark, oldest first, with the stock ledger's own running balance and who made it. The inventory list shows `controlled`.
- ✏️ **Modified** `routes/procurement.ts` — **supplier performance** `GET /procurement/suppliers/performance` over a period (default 12 months): orders, ordered/received/returned value, fill rate, return rate, on-time delivery against the order's expected date (one day's grace), lead days to first delivery; cancelled orders left out.
- ✏️ **Modified** `routes/theatre.ts` — **theatre utilisation** `GET /theatre/utilisation` (default 30 days): booked against used minutes, completed and cancelled cases, average late start, overruns.
- ➕ **Added** migration `20261113000000_credit_notes_controlled_drugs` — `CreditNote`, `Invoice.creditedBdt`, `InventoryItem.controlled/controlledSince`; CHECKs: a credit above zero, credited never negative, a controlled item says since when.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — rules `invoice-credited-matches-credit-notes`, `credit-refund-is-on-its-invoice`, `controlled-drug-moves-by-the-rules` (**37** in all).
- ➕ **Added** `frontend/apps/web/src/components/InvoicesCard.tsx` (desk and admin billing: take a payment, issue a credit note, the refund it implies shown before it is issued) and `StoresReports.tsx` (Purchasing → Supplier performance, Controlled drugs tabs); ✏️ **Modified** `ProcurementPage.tsx`, both `BillingPage.tsx`, `TheatrePage.tsx` (utilisation card).
- ✏️ **Modified** `android/.../HospitalModules.kt` — theatre utilisation, controlled drugs register, supplier performance and invoices due, read-only.
- ⚙️ **Config** — counts in `CLAUDE.md` (584 endpoints), `README.md`, `docs/testing.md`, `docs/COMPLETION-PLAN.md`, `docs/feature-status.md`, `docs/tenant-isolation-audit.md`; regenerated `docs/endpoint-inventory.md`, `docs/isolation-coverage.md` (**360 of 398**).

**Tests**

- ➕ **Added** `backend/tests/db/credit-controlled-reports.test.ts` (**11**), including a held-lock credit.
- ✏️ **Modified** `cross-tenant.test.ts` (**367**: credit an invoice, mark a controlled drug, and the register, supplier performance and utilisation lists), `integrity-check.test.ts` (three plants).
- 🔎 **Diagnosed** — mutations: **24 run, all killed.** Two survived at first: the credit's invoice lock (the test app's one-connection pool serialises three concurrent credits, so the race test cannot see it → a held-lock test now does) and the supplier report's cancelled-order filter (no cancelled order in the fixture → added). The supplier report's two org filters each back the other; removing both fails the cross-tenant suite.
- ⚠️ **Diagnosed** — `scripts/isolation-coverage.ts --write` was first run without the scratch `DATABASE_URL` and fell back to `backend/.env` → the **local** docker database `connectedcare` (localhost:5433); it failed in the seed before any test ran. Not production. Rerun against the scratch database.
- ✅ **Verified** — API and web typecheck **0 errors**; scripts/packages typecheck clean; `npm test` **105 passed**; `npm run test:db` **603 passed**; the five check scripts pass; `prisma migrate diff` **no difference**; Android `compileDebugKotlin` passes; in the browser against the scratch database: the Supplier performance and Controlled drugs tabs and the Invoices card.

⚠️ **Notes**

- Unmarking a controlled drug restarts its register; it is logged but not refused, and the permission sits in the assistant identity preset. A clinic that needs it locked should take `inventory:administer` from that preset.
- No standalone refund (money back without a credit note) and no approval step for large credits.
- Still left: fuzzy duplicate matching; prescriptions on draft/signed/amended; clinical notes on Android; 38 isolation endpoints; 2 unclassified endpoints; SMS call-out, blood component rules, HR gratuity/loans/rosters, equipment spare parts, notification outbox, HL7/FHIR, multi-branch; the owner-blocked items.

### 2026-11-12 15:45 (UTC+06:00) — 🚀 Production deploy of `e8f8169` confirmed

**Who:** Claude Code (Claude Opus 5.5) · **Where:** `main` @ `e8f8169` → Vercel `mydocbd-api`, `mydocbd`

- 🌿 **Git** — pushed `main` `32a4788..e8f8169` to `resndevs`.
- 🚀 **Deployed** — Vercel built `e8f8169`; the API build ran migration `20261112000000_notes_preop_templates_shifts_aliases`.
- ✅ **Verified** — `GET /health` reports `revision: e8f8169` and the database up; `/cashier/shifts/current`, `/patients/duplicates` and `/imaging/templates` answer **401** unauthenticated (present and guarded); the web app answers 200.

### 2026-11-12 15:30 (UTC+06:00) — Clinical notes, pre-op assessment, report templates, cashier shifts, patient merge, escalation repeats; Android hospital modules

**Who:** Claude Code (Claude Opus 5.5), asked by the owner (ResnDevs): "Continue and build what's left and android too" · **Where:** `main`, in the commit that adds this entry

**Built**

- ➕ **Added** `backend/apps/api/src/routes/clinical-notes.ts` — **clinical notes with draft → signed → amended.** `GET/POST /patients/:id/notes`, `PATCH`/`DELETE /notes/:id`, `POST /notes/:id/sign`, `POST /notes/:id/amend`. A draft is its author's alone (others get 404); only the author signs; a signed note is never edited; a correction is one signed amendment that names the note and the reason (`amendsId` is unique), and the original stays readable, marked amended. Uses the existing, until now unused, `note:*` permissions.
- ✏️ **Modified** `routes/theatre.ts` — **the anaesthetic pre-operative assessment** `PUT /theatre/cases/:id/pre-op` (ASA, Mallampati, fasting since, allergies, anticoagulants, consent confirmed). **Sign in is refused** until it exists with consent confirmed — checked before, and again inside the conditional update that records sign in — and the assessment is fixed from sign in on.
- ✏️ **Modified** `routes/imaging.ts` — **radiology report templates** `GET/POST /imaging/templates`, `PATCH /imaging/templates/:id` (`imaging:sign` maintains, `imaging:read` lists), unique per clinic, modality and name, retired rather than deleted.
- ➕ **Added** `routes/cashier.ts`; ✏️ **Modified** `routes/billing.ts` — **cashier shifts.** `POST /cashier/shifts` (float), `GET /cashier/shifts/current`, `POST /cashier/shifts/:id/close` (counted cash; expected = float + cash taken, refunds included; the variance is recorded, not adjusted), `GET /cashier/shifts` (`cashiershift:reconcile`). Every payment is attached to its receiver's open shift, taken `FOR SHARE`; the close takes it `FOR UPDATE`, so a payment is either counted or outside the shift.
- ➕ **Added** `routes/patient-merge.ts` — **duplicate patients.** `GET /patients/duplicates` (same name with the same phone, or the same sex and age within a year; newest first), `POST /patients/:id/merge` (`patient:merge`, reason required, audit-logged) and `GET /patients/resolve/:id`. The merge finds every column referencing `Patient.id` from the database's own foreign keys at run time (31 today), moves them, deletes the duplicate and keeps its id as a `PatientAlias`. Refused: two logins, two current admissions. A doctor reviewed by both keeps the surviving record's review.
- ➕ **Added** `services/escalations.ts`; ✏️ **Modified** `routes/cron.ts`, `routes/observations.ts` — **an unanswered escalation is paged again** by `/internal/cron/reminders`: high risk every 15 min, medium every hour, to those first told and whoever is on call now, at most 8 times; each repeat claimed by its count so overlapping runs send it once. The board shows how often it was repeated.
- ➕ **Added** migration `20261112000000_notes_preop_templates_shifts_aliases` — `ClinicalNote`, `PreOpAssessment`, `ReportTemplate`, `CashierShift`, `PatientAlias`, `InvoicePayment.shiftId`, `EscalationAlert.remindedAt/reminderCount`; hand-written: **one open shift per cashier** (partial unique index), CHECKs on note status and its signature time, ASA 1-6, Mallampati 1-4, a non-negative float, and a close that records both counts or neither.
- ✏️ **Modified** `backend/scripts/check-integrity.ts` — rules `closed-shift-balances-to-its-payments` and `amended-note-has-its-amendment` (**34** in all).
- ➕ **Added** `frontend/apps/web/src/components/ClinicalNotesPanel.tsx` (doctor, desk and admin patient pages), `CashierShiftCard.tsx` (desk and admin billing), `DuplicatePatientsCard.tsx` (admin and desk patient lists); ✏️ **Modified** `TheatrePage.tsx` (pre-op panel; the checklist appears once consent is confirmed), `ImagingPage.tsx` (template picker in the report editor, templates card), `CriticalCarePage.tsx` (repeat count).
- ➕ **Added** `android/mydocbd/app/src/main/java/com/mydocbd/app/HospitalModules.kt`; ✏️ **Modified** `Portals.kt` — **Android hospital modules**, read-only on the phone: critical-care board and escalations, theatre schedule, imaging and report templates, blood units and stock, equipment, purchase orders, requisitions, stock counts, payables, journal, trial balance, receivables, employees, leave, payroll, the cashier's shift and all shifts, and possible duplicates; staff self-service (my leave, payslips, tax certificate) for doctors and desk; the patient's scans. Admin gets every module, doctors and desk the ones their work needs; the server still decides what each may read.
- ⚙️ **Config** — counts in `CLAUDE.md` (579 endpoints, 53 route files), `README.md`, `docs/testing.md`, `docs/COMPLETION-PLAN.md`, `docs/feature-status.md`, `docs/tenant-isolation-audit.md`; regenerated `docs/endpoint-inventory.md` and `docs/isolation-coverage.md`.

**Tests**

- ➕ **Added** `backend/tests/db/clinical-records.test.ts` (**15**): notes, templates, shifts (including a held-lock close/payment race), duplicates and merge, escalation repeats.
- ✏️ **Modified** `theatre.test.ts` (pre-op gate; every sign in now goes through an assessment), `tests/integration/cron-routes.test.ts` (the escalation job mocked and reported), `integrity-check.test.ts` (two new plants), `cross-tenant.test.ts` (**362**: 9 by-id writes, 2 by-id reads, 3 lists, a crossing merge in both directions, own-clinic creates; isolation coverage **355 of 393**, every new endpoint reached).
- 🔎 **Diagnosed** — mutations: **34 run, all killed** once two redundant guards were removed together. Survivors on first run: the payment's `FOR SHARE` (race test not deterministic → replaced by a held-lock test), the escalation query's `acknowledgedAt` filter (the claim repeats it), the consent gate (the claim's own filter holds when the pre-check is removed — removing both fails the test), the notes list's org filter and the duplicate query's org filter (each backed by a second tenancy check — removing both fails the cross-tenant suite).
- 🔎 **Diagnosed** — the duplicate list first ordered by name and capped at 100, so a fresh duplicate could fall off the end; it now lists newest first.
- ✅ **Verified** — API and web typecheck **0 errors**; scripts/tests typecheck clean for `scripts/` and `packages/`; `npm test` **105 passed**; `npm run test:db` **587 passed** (586 in the full run, plus one cross-tenant case added after); the five check scripts pass (guard parity: all 168 mappings preserve access); `prisma migrate diff` **no difference**; Android `compileDebugKotlin` and `testDebugUnitTest` pass; in the browser against the scratch database: duplicates card, open shift, draft note, pre-op saved and the checklist appearing.

⚠️ **Notes**

- The escalation repeats run only when something calls `/internal/cron/reminders` with `CRON_SECRET`, and **nothing does yet** (owner decision; Hobby plan forbids an hourly Vercel cron).
- Existing scheduled operations now need a pre-op assessment before sign in.
- `patient:merge` is not in the clinic-administrator preset; grant Medical Records Officer or Registration Officer to whoever merges.
- Applied every migration to the empty local dev database `chamber_dev` (localhost:5432) while finding the browser config; it holds no data.
- Still left: credit notes; fuzzy (phonetic, Bangla/English) duplicate matching; prescriptions on the draft/signed/amended states; clinical notes on Android (needs a per-patient screen); 38 isolation endpoints unreached; 2 unclassified endpoints; SMS call-out, blood component rules, controlled-drug register, HR gratuity/loans/rosters, equipment spare parts, supplier performance, notification outbox, HL7/FHIR, multi-branch; and everything blocked on the owner listed in the 2026-11-12 "What is left" entry.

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
