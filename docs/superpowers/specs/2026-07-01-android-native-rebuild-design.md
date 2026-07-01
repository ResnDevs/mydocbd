# Native Android rebuild — design

## Problem

The native Android app (`android/connected-care-native`) currently only works for sign-in and sign-up. Everything past login feels broken:

1. **Back button and gesture navigation do nothing inside a portal.** Every portal shell (`DoctorShell.kt`, `AdminShell.kt`, etc.) fakes routing with `var route by remember { mutableStateOf("home") }` + a `when (route)` block. There is zero `BackHandler` usage anywhere in the codebase (confirmed by grep — 0 hits). Android's system back button/gesture has no back stack to pop, so it either exits the app or does nothing, depending on which screen you're on.
2. **No real navigation** — no Jetpack Navigation, no back stack, no screen transitions. Sub-screens (billing, settings, add-doctor, AI chat, etc.) are reached by mutating that same `route` variable, so there is no "back" concept at all.
3. **"Create patient account" wording** on the landing screen (`feature/site/LandingScreen.kt:54`) — should read "Create an account" (the app serves doctors, assistants, admins, and org owners too, not just patients).
4. **Bare, unpolished UI** — `PortalScaffold.kt` uses raw Material3 `NavigationBar`/`NavigationRail` defaults with no branding. Cards are plain white with a hairline border and no depth. No avatar chips, no status pills, no tinted surfaces. It reads as an unstyled prototype, not a finished app.
5. **Incomplete feature parity vs. the web app.** The web app has 114 pages across 8 portals; the native app covers a subset (see Feature scope below).

## What's NOT broken (keep it)

The data layer works correctly and should not be rewritten:

- `core:network` — Retrofit setup, `AuthInterceptor` (attaches `Authorization: Bearer <token>`, handles 401 → logout)
- `core:auth` — token storage (`EncryptedSharedPreferences`)
- `core:data` — all portal repositories (`DoctorRepository`, `AdminRepository`, etc.) and their Retrofit `Api` interfaces
- `core:model` — all `@Serializable` data models mirroring backend response shapes

This layer had real bugs (phone-number normalization crashing every login call) that were root-caused and fixed against the live backend. Rewriting it from zero would risk reintroducing bugs that are already solved and verified. The rebuild targets the UI and navigation layer only — every screen, every portal shell, and the design system — built on top of this existing, working data layer.

## Architecture: real navigation

Replace the fake `when(route)` router in every portal with **Jetpack Navigation Compose**.

- **Root graph** (`RootNavHost.kt`): `landing → {login, register, forgot, reset} → {portal graph}`. Logging out does `navController.navigate(Routes.LANDING) { popUpTo(0) }` — a real stack operation, not a variable reset.
- **Per-portal graph**: one `NavHost` per portal (Doctor, Admin, Assistant, Org, Backend, Patient). Bottom-nav tabs (Home, Queue, Patients, …) are top-level destinations in that graph. Every current "sub-route" (billing, settings, add-doctor, AI chat, drug search, FAQ, etc.) becomes a real `composable("route")` or `composable("route/{id}")` destination — no more sub-screens reached by mutating a shared variable.
- **Back button/gesture**: handled automatically by `NavHost` popping its back stack. No manual `BackHandler` needed except where a screen must intercept back for a confirmation dialog (e.g., unsaved prescription draft).
- **Deep links**: `composable(..., deepLinks = listOf(navDeepLink { uriPattern = "..." }))` on relevant destinations. This also gives a real target for the existing `DeepLinkBus` (currently just posts a raw string with no navigation wired to it) and for FCM notification taps.
- **State restoration**: `rememberSaveable` + Navigation's built-in `SavedStateHandle` per back-stack entry, replacing the current ad-hoc `rememberSaveable` scattered per-shell.

Every one of the 9 portal `*Shell.kt` files gets rewritten as a `NavHost`. Screen composables themselves (`DoctorHomeScreen`, `AdminUsersScreen`, etc.) are reused where they exist today — the rebuild changes how they're reached and how they look, not their data-fetching logic.

## Visual system: brand-refined light theme

`CcColors` token **values** stay (`primary = #252B60`, `mint = #A6CCC1`, `blue = #8CB9F3`, `pink = #E6C3CC`, etc.) — that is the brand identity and is not the problem. `CcTheme` changes from "follow system dark mode" to **light-only, always** (`dark` parameter removed / hardcoded false).

New shared components in `core:designsystem`:

- **`CcAvatar`** — colored circle with initials, color derived from a name hash across the existing palette (mint/blue/pink/orange/yellow), used everywhere a doctor/patient/assistant is listed
- **`CcStatusPill`** — rounded, tinted badge (background = role color at low opacity via `bgSoft`/`surface`, text = full color) replacing plain colored `Text` for statuses like "In room", "Active", "Confirmed", "Suspended"
- **`CcStatTile`** — tinted background stat/metric tile (already informally duplicated per-portal as `StatTile`/`Tile`; consolidate into one shared component)
- **`PortalScaffold`** — bottom `NavigationBar`/side `NavigationRail` gets branded active/inactive colors from `LocalPortalAccent` (already exists, currently unused by the scaffold itself) instead of Material defaults

