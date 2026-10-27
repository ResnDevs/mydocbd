# 0001 — Authorize with permissions; keep `requireRole` only where the subject is the caller

**Context.** Authorization was a `UserRole` enum with seven values and
`requireRole('doctor', 'admin', …)` on each route. A hospital needs dozens of
job roles — pathologist, bed manager, cashier, auditor — and the enum could not
express them without a migration per role, nor delegate one act (say, result
verification) to a person without handing over everything else their role
allowed.

**Decision.** A permission catalogue (`backend/packages/db/src/rbac/catalog.ts`,
142 keys) and preset roles (`roles.ts`, 90), layered *over* the enum rather than
replacing it: each enum value resolves to an identity preset, and grants add to
it. Routes gate on `requirePermission`. `requireRole` stays only where the
route's subject is the caller — own profile, own chambers, own subscription,
own two-factor settings, the `/dashboard/<role>` portal entry points, the
patient routes — because there the question is "is this mine", which a
permission cannot express.

**Consequences.** 155 guard call sites on permissions, 98 on roles, none of the
latter carrying authority. Every migration needed a proof that it revoked
nobody, which became `backend/scripts/check-guard-parity.ts`; and a proof that
it widened nobody unintentionally, which parity cannot give and
`check-route-guards.ts` does. Handlers that branched on `request.user.role`
inside them had to be found and converted, or a granted permission would pass
the guard and do nothing.

**Commits.** `ebcf559` (the layer), `7002d2f` onward (route by route), `c0b18bb`
(the last authority guard).
