# Completion plan

Persistent checklist for finishing the Hospital/Clinic Management System.
Updated 2026-10-27.

**Last verified commit:** `c1690cd` (`git rev-parse HEAD`), branch `main`,
in sync with `resndevs/main` (0 ahead, 0 behind). Working tree clean apart from
the untracked `graphify-out/` directories.

**Production:** `https://mydocbd-api.resndevs.com/health` answers
`{"ok":true,"db":"up"}` with `security.production: true`. The API does **not**
report its commit sha, so the deployed revision can only be confirmed
behaviourally. Two behaviours were confirmed this session: the setup endpoints
answer `403 SETUP_DISABLED`, and the clinic admin's dashboard reads
"Organization overview" — both introduced by commits after `c0b18bb`.
*Reporting the sha from `/health` is an open task; see Phase 10.*

## Status legend

`COMPLETE AND VERIFIED` · `IMPLEMENTED, TESTS INCOMPLETE` ·
`PARTIALLY IMPLEMENTED` · `BLOCKED` · `NOT STARTED`

## Workstreams

| # | Workstream | Initial state | Required result | Tests | Status | Blockers |
|---|---|---|---|---|---|---|
| 0 | Repository discovery | reported, unverified | git state, frameworks, routes, prefixes, deployment verified first-hand | n/a | COMPLETE AND VERIFIED | — |
| 1 | Endpoint inventory | ad-hoc shell sweeps, not reproducible | a script anyone can re-run | inventory re-runs clean | COMPLETE AND VERIFIED | — |
| 1b | Tenant isolation | 33 endpoints covered, 1 known fix | every in-scope endpoint proved | `cross-tenant.test.ts` 53 tests, 46 endpoints | PARTIALLY IMPLEMENTED | 186 in-scope endpoints unproved |
| 1c | Same-org record ownership | unexamined | a patient reaches only their own records | 18 tests, 6 proved against the defects | COMPLETE AND VERIFIED for these 4 routes | other patient-facing routes unexamined |
| 2 | Self-scoped ownership guards | 4 routes identified | a reusable owner helper applied | `record-ownership.test.ts` 18 tests | COMPLETE AND VERIFIED | — |
| 3 | Platform privilege check | `admin` treated as platform staff | permission-based | 3 mirror tests + production check | COMPLETE AND VERIFIED | — |
| 3b | Role administration UI | API only (10 endpoints) | a usable console | `check-roles-api.ts` 28 | NOT STARTED | — |
| 4 | Specification documents | 6 of 10 present | the 4 the repo names as missing | n/a | PARTIALLY IMPLEMENTED | `backup-and-recovery.md` and `decisions/` outstanding |
| 5 | Production schema drift | 10 missing FKs, `User.passwordPlain` | inspected, planned, migrated | none | BLOCKED | needs a production-capable connection the session does not hold |
| 6 | Functional modules | radiology, GL, HR/payroll, equipment, OT/ICU, blood bank absent | implemented | none | NOT STARTED | scope: each is a module, not a task |
| 6b | Pharmacy & inventory depth | 6 endpoints, permission-gated | batch, expiry, FEFO, ledger | guard + body-validation only | PARTIALLY IMPLEMENTED | — |
| 7 | README contradictions | stale claims | matches the repository | n/a | NOT STARTED | — |
| 7b | `graphify-out/` decision | untracked, undecided | ignored or tracked, with a reason | n/a | BLOCKED | user's call |
| 7c | Setup endpoints | open in production | key-gated | 13 tests | COMPLETE AND VERIFIED | `SETUP_SEED_KEY` unset in production by the user's choice |
| 8 | Cross-module integrity | unaudited | reconciliation invariants asserted | bed invariant only | NOT STARTED | — |
| 9 | Test and build matrix | 5 check scripts, no runner | runner plus a recorded matrix | see below | PARTIALLY IMPLEMENTED | no CI wiring (Actions minutes limited by the user) |
| 10 | Deployment verification | behavioural only | revision reported and smoke-tested | n/a | IMPLEMENTED, TESTS INCOMPLETE | `/health` now reports `revision`; no automated smoke suite |

## Verification, as actually executed

Commands and results from this session, against a scratch database
(`cc_check` on the local docker Postgres, never production):