No new colors, no new dependencies — same tokens, applied consistently. Every existing `CcCard` usage is reviewed for whether it should be a `CcCard` (bordered, flat) or a `CcStatTile` (tinted, no border) based on what it shows.

## Feature scope — target parity

Web app page inventory (source of truth for "every single feature"), against current native coverage:

**Doctor** (web: 18) — Dashboard, Queue, Patients, PatientHistory, Appointments, Prescription, DrugSearch, Chambers, FollowUps, Analytics, Assistants, Messages, AiChat, Teleconsult, Profile, Billing, Settings, Faq. Native has ~13 of these; missing: full prescription document view (native only issues, doesn't render the letterhead PDF preview), patient history detail (native patient row has no drill-in), profile letterhead/clinic-identity settings.

**Patient** (web: 2 — PatientPortalPage is a single-page app with tabs, PatientHelpPage) — native already has 6 tabs (Home, Visits, Meds, History, Profile, Help), exceeding web's page count because web bundles more into one page. No native gap here beyond nav/visual rebuild.

**Public/Auth** (web: 11) — Landing, Login, Register, Forgot/Reset password, Onboarding, Portals (role picker), Demo, DemoBilling, PublicPrescription (shareable read-only Rx view), Website. Native has Landing/Login/Register/Forgot/Reset (~5); missing onboarding flow, demo mode, and public/shareable prescription view.

**Admin** (web: 25) — Dashboard, Queue, Appointments, Patients, PatientDetail, Prescriptions, Chambers, Staff, Drugs, Billing, Payments, Analytics, Audit, LoginLogs, Faq, Settings, CmsContent, CmsSettings, CmsTheme, Gateway, PlatformUsers, PlatformOrganizations, PlatformMessages, BackendHub. Native has ~15; missing CMS (content/settings/theme editing), notification gateway config, platform-wide users/orgs/messages views.

**Assistant** (web: 11) — Dashboard, Queue, Appointments, Patients, PatientDetail, Register, Upload, Billing, Messages, Settings, Faq. Native has ~8; missing patient detail drill-in and report/document upload.

**Org** (web: 3) — Dashboard, Doctors, Billing. Native has all 3 (rebuilt in the previous session with add-doctor + suspend/activate).

**Blood** (web: 7) — Home, Search, DonorRegister, Contact, Guidelines, KnockUs (emergency request), Layout (shared chrome). Native has all 7 equivalents (rebuilt in the previous session).

**Backend** (web: 34) — the platform-owner console. Dashboard, Queue, Appointments, Chambers, Doctors, Assistants, Staff, Patients, PatientDetail, Drugs, Prescriptions, Payments, Subscriptions, Organizations, OrganizationDetail, Users, Audit, LoginLogs, Reports, Status, Storage, Backups, Account, ApiMap, FeatureFlags, Webhooks, Notifications, Faq, and 5 gateway config pages (SMS/Email/Push/general Gateway/AiSettings). Native has a handful of these (overview, users, orgs, subscriptions, flags, login-logs, payments, audit, status) — this is the single largest gap, ~24 pages missing, and it's an internal ops console rather than a clinic-facing tool.

## Phasing

Each phase is its own implementation plan — built, tested, and shippable independently, in this order:

1. **Foundation** — Navigation Compose infrastructure (root graph + one portal graph as the reference implementation), new shared design-system components (`CcAvatar`, `CcStatusPill`, `CcStatTile`, branded scaffold), light-only theme, "Create an account" wording fix. Proven end-to-end on the Doctor portal before repeating the pattern elsewhere.
2. **Doctor + Patient + Public/Auth** — highest daily-use surfaces. Full parity gaps closed (prescription document view, patient history detail, onboarding flow, demo mode, public prescription view) plus navigation/visual rebuild.
3. **Admin + Assistant + Org** — clinic-staff portals. Org is nav/visual-only (parity already there); Admin and Assistant get their remaining parity gaps closed (CMS, gateway config, patient detail, upload) plus the rebuild.
4. **Backend** — platform-owner console, 34 pages, done last since it's internal tooling rather than clinic-facing and the least time-sensitive.
5. **Release** — signed APK/AAB rebuild, manual verification pass across every portal on a real device/emulator (queue actions, prescribing, navigation back/gesture on every screen, light theme in both system light and dark OS settings).

## Testing / verification

- Compile check after every phase (`./gradlew compileDebugKotlin --continue`) before commit, as established in the previous session.
- Manual on-device/emulator pass per phase: every bottom-nav tab, every sub-screen reachable and back-navigable via both the back button and the edge swipe gesture, every list item drill-in.
- No new automated UI test suite in scope — existing unit tests (`core:network`'s `AuthInterceptorTest`, etc.) keep passing; this rebuild is UI/navigation, not business logic.
