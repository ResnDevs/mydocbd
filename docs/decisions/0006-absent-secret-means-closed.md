# 0006 — An endpoint guarded by a secret is closed when the secret is unset

**Context.** `POST /setup/seed`, `/setup/seed-drugs` and `/setup/ensure-drugs`
carry no session; `SETUP_SEED_KEY` was their authorization. The code enforced it
only *when it was configured*, and fell back to "allow it if the database looks
empty" otherwise. Production ran with it unset. `/setup/ensure-drugs` checked
nothing at all.

**Decision.** A missing secret closes the endpoint in production. The
empty-database convenience survives only outside production. The same rule
governs `CRON_SECRET` on `/api/v1/internal/cron/reminders`.

**How.** Compare in constant time over SHA-256 digests, so neither the key's
length nor its prefix leaks and unequal lengths do not throw. Reject a repeated
header rather than comparing an array. Rate-limit.

**Consequences.** The setup endpoints are closed in production today; setting
`SETUP_SEED_KEY` reopens them. The cron endpoint does nothing until `CRON_SECRET`
is set, which is the operator's switch.

**Commits.** `5673198`, `6f41ada`.
