# Working in this repository

MyDocBD: a Bangladeshi healthcare platform — clinic/hospital management plus a
diagnostic and pathology LIS. Multi-tenant: every clinic is an `Organization`
and the platform operator is one too.

This file is for anyone, human or agent, changing code here. It records the
conventions and the traps, not the architecture — that is
`backend/docs/01-architecture.md` (domain model: `02-domain-model.md`, API
contract: `03-api-contract.md`, flows: `04-flows.md`).

## Layout

```
backend/apps/api            Fastify 5 API, 650 endpoints in 61 route files
backend/packages/db         Prisma schema, migrations, RBAC catalogue and seed
backend/packages/shared     zod schemas, env parsing
backend/scripts             check-*.ts suites, inventory, migration helpers
backend/tests               vitest: unit / integration / db
frontend/apps/web           React + Vite (clinic, admin, owner, platform consoles)
frontend/apps/patient-pwa   patient-facing PWA
android/mydocbd             Kotlin + Compose app
docs/                       status, testing, audits, this plan's checklists
```

npm workspaces cover `backend/apps/*`, `backend/packages/*` and the frontends.
`backend/` itself is **not** a workspace; root `package.json` holds the shared
dev tooling (tsx, typescript, vitest, playwright).

## Running things

```bash
npm test                 # vitest, no database needed
DATABASE_URL=... npm run test:db
npm run dev              # api + web
cd backend/apps/api && npx tsc --noEmit    # the ONLY tsconfig in the backend
```

`backend/scripts/` and `backend/packages/db/src/` are **not** covered by any
tsconfig — `tsx` strips types without checking them, so a type error there runs
fine. `docs/testing.md` has the explicit command for checking them, and it is
worth running before committing anything in those directories.

Never pipe `tsc` through `head`: `head` exits 0 and the failure disappears.

## The database

Prisma 5.22 against PostgreSQL (Supabase in production). Migrations live in
`backend/packages/db/prisma/migrations`.

- **Never point a check script or test at production.** They create and delete
  organisations, users and patients. Use a scratch database. The one exception
  is `backend/scripts/check-integrity.ts`, which only reads.
- Write `Organization.settings` only through `changeOrgSettings`
  (`lib/org-settings.ts`). It is one JSON value with many writers; reading it,
  changing a key and writing it back lets concurrent writers erase each other.
- Change a stock quantity only through `lib/stock.ts`. Every change writes a
  ledger row under the item's lock, and `check-integrity.ts` checks that the
  ledger adds up to the count; a direct write breaks both.
- Delete an organisation with `deleteOrganization` (`lib/organization.ts`), not
  `prisma.organization.delete`: RESTRICT keys under beds and chambers fail the
  bare cascade for any clinic that has admitted or booked anyone.
- Some indexes are **partial unique indexes** hand-written in migration SQL
  because `schema.prisma` cannot express them (`AccessRole_preset_slug`, the bed
  occupancy index). Editing the schema will not regenerate them.
- **Prisma drops `undefined` where-conditions.** `where: { id: undefined, orgId }`
  does not fail — it matches an arbitrary row. This shipped once as a
  prescription attached to a random patient. Validate before you query.
- **Prisma reads `undefined` on update as "leave the column alone"**, so a typo
  in a field name is a silent no-op.
- **The Prisma pool holds one connection** (`connection_limit=1`, set in
  `packages/db/src/index.ts` for the serverless pooler). Inside an interactive
  `$transaction`, a query on the global `prisma` waits for the connection the
  transaction itself holds, and the transaction dies at its five-second
  timeout. Use `tx` for every query inside one, helpers included: this shipped
  nowhere only because a test hung on it.
- A clinic's own rows go with the clinic. `Drug.organizationId` once fell back
  to null on delete, and null is the global catalogue: a deleted clinic's
  private drugs became every clinic's. A nullable tenant key needs
  `onDelete: Cascade`, never the default.
- `Patient.id` has no database default: it is the human-readable `P-XXXXXXXX`
  the registry generates in application code.
- `Prescription` has **no `organizationId`** — it is tenant-scoped only through
  its patient. Any prescription query must join through `patient`.

## Authorization

Two layers, deliberately:

1. **Permissions** (`requirePermission`, 146 keys in
   `backend/packages/db/src/rbac/catalog.ts`, 90 preset roles in `roles.ts`).
   155 guard call sites. This is the layer to use for new work.
2. **`requireRole`**, 98 remaining call sites, all identity-scoped: own profile,
   own chambers, own subscription, own 2FA, the `/dashboard/<role>` portal
   entry points, and the patient routes. These are correct as they are.

Rules that have each been learned the hard way:

- **The patient preset must stay empty.** The vocabulary has no notion of
  "mine". A read permission added there to mean "my own invoices" turned
  `GET /invoices` into the whole facility's invoice list.
- **`admin` is the *clinic* administrator, not platform staff.** Platform
  authority is the `platform:administer` permission and the `backend_admin`
  identity — both. Treating `admin` as platform staff let a clinic administrator
  read and rename patients in other clinics; letting the permission alone
  suffice let any clinic administrator grant themselves the System Owner preset.
- **`role:administer` staffs the facility; it cannot escalate.** Nothing under
  `platform:` is ever conferred by a tenant, and nobody raises their own
  authority (`docs/decisions/0010`).
