# Native Android — Full Web Parity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax. Each phase ends with a **live emulator verification gate** — never mark a phase done on a clean compile alone.

**Goal:** Bring the native Android app (`android/connected-care/`, pkg `health.connectedcare.nativeapp`) to full feature parity with the web app (`frontend/apps/web`) and web-based Android (webshell) across all six role portals + public, plus a Light/Dark/System theme toggle defaulting to Light.

**Architecture:** Keep the proven stack — one role-aware `RootNavHost` per role fed an injected `PortalDestination` list; per-screen ViewModels (`MutableStateFlow` + `viewModelScope`); `core:data` DTO+Api+Repository per portal; `ApiResult`/`apiCall`; `LenientStringSerializer` for number-or-string fields. New screens are added as `PortalDestination`s (drawer items) or drill-in NavHost routes. Contracts derived from the live API + web pages, never guessed. Verified live on emulator `cc_p0`.

**Tech Stack:** Kotlin 2.2.21, AGP 8.7.3, Compose BOM 2026.06.01, Retrofit 3.0.0, kotlinx-serialization, OkHttp 4.12.0. New: **Coil 2.7.0** (`io.coil-kt:coil-compose:2.7.0` — 2.x supports compileSdk 35; coil3 may hit the sdk36 wall, do NOT use), Retrofit `@Multipart` for uploads, AndroidX Browser CustomTabs for gateway/teleconsult/file links, DataStore (or existing EncryptedSharedPreferences) for theme pref.

**Base URL:** `https://drchamber-api.vercel.app/api/v1`. All endpoints below are relative to it.

---

## Parity target — web routes (source of truth)

