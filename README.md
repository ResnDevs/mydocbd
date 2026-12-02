<h1 align="center">
  <br>
  🏥 MyDocBD
  <br>
</h1>

<h3 align="center">
  Clinic and hospital management, with a diagnostic and pathology LIS, for Bangladesh
</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Web%20%7C%20Android%20%7C%20PWA-0A5A8A?style=flat-square" />
  <img src="https://img.shields.io/badge/Backend-Fastify%20%2B%20Prisma-00C994?style=flat-square" />
  <img src="https://img.shields.io/badge/Android-Jetpack%20Compose-3DDC84?style=flat-square" />
  <img src="https://img.shields.io/badge/Language-TypeScript%20%7C%20Kotlin-3178C6?style=flat-square" />
  <img src="https://img.shields.io/badge/Database-PostgreSQL-316192?style=flat-square" />
  <img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square" />
</p>

<p align="center">
  <a href="#status">Status</a> •
  <a href="#quick-start">Quick start</a> •
  <a href="#testing">Testing</a> •
  <a href="#security">Security</a> •
  <a href="#deployment">Deployment</a> •
  <a href="#documentation">Documentation</a>
</p>

---

## What it is

A multi-tenant platform for Bangladeshi clinics and hospitals. Every clinic is an
organisation; the platform operator is one too. Doctors, front desks, clinic
administrators, owners, laboratory staff and patients each get their own
portal over one API.

The repository and its packages are still named `connected-care`, the product's
earlier name.

## Status

Read [`docs/COMPLETION-PLAN.md`](docs/COMPLETION-PLAN.md) before assuming a module
exists — several have routes and no implementation behind them.
[`docs/feature-status.md`](docs/feature-status.md) scores each domain from
evidence.

| | |
|---|---|
| **Working** | Patient registry (with phonetic duplicate detection & merge), appointments and slots, live queue, prescriptions (with C/C, O/E, history, Ix, follow-up, amendments, and SMS share links), clinical notes (`draft -> signed -> amended`) and clinical documents (referrals, certificates, consents), lab orders through split verify/release, versioning, Westgard QC, and on-server OCR for external reports, billing, invoices, credit notes and cashier shifts, wards, beds and admissions, multi-branch isolation, HL7/ASTM ingest, read-only FHIR R4, DICOMweb PACS proxy, the blood donor directory, CMS content in English and Bengali, role-based access with 147 permissions and 91 preset roles, and the role administration console |
| **Partial** | Pharmacy and inventory (batches, expiry, first-expiry-first-out dispensing and a stock ledger), procurement (suppliers, requisitions approved by someone else, purchase orders, goods received into stock and the ledger together, supplier quotations compared and accepted into an order, returns to the supplier from a named batch, sealed tenders, contract prices that no order to that supplier may exceed, physical stock counts approved by a second person, supplier payments, payables and supplier credits; no tender committee or sealed bids), equipment and maintenance (service schedule, faults, repairs; no spare parts or contracts), radiology (order, perform, report and sign, images attached and released to the patient with the signed report, billing from the price list, an in-page viewer with zoom, pan, rotate, invert and brightness/contrast for exported images; no PACS/DICOM or modality worklist link), accounting (chart of accounts, balanced double-entry journals corrected only by reversal, trial balance, income statement and balance sheet, receivables ageing from billing, payables from procurement, period close, invoice-payment import, cost centres with a profit and loss by centre, bank statement import and reconciliation with matching, monthly budgets and budget against actual; no multi-currency), HR and payroll (employees, attendance, leave against yearly allowances decided by someone other than the requester, monthly payroll with provident fund and tax withheld, approved by someone other than its preparer and posted to the ledger, the bank transfer file of an approved payroll, and income tax for the year under configurable rules (Finance Act 2024 defaults) setting the monthly withholding, the salary and tax deducted certificate for the year and the employer's statement of tax withheld; no employer's withholding return, gratuity or loans), the blood bank workflow (units received into quarantine, five-test screening, ABO/Rh-checked crossmatch recording method and antibody screen, release by a second person, the transfusion with a two-person bedside check and any reaction, expiry; **not** a validated transfusion system and not for clinical use without specialist and regulatory review), operation theatre (a theatre schedule without overlaps, the WHO surgical safety checklist gating start and completion, the anaesthetic record with readings, and theatre stock drawn from inventory, an implant register searchable by lot for recalls, the recovery room with Modified Aldrete scores gating discharge, and no surgeon in two theatres at once), critical care (observation charts scored with NEWS2, fluid balance, ventilator and infusion charts, a board ranked by score, and an escalation to the admitting and on-call doctors when a patient rises into an urgent band, open until a clinician answers it, NEWS2 on SpO2 scale 1 or 2; no SMS call-out) |
| **Not started** | Nothing in the brief; every domain has a first version, and [`docs/feature-status.md`](docs/feature-status.md) lists what each still lacks |

