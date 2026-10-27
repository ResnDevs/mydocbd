# Feature status

Scored against the master build spec's 19 domains. Measured from the code, not
from recollection. Updated 2026-10-22.

Statuses: **COMPLETE** · **IN PROGRESS** · **BARELY STARTED** · **NOT STARTED**

A domain is COMPLETE only when its models, server-side authorization, working
UI against persisted data, and checks all exist. By that bar most of this
codebase is IN PROGRESS, because automated test coverage is thin (see Testing).

## Measured size

| | |
|---|---|
| Prisma models | 74 |
| Permissions in catalogue | 121 |
| API route modules / endpoints | 40 / 402 |
| Web pages / portals | 135 / 10 |
| Android Kotlin files / feature modules | 50 / 8 |
| Backend unit tests | **none — no framework installed** |
| End-to-end specs | 1 (Playwright, `e2e/`) |
| Android tests | Gradle `test` task |

## Domains

| # | domain | status | evidence |
|---|---|---|---|
| 1 | Identity & access | IN PROGRESS | auth 23, admin-mgmt 21, platform 43, roles 10 endpoints. RBAC layer live: 98 permissions, 83 preset roles, role administration API with 28 HTTP checks. **The other 392 endpoints still gate on requireRole** |
| 2 | Organization & facility config | IN PROGRESS | org 8, setup 3, doctor-chambers 5. Departments/wards exist; multi-branch not modelled |
| 3 | Patient registry | IN PROGRESS | patients 19 (8 tiered routes migrated to permissions; the `requireAuth` ones intentionally left, they scope inside the handler), me 23. No merge/duplicate-detection workflow |
| 4 | Scheduling & queues | COMPLETE | appointments 17, queue 9, availability 7, checkin 4; 22 staff routes migrated to permissions, `/me/*` patient routes left identity-scoped |
| 5 | Clinical records & encounters | IN PROGRESS | prescriptions 12, clinical-docs 8, patient-health 9, intake 4. No draft/signed/amended state machine |
| 6 | Admissions & beds | COMPLETE | hospital 15; one-admission-per-bed and per-patient enforced by partial unique indexes; guards migrated to permissions with per-role HTTP parity checks |
| 7 | Laboratory & pathology | IN PROGRESS | lab 8, lab-orders 5. Accession → result → verify → release works; guards migrated to permissions and verification is now delegable. **No QC records, no analyzer interface, no report versioning** |
| 8 | Radiology & imaging | NOT STARTED | no models, no routes |
| 9 | Pharmacy | BARELY STARTED | pharmacy 2, drugs 9. No batch/expiry/FEFO, no dispensing ledger |
| 10 | Inventory & procurement | BARELY STARTED | inventory 4. No requisition, PO, goods receipt, or stock ledger |
| 11 | Billing & payments | IN PROGRESS | billing 10 (guards migrated to permissions), payments 11 (SaaS subscription, deliberately left on role guards). No cashier shifts, reconciliation, or credit notes |
| 12 | Accounting & finance | NOT STARTED | no chart of accounts, journals, or fiscal periods |
| 13 | Human resources & payroll | NOT STARTED | nothing |
| 14 | Equipment & facility ops | NOT STARTED | nothing |
| 15 | Notifications | IN PROGRESS | notifications 4, push 1, messages 5. No delivery/retry/idempotency guarantees |
| 16 | Reports & analytics | IN PROGRESS | dashboard 15 |
| 17 | Audit, security, compliance | IN PROGRESS | `AuditLog` model and writes exist; append-only enforcement unverified |
| 18 | Integrations & background jobs | IN PROGRESS | integrations 17, ai 3. No HL7, ASTM, DICOM or FHIR |
| 19 | Blood bank | IN PROGRESS | blood-support 14. Generic records, not the donor/component/compatibility/traceability module the spec specifies |

## Cross-cutting gaps

- **No backend test framework.** 402 endpoints, one e2e spec. The spec's
  unit/integration/security test strategy cannot be met until a runner exists.
  RBAC ships with `check-rbac.ts` (26 invariant checks) and
  `check-roles-api.ts` (28 HTTP checks via Fastify `inject`, covering
  cross-tenant denial and audit coverage), in the style of the existing
  `check-hospital-invariant.sh`. Real coverage, but a stopgap shape.
- **Authorization is mid-migration.** 165 endpoints use `requirePermission`
  across 11 route files; 147 `requireRole` call sites remain across 25 files.
  The large, uniformly-tiered files are done. What is left is mostly
  self-scoped (`me.ts`, `patient-health.ts`, `record-share.ts`), auth flows
  (`auth.ts`), and smaller surfaces (`integrations.ts`, `desk.ts`,
  `dashboard.ts`, `inventory.ts`, `pharmacy.ts`, `reviews.ts`,
  `vaccinations.ts`, `messages.ts`). Two files are partly migrated on purpose:
  `patients.ts` (routes on bare `requireAuth` authorize by scoping inside the
  handler) and `lab-orders.ts` (`/me/*` is identity-scoped). Each domain migrates behind two checks: `check-guard-parity.ts`
  compares the mapping against the seeded presets before any code changes, and
  `check-route-guards.ts` drives the real guards over HTTP for all 7 identity
  roles. Between them they have caught 14 mappings that would have revoked
  access, 2 that would have widened it — one of which would have exposed every
  patient's invoices to every patient — and a duplicate in-handler role check
  that made delegation impossible.

  The two checks are not redundant. Parity compares against what roles already
  held, so it can only see **narrowing**; the per-role HTTP check is the only
  thing that catches **widening**. All three widenings were found by the latter.
  Deliberate widenings are listed in `ACCEPTED_WIDENINGS` in
  `check-route-guards.ts` with a reason each, so one can never ship unnoticed.
