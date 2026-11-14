# Phase 8 — Notifications that arrive

> Step plan for Phase 8 of `2026-11-12-complete-what-is-left.md`. Written after reading `services/push.ts` (`notifyUser`, `sendPushNotification`), `services/sms.ts`, `services/reminders.ts`, `services/escalations.ts`, `routes/cron.ts`, `routes/observations.ts`, `lib/org-settings.ts`, and all 38 call sites of `notifyUser`, `sendSms`, `sendPushNotification` and `sendPrescriptionSms` in 21 files.

## What reading the code settled

- **A failed send is lost.** `notifyUser` writes the in-app row and then tries push once, swallowing any error; SMS calls are mostly `.catch(() => undefined)`. Nothing records that a message did not go, and nothing tries again.
- **25 of the 38 sites go through `notifyUser`.** Changing what `notifyUser` does after it writes the row — queue the push and try it at once — moves all of them without touching each caller.
- **Nine send SMS that a patient is told about** (prescription link, refill, appointment booked, reminder, the dashboard's patient message): these move to the outbox one by one with event keys, so a reminder run twice sends once.
- **Four must stay direct**: the login and registration OTPs (`services/auth.ts`, a code tried again thirty minutes later is worse than none, and the caller must know it failed), and the provider test buttons (`routes/integrations.ts`, whose whole job is to report the provider's answer). The staff invitation (`services/assistant-invite.ts`) reports to the inviter whether the SMS went, so it stays direct too.
- **The pool holds one connection.** A claim must not hold a transaction across an HTTP call to an SMS gateway: rows are claimed in a short transaction (`FOR UPDATE SKIP LOCKED`, a lease on `nextAttemptAt`), sent outside it, and settled with a conditional update on the attempt they were claimed at.
- `critical` is not an editable settings key yet; the SMS call-out needs one.

## Decisions

| | decision |
|---|---|
| Outbox | `NotificationOutbox`: event key (unique), channel `push \| sms \| email`, recipient (a user for push, a number or address otherwise), the clinic (null for platform messages), subject, body, status `pending \| sent \| parked`, attempts, next attempt, sent at, last error. `enqueue(db, …)` writes in the caller's client and ignores a key already queued. `flushOutbox(keys)` tries just those rows at once, after the caller's write, so a message still goes in the request as before; `drainOutbox()` takes due rows for the scheduled job. Backoff after a failure: 1 min, 5 min, 30 min, 2 h; the fifth failure parks it. A push to a user with no device is sent (nothing to deliver), not failed. |
| In-app | `notifyUser` still writes the `Notification` row synchronously, then queues its push as `push:notification:<id>`. |
| SMS sites | Appointment booked `appt-booked:<id>`, appointment reminder `appt-reminder:<id>`, medicine reminder `medicine:<dose>:<date>:<slot>`, prescription link `rx-sms:<rx>:<token>`, a resend and a refill each with their own key; the dashboard's message to a patient a fresh key each time. |
| Call-out | `critical.smsCallout` (a clinic setting, off by default). On, a high escalation also texts each person told, through the outbox with `escalation:<alert>:<repeat>:<user>`, carrying ward and bed only — never the patient's name. Medium escalations are not texted. |
| Seeing it | `GET /notifications/outbox` (`integration:administer`, this clinic's rows only): what is pending, sent or parked, with the last error. `POST /notifications/outbox/:id/retry` puts a parked row back. A card on the Integrations page. |
| Scheduled | `/internal/cron/reminders` also drains the outbox and reports it. ⚠️ Delivery of anything that failed first time still depends on something calling that endpoint (the owner's decision, blocked). |

## Schema — migration `20261120000000_notification_outbox`

`NotificationOutbox` with a unique event key and an index on (status, next attempt); CHECKs on channel and status, sent ⇔ sent at, parked only after five attempts.

## Tasks

1. Migration; `services/outbox.ts` (enqueue, flush, drain, backoff); a push sender that reports failure.
2. `notifyUser` through the outbox; the nine SMS sites; the escalation call-out and its setting.
3. The outbox list and retry; the cron job drains it.
4. Integrity rules: `outbox-recipient-in-its-clinic`, `outbox-sent-or-due`.
5. Web: the Integrations page outbox card; the call-out switch on the settings page.
6. Isolation cases, mutation pass, verification, documents, commit.
