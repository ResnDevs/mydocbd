# Connected Care Android — Native Jetpack Compose Design Spec

**Date:** 2026-06-30
**Status:** Approved
**Scope:** Full native Android app covering all 8 portals (~113 screens), isolated in `android/connected-care-native/`
**Stack:** Kotlin 2.x · Jetpack Compose + Material 3 · minSDK 26 / target 35 · MVVM + Coroutines/Flow · Hilt · Retrofit + OkHttp + kotlinx.serialization
**Backend:** unchanged — `https://drchamber-api.vercel.app/api/v1`
**Parallel of:** `docs/superpowers/specs/2026-06-30-ios-native-swiftui-design.md` (same scope, same design tokens, same backend)

> Native rebuild — **not** a WebView shell. Replaces the experience of `mobile/connected-care-android` (Kotlin WebView shell) and `mobile/connected-care-patient` (Capacitor) with a fully native Compose UI. The two existing apps and the web/PWA stay untouched.

---

## 1. Architecture

**Pattern:** Multi-module Gradle, MVVM, single `Activity` hosting Compose `NavHost`. Core concerns extracted to `:core:*` modules; one `:feature:<portal>` module per portal for build-speed, isolation and parallel work.

**Why multi-module:** ~113 screens × 8 portals. Incremental builds stay fast, portals can't leak into each other, and each portal compiles/tests independently. Staff-heavy portals (admin/backend) never bloat the patient build path.

### Module graph
```
android/connected-care-native/
  settings.gradle.kts
  build.gradle.kts              # root: plugin versions via version catalog
  gradle/libs.versions.toml     # central dependency catalog
  app/                          # :app
    ConnectedCareApplication.kt # @HiltAndroidApp, Firebase init
    MainActivity.kt             # single activity, edge-to-edge, Compose host
    RootNavHost.kt              # session-gated routing to portal shells
    di/                         # @Module bindings that wire app-level graph
  core/
    designsystem/               # :core:designsystem
      theme/CcTheme.kt          # MaterialTheme wrapper, light/dark + portal accent
      theme/CcColor.kt          # all tokens as Color, light+dark
      theme/CcType.kt           # Inter + Hind Siliguri typography
      theme/CcShape.kt          # radii
      theme/CcElevation.kt      # shadow/elevation tokens
      theme/CcSpacing.kt        # spacing scale
      theme/LocalPortalAccent.kt# CompositionLocal per-portal accent
      component/                # CcButton, CcBadge, CcChip, CcTextField, CcCard,
                                # CcKpiTile, CcSidebar, CcTopBar, CcModal, CcToast,
                                # CcConfirmDialog, CcSkeleton, CcEmptyState, CcCommandPalette
    ui/                         # :core:ui  (depends on designsystem)
      shell/PortalScaffold.kt   # adaptive: phone NavigationBar / tablet Rail+ListDetail
      shell/TopBar.kt, Sidebar.kt
      nav/NavConfig.kt          # per-portal nav items (mirrors web nav-config.ts)
      adaptive/WindowSize.kt    # WindowSizeClass helpers
    network/                    # :core:network
      ApiClient.kt              # Retrofit builder, base URL
      AuthInterceptor.kt        # attach bearer; 401 → clear session
      ErrorAdapter.kt           # {error:{code,message}} → ApiException
      ApiResult.kt              # sealed success/error
    auth/                       # :core:auth  (depends on network, model)
      SessionStore.kt           # EncryptedSharedPreferences + Android Keystore
      AuthRepository.kt         # login, otp, pnv, 2fa, register, logout
      AuthState.kt              # StateFlow<Session?> single source of truth
      FirebasePnv.kt            # native carrier verify wrapper
    model/                      # :core:model — Kotlin @Serializable DTOs
    data/                       # :core:data — repositories (one per route group, 29)
    common/                     # :core:common
      L10n / LanguageManager.kt # DataStore-persisted en/bn, per-app locale
      format/PhoneFormatter.kt  # BD +880
      format/DateFormatter.kt, NumberFormatter.kt (tabular)
      CustomTabs.kt, PdfViewer.kt, FilePick.kt
  feature/
    auth/        public/        patient/      blood/
    doctor/      assistant/     admin/        org/        backend/
  ConnectedCareNativeTests (per-module unit tests) + app/androidTest (instrumented)
```

