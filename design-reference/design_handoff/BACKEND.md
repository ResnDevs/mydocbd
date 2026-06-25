# Backend Wiring (auth, database, SMS, AI, realtime, PDF)

Real integrations to replace the prototype's mocks. Never expose third-party keys client-side; all secrets live server-side.

## 1. Phone OTP auth + JWT
The prototype's login/onboarding use a demo code `123456`. Replace with:

1. `POST /auth/otp/request` → generate a 6-digit code, store in Redis `otp:{phone}` with 5-min TTL and an attempt counter (block after 3 fails), return an opaque `otp_token` (HMAC of phone+nonce). **Send the code via SMS** (below).
2. `POST /auth/otp/verify` → check code, mint **access JWT** (15 min, claims: `sub`, `role`, `clinic_id`) + **refresh JWT** (30 days, rotating, stored hashed). Set refresh as httpOnly cookie (web) or secure storage (mobile).
3. Password is optional/secondary — hash with **argon2id**. Reset flow = OTP + new password (`/auth/password/reset/*`).
4. Middleware verifies the access JWT, loads the user, and enforces role + clinic scoping on every route.

## 2. Database
PostgreSQL from `DATA_MODEL.md`. Use migrations (Prisma/Drizzle/TypeORM or Django migrations). Add indexes: `user.phone` unique, `patient_profile.patient_code` unique, `queue_entry(chamber_id,status,position)`, `appointment(doctor_id,scheduled_at)`, `follow_up(doctor_id,status,due_on)`, `drug` trigram index on `brand`/`generic` for search. Redis for OTP store, queue mirror, pub/sub, and rate limits.

## 3. SMS (Bangladesh)
Used for: OTP, appointment confirmations, follow-up reminders, app-link on registration, doctor invites. Wrap in one `SmsService.send(toE164, message)` so the provider is swappable. Provider options (verify current pricing/terms yourself):
- Local BD aggregators (e.g. SSL Wireless, bulkSMS BD, REVE SMS, Mobireach) — best for masking/sender-ID and local delivery.
- Twilio / Vonage — easy global API, higher cost, confirm BD route + sender-ID rules.
Requirements: store delivery status, retry with backoff, throttle per-number, template the bilingual copy (send Bangla to patients per their `language`). Log every send to `audit_log` (category `security` for OTP).

## 4. AI assistants (Claude, server-side)
Two surfaces, both **grounded only in the patient record** — never free medical advice.
- **Patient** (`POST /ai/patient/chat`): build a system prompt from the caller's own record (conditions, allergies, vitals, active meds, history, next follow-up, doctor's advice). Rules: explain/summarise/remind only; never new advice, diagnoses, or dose changes; redirect clinical questions to the doctor; reply in the user's language (EN/বাং). The prototype's exact prompt is in `prototype/assets/patient-app.js` (`recordContext()` + `askClaude`).
- **Doctor** (`POST /ai/doctor/chat`): clinical tone, summarises/surfaces trends from a selected patient's record; frames suggestions "for your consideration"; never directs start/stop of a drug. Prompt in `prototype/doctor-ai.html`.
Implementation: call the Anthropic Messages API with `ANTHROPIC_API_KEY` from server env. Assemble grounding context from the DB at request time (don't trust client-sent record data). Rate-limit per user. Persist to `ai_conversation`/`ai_message` with a hash of the grounding snapshot for auditability.

## 5. Realtime queue
Source of truth in Postgres; mirror active queue in Redis. On any queue mutation, publish to `queue:{chamberId}`; push to clients via **WebSocket or SSE**. Doctor and assistant screens subscribe and re-render. Token format `A-NN` per chamber per day (reset daily). Handle reconnects (client refetches `GET /queue` on connect).

## 6. File uploads (reports, scanned Rx)
Client requests a **signed S3 PUT** (`/reports/upload-url`), uploads directly to storage, then `POST /reports` with the returned key. Serve back via short-lived signed GET URLs. Validate mime/size server-side. Patient-scanned prescriptions start `verified=false` until a doctor/assistant confirms. Consider antivirus scan on upload.

## 7. Prescription PDF
On `POST /prescriptions/:id/issue`: render the prescription server-side to A4 PDF (headless Chromium printing the same layout as `prototype/prescription.html`'s `.rxdoc`, or a PDF lib). Store to S3, save `pdf_url`, then notify the patient (push + SMS link). Keep BMDC-style header (doctor name, degrees, reg-no), patient block, ℞ medicines with dose patterns, advice, follow-up, signature.

## 8. Teleconsultation
Use a WebRTC provider (Daily, Twilio Video, Agora, LiveKit). `POST /teleconsult/:appointmentId/token` returns a room + RTC token after verifying the caller owns that appointment. The prototype UI (`teleconsult.html`) shows the intended controls (mic/cam/share/end), the in-call patient snapshot, chat, and notes — wire chat to the room data channel and notes to `POST /teleconsult/:id/notes`.

## 9. Notifications
Persist to `notification`; deliver realtime via the same WS/SSE channel and push (FCM/APNs for the app). The topbar dropdown (`assets/notifications.js`) is the web consumer — replace its static array with `GET /notifications` + read-all.

## 10. Audit & compliance
Write `audit_log` on every clinical/admin mutation and on auth events. Treat medical data as sensitive: encrypt at rest, TLS in transit, soft-delete only, least-privilege DB roles, and per-clinic data isolation. Confirm local health-data handling requirements before production.

## Environment variables (server)
`DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ANTHROPIC_API_KEY`, `SMS_PROVIDER_KEY`/`SMS_SENDER_ID`, `S3_BUCKET`/`S3_REGION`/`S3_KEY`/`S3_SECRET`, `RTC_PROVIDER_KEY`, `PUSH_FCM_KEY`/`APNS_*`.