- **Public:** `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/onboarding`, `/portals`, `/blood`, `/rx/:token`, `/billing/:gateway`
- **Doctor `/app/*`:** dashboard, queue, patients, patients/:id, prescribe/:patientId, appointments, messages, drugs, follow-ups, analytics, assistants, chambers, ai, profile, settings, billing, faq, teleconsult/:apptId
- **Assistant `/desk/*`:** dashboard, register, queue, appointments, messages, patients, patients/:id, billing, upload, settings, help
- **Org `/org/*`:** dashboard, doctors, billing
- **Admin `/admin/*`:** dashboard, analytics, appointments, audit, billing, blood/{contacts,donors,emails,requests}, chambers, cms/*, doctors, drugs, gateway, help, login-logs, organizations, patients, patients/:id, payments, platform-messages, prescriptions, queue, settings, staff, users
- **Patient `/patient/*`:** home, medicines, history, appointments, profile (+ Need blood?, Help)
- **Backend `/backend`:** platform owner console (34-item nav) — aggregates `/platform/*` + cross-org `/admin/*` + `/integrations/*`

---

## F1 — Foundation (theme + shared patterns + image/upload plumbing)

**Files:**
- Modify: `core/designsystem/.../CcTheme.kt`, `CcColor.kt`
- Create: `core/designsystem/.../ThemePreference.kt` (enum LIGHT/DARK/SYSTEM), `ThemeController.kt`
- Create: `core:data` shared `SettingsRepository`, `MeRepository` (account/profile)
- Create: shared composables `ui/SettingsScreen.kt`, `ui/HelpFaqScreen.kt`, `ui/MessagesScreen.kt`, `ui/ProfileScreen.kt`
- Modify: `app/build.gradle.kts` (+coil, +browser), `gradle/libs.versions.toml`

- [ ] **Theme toggle.** Add `ThemePreference{LIGHT,DARK,SYSTEM}` persisted (default LIGHT). `CcTheme` reads it: LIGHT→`lightColorScheme(CcColor…)`, DARK→a new `darkColorScheme` mapping, SYSTEM→`isSystemInDarkTheme()`. Selector rendered in every portal's Settings screen (segmented control). Default + fallback always Light.
- [ ] **Coil + CustomTabs deps.** Add `io.coil-kt:coil-compose:2.7.0`, `androidx.browser:browser:1.8.0`. Add proguard keep for Coil if needed. Verify release build still R8-clean.
- [ ] **Shared screens.** `HelpFaqScreen` (GET `/content` filtered, or static FAQ), `MessagesScreen` (inbox GET `/messages/inbox` for staff / GET `/me/messages` for patient; thread GET/POST `/patients/:id/messages` or `/me/messages`), `ProfileScreen`, `SettingsScreen` (theme + notification prefs GET/PUT `/me/notification-prefs` or role settings).
- [ ] **Multipart helper** in `core:network` for avatar/logo/signature/report uploads (`@Multipart @Part MultipartBody.Part`).
- [ ] **Gate:** build debug, install, open each existing portal's Settings, toggle theme Light↔Dark↔System live, screenshot proof. Commit.

## F2 — Doctor round-out (~11 screens)  role `/app/*`

| Screen | Web route | Endpoint(s) |
|--------|-----------|-------------|
| Messages | /app/messages | GET `/messages/inbox`; GET/POST `/patients/:patientId/messages` |
| Drug Search | /app/drugs | GET `/drugs`, `/drugs/lookup`, `/drugs/classes`, `/drugs/:id/alternatives`, `/drugs/prices`; POST/DELETE `/drugs/:id/favorite`; GET `/drugs/favorites` |
| Follow-up Center | /app/follow-ups | GET `/doctor/follow-ups`; POST `/doctor/follow-ups/:patientId/remind` |
| Analytics | /app/analytics | GET `/doctor/analytics` (reuse `CcBarChart`) |
| My Assistants | /app/assistants | GET `/assistants`, `/assistants/links`; POST `/assistants/invites`, `/assistants/:id/revoke` |
| My Chambers | /app/chambers | GET `/me/doctor/chambers`; POST/PATCH/DELETE `/me/doctor/chambers/:id`; POST `/me/doctor/chambers/:id/logo` (multipart) |
| AI Chat | /app/ai | POST `/ai/chat` |
| Profile | /app/profile | GET/PATCH `/doctor/profile`; POST `/doctor/profile/avatar`,`/signature` (multipart) |
| Settings | /app/settings | GET/PUT `/doctor/settings` + theme toggle |
| Subscription/Billing | /app/billing | GET `/billing/subscription`, `/billing/plans`, `/subscription-status`; POST `/billing/pay` (CustomTabs) |
| Help & FAQ | /app/faq | shared HelpFaqScreen |
| Teleconsult (drill-in) | /app/teleconsult/:apptId | GET `/appointments/:id/teleconsult` → CustomTabs |

## F3 — Patient round-out (~5)  role `/patient/*`

| Screen | Endpoint(s) |
|--------|-------------|
| History (subtabs: visits/reports/vitals/conditions) | GET `/me/history`, `/me/reports`, `/me/vitals`, `/me/conditions`, `/me/problems`, `/me/care-plan` |
| Home quick-actions | Search medicine → Drug Search (GET `/drugs`); Ask AI → POST `/ai/chat`; Health tools → vitals/reminders |
| Need blood? | GET `/blood/donors/search`, `/blood/stats`; POST `/blood/requests`, `/blood/contact` |
| Vitals + Reminders | GET/POST `/me/vitals`, `/me/reminders`; PATCH/POST `/me/reminders/:id`,`/taken` |
| Refills / Family / Record-shares / Notif-prefs / Avatar | GET/POST `/me/refills`, `/me/family`, `/me/record-shares`, `/me/notification-prefs`; POST `/me/avatar` |
| Help & FAQ | shared |

## F4 — Assistant round-out (~7)  role `/desk/*`

| Screen | Endpoint(s) |
|--------|-------------|
| Register Patient | POST `/patients`; GET `/patients/search`; POST `/queue/check-in` |
| Appointments | GET `/appointments`, `/appointment-slots`; POST cancel/reschedule |
| Messages | GET `/messages/inbox`; thread endpoints |
| Upload Reports | POST `/patients/:id/reports` (multipart); GET `/patients/:id/reports` |
| Patient Directory | GET `/patients`, `/patients/:id` (reuse) |
| Billing | GET `/billing/*` |
| Settings + Help | shared |

## F5 — Org + Admin round-out

- **Org:** clinic logo upload (POST `/me/doctor/chambers/:id/logo` or org logo endpoint), subscription detail (GET `/billing/subscription`), doctors depth (GET `/admin/doctors` or `/org` doctors, suspend/activate).
- **Admin `/admin/*`:** add Doctors (GET/POST/PATCH/DELETE `/admin/doctors`), Chambers (`/admin/chambers`), Drugs/Medicine catalog (`/admin/drugs`), Prescriptions (`/admin/prescriptions`), Appointments (`/appointments`), Queue (`/queue`), Analytics (`/dashboard/admin/analytics`), Blood (`/admin/blood/*`), Gateway (`/integrations`), CMS/Feature flags (`/admin/content`,`/admin/feature-flags`,`/admin/settings`), Login logs (`/platform/login-logs` or admin), Organizations/Users (as scoped), Payments (`/billing/payments`), Reviews (`/admin/reviews`), Settings, Help, API map (`/admin/api-map`), platform-messages (`/platform/messages`).

## F6 — Backend all-access (~28) role `/backend`, endpoints `/platform/*` + `/integrations/*` + cross-org `/admin/*`

| Group | Screens | Endpoint(s) |
|-------|---------|-------------|
| Users & Access | User management, Role management | GET `/platform/users`; PATCH `/platform/users/:id`; POST `/platform/users/:id/reset-password`, `/platform/staff`; DELETE `/platform/users/:id` |
| Revenue | Subscriptions, Payments, Payment gateway | GET `/platform/payments`, `/platform/plans`; POST `/platform/payments/:id/refund`, `/platform/plans`; PATCH `/platform/plans/:id`, `/platform/organizations/:id/subscription`; GET `/platform/gateway`; PUT `/integrations/{payment,bkash,nagad,rocket,sslecommerce,portwallet}` |
| Integrations | SMS gateway, Email gateway, File storage, Push notifications, AI assistant, Webhooks | GET `/integrations`; PUT `/integrations/{sms,email,storage,push,ai,webhooks}`; POST `/integrations/{sms,email,push}/test` |
| Observability | API status, API map | GET `/platform/overview`, `/admin/api-map` |
| Clinical Ops (cross-org) | Patients, Prescriptions, Reports, Live queue, Doctors, Medicine catalog, Chambers | GET `/platform/patients`, `/platform/prescriptions`, `/platform/reports`, `/platform/doctors`; `/admin/drugs`, `/admin/chambers`; PATCH `/platform/drugs/:id`, `/platform/doctors/:id/subscription` |
| Blood Support | Blood donors, Blood requests, Contact submissions, Email logs | GET `/admin/blood/{donors,requests,contacts,email-logs}`; PATCH donors/requests |
| Safety | Audit logs, Login logs | GET `/audit`, `/platform/login-logs` (+ export.csv) |
| Tools | Help & FAQ, Notifications, Feature flags, Backups, Platform settings, Broadcast, SMS templates | GET `/platform/backups`, POST `/platform/backups/run`; GET/PUT `/admin/feature-flags`, `/admin/settings`; GET/PUT `/platform/sms-templates`; POST `/platform/notifications/broadcast`; exports `/platform/export/*` |
| Account | My account | GET `/me` or `/doctor/profile`; org GET `/platform/organizations/:id` |
| Orgs | Organizations (+detail, create, edit, suspend, delete) | GET `/platform/organizations`,`/:id`; POST `/platform/organizations`; PATCH `/platform/organizations/:id`; DELETE |

## F7 — Public / Auth

- [ ] **SMS-code sign-in** — "Sign in with SMS code": PNV flow (real SIM per user). GET `/auth/pnv/status`; verify via Firebase PNV SDK on-device → POST `/auth/pnv/login {token,role?}`. Fallback SMS OTP `/auth/otp/{send,verify}` when `primary=sms_otp`. (Depends on `google-services.json` — see [[project-android-native]].)
- [ ] **Emergency blood on landing** — "Need blood? Knock us", "Emergency donor search", "Blood support overview" → public blood screens (GET `/blood/donors/search`, `/blood/stats`; POST `/blood/requests`, `/blood/contact`).
- [ ] **Register** — parity with `/register` + `/onboarding` (patient + doctor), PNV-gated.

## Final — Release

- [ ] Rebuild signed APK + AAB (R8), 6-role live QC (login + one data screen each + one new feature each), `check:production-ready`, commit artifacts.

---

## Per-phase execution protocol (every phase)
1. `core:data` — add DTOs (`@Serializable`, `LenientStringSerializer` for number-or-string), Api interface, Repository (`apiCall{}`).
2. ViewModels (`MutableStateFlow` state + `viewModelScope.launch`).
3. Screens (Compose, light theme, `CcCard`/`CcStatTile`/`CcStatusPill`/`CcAvatar`, Coil for network images).
4. Wire as `PortalDestination` (drawer) or drill-in NavHost route.
5. Build debug → install on `cc_p0` → **log in as that role → open each new screen → screenshot live data**. Fix runtime bugs (contract mismatches surface here, not at compile).
6. Commit + push (no AI byline).

## Constraints (unchanged, MUST hold)
- Keep `passwordPlain` (`pw:`) in backend/admin Users screens — mandated internal-ops feature.
- Keep all backend security hardening. Do not modify web/webshell/backend except approved.
- Light theme default; dark is opt-in via toggle only.
- Real emulator verification per phase — no compile-only "done".

## Open items to confirm at build time
- Coil 2.7.0 vs compileSdk 35 (expected fine; verify first F1 build).
- Firebase PNV Android artifact/version (needs `google-services.json`; real-SIM verify).
- Backend `My account` exact endpoint for BACKEND_ADMIN role (derive from web `/backend` account view).
