# 03 — API Contract

> Updated 2026-12-01. For the complete, generated list of all **665 endpoints** across **63 route files** (with exact guards, parameter sources, models, and source line links), see [`docs/endpoint-inventory.md`](../../docs/endpoint-inventory.md).

## Conventions

- **Base URL:** `/api/v1` (except `/health` and key-gated `/setup/*`).
- **Authentication:**
  - Users: `Authorization: Bearer <access_token>` (JWT containing `sub`, `orgId`, `role`).
  - Lab analysers: `Authorization: Device <raw_key>` on `POST /api/v1/integrations/analyser/results`.
  - Scheduled jobs: `Authorization: Bearer <CRON_SECRET>` on `GET /api/v1/internal/cron/reminders`.
- **Branch scoping:** Optional `x-branch-id: <branchId>` header narrows list/board endpoints to one branch the caller is allowed to access (returns 404 if not theirs).
- **Error format:**

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Missing required permission: invoice:void"
  }
}
```

Standard status codes: `400` validation error (Zod), `401` unauthenticated, `403` forbidden / self-approval / escalation refused, `404` not found or cross-tenant / cross-branch masked, `409` state conflict or concurrency claim lost, `429` rate limited, `503` unconfigured production integration (storage, teleconsult, backups).

## Route Groups Overview

| Group | Base Paths | Highlights |
|---|---|---|
| **Health & Setup** | `/health`, `/setup/*`, `/internal/cron/reminders` | Commit `revision`, DB/storage readiness, secret-gated setup & cron |
| **Auth & 2FA** | `/auth/*` | Login, OTP, Firebase PNV, registration, password reset, TOTP 2FA |
| **RBAC & Branches** | `/admin/roles*`, `/admin/permissions`, `/admin/users/:id/roles*`, `/branches*`, `/users/:id/branches` | 147 permissions, 91 presets, non-escalating delegation, branch switcher & assignments |
| **Patients & Registry** | `/patients*`, `/me*` | Search, phonetic duplicate check (`/patients/similar`, `/patients/duplicates`), merge & alias resolution, vitals, reports, OCR extraction (`/reports/:id/extraction`) |
| **Clinical Records** | `/prescriptions*`, `/rx/:token`, `/patients/:id/notes`, `/notes/:id*`, `/patients/:id/{referrals,certificates,consents}` | Draft/issue/amend/void Rx with C/C, O/E, history, Ix, follow-up; draft/sign/amend clinical notes |
| **Scheduling & Queue** | `/appointments*`, `/appointment-slots*`, `/queue*`, `/ws/queue`, `/public/checkin/:token` | Slot/time booking with advisory locks, live queue & authenticated WebSocket |
| **Laboratory & QC** | `/lab-orders*`, `/lab/orders/:id*`, `/lab/tests*`, `/lab/worklist`, `/lab/qc/*` | Specimen collect/receive/reject, results, split verify/release, versioned amendments, Westgard QC lots & runs |
| **Radiology & PACS** | `/imaging/orders*`, `/imaging/templates*`, `/me/imaging*` | Order/perform/report/sign, image attachments, templates, DICOMweb QIDO-RS/WADO-RS proxy |
| **Pharmacy & Inventory** | `/pharmacy/orders*`, `/inventory*`, `/drugs*` | FEFO dispense lines, patient returns, stock batches & ledger, transfers, controlled-drug register, approved stock counts |
| **Procurement** | `/procurement/{suppliers,requisitions,quotations,orders,contracts,payables}*` | Two-person requisition approval, sealed tenders, POs, goods-in inspection, supplier returns & payments, performance |
| **Billing & Cashier** | `/invoices*`, `/cashier/shifts*`, `/billing/*`, `/desk/billing*` | Invoices, payments, credit notes with threshold approvals & refunds, cashier shifts, SaaS subscription & gateway IPN |
| **General Ledger** | `/ledger/*` | Chart of accounts, balanced journals & reversals, trial balance, statements, receivables, cost centres, budgets, bank reconciliation, period close |
| **HR & Payroll** | `/hr/*`, `/me/{leave,roster,loans,payslips,tax-certificate}` | Employees, attendance, leave allowances, monthly payroll & two-person approval, bank CSV, annual tax & withholding, loans, gratuity, shift rosters |
| **Hospital, OT & ICU** | `/org/hospital/*`, `/observations/*`, `/admissions/:id/*`, `/wards/:id/on-call*`, `/theatres*`, `/theatre/*` | Wards/beds/admissions, NEWS2 board & escalations, fluids/ventilator/infusions, OT booking, pre-op gate, WHO checklist, implants, Modified Aldrete recovery |
| **Blood Bank** | `/blood/*`, `/admin/blood/*` | Units, 5-test screening, component splitting, ABO/Rh compatibility, cold-chain fridges & holds, haemovigilance, public donor directory |
| **Equipment & Safety** | `/equipment*`, `/work-orders*`, `/incidents*` | Register, faults, service with spare parts, maintenance contracts, facility work orders, incident reporting & review |
| **Comms & Interop** | `/notifications*`, `/messages*`, `/interop/*`, `/integrations/analyser/results`, `/fhir/r4/*`, `/platform/*` | In-app notifications, outbox & retry, HL7/ASTM ingest, read-only FHIR R4, platform admin console |
