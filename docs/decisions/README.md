# Decisions

One file per decision that shaped the code and would be expensive to reverse,
or easy to reverse by accident. Each records the context that forced it, what
was decided, what it costs, and the commit that made it — so a later change can
argue with the reasoning rather than rediscover it.

These were written after the fact, on 2026-10-28, from the commit messages and
code comments where the reasoning had been recorded. None is new; each
describes code that already exists.

| # | decision | status |
|---|---|---|
| [0001](0001-permissions-over-roles.md) | Authorize with permissions; keep `requireRole` only where the subject is the caller | accepted |
| [0002](0002-patient-preset-stays-empty.md) | The patient preset holds no permissions | accepted |
| [0003](0003-platform-authority-is-a-permission.md) | Platform authority is `platform:administer` *and* the platform identity | accepted; **corrected** |
| [0004](0004-prove-tenancy-with-two-organisations.md) | Tenant isolation is proved by a two-organisation harness | accepted |
| [0005](0005-not-found-for-other-tenants.md) | Another tenant's record answers 404, not 403 | accepted |
| [0006](0006-absent-secret-means-closed.md) | An endpoint guarded by a secret is closed when the secret is unset | accepted |
| [0007](0007-migrate-at-build-refuse-to-guess.md) | Migrate during the build, and refuse an ambiguous history | accepted |
| [0008](0008-no-in-process-scheduling.md) | No in-process scheduling on a serverless host | accepted; scheduler open |
| [0009](0009-test-strategy.md) | Check scripts plus vitest, split by whether a database is needed; no CI | accepted |
| [0010](0010-delegation-cannot-escalate.md) | `role:administer` staffs the facility; it cannot escalate | accepted; collusion risk recorded |

To add one: copy the shape of an existing file, take the next number, and link
the commit. A decision that replaces another says so in both files.