**Dependency rule:** `:feature:*` → `:core:data` + `:core:ui` + `:core:designsystem` + `:core:common`. Features never depend on each other. `:app` wires the graph and owns navigation between portal shells.

---

## 2. Design System → Compose Tokens

All values sourced from `frontend/packages/ui/src/theme/tokens.css` and `design-reference/design_handoff/DESIGN_TOKENS.md` — identical to the iOS spec so the three native apps stay pixel-consistent.

### Colors (`CcColor`)
| Name | Hex (light) | Hex (dark) |
|------|-------------|------------|
| primary | `#252B60` | `#9BB4F0` |
| primaryDark | `#13122A` | `#0F1117` |
| heading | `#20275A` | `#E8ECF4` |
| text | `#4F5177` | `#C5CBE0` |
| muted | `#7E85A2` | `#8B93B0` |
| bg | `#FFFFFF` | `#141820` |
| bgSoft | `#F5F7FA` | `#1A2030` |
| surface | `#EEF1F5` | `#222A3C` |
| border | `#DCE3EA` | `#2E3850` |
| mint | `#A6CCC1` | — |
| blue | `#8CB9F3` | — |
| pink | `#E6C3CC` | — |
| yellow | `#EDD768` | — |
| cta | `#F3C4D5` | — |
| orange | `#FF7A3D` | `#FB923C` |
| success | `#22C55E` | `#4ADE80` |
| danger | `#EF4444` | `#F87171` |
| Status tints (7×) | see tokens.css | see tokens.css dark |

### Per-portal accent (`LocalPortalAccent` CompositionLocal)
| Portal | primary | primaryDark | tintPrimary |
|--------|---------|-------------|-------------|
| doctor | `#2563A8` | `#14213D` | `#E7F0FD` |
| assistant | `#1F7A63` | `#0E2A23` | `#E1F2EC` |
| admin | `#97701A` | `#2A2310` | `#FAF2D9` |
| backend | `#5B3FB5` | `#1C1340` | `#ECE6FA` |
| patient | `#B23A66` | `#2C1320` | `#FAE9F0` |

### Typography (`CcType`)
- **Fonts:** Inter (en), Hind Siliguri (bn) in `res/font/`, weights 400/500/600/700, wired through a `FontFamily` and Compose `Typography`.
- **Sizes:** KPI 30sp · H1 26sp · pageTitle 24sp · cardH 15sp · body 14sp · small 12.5sp · micro 11.5sp.
- **Headings:** weight 600–700, letterSpacing -0.01em. Body lineHeight 1.5. Numbers use `FontFeatureSetting` tabular figures.
- Language toggle: `LanguageManager` drives `AppCompatDelegate.setApplicationLocales`; all copy from `strings.xml`, never hardcoded.

### Shape, elevation, spacing
```kotlin
// CcShape (RoundedCornerShape)
val btn = 8.dp; val card = 12.dp; val modal = 16.dp; val input = 8.dp; val pill = 999.dp
// CcElevation — shadow tokens rendered via Modifier.shadow / tonal elevation
card = (y1, blur4, #252B60@8%);  cardHover = (y6, blur20);  modal = (y8, blur32);  dropdown = (y4, blur16)
// CcSpacing: 8 / 12 / 16 / 20 / 24 / 32 / 40 dp
```

### Motion
- State changes: `tween(140)` easeInOut on press/hover.
- Entrance: `slideInVertically(from bottom) + fadeIn`, 180ms.
- Press: `scale 0.98` via custom `ButtonElevation`/`InteractionSource`.
- Toast: slide-up + fade, auto-dismiss 2.2s.
- Honor `LocalAccessibilityManager` / reduce-motion setting → disable transitions.
- Material 3 predictive-back + shared-axis transitions between nav destinations.

