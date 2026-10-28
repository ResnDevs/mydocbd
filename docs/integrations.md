# Integrations

What this system talks to, where each integration is configured, and how to tell
whether it is actually working. Written 2026-10-27 against the code, not against
intentions.

## Two configuration surfaces, and which wins

Most integrations are configured **in the database, per organisation**, through
the 16 endpoints in `backend/apps/api/src/routes/integrations.ts` and read back
by `getIntegrationSettings(orgId)`. The platform organisation's row is the
default; a clinic may hold its own.

Environment variables supply the rest: secrets that should never sit in a
database row, and the handful of settings that must be known before any
database connection exists. The schema is
`backend/packages/shared/src/env.ts` — every variable is listed there with a
comment, and that file is the reference rather than this table.

All 16 integration endpoints share one guard: `integration:administer`, plus a
backend IP allowlist (`BACKEND_IP_ALLOWLIST`, empty meaning allow all) and a
platform-organisation check. A permission says *who* may configure an
integration; the allowlist says *from where*.

## Current production state

`GET https://mydocbd-api.resndevs.com/health` reports a boolean per integration,
derived from the platform organisation's settings. As of 2026-10-27:

| integration | configured | note |
|---|---|---|
| storage | **yes** | the only one switched on |
| sms | no | patient notifications fall back to in-app only |
| email | no | invite and report emails are not sent |
| payment (SSLCommerz) | no | subscription checkout cannot complete |
| push | no | web push disabled |
| bKash / Nagad / Rocket | no | mobile wallet rails not configured |
| Jitsi JWT | no | teleconsult rooms are unauthenticated room names |

`false` here means "not configured", not "broken". A clinic cannot use the
feature until an operator fills it in.

## The integrations

### Payments

Four rails, all Bangladeshi:

- **SSLCommerz** — the subscription gateway. `SSLCOMMERZ_STORE_ID`,
  `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_SANDBOX` (defaults to `true`;
  production must set it to `false` explicitly). `POST /api/v1/billing/ipn` is
  the instant payment notification webhook and is **unauthenticated by design**,
  so nothing in its body is believed: the payment is marked paid only when
  SSLCommerz's validation API, asked about the posted `val_id`, names this
  transaction, in BDT, for the invoiced amount. A replay for a paid invoice is
  a no-op.
- **Demo checkout.** With no gateway configured, `/billing/pay` used to record a
  demo payment that the clinic could then mark paid itself. That is now governed
  by `ALLOW_DEMO_PAYMENTS`: unset, demo checkout works outside production and is
  refused in it (`503 PAYMENT_GATEWAY_UNAVAILABLE` from `/billing/pay`,
  `403 DEMO_PAYMENTS_DISABLED` from `/billing/demo-complete`). Set it to `true`
  in production only for a sales demo.
- **bKash**, **Nagad**, **Rocket** — configured through
  `PUT /api/v1/integrations/{bkash,nagad,rocket}`. Nagad needs an RSA public key
  per environment (`NAGAD_PG_PUBLIC_KEY_SANDBOX` /
  `NAGAD_PG_PUBLIC_KEY_PRODUCTION`); the code comment is explicit that a
  placeholder key must never be used in production. Rocket's production base
  URL is an override (`ROCKET_API_BASE_PRODUCTION`) because DBBL had not
  published one when this was written.

`GET /api/v1/billing/gateway` reports which rail is configured and masks the
store id to its last four characters. It is gated on `org:read`.

### Messaging

- **SMS** — configured in the database. Used for prescription share links, OTP
  delivery and appointment reminders. With SMS off, OTP falls back to `DEMO_OTP`
  when that is set, which is a development affordance and warns at boot in
  production.
- **Email** — SMTP: `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USER`,
  `SMTP_PASSWORD`, `EMAIL_FROM`. `POST /api/v1/integrations/email/test` sends a
  probe.
- **Web push** — VAPID keys in the database; `GET /api/v1/push/config` serves
  the public key to clients and is deliberately unauthenticated.

### Storage

Uploads (patient avatars, report files, prescription signatures) go through
`backend/apps/api/src/services/storage.ts`. `UPLOAD_DIR` selects a local
directory; the database settings select an S3-compatible bucket. Files are
served back through authorized routes (`GET /api/v1/reports/:id/file`,
`/avatars/:key`) rather than public URLs.

### Language models and speech

Deliberately provider-agnostic, and the reason is in the code: Bangladesh's
Personal Data Protection Act 2026 restricts moving personal data out of the
country, and the clinical prompts carry patient name, age, conditions and
allergies.

- `LLM_PROVIDER` is `anthropic` or `openai-compatible`. Unset, it is inferred:
  `LLM_BASE_URL` wins, else `ANTHROPIC_API_KEY`, else AI is disabled.
- `LLM_BASE_URL` points at anything speaking the OpenAI chat-completions shape —
  vLLM, Ollama, llama.cpp, TGI, LM Studio — so an operator can run inference on
  their own hardware.
- `LLM_VISION_MODEL` is used for report OCR (`/reports/:id/extraction`) and
  falls back to `LLM_MODEL`.
- `SPEECH_TO_TEXT_URL` is any Whisper-compatible
  `/v1/audio/transcriptions` endpoint, for `POST /api/v1/ai/scribe/audio`. Unset
  means server-side dictation is off and only in-browser dictation works.

### Teleconsult

`JITSI_DOMAIN` plus optional `JITSI_APP_ID` / `JITSI_APP_SECRET` for a
self-hosted Prosody that requires signed JWTs. `DAILY_API_KEY` exists as an
alternative provider. **Without the JWT secret, a room is protected only by the
obscurity of its name** — `health.integrations.jitsiJwt` reports whether signing
is on, and it is currently `false`.

### Firebase phone verification

Used by the Android app for phone-number verification (PNV):
`FIREBASE_PROJECT_NUMBER` (required to verify the JWT),
`FIREBASE_PROJECT_ID` (improves audience validation),
`FIREBASE_PNV_TEST_TOKEN` and `FPNV_USE_TEST_SESSION` (development and CI only
— the latter returns fake test numbers and must stay unset in production).

### Redis

`REDIS_URL`, optional. Empty, or pointing at localhost, disables it — Vercel has
no local Redis, and the transform in `env.ts` blanks a localhost value rather
than letting the app retry a connection that cannot exist. Redis backs the
queue-update pub/sub for the `/ws/queue` websocket; without it, queue updates
reach only the instance that handled the request.

### n8n

`docs/N8N-BLOOD-WORKFLOW.md` and `docs/BLOOD-LAUNCH-AND-N8N-PLAN.md` describe a
blood-donor notification workflow driven from the public blood endpoints. Not
wired into the API as a first-class integration; it consumes the public routes.

## What is not verified

- **No integration has an automated test.** The readiness booleans say a
  configuration exists, not that a message was ever delivered. `*/test`
  endpoints exist for email, SMS and push and must be driven by hand.
- The **IPN webhook's signature verification** has not been reviewed.
- **Jitsi JWT signing is off** in production, so teleconsult room protection is
  obscurity only. The ownership fix in `record-access.ts` stops a patient
  *obtaining* another patient's room name through the API, which was the larger
  hole, but it does not make an unsigned room private.
- DICOM/PACS: not implemented. No radiology module exists.
