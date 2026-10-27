# Backup and recovery

What actually protects this system's data, what does not, and what to do when
something breaks. Written 2026-10-28 from the code and from production, not
from intentions. Statements marked **unverified** could not be checked from
this repository and need someone with access to confirm them.

## The short version

| question | answer |
|---|---|
| Has an application-level backup ever run in production? | **No.** `GET /api/v1/platform/backups` returns zero runs. |
| Can one run there? | **No.** It needs a durable disk and `pg_dump`; a Vercel function has neither. It now refuses with a 503 that says so. |
| What does protect production data? | The database provider's own backups (Supabase). Their plan, retention and point-in-time recovery are **unverified**. |
| Are uploaded files protected? | Only if an S3-compatible bucket is configured. Without one, uploads are refused, not lost. |
| Have scheduled reminders ever been sent in production? | **No.** Nothing has ever triggered them. See "Scheduled jobs". |
| Has a restore ever been rehearsed? | Not that this repository records. |

## The database

Production is PostgreSQL on Supabase (project ref recorded in
`backend/docs/DEPLOYMENT.md`). That project is not reachable from the tooling
this was written with, so the following are **unverified** and should be read
off the Supabase dashboard (Database → Backups) and recorded here:

- the plan the project is on, and therefore whether daily backups exist and how
  long they are kept;
- whether point-in-time recovery is enabled;
- whether a backup has ever been restored, even to a scratch project.

Until those are known, assume the worst case: that the only copy of production
data is the live database.

### The application-level export is not a backup

`backend/apps/api/src/services/backups.ts` (`runPlatformBackup`, triggered from
`POST /api/v1/platform/backups/run` and, off-serverless, weekly from the
in-process scheduler) writes:

- a JSON file of **four tables** — patients, prescriptions (with lines), users,
  report uploads — each **capped at 10,000 rows**;
- a `pg_dump` alongside it, only if a `pg_dump` binary exists on the host;
- both into `UPLOAD_DIR/backups` on the local disk.

As a backup that is insufficient on every axis. It omits the other ~70 tables —
lab orders and results, invoices and payments, admissions, appointments, the
audit trail, the permission grants. It truncates silently past 10,000 rows. It
lives on the same machine as the database it protects. And the JSON holds
patient names, phone numbers, conditions and allergies in plain text.

It is useful for one thing: a self-hosted (Docker) deployment with `pg_dump`
installed, where the SQL file it writes alongside is a real dump. On Vercel it
never ran: the read-only filesystem threw before anything was recorded, which
surfaced as an opaque 500. It now refuses up front with a 503 naming the reason,
and it can no longer record a run as `completed` for a file on a disk that is
discarded after the request.

### Taking a real backup

From any machine that holds the production connection string and has
PostgreSQL client tools matching the server's major version:

```bash
# A full logical backup. Use the session-mode pooler (port 5432), not the
# transaction-mode one (6543): pg_dump needs a stable session.
pg_dump "$DIRECT_URL" --format=custom --no-owner --file="mydocbd-$(date +%Y%m%d-%H%M).dump"

# Check it is readable before trusting it.
pg_restore --list "mydocbd-$(date +%Y%m%d)"*.dump | head
```

Store the file somewhere other than the database's own provider, encrypted: it
contains every patient record.

### Restoring

**Never restore over production to test a backup.** Restore into a scratch
database and inspect it:

```bash
createdb mydocbd_restore_test
pg_restore --no-owner --dbname=mydocbd_restore_test mydocbd-YYYYMMDD-HHMM.dump

# Sanity: the counts should match /health at the time of the dump.
psql mydocbd_restore_test -c 'select count(*) from "Patient";'
psql mydocbd_restore_test -c 'select count(*) from "_prisma_migrations";'
```

A restore that has never been rehearsed is a hope, not a procedure. Rehearse it
quarterly, and record the date and the counts below.

| date | source | restored counts | by |
|---|---|---|---|
| — | — | — | no rehearsal recorded |

## Uploaded files

Avatars, report scans and prescription signatures go through
`backend/apps/api/src/services/storage.ts`. On Vercel, local storage is refused
with a 503 — a write to `/tmp` would appear to succeed and the file would be
gone by the next request — so production uploads need an S3-compatible bucket
configured in the platform console (Integrations → Storage).