---

## 3. Navigation Architecture

**Single activity**, edge-to-edge, Compose `NavHost`. `RootNavHost` observes `AuthState.session` and swaps the active portal graph.

### Phone (compact width)
- Portal shell = `Scaffold` + `NavigationBar` (4–5 primary tabs) with overflow items in a "More" `ModalBottomSheet`.
- Deep pushes (patient detail, prescribe, history) via nested `NavHost` `composable` destinations.
- Modal flows (register, upload, confirm) via `ModalBottomSheet` / full-screen dialog destinations.

### Tablet / foldable (medium+ width via `WindowSizeClass`)
- `PermanentNavigationDrawer` or `NavigationRail` (dark rail mirroring web sidebar) + Material3 `ListDetailPaneScaffold` for list→detail.
- `TopBar`: breadcrumb + search field + notifications popover + primary action button.
- Active nav item = portal-accent background + mint left accent bar (mirrors web).

### Role routing (`RootNavHost`)
```
session == null                  → PublicGraph (login/register/landing)
session.role == doctor           → DoctorShell
session.role == assistant        → AssistantShell
session.role == admin            → AdminShell
session.role == org_owner        → OrgShell
session.role == backend_admin    → BackendShell
session.role == patient          → PatientShell
```
Multiple-account: `409 MULTIPLE_ACCOUNTS` → account-picker bottom sheet before routing (mirrors web `pick-account`).

---

## 4. Authentication

Backend endpoints unchanged. **Android keeps native Firebase PNV** (silent carrier verify) — the Android advantage over iOS — with SMS OTP fallback.

### Login flow
1. Mobile/email + password → `POST /auth/login`.
2. `requires2fa: true` → 2FA code entry → `POST /auth/2fa/complete`.
3. Phone login → check `GET /auth/pnv/status`; if PNV primary → native `FirebasePnv.verify()` → `POST /auth/pnv/login {token, role}`; else SMS OTP `POST /auth/otp/send` → `POST /auth/otp/verify`.
4. `409 MULTIPLE_ACCOUNTS` → account picker → re-call with `userId`.

### Registration
- **Patient:** OTP/PNV-first → `POST /auth/register/send-otp` → verify → `POST /auth/register/patient`.
- **Doctor:** invite token `GET /auth/invite/:token` → set-password flow → registers, home `/app/dashboard`.
- **Assistant:** invite token → `POST /auth/register/assistant`, home `/desk`.

### Session
- JWT (7-day) in **EncryptedSharedPreferences** (AES256-GCM, master key in Android Keystore).
- `AuthInterceptor` attaches `Authorization: Bearer <token>` on authenticated calls.
- `401` → `SessionStore.clear()` → `AuthState` emits null → `RootNavHost` returns to login.
- Logout: `POST /auth/logout` then `SessionStore.clear()`.

### Firebase PNV
- Uses the Firebase Phone Number Verification SDK directly (same `FirebasePhoneNumberVerification` API the existing shell bridges via JS). Firebase project `doctor-d2a55`; new `applicationId` `health.connectedcare.native` must be added to the project with its SHA-1/SHA-256 and a `google-services.json`.
- Test session (dev/CI only): `GET /auth/pnv/test-session` when `FPNV_USE_TEST_SESSION=true`.

---

## 5. Networking Layer

```kotlin
// :core:network — single Retrofit instance, injected via Hilt
class ApiClient(baseUrl = "https://drchamber-api.vercel.app/api/v1",
                okHttp = OkHttpClient { addInterceptor(AuthInterceptor) ... })

// :core:data — one Retrofit service interface per backend route group (29)
interface AppointmentsApi { @GET("appointments") suspend fun list(...): List<Appointment> }

// Repository sits between ViewModel and Api; ViewModels never touch Retrofit.
class AppointmentsRepository(private val api: AppointmentsApi) { ... }
```
- kotlinx.serialization for JSON; `@Serializable` DTOs in `:core:model`.
- Unified error: `{error:{code,message}}` → `ApiException(code, message)` via a Retrofit `CallAdapter`/`Converter`.
- Status handling: 400 → field error in form; 401 → logout; 403 → "no access" state; 404 → empty state; 5xx → retry prompt.
- Online-first, in-memory `StateFlow` caching per ViewModel + skeleton loaders. No local DB (Room can be added later without touching the repository interface).

