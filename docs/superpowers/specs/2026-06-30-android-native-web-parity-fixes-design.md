# Connected Care Android — Web-Parity Fix Spec

**Date:** 2026-06-30
**Status:** Proposed
**Goal:** Make the native Android app (`android/connected-care-native/`) actually connect to the backend and match the **real web / mobile-web product** behaviour across all 8 portals. Source of truth = the web app (`frontend/apps/web`, `frontend/apps/patient-pwa`) + live API `https://drchamber-api.vercel.app/api/v1`, **not** the iOS spec.
**Sequencing (approved):** complete the full 8-portal web-contract audit, then ship one final build. All 8 portals to web parity. Wire native Firebase PNV.

---

## 1. Root cause of "nothing connects" (proven)

Backend contract (`backend/packages/shared/src/schemas.ts`):
```ts
phoneSchema = z.string().regex(/^01\d{9}$/, 'Invalid Bangladesh phone');
contactSchema = z.union([phoneSchema, emailSchema]);
```
Web client (`frontend/apps/web/src/lib/api.ts`) sends contact via:
```ts
function normalizeContact(contact) {
  const trimmed = contact.trim();
  return trimmed.includes('@') ? trimmed.toLowerCase() : trimmed.replace(/\s/g, ''); // keeps 01XXXXXXXXX
}
```
The native app's `PhoneFormatter.normalizeBd` converts `01538364969` → `+8801538364969`, which **fails** `^01\d{9}$` → `"Invalid Bangladesh phone"` on **every** phone auth call (login, OTP, 2FA, register, forgot). Login never succeeds → no token → every portal screen 401s → "nothing works / not connected."

**Live proof:** `POST /auth/register/send-otp {"contact":"01538364969"}` → `{"ok":true,"expiresIn":300,"channel":"sms","debugOtp":"778954"}`.

### What is already correct (verified against web `api.ts`)
- Base URL `…/api/v1`, `Authorization: Bearer <token>`, `401 → clear session → login`, error parse `error.message ?? message`, `409 MULTIPLE_ACCOUNTS` + `accounts[]`. The native `:core:network` layer matches web. Only the phone-normalize and a few auth-screen contracts are wrong.

---

## 2. Contract corrections (exact)

| Fix | Current (wrong) | Correct (web/live) |
|-----|-----------------|--------------------|
| Contact normalize | `normalizeBd` → `+880…` | mirror web `normalizeContact`: email→lowercase, phone→strip spaces, keep `01…`. Add `CcContact.normalize()` in `:core:common`; delete `normalizeBd` use in auth VMs (keep `normalizeBd` only if some screen truly needs +880 — none do). |
| Demo OTP field | model `MessageResponse.code` | backend returns **`debugOtp`** (+ `expiresIn`, `channel`). Add `debugOtp` to `MessageResponse`; show it in OTP screens when present. |
| OTP send response | ignored | `{ok, expiresIn, channel, debugOtp?}` — surface `debugOtp` ("SMS gateway is in demo mode. Your code: …"). |
| Doctor register | not implemented | `registerDoctorSchema`: `{signupToken, name, email, password, clinicName, specialty, bmdc, blood?, district?, area?, isBloodDonor}` → `POST /auth/register/doctor` (201 → home `/app/dashboard`). |
| Patient register | over-normalized phone | `registerPatientSchema` unchanged; fix phone; send email/phone raw. |

---

## 3. Auth + onboarding rebuild (web parity)

Reference: `frontend/apps/patient-pwa/src/pages/{LoginPage,RegisterPage}.tsx`, `frontend/apps/web/src/pages/public/{LoginPage,RegisterPage,OnboardingPage}.tsx`.

- **Login** — mobile/email + password; **"Sign in with SMS code"** (OTP path); Forgot; "New here? Create account"; **Emergency blood support** shortcuts (Need blood / Emergency donor search / Blood support overview). 2FA + multi-account pick (already built — re-verify with fixed phone). `+88` shown as a non-editable prefix, never sent.
- **Register = onboarding stepper** (progress bar + Back):
  1. **Role pick** — Patient / Doctor·Clinic (assistant = invite-only note).
  2. **Contact** — phone/email → PNV (Android native) or SMS OTP; "Use SMS code instead".
  3. **Verify** — OTP entry; show `debugOtp` in demo mode; Resend.
  4. **Details** — per role: patient (name, age, sex, blood, password); doctor (name, email, clinic name, specialty, BMDC, register-as-donor, password).