- **The platform superuser is denied six permissions** (`PLATFORM_WITHHELD`
  in `roles.ts`): `result:verify`, `queue:checkin`, `queue:pause`,
  `prescription:create`, `prescription:update`, `prescription:issue`. Each was
  enforced before by a route tier that simply omitted `'admin'`, so the old
  superuser clause never admitted `backend_admin`. Moving to permissions would
  have granted all three silently. Operating the platform is not authority to
  sign out a result or run a clinic's queue.
- **Unchecked `request.body` casts.** 8 of 31 were fixed: those declaring
  *required* fields whose values reached Prisma. A TS cast is erased at runtime,
  so a missing field arrived as `undefined` and took one of two paths, both
  verified against Postgres: into `create()` for a NOT NULL column it raised
  `PrismaClientValidationError` (a 500 where 400 belongs); into a `findFirst()`
  where-clause Prisma **dropped the condition entirely**, so
  `where: { id: undefined, organizationId }` matched an arbitrary row. That is
  how `POST /prescriptions` without `patientId` attached a prescription to
  whichever patient came first in the organisation — silent, not a crash.
  `check-body-validation.ts` covers the fixed routes. The remaining 23 casts
  declare optional fields and guard afterwards, which is safe.
- **A patient preset must hold nothing.** The permission vocabulary has no
  notion of "my own record", so a read permission in a patient preset is always
  facility-wide. `invoice:read` there (meaning "read my invoices") would have
  turned `GET /invoices` into the whole facility's billing list for every
  patient. Patient access is identity-scoped via `/me` routes; `check-rbac.ts`
  now asserts the preset stays empty.
- **Watch for authorization inside handlers.** `lab.ts` carried a `canVerify(role)`
  enum check in the verify handler, independent of its guard. Migrating the
  guard alone would have left the Pathologist and Lab Verifier presets
  decorative. Other domains may hide the same pattern; grep for `request.user.role`
  before assuming a guard swap is sufficient.
- **Production schema drift.** 10 foreign keys missing, four stray `updatedAt`
  defaults, a `User.passwordPlain` column no code reads, a stray
  `_drug_import_chunks` table. See `project_vercel_deploy` notes.
- **Docs the spec requires — corrected inventory.** An earlier version of this
  file claimed eight were missing. That was wrong: it only ever looked at the
  top-level `docs/`, and most of them live under `backend/docs/` under different
  names.

  | spec document | status |
  |---|---|
  | `README.md` | exists (repo root) |
  | `architecture.md` | exists as `backend/docs/01-architecture.md` |
  | `database-schema.md` | exists as `backend/docs/02-domain-model.md` |
  | `workflows.md` | exists as `backend/docs/04-flows.md` |
  | `deployment.md` | exists as `backend/docs/DEPLOYMENT.md` |
  | `permissions-matrix.md` | exists (`docs/`, generated) |
  | `CLAUDE.md` | **missing** |
  | `integrations.md` | **missing** |
  | `testing.md` | exists (`docs/`) |
  | `backup-and-recovery.md` | **missing** |
  | `decisions/` (ADRs) | **missing** |

  Also present and not required by the spec: `backend/docs/03-api-contract.md`,
  `05-cms-and-i18n.md`, `06-migration-from-mock.md`,
  `07-content-key-registry.md`, `PRODUCTION-ENV-CHECKLIST.md`.

  Four are now genuinely missing (`testing.md` was written 2026-10-27), not eight. The spec asks for them at `docs/`;
  these sit at `backend/docs/`, which is why a top-level listing missed them.

## Next, in dependency order

1. ~~Role administration API~~ — done. A UI for it is not built.
2. Migrate endpoints from `requireRole` to `requirePermission`, domain by domain.
   Hospital (14), lab (11), billing (10), patients (8), scheduling (22) and
   clinical (18), platform (43), org (8) and admin-mgmt (21) done. Next:
   integrations, desk, dashboard, then the self-scoped files, which need a
   way to express "my own record" before their guards can move.
   Note scheduling needs self-service handling first — `appointment:create` on a
   patient would otherwise let them book for anyone.
3. A backend test framework, then security tests proving cross-tenant denial.
4. Pharmacy and inventory properly (batch, expiry, FEFO, ledger).
5. Procurement, then accounting, then HR.
6. Radiology, OT/ICU, blood bank rework.