### Route groups → API interfaces (29)
auth · me · patients · appointments · prescriptions · queue · messages · dashboard · drugs · blood-support · reviews · intake · record-share · search · setup · assistants · availability · desk · doctor-chambers · notifications · integrations · org · patient-health · platform · push · admin-mgmt · payments · clinical-docs · ai.

---

## 6. Screen-by-screen inventory (~113)

Derived from `frontend/apps/web/src/App.tsx`. Each web `<Route>` → 1 Compose screen + ViewModel.

- **Public (11):** `/` Website · `/portals` Landing · `/login` · `/forgot-password` · `/reset-password` · `/register` · `/rx/:token` Public prescription · `/onboarding` · Portals hub · `/demo` · `/billing/:gateway`.
- **Patient (2):** `/patient/desktop` · `/patient/desktop/help`. (Plus patient-pwa screens: home, appointments, medicines, medical-history, care-plan, chat, history, profile — folded into the patient shell tabs.)
- **Blood (7):** `/blood` · `/blood/search` · `/blood/knock-us` · `/blood/contact` · `/blood/guidelines` · `/blood/register`.
- **Doctor (18):** dashboard · queue · patients · patients/:id · prescribe/:patientId · appointments · messages · teleconsult/:apptId · drugs · follow-ups · analytics · ai · profile · settings · billing · assistants · chambers · faq.
- **Assistant (11):** desk · register · queue · appointments · messages · upload · patients · patients/:id · billing · settings · help.
- **Admin (28 incl. 4 blood):** dashboard · analytics · patients · patients/:id · appointments · queue · prescriptions · billing · doctors · staff · chambers · drugs · users\* · organizations\* · platform-messages\* · payments · gateway · login-logs · audit · settings · help · blood/{donors,requests,contacts,emails}. (\* platform-only guard.)
- **Org (3):** org · org/doctors · org/billing.
- **Backend (34):** dashboard · status · users · organizations · organizations/:id · subscriptions · payments · gateway · sms · email · storage · push · ai · webhooks · login-logs · api-map · patients · patients/:id · prescriptions · reports · queue · appointments · drugs · organization · doctors · staff · assistants · chambers · notifications · audit · feature-flags · backups · cms/{content,theme,settings} · blood/{donors,requests,contacts,emails} · account · help.

**Total: ~113 distinct screens.**

---

## 7. Cross-cutting concerns

- **i18n (EN/বাংলা):** `res/values/strings.xml` + `res/values-bn/strings.xml`. `LanguageManager` persists choice (DataStore) and applies per-app locale. Bangla uses Hind Siliguri. Never bake text into images.
- **Dark mode:** system-follow + manual override (DataStore). Every `CcColor` token has an explicit dark value matching `[data-theme=dark]`.
- **Status display:** always icon + label + color, never color alone (CLAUDE.md non-negotiable).
- **Payments:** bkash/nagad/rocket/sslcommerz/portwallet open in **Chrome Custom Tabs**; return via App Link `https://drchamber.vercel.app/app/billing/callback` or scheme `health.connectedcare.native://payment-callback` → handled in `MainActivity.onNewIntent`. No PCI handled natively.
- **Push (FCM):** request `POST_NOTIFICATIONS` (Android 13+) on first login; register token → `POST /push/register`; notification `data.screen` → deep-link via NavController.
- **File handling:** image via `PhotoPicker`; documents via `OpenDocument` → multipart upload. Prescription PDF → download bytes → `PdfRenderer` in a viewer screen → share via `ACTION_SEND`.
- **Accessibility:** touch targets ≥ 48dp; `contentDescription` on all interactive/icon elements; TalkBack semantics; reduce-motion respected; status by icon+label.
- **AI (doctor `/app/ai`):** server-side Claude via `/ai/chat`; native chat UI with streaming via OkHttp SSE/`ByteString` flow.
- **Teleconsult (`/app/teleconsult/:apptId`):** meeting URL in Custom Tabs (native WebRTC later).