Three things that look present and are not, in production today:

- **Scheduled jobs never run.** Appointment and medicine reminders were written
  for an in-process timer, which cannot exist on a serverless host, and no cron
  is configured. See [`docs/backup-and-recovery.md`](docs/backup-and-recovery.md).
- **File uploads are refused** until an S3-compatible bucket is configured.
  `GET /health` reports `integrations.storage`.
- **Subscription checkout is refused** until a payment gateway is configured.
  Demo checkout, which marks a plan paid with no money moving, runs only outside
  production unless `ALLOW_DEMO_PAYMENTS=true`.

## Portals

| Portal | Path | Who |
|---|---|---|
| Doctor | `/app` | Doctors: queue, patient timeline, prescriptions, analytics |
| Assistant | `/desk` | Front desk: registration, check-in, billing, appointments |
| Admin | `/admin` | **One clinic's** administrator: doctors, staff, roles, patients, content |
| Organisation | `/org` | Clinic owners: doctors, seats, billing, the hospital bed board |
| Lab | `/lab` | Laboratory staff: worklist, specimens, results, verification |
| Backend | `/backend` | The platform operator, across every organisation |
| Patient | `/patient` | Patients: appointments, medicines, prescriptions, history |
| Blood support | `/blood` | Public donor directory and emergency requests |

`admin` is a clinic administrator, not platform staff. That distinction is
enforced by the API and is recorded in
[`docs/decisions/0003`](docs/decisions/0003-platform-authority-is-a-permission.md).

## Quick start

Requires Node.js 20 or later (Vercel builds on 24), npm, and Docker. This is an
npm-workspaces repository; use `npm`, not `pnpm` or `yarn`.

```bash
npm install

# PostgreSQL on localhost:5433 (backend/docker-compose.yml)
cd backend && docker compose up -d postgres && cd ..

# backend/.env — the defaults in backend/.env.example match the compose file
cp backend/.env.example backend/.env

npm run db:migrate     # prisma migrate deploy
npm run db:seed        # demo organisations and accounts
npm run dev            # API on :3000, web on :5173 (Vite proxies /api to the API)
```

Do **not** use `npm run db:push`. It runs `prisma db push --accept-data-loss`,
which drops whatever the schema does not mention, and it leaves the database
without the migration history that `db:migrate` and production rely on.

If an existing local database refuses to migrate with a message about a
partially applied migration, it was built outside Prisma Migrate. Point
`DATABASE_URL` at a fresh database instead.

### Local demo accounts

Created by `npm run db:seed`. Password `demo1234` unless noted.

| Role | Login |
|---|---|
| Doctor | `01711042309` |
| Assistant | `01816552091` |
| Patient | `01710000005` |
| Organisation owner | `01710000001` |
| Clinic admin | `01710000003` |
| Platform staff (`admin` role in the platform organisation — not a clinic administrator) | `01710000002` |
| Platform operator | `01701077793`, password from `SEED_OWNER_PASSWORD` when the seed first creates it (random if unset) |

In development, OTP accepts `DEMO_OTP` when it is set in `backend/.env`.

> **The same seed accounts exist in production with the same password.** The
> production site no longer prints them, but they work. Disable or re-password
> them before a real clinic is onboarded — see the open items in
> `docs/COMPLETION-PLAN.md`.

### Android

```bash
cd android/mydocbd
./gradlew assembleDebug
```

