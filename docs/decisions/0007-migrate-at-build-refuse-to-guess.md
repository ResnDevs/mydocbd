# 0007 — Migrate during the build, and refuse an ambiguous history

**Context.** Production's schema was built with `prisma db push`, so it had no
migration history (`P3005`). The Supabase direct host is IPv6-only and Vercel
builds are IPv4. The pooler's port 6543 is transaction mode, which cannot hold
the advisory lock Prisma Migrate takes.

**Decision.** `backend/scripts/migrate-deploy.sh` runs `prisma migrate deploy`
during the API build. It probes candidate connections and derives session mode
(port 5432) from a pooler URL itself. `backend/scripts/db-state.mjs` derives
each migration's objects from its SQL, marks fully present migrations as applied,
and **refuses** when a migration is only partly present — baselining it would
skip its remaining statements, and running it would recreate live tables.

**Consequences.** A failed migration stops the deployment and the previous one
keeps serving. A local database that drifted from the history is refused rather
than silently "fixed" (this session's docker volume was), and the remedy is a
fresh database. `prisma db push --accept-data-loss` is never run against
production.

**Commits.** `a926719`, `c564294`, `5efdede`, `ba652bc`.