---

## 8. Build phases

| Phase | Deliverable | Key work |
|-------|-------------|----------|
| **P0** | Foundation (buildable debug APK) | Multi-module Gradle + version catalog, Hilt, full design system + components, `ApiClient`/interceptors, `SessionStore`, all `@Serializable` models, `LanguageManager`, `CcTheme` light+dark+accents |
| **P1** | Auth + Public | Login (password+OTP+2FA+**PNV**), register (patient/doctor/assistant), forgot/reset, landing/website/portals, `RootNavHost` routing, account picker |
| **P2** | Patient + Blood | Patient shell + screens + all blood screens |
| **P3** | Doctor | 18 screens; prescription form (complex); drug search; AI chat; teleconsult |
| **P4** | Assistant | 11 screens; patient-register queue form |
| **P5** | Admin | 28 screens; platform-only guard |
| **P6** | Org | 3 screens |
| **P7** | Backend | 34 screens |
| **P8** | Polish + Ship | FCM push, App Links/deep links, payment callbacks, a11y audit, baseline profile, unit + screenshot tests, **signed APK + AAB**, Play Console metadata |

---

## 9. Decisions & constraints

| Decision | Choice | Reason |
|----------|--------|--------|
| Min SDK | 26 (Android 8.0) | Covers >95% devices; modern WebView/Custom Tabs, no legacy hacks |
| Target / compile SDK | 35 | Play requirement; predictive back, edge-to-edge |
| UI toolkit | Jetpack Compose + Material 3 | Native, declarative parity with SwiftUI spec |
| Adaptive | `WindowSizeClass` + material3-adaptive | Phone bottom-nav / tablet rail + list-detail ("responsive") |
| DI | Hilt | Standard, compile-time, scales to multi-module |
| Network | Retrofit + OkHttp + kotlinx.serialization | Typed, coroutine-native, smallest boilerplate |
| State | ViewModel + StateFlow + `@Observable`-style unidirectional | SwiftUI `@Observable` parity, no extra framework |
| Persistence | EncryptedSharedPreferences (auth) + DataStore (prefs), no DB | Online-first, mirrors web SPA |
| Phone auth | Firebase PNV + SMS OTP fallback | Native carrier verify — Android edge; reuses existing Firebase project |
| Payments / video | Chrome Custom Tabs | Redirect gateways + teleconsult, no PCI native |
| applicationId | `health.connectedcare.native` | Coexists with `health.connectedcare` and `health.connectedcare.patient` on one device |
| Directory | `android/connected-care-native/` | Isolated; web/backend/`mobile/` untouched |
| Module count | `:app` + 7 `:core` + 9 `:feature` | Build speed + portal isolation |

---

## 10. Non-negotiables (from `design-reference/design_handoff/CLAUDE.md`)

- OTP/PNV-first auth; secrets server-side only; per-clinic isolation; audit-log every clinical/admin mutation (backend enforces — app displays).
- Bilingual EN/বাংলা for all patient-facing copy via `strings.xml`.
- Status always color + icon + label.
- AI is server-side Claude (`/ai/chat`); never free medical advice (backend guardrails).
- Reproduce DESIGN_TOKENS.md visuals faithfully — high-fidelity native equivalents.

---

## 11. Release — APK + AAB + Play Store format

### 11.1 Signing
- `android/connected-care-native/keystore.properties.example` (committed) → copy to `keystore.properties` (git-ignored):
  ```
  storeFile=connected-care-upload.jks
  storePassword=__SET_ME__
  keyAlias=connected-care
  keyPassword=__SET_ME__
  ```
