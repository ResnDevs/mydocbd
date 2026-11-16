# Completion plan

Persistent checklist for finishing the Hospital/Clinic Management System.
Updated 2026-10-28.

**Last verified commit:** `e4594f0`, branch `main`, in sync with
`resndevs/main`. The verification table below was run against it.

**Production:** `GET https://mydocbd-api.resndevs.com/health` reports
`revision: d7a716d`, matching `git rev-parse --short HEAD`, with `ok: true` and
`db: up`.

Worth knowing before trusting a single probe: during a rollout **two revisions
serve concurrently**. Five probes a few minutes after a push returned
`956a19b` once and `d7a716d` four times, and a probe taken before that returned
no `revision` field at all because it reached an instance still running the
previous build. Confirming a release by observing one behaviour change is
therefore unreliable — the probe may land on either revision. This is exactly
what the `revision` field makes visible.

## Status legend

`COMPLETE AND VERIFIED` · `IMPLEMENTED, TESTS INCOMPLETE` ·
`PARTIALLY IMPLEMENTED` · `BLOCKED` · `NOT STARTED`

## Workstreams

| # | Workstream | Initial state | Required result | Tests | Status | Blockers |
|---|---|---|---|---|---|---|
| 0 | Repository discovery | reported, unverified | git state, frameworks, routes, prefixes, deployment verified first-hand | n/a | COMPLETE AND VERIFIED | — |
| 1 | Endpoint inventory | ad-hoc shell sweeps, not reproducible | a script anyone can re-run | inventory re-runs clean | COMPLETE AND VERIFIED | — |
| 1b | Tenant isolation | 33 endpoints covered, 1 known fix | every in-scope endpoint proved | `cross-tenant.test.ts` 436 tests, 452 of 452 in-scope endpoints exercised (`docs/isolation-coverage.md`) | IMPLEMENTED, TESTS INCOMPLETE | every in-scope endpoint is reached; reached is not attacked, and a route reached only by its positive control is not proved. The last 36 were reached on 2026-11-12 and one of them was a defect (an invite carrying another clinic's chamber) |
| 1c | Same-org record ownership | unexamined | a patient reaches only their own records | 21 tests, 9 proved against the defects | COMPLETE AND VERIFIED for these 4 routes and for report files and uploaded images | other patient-facing routes unexamined |
| 2 | Self-scoped ownership guards | 4 routes identified | a reusable owner helper applied | `record-ownership.test.ts` 18 tests | COMPLETE AND VERIFIED | — |
| 3 | Platform privilege check | `admin` treated as platform staff | permission-based | 3 mirror tests + production check | COMPLETE AND VERIFIED | — |
| 3b | Role administration UI | API only (10 endpoints) | a usable console | API: `check-roles-api.ts` 28, `privilege-escalation.test.ts` 14; UI: exercised by hand in the browser against a scratch database, including the reset fix and the editor offering 141 of 142 keys | IMPLEMENTED, TESTS INCOMPLETE | no automated UI test |
| 4 | Specification documents | 6 of 10 present | the 4 the repo names as missing | n/a | COMPLETE | all four written; they describe the code, so they are reviewed rather than tested |
| 4b | Backups and scheduled jobs | assumed working | the real state, documented and made honest | 9 guard tests, mutation-proven | IMPLEMENTED, TESTS INCOMPLETE | Supabase plan/PITR unverifiable from here; scheduler and `CRON_SECRET` are the user's decision |
| 5 | Production schema drift | 10 missing FKs, `User.passwordPlain` | inspected, planned, migrated | none | BLOCKED | needs a production-capable connection the session does not hold |
| 6 | Functional modules | radiology, GL, HR/payroll, equipment, OT/ICU, blood bank absent | implemented | equipment: `equipment.test.ts` 7; radiology: `imaging.test.ts` 10; general ledger: `ledger.test.ts` 19; HR and payroll: `hr.test.ts` 18, `tax.test.ts` 8; blood bank: `blood-bank.test.ts` 8, `blood-components.test.ts` 13, `blood-compatibility.test.ts` 8; operation theatre and critical care: `theatre.test.ts` 10, `observations.test.ts` 11, clinical notes, report templates, cashier shifts, duplicate patients and escalation repeats: `clinical-records.test.ts` 15, credit notes, controlled drugs and the supplier and theatre reports: `credit-controlled-reports.test.ts` 11, `news2.test.ts` 52, `aldrete.test.ts` 3; procurement: `procurement.test.ts` 19, `stock.test.ts` 7; spare parts, maintenance contracts, facility work orders and incidents: `facilities.test.ts` 14; every module's records are in `cross-tenant.test.ts` (367) and `check-integrity.ts` (56 rules); all mutation-proven | PARTIALLY IMPLEMENTED | every module in the brief is built, including procurement with quotations, sealed tenders, supplier contracts, returns to the supplier and approved stock counts, statements, receivables and payables, cost centres, budgets and bank reconciliation, radiology images with an in-page viewer and billing, leave allowances, statutory deductions, income tax for the year with its certificate, the employer's withholding statement and the bank transfer file, the anaesthetic record, theatre stock, the implant register, the recovery room and a surgeon double-booking check, fluid balance, ventilator and infusion charts with NEWS2 on SpO2 scale 1 or 2 and escalation to the admitting and on-call doctors and its answer, the transfusion record, an anaesthetic pre-operative assessment that gates sign in, signed and amended clinical notes, radiology report templates, cashier shifts with a counted close, duplicate-patient detection and merge, repeat paging of unanswered escalations from the scheduled job, credit notes with refunds, a controlled drugs register, supplier performance and theatre utilisation; each lists what it still lacks in `docs/feature-status.md`; the blood bank, the NEWS2 board, the surgical checklist, the anaesthetic and recovery records are not cleared for clinical use |
| 6b | Pharmacy & inventory depth | 6 endpoints, permission-gated | batch, expiry, FEFO, ledger | `stock.test.ts` 5, mutation-proven; 5 cross-tenant cases; 2 integrity rules; exercised by hand in the browser | IMPLEMENTED, TESTS INCOMPLETE | no automated UI test; procurement (requisitions, purchase orders) and count approval not started |
| 7 | README contradictions | stale claims | matches the repository | every factual claim checked against the code or production | COMPLETE | — |
| 7b | `graphify-out/` decision | untracked, undecided | ignored or tracked, with a reason | n/a | COMPLETE | gitignored: generated, unread by the build, machine-local paths, 7 MB rewritten per rebuild; regeneration in CLAUDE.md. One `.gitignore` line to reverse if a committed graph is wanted for other checkouts |
| 7c | Setup endpoints | open in production | key-gated | 13 tests | COMPLETE AND VERIFIED | `SETUP_SEED_KEY` unset in production by the user's choice |
| 8 | Cross-module integrity | unaudited | reconciliation invariants asserted | bed invariant; `concurrency.test.ts` 13 (money, stock, bookings); `scripts/check-integrity.ts`, a read-only checker of 56 rules, each shown to fire (`integrity-check.test.ts`) | PARTIALLY IMPLEMENTED | not yet run against production (needs the owner's database access) |
| 9 | Test and build matrix | 5 check scripts, no runner | runner plus a recorded matrix | see below | PARTIALLY IMPLEMENTED | no CI wiring (Actions minutes limited by the user) |
| 11 | Payment integrity | client could mark its own payment paid four ways | paid only on the gateway's word about this payment | `payment-integrity.test.ts` 14, mutation-proven | IMPLEMENTED, TESTS INCOMPLETE | Nagad/Rocket binding unverified; production demo checkout needs the user's `ALLOW_DEMO_PAYMENTS` decision |
| 10 | Deployment verification | behavioural only | revision reported and smoke-tested | n/a | IMPLEMENTED, TESTS INCOMPLETE | `/health` now reports `revision`; no automated smoke suite |

## Verification, as actually executed

Commands and results from this session, against a scratch database
(`cc_check` on the local docker Postgres, never production):

| command | result |
|---|---|
| `npm test` | 90 passed |
| `npm run test:db` | 449 passed |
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

### Production smoke pass

Non-destructive, against `revision d7a716d`, using the demo accounts:

| check | result |
|---|---|
| `/health` revision matches HEAD | `d7a716d` |
| `POST /setup/{seed,seed-drugs,ensure-drugs}` | 403, 403, 403 |
| `GET /dashboard/admin` as `01710000002` (platform-organisation `admin`, previously mislabelled clinic admin) | "Organization overview" |
| `GET /dashboard/admin` as platform account | "Platform overview" |
| patient → `/audit`, `/inventory` | 403, 403 |
| doctor → `/audit`, `/inventory`, `/pharmacy/orders` | 200, 200, 200 |
| doctor → `/queue?chamberId=does-not-exist` | **404** — the new chamber guard answering, route intact |

A *cross-tenant* queue probe was **not** run in production: it needs a chamber
id belonging to a clinic other than the caller's, and finding one means reading
another clinic's data. What production does confirm is that the guard is live
and the route still works — an unknown chamber answers 404 rather than falling
through to the tenant-blind service, and a doctor's other routes are unaffected.
The isolation claim itself rests on the nine local cases, each confirmed to fail
with the guard removed.

One trap for the next person: four logins in quick succession trip the auth rate
limiter (`Rate limit exceeded, retry in 1 minute`). The failed login yields an
empty token, every subsequent request answers 401, and that reads exactly like
an authorization regression. It is the rate limiter working. Log in once and
reuse the token.

## What was fixed, with proof

| defect | where | proved by |
|---|---|---|
| Clinic admin could read and rename other clinics' patients, download their reports, void their prescriptions, read platform-wide counts | `isPlatformAdminUser` | reverted the fix, watched 3 tests fail, restored |
| Any authenticated account could read another clinic's queue (patient records included) and advance, skip, pause or check into it | `routes/queue.ts` + `services/queue.ts` | removed the guard, watched 9 tests fail, restored |
| Unauthenticated `/setup/*` write endpoints in production | `routes/setup.ts` | 13 tests; production returns `403 SETUP_DISABLED` |
| `System Owner` preset handed back the 6 withheld clinical permissions | `rbac/roles.ts` | catalogue invariant test |
| Record-share audit recorded the wrong actor; revocation unaudited | `services/record-share.ts` | reverted, watched 2 tests fail, restored |
| A patient could read another patient's report file by its id: the route checked the clinic and not the owner | `GET /reports/:id/file` (`routes/patients.ts`) | removed the check, watched `record-ownership.test.ts` fail, restored |
| Any signed-in account, in any clinic, could read any uploaded file by its storage key through the avatar route, and the report list and upload response handed those keys out | `GET /avatars/:key`, `GET` and `POST /patients/:id/reports` | each removed in turn, watched 3 tests fail, restored; every avatar, logo and signature key is read from the caller's own clinic settings, so nothing legitimate is refused |
| Deleting a clinic turned its private drugs, names and prices, into global catalogue entries every clinic sees (`ON DELETE SET NULL` on a nullable tenant key) | `Drug.organizationId`, migration `20261105010000` | `organization-delete.test.ts` fails with the old key and passes with the new; 965 such rows had accumulated on the scratch database |
| A patient could open **any** appointment in their clinic — another patient's name, chamber and video join URL | `routes/appointments.ts` teleconsult | removed the narrowing, watched 1 test fail, restored |
| A patient could replace **any** patient's avatar in their clinic | `routes/patients.ts` avatar | removed the check, watched 5 tests fail, restored |
| Eight routes linked a verified record to another clinic's doctor or chamber | `lib/chamber-scope.ts` `assertRefsInOrg` | removed the guard, watched 8 tests fail, restored |
| **Any clinic administrator could make themselves platform staff** by granting the System Owner preset, or a role they created with `platform:administer` | `routes/roles.ts` `assertDelegable`; `plugins/permissions.ts` | four layers, each mutation-proven separately (1, 6, 1 and 1 failures) |
| A key held unscoped by the preset *and* ward-scoped by a grant was treated as ward-scoped | `plugins/permissions.ts` | mutation-proven |
| The queue websocket streamed another clinic's queue, patient records included, to any signed-in account | `routes/queue-socket.ts` | removed the check, watched 2 socket tests fail, restored |
| A clinic administrator could make a private drug global, or plant one in another clinic's catalogue — the PATCH body was only type-cast | `routes/admin-mgmt.ts` | 1 test fails against the old code |
| Wards accepted another clinic's department, departments another clinic's head doctor | `routes/hospital.ts` | 2 tests fail against the old code |
| Record-share codes were ~30 bits, unlimited beyond the global rate limit, and an outside read left no trace in the patient's own clinic | `services/record-share.ts`, `routes/record-share.ts` | 3 tests fail against the old behaviour; the per-route rate limit is not exercised by the harness |
| **A clinic administrator could rewrite the platform's integrations** — the SSLCommerz merchant account, the SMS gateway every OTP goes through, mail and storage — because `platformOrgGuard` admitted role `admin`. Not confirmed in production: no clinic-organisation administrator is seeded there (see below) | `routes/integrations.ts` | with the old guard, 4 tests fail and the writes land in the platform's settings; saves are now audited (mutation-proven) |
| **Settings saved together erased each other**: eighteen writers read `Organization.settings`, changed one key and wrote the whole value back — ten patients saving preferences at once kept one, and a doctor's signature, a logo, a push token, a teleconsult room or a settings-page save could vanish without an error | `lib/org-settings.ts` `changeOrgSettings`, and every writer | 2 tests fail against the old code (9 of 10 preferences lost); removing the helper's lock fails the held-row case |
| No clinic that had ever admitted a patient, moved one between beds or booked an appointment could be deleted: the platform console answered 500 | `lib/organization.ts`, `routes/platform.ts` | 1 test fails against the old route; the helper then deleted 28 organisations the test suites had been failing to clean up |
| **Requests arriving together all decided on the same stale read**: ten full payments taken against one invoice, a void and a payment both accepted, stock movements overwriting each other, an order dispensed — and deducted — twice, five patients given one appointment time, two requests approved into one slot, and one request approved once per click | `routes/billing.ts`, `inventory.ts`, `pharmacy.ts`, `availability.ts`, `appointments.ts`, `lib/availability.ts` | 9 tests fail against the old code; 4 more hold a competing transaction open so each lock is proved needed, and each guard's removal fails its test |
| 2FA could not be turned off, never challenged the platform owner (or any role but doctors and clinic admins), was switched off by re-running setup, and accepted a code twice | `services/two-factor.ts`, migration `20261030000000_user_two_factor` | 5 tests fail against the old service; 3 mutations of the new one each caught |
| The platform owner's password was a literal in the seed, and every seed run — the production setup endpoint included — reset the owner back to it | `packages/db/prisma/seed.ts` | re-seeding the scratch database with a different `SEED_OWNER_PASSWORD` left the owner's hash unchanged; a short one is refused. Not an automated test. The production bundle was scanned: 0 of 187 chunks contain it |
| **The settings API returned every colleague's authenticator secret**, and to platform staff the platform's integration credentials unmasked; `PUT /admin/settings` replaced the whole blob, so an administrator could remove someone's 2FA or repoint a doctor's signature | `lib/org-settings.ts`, `routes/cms.ts`, `routes/admin-mgmt.ts` | 3 tests fail against the old handlers |
| Lab results could store another clinic's test or order line, an admission another clinic's doctor as admitting, and a new lab test could join another clinic's panel | `routes/lab.ts`, `routes/hospital.ts` | 4 cases fail against the old handlers, plus the admissions list case |
| A prescription line could name another clinic's private drug, on create and on edit; the edit and issue bodies were type casts that turned malformed input into a 500 | `routes/prescriptions.ts`, `lib/chamber-scope.ts` `assertDrugsUsable` | the case fails with either check removed, and with validation removed |
| A clinic administrator could take over any account in the clinic — the owner's, or a doctor's, prescribing under their name — by changing its email and using forgot-password; and could switch the owner off | `routes/admin-mgmt.ts` `assertMayEdit` | 4 tests fail against the old handler; the email rule alone mutation-proven |
| A **voided prescription could be issued** and sent to the patient; two issues at once both went through, the second replacing the link already sent by SMS; an edit could land on a prescription being issued | `routes/prescriptions.ts` | 3 tests fail against the old code, two of them holding the row; the edit's claim removed fails its test |
| A dispensed pharmacy order could be set back to pending and dispensed again, **deducting stock twice**; a cancelled one could be dispensed | `routes/pharmacy.ts` | 2 tests fail against the old code |
| Two verifiers at once both signed a lab order, the second replacing the first's name on a released report | `routes/lab.ts` | held-row test fails against the old code |
| An assistant invite could carry another clinic's chamber, which became the assistant's working chamber on acceptance | `services/assistant-invite.ts` `assertChambersInOrg` | 1 test fails against the old code and with the call removed |
| Lab results entered while a verification was landing replaced the results just signed (the old ones were deleted in a statement of their own, after a separate read) | `routes/lab.ts` | held-row test fails with the lock's check removed |
| **A clinic could mark its own subscription paid without paying** — by posting `{"status":"VALID"}` to the IPN, by `demoMode: true` on `/billing/confirm`, by `/billing/demo-complete`, or with a `val_id` from an earlier or cheaper payment | `routes/payments.ts`, `lib/payment-confirm.ts` | 11 of 12 tests fail against the old code; 7 targeted mutations each caught |

## Next task, precisely

The live plan is `docs/superpowers/plans/2026-11-12-complete-what-is-left.md`;
its Phases 1 to 4 (five defects and the last unreached endpoints; prescription
amendments, lab release and report versions, quality control; dispensing by
quantity, patient returns, stock transfers, goods-in inspection; approval for
large credits and discounts; staff loans, gratuity and shift rosters; equipment
spare parts, maintenance contracts, facility work orders, incidents; blood
group rules for every component, component preparation, the cold chain and
the haemovigilance report; a notification outbox with retries and the
escalation SMS call-out; duplicate patients proposed by a similar name, in
either script, and a warning at registration) and Phase 10 (branches: staff
confined to their branch on every list and board, a switcher, whole-clinic pay
runs) and Phase 11 (analyser results over HL7 v2 and ASTM, read-only FHIR R4,
a DICOMweb viewer) are done; Phase 12 (Android writes) is next.
What follows is the earlier note on Phase 1b, kept for its ordering advice.

Phase 1b: extend `cross-tenant.test.ts` toward the in-scope endpoints it
never reaches, listed by file in `docs/isolation-coverage.md` (regenerate with
`backend/scripts/isolation-coverage.ts`). New cases belong in the by-id block,
whose near control is what makes a refusal mean something. Order by blast
radius:

1. Routes taking identifiers in a **query string or body** — the queue module
   was the first one examined and it was wide open. Candidates from
   `docs/endpoint-inventory.md`: every row whose "ids from" column lists
   `query` or `body` without `params`.
2. **Nested** resources, where the parent is checked and the child is not.
3. **List and aggregate** endpoints not yet in the harness, especially
   `/dashboard/*`, `/org/*` and the report exports.
4. Bulk endpoints and anything that fans out to notifications or background
   work, which no test currently touches.

Alongside it, in this order:

5. ~~Seed a real clinic administrator~~ — done locally (`01710000003`); not in
   production, whose seed accounts predate it.
6. The remaining `request.body as` casts are platform-only (`platform.ts`,
   `integrations.ts` test endpoints) or coerce safely; `auth.ts`'s 2FA codes
   are read as strings and compared. Convert them when touched.
7. Nagad and Rocket confirmation: check against the providers' documentation
   that the reference is bound to the order before either is enabled.

The role-administration UI, the specification documents and the README
reconciliation named here previously are done; see the workstream table.

## Specification documents

The brief asked for four. `docs/feature-status.md` names which four the repo is
actually missing, and two of its earlier claims were wrong: `architecture.md`
and `database-schema.md` **exist** as `backend/docs/01-architecture.md` and
`02-domain-model.md`. Writing new ones would have duplicated them.

| document | status |
|---|---|
| `CLAUDE.md` | **written** — conventions and traps, repo root |
| `docs/integrations.md` | **written** — configuration surfaces, readiness, open risks |
| `docs/backup-and-recovery.md` | **written** — with the Supabase facts this session cannot read marked unverified |
| `docs/decisions/` | **written** — nine records, each tied to the commit that made the decision |

## Role administration

`/admin/roles` (`frontend/apps/web/src/pages/admin/RolesPage.tsx`): list and
filter roles, see a role's permissions grouped by module with sensitive ones
marked, create and edit facility roles, copy a preset, deactivate and delete
with confirmation; per member of staff, list grants, grant with optional expiry
and an audited reason, revoke with confirmation, and see what they can actually
do — identity preset plus unexpired grants — from the new
`GET /api/v1/admin/users/:userId/permissions`.

Building it surfaced the most serious defect of the project so far: **any clinic
administrator could make themselves platform staff** by granting the System
Owner preset (see the fixed-defects table and `docs/decisions/0010`). Verified
fixed in production on `28707e1`: the self-grant answers 403 naming
`platform:administer`, no grant is created, and the platform console stays 403.

Exercised in the browser: role list, role detail, the grant confirmation, and
the self-escalation refusal, which surfaces the server's reason ("You cannot
raise your own permissions: note:amend, prescription:create, …"). Using it found
one UI defect — a role picked for one member of staff stayed selected after
switching to the next — fixed by keying the panel to the user.

The header now labels a clinic administrator "CLINIC ADMIN" rather than
"PLATFORM STAFF". The demo seed still names that account "Platform Staff
(Admin)"; that is seed data, not a label, and changing it would not rename
existing accounts.

## The consoles could be framed by any site

`index.html` set `X-Frame-Options` and `X-Content-Type-Options` as `<meta>`
tags. Browsers ignore both there — the console said so on every page load — and
the static frontend sent neither as a header, so any site could embed the
clinic consoles in an invisible frame (clickjacking), the role page's Grant
button included. They are now response headers in `vercel.json`, with
`Content-Security-Policy: frame-ancestors 'none'`. The API already sent all of
them from an `onSend` hook; only the frontend was exposed.

## Working credentials were published on the production site

The seed accounts exist in production with the password `demo1234`. The public
`/portals` page printed them — doctor, patient, assistant, owner and the clinic
administrator — and the platform owner's login number; the login page's
assistant banner and a sign-in error printed more. All of it is now
development-only, and the production bundle contains none of it (checked by
scanning every built chunk).

Worse: the **Add doctor** and **Invite staff** forms pre-filled a new account's
password with `demo1234`, in production, behind a masked field. In production
they now start from a random 12-character password shown in clear text so the
administrator can hand it over.

**Needs the account owner:**
1. Any account created through those two forms may still have the password
   `demo1234`. Reset them.
2. Disable or re-password the seed accounts in production before a real clinic
   is onboarded. Tenant isolation now confines them to the demo organisation, but
   each is a public, authenticated foothold for probing the endpoints not yet
   proved isolated.
3. `BACKEND_IP_ALLOWLIST` is unset (`/health` → `ipAllowlistConfigured: false`),
   so the platform console accepts its credentials from anywhere.

## Production uploads are currently refused

With the corrected health signal, production reports `storage: false`: no
S3-compatible bucket is configured, so avatar, report and signature uploads
answer 503. The old signal reported `true`. Configuring a bucket needs
credentials and is the account owner's action.

## Found while writing the backup document

- **No application-level backup has ever run in production** — zero recorded
  runs. It cannot: it needs a durable disk and `pg_dump`, and a Vercel function
  has neither. It now refuses with a 503 that says so, instead of an opaque 500.
- **Appointment and medicine reminders have never been sent in production.**
  They ran from an in-process loop that is correctly skipped on Vercel, and no
  cron was ever configured to replace it. `GET /api/v1/internal/cron/reminders`
  now exists, closed unless `CRON_SECRET` is set. It is not wired to a schedule:
  the team is on the Vercel Hobby plan, where an hourly cron fails every
  deployment and a daily one misses most reminders. The choice is the user's.
- **`/health` reported `storage: true` while every production upload would be
  refused**, because local storage counted as configured. It now reports what an
  upload would actually do on the host answering.

## A clinic administrator could rewrite the platform's integrations

Found while re-auditing the payment code: `POST /billing/verify` sits behind
the guard shared by all 17 `integrations.ts` endpoints, and that guard admitted
any `admin`. Every one of those endpoints reads or writes the **platform's**
settings. A clinic administrator could replace the SSLCommerz store, so every
clinic's subscription payment went to their merchant account; or the SMS
gateway, so every user's login OTP went to them; or the mail server or upload
bucket.

**Production could not confirm it, either way.** The production probe answered
`200` to `GET /integrations`, but the account it used, `01710000002`, is not a
clinic administrator: the seed creates it as "Platform Staff (Admin)", a
member of the **platform** organisation, which the guard admits by design,
before and after the fix. The README listed it as the clinic admin; that is
corrected. No clinic-organisation administrator is seeded in production, so
the refusal is proved only by the local tests, which use a real one. Whether
any real clinic's administrator account existed and used these routes cannot
be known: nothing audited integration saves until this fix. No write was
attempted against production. On 2026-10-28 every production integration
was unconfigured (empty values, demo providers) — the response the probe
printed showed no credentials to steal or replace.

**Needs the account owner:**
1. Decide whether platform-organisation staff who are not the owner — the
   `admin` role in the platform organisation — should be able to change the
   platform's payment merchant account at all. The guard still admits them,
   as it always did; the seed describes that account as having "NOT
   billing/owner powers".
2. When gateways are configured, check the audit log for
   `integration.*.saved` rows from anyone unexpected.

## The platform owner's password is in git history

`seed.ts` set the platform owner (`01701077793`, `backend_admin`,
`platform:administer` over every clinic) to a literal password, and its upsert
reset the password to that literal on **every** run, so a password changed in
production reverted whenever the seed ran again. Both repositories are private,
and the production JavaScript does not contain it (dev-only prefill, eliminated
at build; 0 of 187 chunks). It is still known to anyone with read access to
either repository, now or in the past.

Now the seed takes `SEED_OWNER_PASSWORD` (at least 12 characters), uses it only
when it first creates the account, and never touches an existing owner's
password. The literal is gone from the tree; it remains in history.

**Needs the account owner:** change the production platform owner's password
now, through the backend console, and treat the old one as public. The
production seed has run before this fix, so the account's current password is
the literal unless it was changed after the last seed run.

## The settings blob held secrets and crossed the API whole

`Organization.settings` is one JSON column. Beside the queue prefix and the
compliance switches the settings page edits, it holds every staff member's TOTP
secret (`twoFactor`), the integrations' credentials (on the platform
organisation: the SSLCommerz store password, SMTP password, storage secret key,
bKash secret), doctors' signature and avatar upload keys, push device tokens and
patients' preferences.

`GET /admin/settings` and `GET /admin/organization` (`org:read`) returned all of
it, `PATCH /admin/organization` echoed the whole row, and the Android admin
screens render those responses as they come. `PUT /admin/settings`
(`org:administer`) replaced the blob with the client's copy. So a clinic
administrator could read every colleague's authenticator secret, delete a
colleague's 2FA, or point a doctor's printed signature at an image of their
own; and platform-organisation staff — `01710000002`, whose password is public —
could read the platform's credentials unmasked, which `GET /integrations`
masks. Production's integrations are unconfigured today, so no credential was
exposed there; any 2FA enrolled in production was readable by its clinic's
administrators.

Now only `org`, `queue` and `compliance` cross the API, in either direction;
every other key is written only by the route that owns it.

**Still a design debt:** integration credentials are stored in plaintext in
the platform organisation's settings. TOTP secrets moved to their own table on
2026-10-30 (below); neither is encrypted at rest.

## A read-only integrity checker

`backend/scripts/check-integrity.ts` lists stored rows that break a rule another
module relies on: invoice totals against their payments, overpayment, money on
a void invoice, invoice status against the money, occupied beds against open
admissions both ways, double bookings, negative stock, verified lab orders with
unverified results, and dated subscription payments. It issues SELECTs only, so
it is the one check script meant for production — run it there to learn whether
the races fixed on 2026-10-30 left anything behind. It has not been run there:
that needs the production database connection this session does not hold.

`tests/db/integrity-check.test.ts` plants one violation per rule and requires
each to be reported, and requires a consistent organisation to report nothing;
weakening one rule's query fails it. On the scratch database the checker found
17 successful payments with no date — fixtures from a test of this suite, now
corrected — and nothing else.

## Requests that arrived together

Each of these handlers read a value, decided, and then wrote, so two requests at
once both decided on the same read. None of it shows in a sequential test.

| what | what happened | now |
|---|---|---|
| `POST /invoices/:id/payments` | ten full payments at once were all taken | the invoice row is locked (`FOR UPDATE`) for the check and the write |
| `POST /invoices/:id/void` with a payment | both accepted: a void invoice holding money | the same lock |
| `PATCH /inventory/:id` with `delta` | twenty `-1`s left the stock one lower | the item row is locked for the read and the write |
| `PATCH /pharmacy/orders/:id` to `dispensed` | every such PATCH deducted stock again, and concurrent deductions wrote the same "one less" | only the request that moves the order into `dispensed` deducts, by an atomic decrement |
| `POST /me/appointments/book-time` | five patients booking one time all got it | a transaction-scoped advisory lock on doctor, chamber and time covers the clash check and the write |
| `POST /appointments/requests/:id/approve` | approved again on every click; a slot was marked booked whether or not someone held it | the request is claimed (`pending` → `confirmed`) and the slot claimed (`booked: false` → `true`) under the same lock; a refusal rolls both back |

`tests/db/concurrency.test.ts` fires each request several times at once; all
nine of those cases fail against the old code. Firing requests together only
races when the timing overlaps, and inside one transaction the window is a few
milliseconds — removing a lock left those cases passing — so four more cases
hold the lock in a competing transaction while the request arrives. Removing
each lock, claim or atomic update in turn fails its case.

Not covered: an approval for a time with no slot creates an appointment without
one, which a later booking of that time cannot see.

## Two-factor authentication did not do what it said

Moving the authenticator secrets out of the settings blob turned up four
defects, each now covered by `tests/db/two-factor.test.ts` and each failing
against the old service:

- **Turning 2FA off did nothing.** The settings write merged the old map back
  in, so the deleted entry returned. The user was told it was off; sign-in
  still asked for a code.
- **Only doctors and clinic administrators were ever challenged.** The platform
  owner, clinic owners, assistants and patients could all enrol, and sign-in
  never asked them for a code.
- **Re-running setup switched 2FA off**, by replacing an enabled secret with a
  fresh, unenabled one — no code required.
- **A code worked more than once** inside its 90-second window.

Enrolments now live in `UserTwoFactor`. The migration copies every usable entry
before removing `twoFactor` from settings, and its header carries the SQL that
reverses the move; both were run on the scratch database, and
`prisma migrate diff` against a shadow database finds no drift between the
migrations and the schema. A code is spent with a conditional update, so two
requests racing with the same code cannot both succeed.

## The seed has no clinic administrator

`01710000002`, labelled "Clinic admin" in the README and in the development
login hints, is created by the seed in the **platform** organisation as
"Platform Staff (Admin)". There is no administrator in the demo clinic. So any
manual check "as the clinic admin" — in development or production — has been a
check as platform staff, which several guards deliberately admit. The README is
corrected. The seed now creates a real clinic administrator in the demo
clinic, `01710000003`, and the development login hints point at it. Production
does not have it: its users come from a seed run before this change, and the
setup endpoint that re-runs it is closed.

## Payments were marked paid without payment

A subscription decides whether a suspended clinic's doctors can prescribe
(`requireActiveSubscription`, 23 call sites). Four ways to mark a payment paid took
the client's word:

- `POST /billing/ipn` is unauthenticated and set `success` when the posted body
  said `status: VALID`. A clinic knows its own `tran_id` — `/billing/pay`
  returns it.
- `POST /billing/confirm` with `demoMode: true`, and `POST /billing/demo-complete`,
  marked **any** payment paid, live gateway or not, on any deployment.
- A `val_id` was accepted when SSLCommerz called it `VALID`, without checking
  that it was for this transaction or this amount, so one real payment could
  confirm every later invoice.
- A replayed IPN for a paid invoice restarted the month from the replay.

Now: the IPN decides only from SSLCommerz's validation API and requires the
transaction, currency and amount to match; a bKash confirmation must name this
invoice and amount; only the server's record of how a payment started makes it
a demo; demo payments are refused in production unless `ALLOW_DEMO_PAYMENTS=true`;
and marking a payment paid is a conditional update, so a race or replay
activates once. The IPN also parses the form-encoded body SSLCommerz actually
sends — it answered 415 before, so the real notification never worked.

**Changes production behaviour:** production has no gateway configured, so a
clinic choosing a plan now gets "Online payment is not available" instead of a
free demo activation. Set `ALLOW_DEMO_PAYMENTS=true` on `mydocbd-api` to keep
demo checkout for sales demos, and remove it before a real clinic is billed.

**Not verified:** the Nagad and Rocket confirmations send this order's id to the
gateway, but whether those APIs bind the reference to the order has not been
checked against their documentation, and neither integration is enabled.

## Open risks

1. **Every in-scope endpoint is now reached by the cross-tenant harness, which is not the same as proved**
   (`docs/isolation-coverage.md`, 452 of 452). A ninth defect, an invite carrying another clinic's chamber, was found reaching the last 36 on 2026-11-12. Five defects were found in or around the
   first 81 examined, a sixth — lab results and admissions storing other clinics' references — in the positive-control cases added on 2026-10-29, and two more on 2026-11-05 while reaching 30 of the remaining 68: report files and uploaded images readable across patients and clinics, and a deleted clinic's drugs joining the global catalogue.
   **Production may already hold such drugs** if a clinic was ever deleted there: they cannot be told from real catalogue entries by code alone, so the owner should read `SELECT name, manufacturer FROM "Drug" WHERE "organizationId" IS NULL AND "medexBrandId" IS NULL` and remove what was a clinic's own.
2. **`User.passwordPlain` may still hold plaintext credentials in production.**
   Unverified this session; needs a connection the session does not hold.
3. **10 reported missing foreign keys** are unverified against the live schema.
4. **No CI.** Every suite is manual, and a commit that breaks them is accepted.
   The user has limited GitHub Actions minutes, so this needs their decision.
5. **Every functional module in the brief is built, none is finished.**
   Equipment and maintenance, radiology, the general ledger, HR and payroll, the
   blood bank workflow, the operation theatre and critical-care observations
   were built on 2026-11-03; procurement and the second pass over every module
   (statements, receivables and payables, images and billing, allowances and
   deductions, the anaesthetic record, theatre stock, fluid and ventilator
   charts, the transfusion record) on 2026-11-04, and the third (implants,
   infusions and escalation, quotations and returns, the bank transfer file and
   income tax, cost centres and bank reconciliation, the image viewer) later
   that day; and the fourth (the recovery room, the on-call rota and answered
   escalations, budgets, the tax deducted certificate, supplier contracts) on
   2026-11-05. `docs/feature-status.md` lists what each still lacks.
   The income tax computation uses the Finance Act 2024 rates by default and
   suggests withholding; an accountant must check the rules each budget.
   The NEWS2 board supports clinical judgement and uses SpO2 scale 1 only. The
   blood bank in particular
   must not be described as clinically usable without specialist and regulatory
   review.
