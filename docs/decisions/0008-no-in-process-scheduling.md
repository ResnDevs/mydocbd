# 0008 — No in-process scheduling on a serverless host

**Context.** Appointment reminders, medicine reminders and a weekly export ran
from `setInterval` every 30 minutes. On Vercel no process outlives a request.
`index.ts` already skipped the loop there, with a note that Vercel Cron should
replace it — and nothing ever did. None of the three has run in production.

**Decision.** Scheduled work is triggered from outside the process, through
`GET /api/v1/internal/cron/reminders`, closed unless `CRON_SECRET` is set (see
0006). The weekly export is not wired to it: it needs a durable disk and
`pg_dump`, and refuses on a serverless host.

**Deliberately not decided here.** The schedule. The Vercel team is on the Hobby
plan, which permits only daily cron jobs and fails the **deployment** if
`vercel.json` asks for more often; a daily run would miss most appointment
reminders, whose window is two hours wide. Daily Vercel Cron, an external
30-minute scheduler, or a plan change is the operator's choice, laid out in
`docs/backup-and-recovery.md`.

**Commit.** `6f41ada`.