- Generate upload keystore once:
  ```bash
  keytool -genkey -v -keystore connected-care-upload.jks -keyalg RSA -keysize 2048 \
    -validity 10000 -alias connected-care \
    -dname "CN=Connected Care, OU=Mobile, O=Connected Care, L=Dhaka, C=BD"
  ```
- `app/build.gradle.kts` reads `keystore.properties` into `signingConfigs.release`; `buildTypes.release` enables R8 minify + resource shrink + the release signing config. Debug stays debuggable, unsigned-with-debug-key.

### 11.2 Build commands
| Output | Command | Path |
|--------|---------|------|
| Debug APK (test/share) | `./gradlew :app:assembleDebug` | `app/build/outputs/apk/debug/app-debug.apk` |
| Release APK (sideload) | `./gradlew :app:assembleRelease` | `app/build/outputs/apk/release/app-release.apk` |
| Release AAB (Play) | `./gradlew :app:bundleRelease` | `app/build/outputs/bundle/release/app-release.aab` |

- Root `package.json` scripts (parallel to existing `mobile:all:*`), non-colliding names:
  ```
  "native:android"          → open in Android Studio
  "native:android:apk"      → assembleRelease + copy to releases/Connected-Care-Native.apk
  "native:android:aab"      → bundleRelease  + copy to releases/Connected-Care-Native.aab
  "native:android:debug"    → assembleDebug  + copy to releases/Connected-Care-Native-debug.apk
  ```
- `adb install -r releases/Connected-Care-Native.apk` to sideload.

### 11.3 Play Console upload format
- **Upload artifact:** `Connected-Care-Native.aab` (Play requires AAB; Play re-signs per-device APKs).
- **Listing metadata** (templated in `android/connected-care-native/play/`):
  - `play/listings/en-US/title.txt` (≤30 chars), `short-description.txt` (≤80), `full-description.txt` (≤4000); `bn-BD/` mirrors.
  - `play/graphics/`: app icon 512×512 PNG, feature graphic 1024×500, phone screenshots ≥2 (1080×1920), 7-inch + 10-inch tablet screenshots.
  - `play/release-notes/en-US/default.txt`.
- **Required questionnaires:** Data Safety form, Content Rating (IARC), Target Audience, Privacy Policy URL, App Access (test login creds for review — reviewers can't carrier-verify; provide a password/OTP demo account), Health apps declaration.
- **Versioning:** `versionCode` integer bump per upload, `versionName` semver (start `1.0.0`, code `1`).
- Layout (Fastlane-`supply`-compatible so CI can `bundle exec fastlane supply` later):
  ```
  android/connected-care-native/play/
    listings/en-US/{title,short-description,full-description}.txt
    listings/bn-BD/{...}.txt
    graphics/{icon,feature-graphic,phone-screenshots/*,tablet-screenshots/*}
    release-notes/en-US/default.txt
    data-safety.md      # filled answers for the Data Safety form
    content-rating.md    # IARC questionnaire answers
    privacy-policy-url.txt
    review-account.md    # demo login + steps for Google reviewer
```

### 11.4 CI (optional, P8)
- GitHub Actions workflow `android-native-release.yml`: set up JDK 17 + Android SDK, decode keystore from secret, `./gradlew :app:bundleRelease`, upload AAB artifact (and optionally `fastlane supply` to internal testing track).

---

## 12. "Better than" wins (vs WebView shell & iOS)
- Native silent **Firebase PNV** carrier verify (no SMS wait) — iOS can't.
- Material 3 motion, ripple, **predictive back**, edge-to-edge, dynamic color opt-out (brand-locked).
- Multi-module **fast incremental builds**; **baseline profiles** for faster cold start.
- Adaptive **tablet/foldable** panes (list-detail).
- Instant in-memory cache + skeletons → no white WebView flashes.
- Real offline-tolerant error states, native pull-to-refresh, native file/PDF/share.