- Before migrating a guard, add the mapping to
  `backend/scripts/check-guard-parity.ts` and run it. It compares the new
  permission against what the old role tier held and refuses to let you revoke
  access by accident.
- Parity only catches **narrowing**. Widenings are invisible to it, so every
  migrated route also goes into `check-route-guards.ts`, which drives all seven
  identity roles over HTTP, and anything it admits that the old tier did not
  must be recorded in `ACCEPTED_WIDENINGS` with a reason.

## Tenancy

Every protected query is scoped by `request.user.orgId`. Three helpers exist
because three different shapes keep recurring:

- `lib/platform-admin.ts` — `isPlatformAdminUser` (asks for
  `platform:administer`) and `patientWhereById`.
- `lib/chamber-scope.ts` — `assertChamberInOrg`, for identifiers that arrive in
  a query string or request body; `assertRefsInOrg`, for the *secondary*
  `doctorId` / `chamberId` a handler writes after checking its primary record.
- `lib/record-access.ts` — `ownPatientNarrowing` and `assertOwnPatientOrStaff`,
  for the routes that admit staff **or** the patient the record belongs to.

**Branches** sit under the clinic (`docs/superpowers/plans/2026-11-16-phase-10-multi-branch.md`).
Chambers, wards, theatres, stock items, cashier shifts, equipment and employees
carry a `branchId`; patients and their records do not. `lib/branch-scope.ts`:

- `branchWhere(request)` for a **list** — the caller's branches, or the one
  picked in the switcher (`x-branch-id`), refused with 404 if it is not theirs.
- `ownBranchesWhere(request)` for a record reached **by id** — ignores the
  switcher; a record in another branch is simply not found.
- `branchForCreate(request, requested)` for a **create**; `requireWholeClinic`
  for what spans every branch (pay runs, the tax year).

Restriction is per person (`UserBranch`; none = every branch), **not** per
grant: identity presets hold their keys unscoped, which overrides any narrowed
grant. A database trigger gives an unbranched row the clinic's default branch
and refuses another clinic's, so a writer that forgets the branch is not a
leak. Resolve these helpers **before** a `$transaction`: they read through the
global client.

The caller's patient identity always comes from `request.user.sub` through the
database. A `patientId` in the path, query or body is an assertion, not an
identity.

**No authorization suite can find a tenancy bug.** They all run inside one
organisation, so a handler that forgets `organizationId` passes every one of
them. `backend/tests/db/cross-tenant.test.ts` is the one that can: two
organisations, marker strings in the far one, assertions against the whole
response body. Three live defects were found there. If you touch a handler that
takes an identifier from the request, add a case.

## Conventions

- Match the surrounding code: comment density, naming, idiom.
- Comments explain **why**, especially where a line encodes something that was
  once wrong. Several comments in this codebase are the only record of a defect.
- Commit messages: Conventional Commits, and the body says what was wrong and
  how it is known to be fixed. End with `[skip ci]` — GitHub Actions minutes are
  limited on this account; Vercel deploys from the push and does not consume
  them.
- A regression test that passes against the broken code is worth nothing.
  Remove the fix, watch the test fail, restore it. Every security fix in
  `docs/tenant-isolation-audit.md` was confirmed that way, and two tests that
  looked fine turned out to be passing on a 403 from the wrong guard.
- Never commit `.env*` files or the Android keystore
  (`android/mydocbd/keystore/`). Both are gitignored; keep them that way.

## Deployment

Vercel, two projects: `mydocbd` (frontend) and `mydocbd-api` (backend), both in
the `res-ndevs` team, deployed by git integration from `main` on push to the
`resndevs` remote. `origin` points at an older repository — do not push there.

`GET /health` reports `revision`, the seven-character commit sha, so a release
can be confirmed rather than inferred.

There is **no long-running process** on Vercel. Anything scheduled runs only
when something calls `GET /api/v1/internal/cron/reminders` with
`Authorization: Bearer $CRON_SECRET`, and nothing does yet. The team is on the
Hobby plan, so an hourly cron in `vercel.json` fails the deployment — do not add
one. `docs/backup-and-recovery.md` covers the options, and what a "backup" in
this codebase does and does not protect.

Migrations run during the API build through `backend/scripts/migrate-deploy.sh`,
which probes for a connection Prisma can actually migrate over: the Supabase
direct host is IPv6-only and Vercel builds are IPv4, and the pooler's port 6543
is transaction mode, which cannot hold advisory locks. The script derives
session mode (port 5432) itself and refuses to guess at an ambiguous migration
history rather than baselining blindly.

## The knowledge graph

`graphify-out/` is a generated graph of the codebase for coding agents
(`graphify query`, `graphify path`, `graphify explain`). It is **gitignored**: it
is rebuilt from source, nothing in the build reads it, it holds machine-local
paths, and `graph.json` is ~7 MB rewritten whole on every rebuild. After changing
code, refresh it with:

```bash
graphify update .
```

That pass is AST-only and costs nothing. If you need it in a fresh checkout, run
the same command once.

## Change history

`CHANGE_HISTORY.md` at the root records every change to this repository: what,
when, who and why, newest first. Add your entry in the same commit as the
change; never rewrite a past entry. Its header has the rules and the template.

## Current state

`docs/COMPLETION-PLAN.md` is the live checklist: what is done, what is not, what
is blocked, and the next task. `docs/feature-status.md` scores each domain from
evidence. Read both before assuming a module exists — several have routes and no
implementation behind them.
