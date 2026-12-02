# 01 — Architecture

> Updated 2026-12-01 to reflect the current codebase (Phases 0–14).

## Overview

**MyDocBD** (repository package namespace: `connected-care`) is a **multi-tenant healthcare SaaS** platform for Bangladeshi clinics, hospitals, and diagnostic/pathology laboratories. Every clinic is an `Organization`, and the platform operator is one too. Eight web portals (`/app`, `/desk`, `/admin`, `/org`, `/lab`, `/backend`, `/patient`, `/blood`), the patient PWA (`frontend/apps/patient-pwa`), and the Android app (`android/mydocbd`) all share one Fastify 5 API.

## Stack

| Layer | Technology |
|-------|------------|
| Runtime | Node.js 20+ (Vercel builds on 24) |
| Language | TypeScript 5.4+ (API & web), Kotlin + Jetpack Compose (Android) |
| HTTP | Fastify 5 (`backend/apps/api`, 665 endpoints across 63 route files) |
| WebSocket | `@fastify/websocket` (queue stream, authenticated & tenant-scoped) |
| ORM | Prisma 5.22 (`backend/packages/db`, `connection_limit=1` for serverless pooler) |
| Database | PostgreSQL 16 (Supabase in production, Docker Compose locally) |
| Object storage | S3-compatible bucket (R2 / S3 / MinIO); refused with 503 on Vercel if unconfigured |
| OCR | On-server `tesseract.js` 7 + `sharp` + `pdfjs-dist` 6 (or optional AI vision provider via `REPORT_READER`) |
| Validation | Zod 3 (`@connected-care/backend-shared`) |
| Auth | JWT (access), bcrypt passwords, TOTP 2FA (`UserTwoFactor`), SMS OTP / Firebase PNV |
| Hosting | Vercel (`mydocbd` frontend, `mydocbd-api` backend, deployed from `resndevs/main`) |

## Monorepo layout

```
backend/
├── apps/api/                # Fastify 5 API (665 endpoints in 63 route files)
├── packages/
│   ├── db/                  # Prisma schema, migrations, RBAC catalogue & seed
│   └── shared/              # Zod schemas, env parsing
├── scripts/                 # check-*.ts suites, inventory, check-integrity.ts, migrate-deploy.sh
└── tests/                   # Vitest: unit (227) and db (890)
frontend/
├── apps/web/                # React 18 + Vite + TanStack Query (8 portals)
├── apps/patient-pwa/        # Patient-facing PWA
└── packages/                # ui, types, capacitor-firebase-pnv
android/mydocbd/             # Kotlin + Jetpack Compose app (8 feature modules)
e2e/                         # Playwright E2E suite (9 specs + e2e/seed.ts)
docs/                        # Status, completion plan, testing, audits, ADRs
```

## Authorization & Tenancy

- **Two-layer authorization:**
  1. **Permissions (`requirePermission`)**: 147 permission keys and 91 preset roles (84 job presets + 7 identity presets) in `backend/packages/db/src/rbac/`. Used by all authority guards (155 call sites).
  2. **Identity guards (`requireRole`)**: 98 call sites, all identity-scoped (own profile, own `/me/*` records, own chambers, subscription, 2FA, portal entry points).
  - **Seven identity roles:** `doctor`, `assistant`, `admin` (clinic administrator — **not** platform staff), `patient` (preset stays empty), `lab_tech`, `org_owner`, and `backend_admin` (platform operator).
  - Platform authority requires **both** `platform:administer` and the `backend_admin` identity (`docs/decisions/0010`).
- **Multi-tenant & multi-branch scoping:**
  - Every protected query scopes by `request.user.orgId` (verified across 472/472 in-scope endpoints in `backend/tests/db/cross-tenant.test.ts`).
  - Branches sit under `Organization` (`Branch`, `UserBranch`); `lib/branch-scope.ts` enforces per-user branch confinement and honors `x-branch-id` on list queries. Pay runs and tax years remain whole-clinic only.
- **Concurrency & integrity:**
  - `Organization.settings` writes go through `changeOrgSettings` (`lib/org-settings.ts`).
  - Stock changes go through `lib/stock.ts` under item row locks and write ledger entries.
  - State transitions use conditional claims (`updateMany ... where status = <from>`) or row/advisory locks inside a `$transaction` (always using `tx`, never the global `prisma` client).
  - `backend/scripts/check-integrity.ts` checks 61 cross-module invariants read-only.

## Serverless & Background Jobs

There is **no long-running process** on Vercel:
- Scheduled tasks (appointment/medicine reminders, unanswered escalation repeats, notification outbox drain) execute only when an external scheduler calls `GET /api/v1/internal/cron/reminders` with `Authorization: Bearer $CRON_SECRET`.
- Migrations run during API build via `backend/scripts/migrate-deploy.sh` (deriving Supabase session-mode port 5432 from pooler URLs).
- `GET /health` returns `revision` (7-character commit SHA), database connectivity, and real `integrations.storage` readiness.

## Interoperability

- **Lab analysers:** `POST /api/v1/integrations/analyser/results` accepts HL7 v2 ORU^R01 and ASTM LIS2-A2 over HTTP authenticated by `Authorization: Device <key>` (SHA-256 hashed in `AnalyserDevice`).
- **FHIR R4 (read-only):** `/api/v1/fhir/r4` (`interop:read`, Interoperability Client preset) serves `CapabilityStatement`, `Patient`, `Encounter`, `Observation`, `DiagnosticReport`, and `MedicationRequest` for signed-off records within the caller's clinic.
- **DICOMweb PACS:** Clinic-scoped `PacsConnection` proxied through `/api/v1/imaging/orders/:id/dicom/*` with an SSRF guard in production.
