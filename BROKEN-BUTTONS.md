# Broken Buttons & Flows — Live Click-Test Audit

**Method:** Full stack run (API :3007, web :5173, seeded Postgres). Logged in as every role (doctor, assistant, clinic-admin, platform/backend-admin, patient). Instrumented `fetch` + drove the SPA router across every authed route, clicking action buttons and capturing HTTP status / DOM / navigation per click. False positives verified in source.

**Date:** 2026-06-22 · **Verdict:** Core clinical loop solid. 3 real breaks, 3 UX gaps. Most doc-listed bugs already fixed.

## RESOLUTION SUMMARY (all fixed + verified live)
| ID | Fix | Verified |
|----|-----|----------|
| B1 | Patient i18n: vite `resolve.dedupe` + bind patient subtree with `<I18nextProvider>` in `PatientDesktopLayout` | 0 raw keys across all patient pages |
| B2 | `/auth/2fa/*` now allow `assistant` + `patient` roles (`auth.ts`) | assistant 2FA status 200, setup returns secret |
| B3 | Was a force-nav artifact (nav already correct). Added `PlatformOnly` guard so clinic admins hitting platform URLs redirect to `/admin` | clinic admin → `/admin/organizations` redirects to `/admin` |
| U1 | SSL Commerz unconfigured now returns demo 200 (consistent w/ bkash/nagad/rocket) instead of 503 | pay → 200 demoMode, completes |
| U2 | **Not a bug** — forms use native `required`; browser shows validation bubble for real users | — |
| U3 | Report open already worked (stale doc); added error toast on failure (`MedicalHistoryPage`) | report file 200, opens; toast on fail |

## FEATURES ADDED / CONFIRMED
- **Doctor ratings & reviews** (NEW): `DoctorReview` model + `routes/reviews.ts` (patient submit, doctor summary, public summary, admin moderation). Patient rates on appointments page; doctor profile shows avg + reviews. Verified end-to-end.
- **Waiting-room ETA**: backend `/me/queue` + mobile already existed; added the live ETA banner to the **patient desktop** home. Verified ("You are in the waiting room", token + ahead count).
- **Prescription email on issue**: already wired (`sendPrescriptionEmail` in `prescriptions.ts`) — confirmed, no change needed. `smsSentAt` already set after SMS success (v3 bug already fixed).
- **Slot-based appointment booking** (NEW): backend `POST /me/appointments/book-slot` (race-safe instant confirm) + doctor slot-publish UI (already existed) + patient slot picker. Mobile (`PhoneShell`) now books instantly when a published slot is picked; desktop (`DesktopPage`) gets a new booking sheet with slot chips → confirm. Verified end-to-end: publish slot → patient picks → `201` confirmed appointment; double-book → `409`. Falls back to the request/approve flow when a doctor has no published slots.
  - Note: a fresh seed creates the demo doctor `active=true`, but the long-lived dev DB had him deactivated (prior testing) which hides him from `/me/doctors` and blocks booking. Reactivate via Admin → Doctors, or re-seed a clean DB.
- Deferred (larger net-new, scoped as next steps): pre-visit intake forms, lab/diagnostic booking.

---

## 🔴 REAL BREAKS — fix

### B1 — Patient desktop shows raw i18n keys (HIGH visibility)
- **Where:** every `/patient/desktop/*` page (home, medicines, history, appointments, profile) + chat/search modals.
- **Symptom:** literal keys render as UI text: `desktop.dosesTaken`, `medicines.morning`, `quickActions.searchMedicine`, `desktop.askAi`, `home.askAi`, `chat.qa.q1`, `medicalHistory.card*`, etc.
- **Root cause:** patient pages use `react-i18next` `useTranslation()` against the default `i18next` singleton inited by `frontend/apps/patient-pwa/src/i18n/index.ts`. Embedded in the web app (`PatientDesktopLayout` imports it), the instance binding/timing fails so keys never resolve. **Keys + values exist** in `patient-pwa/src/i18n/en.json` — this is an instance/binding bug, not missing translations.
- **Fix:** ensure the patient pages read the same initialized i18next instance (bind instance explicitly / init before render / dedupe i18next). Verify both `en` and `bn`.

### B2 — 2FA setup broken for assistant + patient
- **Where:** `/desk/settings` (assistant); patient settings.
- **Symptom:** "Save" → `GET /auth/2fa/status 403`; "Generate setup key" → `POST /auth/2fa/setup 403`.
- **Root cause:** `backend/apps/api/src/routes/auth.ts:199,203` — both routes `preHandler: requireRole('doctor','admin')`; assistant/patient excluded, but the settings UI renders the 2FA controls.
- **Fix:** add `'assistant','patient'` to `requireRole` on `/auth/2fa/*` (and verify enable/disable/verify flow for those roles) — OR hide the 2FA UI for unsupported roles. Intended direction per launch docs = enable it.

### B3 — `/admin/organizations` 403 for clinic admin
- **Where:** clinic-admin portal `/admin/organizations`, button "+ Add organization".
- **Symptom:** page load fires `GET /api/v1/platform/organizations 403` + `GET /api/v1/platform/plans 403`.
- **Root cause:** platform-only page is reachable from clinic-admin nav; clinic org ≠ platform org → backend correctly 403s. Page is dead for clinic admins.
- **Fix:** remove `/admin/organizations` (+ other `/platform/*`-backed pages) from clinic-admin nav, or gate to platform-org admins only.

---

## 🟠 UX GAPS — fix

### U1 — Payment "Pay" hard-fails with 503 when gateway unconfigured
- **Where:** doctor `/app/billing` "Pay with SSL Commerz" → `POST /api/v1/billing/pay 503` (also clinic billing).
- **Fix:** graceful "payment not configured / try later" message instead of raw failure.

### U2 — Config "Save" silently no-ops on empty required fields
- **Where:** `/backend/email` "Save email settings", `/backend/gateway` "Save & connect" — submit buttons blocked by empty HTML5-required fields, no visible feedback. (SMS save works.)
- **Fix:** surface validation message on blocked submit.

### U3 — Patient history can't open uploaded reports
- **Where:** patient `HistoryPage.tsx` — no action to open/download uploaded lab report files.
- **Fix:** link report history events to `shareUrl` / `/me/reports`.

---

## ✅ Verified WORKING (audit false-positives, confirmed in code/network)
- Doctor: dashboard, queue, appointments, patients, messages, follow-ups, drugs (Favorite→`POST /drugs/:id/favorite 200`, Add to Rx→tray), billing, analytics, assistants, profile (Save→`PATCH /doctor/profile 200`), settings, AI, FAQ.
- Backend console: Edit buttons open modals (drugs, subscriptions, blood donors); Import CSV opens file picker; SMS/storage/push/AI/webhooks/feature-flags save.
- Assistant: queue, appointments, messages, billing, register, upload (file picker).
- Admin: doctors, staff, chambers, payments, settings, blood pages.
- Note: my "dead button" heuristic over-flagged because (a) synthetic `Escape` didn't close modals (stacked state), (b) state changes outside `<main>` (trays/toasts), (c) native file pickers. All such flags were re-tested in isolation and cleared.

## 📋 Feature gaps (not broken buttons — missing actions)
- Clinic-admin `/admin/appointments`, `/admin/queue`, `/admin/prescriptions` are read-only (no cancel/void/manage actions).