`/health` used to report `storage: true` whenever the provider was "local",
which is true on a laptop and false on Vercel, so an operator reading it would
have believed uploads worked while every one was refused. It now reports what an
upload would actually do in the environment answering. **Read the current value
before assuming uploads work.**

A bucket needs its own backup arrangement (versioning, or replication to a
second bucket). The database backup does not include file contents — only their
storage keys.

## Scheduled jobs

Three jobs were written for a 30-minute in-process loop: appointment reminders
(23–25 hours ahead), medicine reminders (per time-of-day slot), and the weekly
application-level export. `backend/apps/api/src/index.ts` skips that loop on
Vercel — correctly, since no process outlives a request — and the comment there
says Vercel Cron should drive them instead. **No cron was ever configured.** In
production, none of the three has ever run.

`GET /api/v1/internal/cron/reminders` now runs both reminder jobs. It is
**closed unless `CRON_SECRET` is set**, compares the bearer token in constant
time, runs each job even if the other fails, and reports which failed. Both jobs
are idempotent, so a scheduler that fires twice sends nothing twice. The export
is deliberately not wired to it, for the reasons above.

Choosing the schedule is an operator decision, because the obvious option
breaks deployments:

| option | cadence | trade-off |
|---|---|---|
| Vercel Cron in `backend/vercel.json` | **daily only** — the team is on the Hobby plan, and an hourly entry fails every deployment | Misses most appointment reminders (the window is two hours wide) and fires one medicine slot in three. Better than nothing; not what the jobs were written for. |
| An external scheduler (any service that can send an HTTP request with a header) | every 30 minutes | Matches the jobs as written. Needs an account outside this repository. |
| Vercel Pro | hourly or better through `vercel.json` | A plan change. |

To turn it on, whichever scheduler is chosen:

1. Generate a long random value and set it as `CRON_SECRET` on the
   `mydocbd-api` project (Production). Vercel Cron sends it as
   `Authorization: Bearer $CRON_SECRET` on its own; an external scheduler must be
   told to send that header.
2. Point the scheduler at `https://mydocbd-api.resndevs.com/api/v1/internal/cron/reminders`.
3. Confirm with one manual call that the response is
   `{"ok":true,"appointmentReminders":"ok","medicineReminders":"ok"}`.

Reminders also need SMS or push configured to reach anyone; `/health` reports
both as not configured today.

## Failure procedures

### A migration fails during deployment

`backend/scripts/migrate-deploy.sh` runs before the build. It probes for a
connection Prisma can migrate over, reconstructs migration history when the
database predates Prisma Migrate, and **refuses** when that history is
ambiguous rather than guessing. A refusal stops the deployment; the previous
deployment keeps serving.

- Read the build log for the `migrate:` and `db-state:` lines; they name the
  migration and the tables involved.
- Never run `prisma db push --accept-data-loss` against production. It drops
  whatever the schema does not mention.
- Migrations are forward-only. If one partially applied, restore from a backup
  into a scratch database first and diff before touching production.

### A deployment is bad but the schema is fine

Vercel keeps every deployment. Promote the previous one (dashboard →
Deployments → the last good one → Promote, or `vercel rollback`). Confirm with
`GET /health`: `revision` names the commit that is serving. During a rollout two
revisions can answer at once, so probe more than once before concluding.

A code rollback does not undo a migration. If the bad deployment also migrated,
the older code must be compatible with the newer schema — which holds for
additive migrations (new tables, new nullable columns) and fails for anything
that renames or drops.

### A secret is exposed

- **`JWT_SECRET`**: rotate it on the `mydocbd-api` project and redeploy. Every
  session is invalidated; everyone signs in again.
- **Database credentials**: rotate in Supabase, update `DATABASE_URL` and
  `DIRECT_URL` (both are Sensitive variables on the project), redeploy.
- **`SETUP_SEED_KEY`**, **`CRON_SECRET`**: rotate and redeploy. With either
  unset, its endpoints are closed.
- Then read the audit trail (`GET /api/v1/audit`) for the window of exposure.

## What remains open

1. Read the Supabase plan, backup retention and point-in-time-recovery status,
   and record them in "The database" above.
2. Take one full `pg_dump`, restore it into a scratch database, and record the
   result in the rehearsal table.
3. Configure an S3-compatible bucket for uploads, with versioning.
4. Choose a scheduler for the reminder jobs and set `CRON_SECRET`.
5. Decide whether the application-level export should be kept, reduced to a
   documented per-clinic data export, or removed. As a backup it gives false
   confidence.