| command | result |
|---|---|
| `npm test` | 25 passed |
| `npm run test:db` | 75 passed |
| `npx tsx scripts/check-rbac.ts` | all checks passed (30) |
| `npx tsx scripts/check-roles-api.ts` | all checks passed (28) |
| `npx tsx scripts/check-route-guards.ts` | all checks passed (663) |
| `npx tsx scripts/check-guard-parity.ts` | all 168 mappings preserve access |
| `npx tsx scripts/check-body-validation.ts` | all checks passed (12) |
| `./scripts/check-hospital-invariant.sh` | PASS |
| `cd backend/apps/api && npx tsc --noEmit` | exit 0 |
| scripts + tests typecheck (see `docs/testing.md`) | clean |

Not executed this session: `npm run build:all`, `npm run e2e`, lint (no lint
script exists), Android tests.

## What was fixed, with proof

| defect | where | proved by |
|---|---|---|
| Clinic admin could read and rename other clinics' patients, download their reports, void their prescriptions, read platform-wide counts | `isPlatformAdminUser` | reverted the fix, watched 3 tests fail, restored |
| Any authenticated account could read another clinic's queue (patient records included) and advance, skip, pause or check into it | `routes/queue.ts` + `services/queue.ts` | removed the guard, watched 9 tests fail, restored |
| Unauthenticated `/setup/*` write endpoints in production | `routes/setup.ts` | 13 tests; production returns `403 SETUP_DISABLED` |
| `System Owner` preset handed back the 6 withheld clinical permissions | `rbac/roles.ts` | catalogue invariant test |
| Record-share audit recorded the wrong actor; revocation unaudited | `services/record-share.ts` | reverted, watched 2 tests fail, restored |
| A patient could open **any** appointment in their clinic — another patient's name, chamber and video join URL | `routes/appointments.ts` teleconsult | removed the narrowing, watched 1 test fail, restored |
| A patient could replace **any** patient's avatar in their clinic | `routes/patients.ts` avatar | removed the check, watched 5 tests fail, restored |

## Next task, precisely

Phase 1b: extend `cross-tenant.test.ts` toward the 191 in-scope endpoints with
no automated proof. Order by blast radius:

1. Routes taking identifiers in a **query string or body** — the queue module
   was the first one examined and it was wide open. Candidates from
   `docs/endpoint-inventory.md`: every row whose "ids from" column lists
   `query` or `body` without `params`.
2. **Nested** resources, where the parent is checked and the child is not.
3. **List and aggregate** endpoints not yet in the harness, especially
   `/dashboard/*`, `/org/*` and the report exports.
4. Bulk endpoints and anything that fans out to notifications or background
   work, which no test currently touches.

Then: the role-administration UI (Phase 3b), the architecture and database
specification documents (Phase 4), and README reconciliation (Phase 7).

## Specification documents

The brief asked for four. `docs/feature-status.md` names which four the repo is
actually missing, and two of its earlier claims were wrong: `architecture.md`
and `database-schema.md` **exist** as `backend/docs/01-architecture.md` and
`02-domain-model.md`. Writing new ones would have duplicated them.

| document | status |
|---|---|
| `CLAUDE.md` | **written** — conventions and traps, repo root |
| `docs/integrations.md` | **written** — configuration surfaces, readiness, open risks |
| `docs/backup-and-recovery.md` | outstanding; needs facts about the Supabase backup configuration this session cannot read |
| `docs/decisions/` | outstanding; the decisions exist in commit messages and want collecting |

## Open risks

1. **191 in-scope endpoints have no cross-tenant test.** Two defects were found
   in the first 41. The prior is not favourable.
2. **`User.passwordPlain` may still hold plaintext credentials in production.**
   Unverified this session; needs a connection the session does not hold.
3. **10 reported missing foreign keys** are unverified against the live schema.
4. **No CI.** Every suite is manual, and a commit that breaks them is accepted.
   The user has limited GitHub Actions minutes, so this needs their decision.
5. **Six functional modules do not exist.** Radiology, accounting/GL, HR/payroll,
   equipment, OT/ICU and the blood bank workflow. The blood bank in particular
   must not be described as clinically usable without specialist and regulatory
   review.