- **OTP/PNV** — `GET /auth/pnv/status`; if `primary==firebase_pnv` and PNV available → native carrier verify → `POST /auth/pnv/login`; else SMS OTP `send`/`verify`. Demo code shown when `debugOtp` present.
- **Forgot/Reset** — fix phone; otherwise as built.

---

## 4. Native Firebase PNV + FCM (requires one user-provided file)

- Library: **`com.google.firebase:firebase-pnv`** (via `com.google.firebase:firebase-bom`), same as the existing shell. API `com.google.firebase.pnv.FirebasePhoneNumberVerification`. Plugin `com.google.gms.google-services`.
- **BLOCKER — needs `google-services.json` for `health.connectedcare.app`.** The existing `google-services.json` only covers `health.connectedcare` and `health.connectedcare.patient`. Native PNV **and** FCM cannot initialize without an entry for the new package. This file is generated only in the Firebase console (project `doctor-d2a55`) — the app owner must:
  1. Firebase console → project `doctor-d2a55` → Add Android app → package `health.connectedcare.app` (and, for debuggable installs, `health.connectedcare.app.debug` — or drop the debug `applicationIdSuffix`).
  2. Register the upload keystore SHA-1/SHA-256 (printed in the module README).
  3. Download `google-services.json` → `android/connected-care-native/app/google-services.json` (git-ignored).
- Code wiring lands now (PNV verify, `/auth/pnv/login`, FCM service, `google-services` plugin applied). It compiles and stays inert until the file is present; once dropped in, PNV + push work with no further code change.

---

## 5. Per-portal connection audit (all 8 → web parity)

Method per portal: open the web hook/page → list endpoints + response shape → diff against native DTO/Api → fix → **verify live** with a real token. Web sources: `frontend/apps/web/src/hooks/*`, `frontend/apps/web/src/lib/*`, `frontend/apps/web/src/pages/<portal>/*`, `frontend/apps/patient-pwa/src/*`.

Known endpoint set already wired (verify shapes live, fix drift, add missing daily-driver screens):
- **Patient** `/me`, `/me/appointments`, `/me/medicines` (+ `:id/taken`), `/me/history`, `/me/prescriptions(/:id)`, `/me/care-plan`, `/me/vitals`, `/me/reminders`, `/me/queue`, `/me/doctors`.
- **Doctor** `/dashboard/doctor`, `/queue/state?chamberId` (+ call-next/complete/skip), `/patients(/:id)`, `/appointments`, `/drugs?q`, `/doctor/profile`, `/doctor/analytics`, `/doctor/follow-ups`, `/prescriptions` (prescribe flow).
- **Assistant** `/dashboard/assistant`, `/queue/check-in`, `/patients` (create), `/appointments`.
- **Admin** `/dashboard/admin`, `/admin/doctors`, `/admin/chambers`, `/admin/prescriptions`, `/patients`, `/appointments`, `/admin/blood/*`.
- **Org** `/org/overview`, `/org/doctors`, `/org/billing`.
- **Backend** `/platform/overview`, `/platform/users`, `/platform/organizations(/:id)`, `/platform/payments`, `/platform/login-logs`, `/platform/gateway`, `/platform/plans`.
- **Blood** `/blood/stats`, `/blood/donors/search`, `/blood/donors/register`, `/blood/requests`, `/blood/contact`.
- **Public** landing/portals/onboarding/`/rx/:token` public prescription view.

Queue gets real chamber wiring: assistant session carries `context.chamberId`; doctor chamber via `/doctor/profile` or `/admin/chambers` → enables `/queue/state` + actions (was deferred).

---

## 6. Verification (live, before "done")

- Auth: register (patient + doctor) + login (password + SMS OTP + 2FA + multi-account) against `drchamber-api`, using a real demo account.
- Each portal: sign in with a role account, confirm every wired screen loads real data (no 400/401/empty-from-error). Capture per-portal smoke result.
- Build: signed APK + AAB; unit tests green; `npm run native:android:aab`.

---

## 7. Out of scope / explicit deferrals
- Teleconsult video (Custom Tabs only), payments PCI (Custom Tabs), CMS theme editor, platform data exports (CSV/SQL/zip) — open in Custom Tabs or defer; not blocking "connected + usable."
- Play screenshots (need device capture).

---

## 8. Decisions
| Decision | Choice |
|----------|--------|
| Source of truth | Web app + live API (not iOS spec) |
| Contact normalize | Mirror web `normalizeContact` exactly |
| Sequencing | Full audit → one final signed build |
| Scope | All 8 portals to web parity |
| Phone verify | Native Firebase PNV + SMS OTP fallback (needs `google-services.json` for `health.connectedcare.app`) |
| Design system | Unchanged (locked tokens/theme/accents) |
