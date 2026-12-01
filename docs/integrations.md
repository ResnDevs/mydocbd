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
- `LLM_VISION_MODEL` is used for reading lab reports (`/reports/:id/extraction`)
  when a model is configured, and falls back to `LLM_MODEL`. Without one, reports
  are read by the on-server OCR below.
- `SPEECH_TO_TEXT_URL` is any Whisper-compatible
  `/v1/audio/transcriptions` endpoint, for `POST /api/v1/ai/scribe/audio`. Unset
  means server-side dictation is off and only in-browser dictation works.

### Reading lab reports: on-server OCR

`POST /api/v1/reports/:id/extraction` reads a printed lab report into rows a person then confirms against the image (nothing reaches the patient's charts unconfirmed). Who reads it is `REPORT_READER`:
- `auto` (the default): the vision model when one is configured, otherwise OCR on this server.
- `ocr`: always the OCR, so no report image leaves the server.
- `vision`: only the model; refused if none is configured.

The OCR needs no key and no outside service:
- **Images:** Tesseract 5 (`tesseract.js`, WebAssembly) with the English model from `@tesseract.js-data/eng`. Each photo is first turned upright, made grey, contrast-stretched and scaled to about 300 dpi (`services/ocr.ts`). Enlarging matters: measured on a results table, a "1.4" read at its original size came back as "I 2", and correctly at 1.5×.
- **PDFs:** read from their text layer (`pdfjs-dist`). A scan saved as PDF has none, and the reader says to upload photos of the pages instead.
- **Results:** `lib/report-text.ts` picks result lines out of the text: test, result, unit, range, in either column order, lakh-grouped counts, H/L flags, and qualitative results.
- **What it skips rather than guesses:** headings and page furniture, sentences, and any line where a letter stands where a digit should (a misread). Those lines are left for the reviewer, who also sees the full text that was read.
- **Printed reports only.** Handwriting is not attempted.

On Vercel, the model file, Tesseract's worker and pdf.js are shipped with the function by `includeFiles` in `backend/vercel.json`, because they are loaded by path at run time. **Not yet verified on a deployment.** It also needs file storage configured: uploads are refused in production until S3/R2 is set up (see `COMPLETION-PLAN.md`).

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

### Laboratory analysers (HL7 v2, ASTM)

A clinic adds each analyser, or the on-site bridge in front of several, at
`/admin/interop` (`integration:administer`). The key is shown once; the server
keeps its SHA-256 (`AnalyserDevice`). The bridge posts each message as
`text/plain` to `POST /api/v1/integrations/analyser/results` with
`Authorization: Device <key>`:

- **HL7 v2** ORU^R01 (`lib/hl7.ts`): accession from OBR-3 (or SPM-2), results
  from OBX. The response carries an `ack` (MSA AA, or AE when any result was
  refused) for the bridge to return to the analyser.
- **ASTM E1394 / LIS2-A2** (`lib/astm.ts`): accession from O-3, results from R
  records; framed messages are accepted and each frame's checksum is checked.

Results are matched by `Specimen.accession` within the device's clinic and by
`LabTest.code`; ranges and flags come from the catalogue, never the analyser.
They are stored **unverified**, replacing only the tests reported. Refused,
each with a reason: an accession that is not this clinic's, a rejected
specimen, an unknown test code, an X/D status, a verified report.

**Not built:** the bridge itself. Analysers speak MLLP or serial, and Vercel
holds no socket open, so something on site must relay. **Not verified against
a real analyser**: the parsers are tested on messages laid out per the
published structures.

### PACS (DICOMweb)

One per clinic (`PacsConnection`): base URL and optional basic-auth
credentials, set at `/admin/interop`. The password is stored in plaintext, like
the other integration credentials (see `COMPLETION-PLAN.md`), and never
returned. An imaging order records `studyInstanceUid`; the viewer lists series
(QIDO-RS) and shows images (WADO-RS rendered JPEG) through
`/imaging/orders/:id/dicom/...`, so credentials never reach a browser.

In production the address must be https and must not resolve to a private,
loopback, link-local or reserved network, checked on save and before every
request; redirects are not followed. A name re-pointed between the check and
the connection (DNS rebinding) is not prevented. **Tested against a stub
server**, not a real PACS: running Orthanc locally needs its container image.
Modality worklist is not built (it is a DIMSE service, not HTTP).

### FHIR R4 (read-only)

`/api/v1/fhir/r4`: `metadata`; Patient read and search (`identifier`, `name`,
`telecom`); Encounter, Observation (`category`), DiagnosticReport and
MedicationRequest searched by `patient`. Requires `interop:read`, which no
identity preset holds: grant the **Interoperability Client** preset to the
account the outside system uses. Only released lab reports, signed imaging
reports and issued prescriptions are served; vital signs carry LOINC, lab
results the clinic's own test code (the catalogue has no LOINC mapping).
Patients have an age, not a birth date, so none is sent.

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
