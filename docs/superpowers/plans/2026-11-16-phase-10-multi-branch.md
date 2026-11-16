# Phase 10 — Multi-branch

> Step plan for Phase 10 of `2026-11-12-complete-what-is-left.md`. Written after reading `plugins/permissions.ts` (how grants are resolved and narrowed), `rbac/roles.ts` (the seven identity presets), `lib/chamber-scope.ts`, the seven models the master plan names in `schema.prisma`, and every list, count and create of them in `routes/`, `services/` and `lib/` (listed under Tasks).

## What reading the code settled

- **A branch on a grant would restrict nobody.** The master plan proposed `UserAccessRole.branchId`, narrowing a grant the way `wardId` does. But every member of staff also holds their identity preset (`legacy_admin`, `legacy_assistant`, …), and those presets carry `inventory:read`, `ward:read`, `employee:*` and the rest *unscoped*; `effectivePermissionsFor` discards a key's narrowed entries the moment it is held unscoped anywhere. A branch-scoped grant would therefore be ignored for exactly the people it is meant to restrict. Restriction has to be a property of the **person**, not of a grant.
- Patients, invoices, lab orders and prescriptions are the clinic's, not a branch's: a patient seen at two branches is one patient with one record. They carry no `branchId` and stay organisation-wide.
- There are 36 chamber, 8 ward, 5 theatre, 17 stock-item, 4 cashier-shift, 9 equipment and 23 employee query sites. The creates are: chamber 5 (`doctor-chambers.ts`, `admin-mgmt.ts`, `org.ts`, `services/register.ts` ×1 each, plus the seed), ward 1, theatre 1, stock item 1, cashier shift 1, equipment 1, employee 1. The seeds and scripts write these models directly too.

## Decisions

| | decision |
|---|---|
| `Branch` | Under `Organization`: name (unique in the clinic), optional code and address, `isDefault`, `active`. **At most one default per clinic**, a partial unique index. A branch is never deleted while anything is in it; it is deactivated. |
| Who works where | `UserBranch` (user, branch). **No rows = every branch** (owners, administrators, anyone not yet assigned): nobody loses access when this ships. Rows = only those branches. Set by `role:administer`, and only by someone who is not branch-restricted themselves — a restricted administrator cannot widen anyone, themselves included (`docs/decisions/0010`). |
| Which rows | Nullable `branchId` on `Chamber`, `Ward`, `Theatre`, `InventoryItem`, `CashierShift`, `Equipment`, `Employee`. The migration creates a default branch ("Main") for every clinic and assigns every existing row to it. |
| Never null, never another clinic's | A **database trigger** on each of the seven tables, before insert or a change of `branchId` or `organizationId`: a null branch becomes the clinic's default (created if the clinic has none), and a branch from another clinic is refused. So the seeds, the scripts and any writer this phase does not touch cannot create an unbranched row or a cross-clinic one. `prisma migrate diff` does not model triggers, so the schema stays clean. |
| `lib/branch-scope.ts` | `branchScope(request)` — the caller's branches, memoised per request. `branchWhere(request)` — `{}` for an unrestricted caller, `{ branchId: { in } }` for a restricted one, `{ branchId }` when the caller picked a branch (header `x-branch-id` or `?branchId`), refusing with 404 a branch that is another clinic's or not theirs. `branchForCreate(request, requested)` — the requested branch if the caller may use it, else the caller's only branch, else the clinic's default. `assertBranchInOrg`. |
| Branch picked by the client | Header `x-branch-id`, sent by the web client from a switcher stored per browser. A header rather than a query parameter so every list and report honours it without each page changing. Empty = all of the caller's branches. |
| Reports | The reports over these models (stock valuation, cashier shifts, theatre utilisation, bed occupancy, staff and payroll lists) filter through `branchWhere`, so the switcher is the report's branch filter. |
| Permission keys | None new. Branches are `org:administer`; who works where is `role:administer`. |
| Android | Out of this phase: the phone reads what the API returns, already narrowed. |

## Schema — migration `20261122000000_branches`

`Branch`, `UserBranch`; `branchId` + `(organizationId, branchId)` index on the seven tables; the default-branch partial unique index; back-fill; the `assign_branch()` trigger function and its seven triggers.

## Tasks

1. Migration and schema; `npx prisma migrate diff` shows no difference; the trigger proved by a db test (null → default; another clinic's branch → refused; a clinic with no branch gets one).
2. `lib/branch-scope.ts`, with db tests of each case.
3. Branch routes `routes/branches.ts`: list (`org:read`), create/rename/deactivate (`org:administer`), members of a branch and a user's branches (`role:administer`, refused to restricted callers).
4. Narrow every list and board: `inventory.ts` (list, low stock, valuation, counts), `pharmacy.ts` stock, `equipment.ts` (list, parts), `hospital.ts` (wards, bed board), `theatre.ts` (theatres, cases), `cashier.ts` (shifts), `hr.ts` / `hr-loans.ts` (employees, payroll run, rosters), `org.ts` / `admin-mgmt.ts` / `dashboard.ts` chamber lists, `services/queue.ts` org chambers. Creates go through `branchForCreate`.
5. Integrity rules: `branch-same-clinic` (every branched row's branch is its clinic's), `branch-assigned` (no null `branchId`), `user-branch-same-clinic`, `one-default-branch` (every clinic with branched rows has exactly one default).
6. Tests in `tests/db/branches.test.ts`: two branches in one clinic, a restricted user sees only theirs on every narrowed list; picking another branch is 404; an unrestricted user sees both and can pick either; a restricted administrator cannot assign branches. Cross-tenant cases for every new identifier (`branchId` in path, body and header).
7. Web: Branches page under the administrator's console (list, create, rename, deactivate, assign staff); a branch switcher in the administrator, owner and desk layouts; `x-branch-id` from `lib/api.ts`.
8. Mutation pass (each narrowing removed, its test watched failing), verification, documents, `CHANGE_HISTORY.md`, commit.