Kotlin and Jetpack Compose, application id `com.mydocbd.app`. Needs Java 21
(Android Studio's bundled JDK works) and a `google-services.json` for Firebase.

## Testing

```bash
npm test                                   # vitest, no database needed
DATABASE_URL=postgresql://… npm run test:db  # writes to that database
cd backend/apps/api && npx tsc --noEmit    # the API's typecheck
```

`npm run test:db` and the `backend/scripts/check-*.ts` suites **create and
delete organisations, users and patients**. Never point them at production.

There is no CI: GitHub Actions minutes are limited on this account, so nothing
runs automatically and a commit that breaks a suite is accepted. Run them
yourself. [`docs/testing.md`](docs/testing.md) lists every suite, what it
proves, and the typecheck command for the directories no tsconfig covers.

## Security

What is actually enforced, rather than a checklist:

- **Authorization** is a permission catalogue layered over seven identity roles.
  Clinic administrators cannot confer platform authority or raise their own, and
  platform authority needs both the permission and the platform identity
  ([`docs/decisions/0010`](docs/decisions/0010-delegation-cannot-escalate.md)).
- **Tenant isolation** is tested by a two-organisation harness that reaches 472
  of 472 in-scope endpoints ([`docs/isolation-coverage.md`](docs/isolation-coverage.md),
  generated). [`docs/tenant-isolation-audit.md`](docs/tenant-isolation-audit.md)
  lists the defects it found and every endpoint's status.
- **Passwords** are hashed with bcrypt. The `User.passwordPlain` column was
  removed from the schema, but an older production database may still carry it;
  whether it exists and holds data has not been verified.
- **Headers**: the API sends CSP, HSTS, `X-Frame-Options` and `nosniff` itself;
  the static frontend sends frame and sniffing protection from `vercel.json`.
- **Setup and cron endpoints** are closed unless their secret is configured.
- **Payments** are marked paid only when the gateway, asked by the server,
  confirms that transaction and amount; the unauthenticated IPN's own claims are
  ignored.
- **Audit trail** records administrative and clinical writes with the actor.
  Not every write; reading the code is the way to know which.

Known gaps are listed under "Open risks" in `docs/COMPLETION-PLAN.md`, among them
an unset backend IP allowlist. Teleconsultation refuses to open a room in
production until `DAILY_API_KEY` or a self-hosted Jitsi with signed JWTs is
configured — a public `meet.jit.si` room is never handed out there.

## Deployment

Vercel, two projects in the `res-ndevs` team: `mydocbd` (frontend, repository
root) and `mydocbd-api` (backend, `backend/`). Both deploy from `main` when it is
pushed to the `resndevs` remote; `origin` is an older repository.

Migrations run during the API build through
`backend/scripts/migrate-deploy.sh`, which refuses an ambiguous migration history
rather than guessing. Confirm a release with `GET /health`: `revision` names the
commit that is serving, and during a rollout two revisions can answer at once.

Production environment variables are listed in
`backend/docs/PRODUCTION-ENV-CHECKLIST.md`; integrations and where each is
configured in [`docs/integrations.md`](docs/integrations.md).

## Tech stack

| Layer | Technology |
|---|---|
| API | Fastify 5, TypeScript |
| Database | PostgreSQL (Supabase in production), Prisma 5.22 |
| Web | React 18, Vite, React Query |
| Android | Kotlin, Jetpack Compose |
| Auth | JWT, bcrypt, TOTP, Firebase phone verification |
| AI | Provider-agnostic: Anthropic or any OpenAI-compatible endpoint |
| Hosting | Vercel |
| Tests | vitest, plus standalone check scripts; Playwright for one end-to-end path |

## Documentation

| | |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Conventions and traps for anyone changing code here |
| [`docs/COMPLETION-PLAN.md`](docs/COMPLETION-PLAN.md) | What is done, what is not, what is blocked, and the next task |
| [`docs/feature-status.md`](docs/feature-status.md) | Each domain scored from evidence |
| [`docs/decisions/`](docs/decisions/) | Why the code is the way it is |
| [`docs/tenant-isolation-audit.md`](docs/tenant-isolation-audit.md) | Isolation coverage and defects |
| [`docs/endpoint-inventory.md`](docs/endpoint-inventory.md) | Every route, generated |
| [`docs/permissions-matrix.md`](docs/permissions-matrix.md) | Every permission and preset role, generated |
| [`docs/testing.md`](docs/testing.md) | Test suites and how to run them |
| [`docs/integrations.md`](docs/integrations.md) | External services and their configuration |
| [`docs/backup-and-recovery.md`](docs/backup-and-recovery.md) | What protects the data, and what to do when something breaks |
| [`backend/docs/`](backend/docs/) | Architecture, domain model, API contract, flows |
| [`PRD.md`](PRD.md) | The original product requirements — intentions, not current state |
