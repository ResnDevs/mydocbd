# Connected Care iOS — Native SwiftUI Design Spec

**Date:** 2026-06-30  
**Status:** Approved  
**Scope:** Full native iOS app covering all 8 portals (~113 screens), isolated in `ios/connected-care-ios/`  
**Stack:** SwiftUI · iOS 16+ · Swift 5.9+ · MVVM · async/await URLSession  
**Backend:** unchanged — `https://drchamber-api.vercel.app/api/v1`

---

## 1. Architecture

**Pattern:** One app target, folder-structured. Core bits extracted as local Swift packages for reuse and testability. No separate app targets per portal (patient-only target can be added later from the same codebase).

### Structure
```
ios/connected-care-ios/
  ConnectedCare.xcodeproj
  ConnectedCare/
    App/
      ConnectedCareApp.swift     # @main, DI container, window group
      RootView.swift             # session-gated routing to portal shells
      DIContainer.swift          # shared services injection
    Foundation/
      DesignSystem/
        CCColor.swift            # all tokens as Color extensions + dark mode
        CCFont.swift             # Inter + Hind Siliguri, all sizes
        CCRadius.swift
        CCShadow.swift
        CCSpacing.swift
        CCPortalAccent.swift     # per-portal accent environment key
        Components/
          CCButton.swift         # primary/ghost/soft/cta · sm/def/lg
          CCBadge.swift          # tint bg + 7px dot + label
          CCChip.swift           # filter pill w/ count
          CCTextField.swift      # 1px border, 3px focus ring
          CCCard.swift           # white, 1px border, r12, shadow-card
          CCKPITile.swift        # icon chip + big value + label + trend
          CCSidebar.swift        # dark rail (iPad), active = accent + mint bar
          CCTopBar.swift         # breadcrumb + search + notif + action
          CCModal.swift          # sheet wrapper, r16, shadow-modal
          CCToast.swift          # bottom-center, dark, auto-dismiss 2.2s
          CCConfirmDialog.swift  # confirmation modal w/ icon + danger variant
          CCSkeleton.swift       # shimmer loading placeholder
          CCEmptyState.swift     # icon + title + body + action
          CCCommandPalette.swift # ⌘K / search sheet
      Networking/
        APIClient.swift          # URLSession wrapper, bearer auth, retry
        APIEndpoint.swift        # typed endpoint enum per route group
        APIError.swift           # unified {error:{code,message}} + 401 handling
        AuthInterceptor.swift    # attach bearer, 401 → clear session → login
        Endpoints/               # one file per backend route group (29 total)
          AuthEndpoints.swift
          MeEndpoints.swift
          PatientsEndpoints.swift
          AppointmentsEndpoints.swift
          PrescriptionsEndpoints.swift
          QueueEndpoints.swift
          MessagesEndpoints.swift
          DashboardEndpoints.swift
          DrugsEndpoints.swift
          BloodEndpoints.swift
          AnalyticsEndpoints.swift
          PaymentsEndpoints.swift
          ClinicalDocsEndpoints.swift
          IntakeEndpoints.swift
          RecordShareEndpoints.swift
          ReviewsEndpoints.swift
          SearchEndpoints.swift
          SetupEndpoints.swift
          AssistantsEndpoints.swift
          AvailabilityEndpoints.swift
          DeskEndpoints.swift
          DoctorChambersEndpoints.swift
          NotificationsEndpoints.swift
          IntegrationsEndpoints.swift
          OrgEndpoints.swift
          PatientHealthEndpoints.swift
          PlatformEndpoints.swift
          PushEndpoints.swift
          AdminMgmtEndpoints.swift
      Models/                    # Codable DTOs from DATA_MODEL.md
        User.swift
        Patient.swift
        Appointment.swift
        Prescription.swift
        Drug.swift
        Queue.swift
        Message.swift
        Chamber.swift
        BloodDonor.swift
        BloodRequest.swift
        Organization.swift
        Payment.swift
        # etc — one per domain entity
      Auth/
        SessionStore.swift       # Keychain-backed session + JWT
        AuthService.swift        # login, OTP send/verify, 2FA, register, logout
        AuthState.swift          # @Observable published auth state
      Localization/
        Localizable.xcstrings    # String Catalog — EN + বাংলা keys
        L10n.swift               # typed accessor
        LanguageManager.swift    # persisted lang toggle (en/bn)
      Common/
        DateFormatter+CC.swift
        NumberFormatter+CC.swift # tabular figures
        PhoneFormatter.swift     # BD +880 format
        SafariView.swift         # SFSafariViewController wrapper
        PDFViewer.swift          # PDFKit/QuickLook for prescriptions
    Features/
      Public/
        LandingView.swift
        WebsiteView.swift
        LoginView.swift          # password + SMS OTP + 2FA steps
        ForgotPasswordView.swift
        ResetPasswordView.swift
        RegisterView.swift
        OnboardingView.swift
        PortalsView.swift
        PublicPrescriptionView.swift
      Patient/
        PatientPortalView.swift
        PatientHelpView.swift
      Blood/
        BloodHomeView.swift
        BloodSearchView.swift
        BloodKnockUsView.swift
        BloodContactView.swift
        BloodGuidelinesView.swift
        BloodDonorRegisterView.swift
      Doctor/
        DoctorShell.swift        # portal shell (TabBar iPhone / Split iPad)
        DashboardView.swift
        QueueView.swift
        PatientsView.swift
        PatientHistoryView.swift
        PrescriptionView.swift   # prescribe screen — complex form
        AppointmentsView.swift
        TeleconsultView.swift    # video call via SFSafariVC / WebRTC
        DrugSearchView.swift
        FollowUpsView.swift
        MessagesView.swift
        AnalyticsView.swift
        AiChatView.swift
        ProfileView.swift
        ChambersView.swift
        SettingsView.swift
        BillingView.swift
        AssistantsView.swift
        FaqView.swift
      Assistant/
        AssistantShell.swift
        DashboardView.swift
        RegisterPatientView.swift
        QueueView.swift
        AppointmentsView.swift
        MessagesView.swift
        UploadView.swift
        PatientsView.swift
        PatientDetailView.swift
        BillingView.swift
        SettingsView.swift
        FaqView.swift
      Admin/
        AdminShell.swift
        DashboardView.swift
        AnalyticsView.swift
        PatientsView.swift
        PatientDetailView.swift
        AppointmentsView.swift
        QueueView.swift
        PrescriptionsView.swift
        BillingView.swift
        DoctorsView.swift
        StaffView.swift
        ChambersView.swift
        DrugsView.swift
        PaymentsView.swift
        GatewayView.swift
        LoginLogsView.swift
        AuditView.swift
        SettingsView.swift
        FaqView.swift
        PlatformUsersView.swift
        PlatformOrganizationsView.swift
        PlatformMessagesView.swift
        Blood/
          BloodDonorsView.swift
          BloodRequestsView.swift
          BloodContactsView.swift
          BloodEmailLogsView.swift
      Org/
        OrgShell.swift
        DashboardView.swift
        DoctorsView.swift
        BillingView.swift
      Backend/
        BackendShell.swift
        DashboardView.swift
        StatusView.swift
        UsersView.swift
        OrganizationsView.swift
        OrganizationDetailView.swift
        SubscriptionsView.swift
        PaymentsView.swift
        GatewayView.swift
        SmsGatewayView.swift
        EmailGatewayView.swift
        StorageView.swift
        PushGatewayView.swift
        AiSettingsView.swift
        WebhooksView.swift
        LoginLogsView.swift
        ApiMapView.swift
        PatientsView.swift
        PatientDetailView.swift
        PrescriptionsView.swift
        ReportsView.swift
        QueueView.swift
        AppointmentsView.swift
        DrugsView.swift
        DoctorsView.swift
        StaffView.swift
        AssistantsView.swift
        ChambersView.swift
        NotificationsView.swift
        AuditView.swift
        FeatureFlagsView.swift
        BackupsView.swift
        CmsContentView.swift
        CmsThemeView.swift
        CmsSettingsView.swift
        Blood/
          BloodDonorsView.swift
          BloodRequestsView.swift
          BloodContactsView.swift
          BloodEmailLogsView.swift
        AccountView.swift
        FaqView.swift
    Resources/
      Assets.xcassets/           # app icon, colors, images
      Fonts/
        Inter-Regular.ttf ... Inter-Bold.ttf
        HindSiliguri-Regular.ttf ... HindSiliguri-Bold.ttf
      Info.plist
  ConnectedCareTests/
    DesignSystemTests/
    NetworkingTests/
    AuthTests/
    FeatureVMTests/
```

---

## 2. Design System → SwiftUI Tokens

All values sourced from `frontend/packages/ui/src/theme/tokens.css` and `design-reference/design_handoff/DESIGN_TOKENS.md`.

### Colors (`CCColor`)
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

### Per-portal accent (`CCPortalAccent` — EnvironmentKey)
| Portal | primary | primaryDark | tintPrimary |
|--------|---------|-------------|-------------|
| doctor | `#2563A8` | `#14213D` | `#E7F0FD` |
| assistant | `#1F7A63` | `#0E2A23` | `#E1F2EC` |
| admin | `#97701A` | `#2A2310` | `#FAF2D9` |
| backend | `#5B3FB5` | `#1C1340` | `#ECE6FA` |
| patient | `#B23A66` | `#2C1320` | `#FAE9F0` |

### Typography
- **Fonts:** Inter (en), Hind Siliguri (bn). Weights 400/500/600/700. Registered in `UIFont` via `Info.plist`.
- **Sizes:** KPI 30pt · H1 26pt · pageTitle 24pt · cardH 15pt · body 14pt · small 12.5pt · micro 11.5pt.
- **Headings:** weight 600–700, tracking -0.01em. Body line-height 1.5. Numbers: `.monospacedDigit()`.
- Language toggle: `LanguageManager` publishes current lang; Views use `L10n.t("key")` — never hardcoded strings.

### Radii, Shadows, Spacing
```swift
// CCRadius
static let btn: CGFloat = 8
static let card: CGFloat = 12
static let modal: CGFloat = 16
static let input: CGFloat = 8
static let pill: CGFloat = 999

// CCShadow
static let card = Shadow(color: Color(hex:"252B60").opacity(0.08), radius: 4, x: 0, y: 1)
static let cardHover = Shadow(color: ..., radius: 20, x: 0, y: 6)
static let modal = Shadow(color: ..., radius: 32, x: 0, y: 8)
static let dropdown = Shadow(color: ..., radius: 16, x: 0, y: 4)

// CCSpacing: 8 / 12 / 16 / 20 / 24 / 32 / 40
```

### Motion
- `.easeInOut(duration: 0.14)` on hover/press states.
- Entrance: `.move(edge:.bottom).combined(with:.opacity)`, 0.18s.
- Button press: `scaleEffect(0.98)` on `.onLongPressGesture` / `ButtonStyle`.
- Toast: slide up + fade, auto-dismiss 2.2s.
- Reduced motion: check `@Environment(\.accessibilityReduceMotion)`.

---

## 3. Navigation Architecture

### iPhone (compact width)
- `RootView` reads `AuthState.session` → routes to portal-specific shell.
- Each portal shell = custom `TabView` (bottom tab bar) for primary 4–5 tabs + overflow in "More" sheet or drawer.
- Deep pushes (patient detail, prescribe, patient history) via `NavigationStack`.
- Modal flows (register, file upload, confirm dialogs) via `.sheet()` / `.fullScreenCover()`.

### iPad (regular width)
- `NavigationSplitView`: sidebar column (dark rail, mimics web sidebar exactly) + detail column.
- Sidebar sections + items mirror web `nav-config.ts`. Active item = accent bg + mint left accent bar.
- Topbar in detail column: breadcrumb + search (`.searchable`) + notifications popover + primary action button.

### Role routing (`RootView`)
```
no session           → PublicStack (login/register/landing)
session.role == doctor      → DoctorShell
session.role == assistant   → AssistantShell
session.role == admin       → AdminShell
session.role == org_owner   → OrgShell
session.role == backend_admin → BackendShell
session.role == patient     → PatientPortalView
```
Multiple-account support: if login returns `pick-account` step, show account picker sheet before routing (mirrors web `pick-account` step).

---

## 4. Authentication

**No Firebase PNV on iOS.** Backend `/auth/pnv/status` returns `otpFallback: 'sms'` for non-Android clients. iOS uses same endpoints as web non-Android path.

### Login flow
1. User enters mobile/email + password → `POST /auth/login`
2. If `requires2fa: true` → show 2FA code entry → `POST /auth/2fa/complete`
3. If `requiresOtp: true` → `POST /auth/otp/send` → show OTP entry → `POST /auth/otp/verify`
4. Multiple accounts → account picker → select → route to portal shell

### Registration flows
- **Patient:** OTP-first → `POST /auth/register/send-otp` → verify → `POST /auth/register/patient`
- **Doctor:** invite link token `GET /auth/invite/:token` → set password flow
- **Assistant:** invite token (doctor sends) → `POST /auth/register/assistant`

### Session
- JWT stored in iOS Keychain (`kSecClassGenericPassword`, service `health.connectedcare`).
- `AuthInterceptor` attaches `Authorization: Bearer <token>` on all authenticated requests.
- 401 response → `SessionStore.clear()` → publish unauthenticated → `RootView` pops to login.
- Logout: `POST /auth/logout` then `SessionStore.clear()`.

### Password recovery
- `POST /auth/forgot-password` → email link → `POST /auth/reset-password`

---

## 5. Networking Layer

```swift
// APIClient — single instance, injected via DI
actor APIClient {
  let baseURL: URL  // https://drchamber-api.vercel.app/api/v1
  let session: URLSession
  let authStore: SessionStore

  func request<T: Decodable>(_ endpoint: APIEndpoint) async throws -> T
  func requestVoid(_ endpoint: APIEndpoint) async throws
}
```

- Typed `APIEndpoint` enum per route group (path, method, body, query, auth-required flag).
- Unified error decoding: `{error:{code:String, message:String}}` → `APIError.server(code:message:)`.
- Status codes: 400 → validation error shown in form; 401 → logout; 403 → show "no access"; 404 → empty state; 5xx → retry prompt.
- Repository layer sits between VMs and `APIClient`. One repository per domain. VMs hold no URLSession.

---

## 6. Screen-by-screen inventory (all ~113)

Derived from `frontend/apps/web/src/App.tsx` routing. Each web `<Route>` → 1 SwiftUI screen + ViewModel.

### Public (11 screens)
`/` Website · `/portals` Landing/Portal hub · `/login` Login · `/forgot-password` · `/reset-password` · `/register` Register · `/rx/:token` Public prescription · `/onboarding` · `/portals` Portals · `/demo` Demo · `/billing/:gateway` Demo billing

### Patient (2 screens)
`/patient/desktop` Patient portal · `/patient/desktop/help` Patient help

### Blood (7 screens)
`/blood` Home · `/blood/search` Search donors · `/blood/knock-us` Emergency · `/blood/contact` Contact · `/blood/guidelines` Guidelines · `/blood/register` Donor registration

### Doctor (18 screens)
`/app/dashboard` · `/app/queue` · `/app/patients` · `/app/patients/:id` · `/app/prescribe/:patientId` · `/app/appointments` · `/app/messages` · `/app/teleconsult/:apptId` · `/app/drugs` · `/app/follow-ups` · `/app/analytics` · `/app/ai` · `/app/profile` · `/app/settings` · `/app/billing` · `/app/assistants` · `/app/chambers` · `/app/faq`

### Assistant (11 screens)
`/desk` Dashboard · `/desk/register` Register patient · `/desk/queue` · `/desk/appointments` · `/desk/messages` · `/desk/upload` · `/desk/patients` · `/desk/patients/:id` · `/desk/billing` · `/desk/settings` · `/desk/help`

### Admin (24 + 4 blood = 28 screens)
`/admin` Dashboard · analytics · patients · patients/:id · appointments · queue · prescriptions · billing · doctors · staff · chambers · drugs · users (platform-only) · organizations (platform-only) · platform-messages (platform-only) · payments · gateway · login-logs · audit · settings · help · blood/donors · blood/requests · blood/contacts · blood/emails

### Org (3 screens)
`/org` Dashboard · `/org/doctors` · `/org/billing`

### Backend (34 screens)
`/backend` Dashboard · status · users · organizations · organizations/:id · subscriptions · payments · gateway · sms · email · storage · push · ai · webhooks · login-logs · api-map · patients · patients/:id · prescriptions · reports · queue · appointments · drugs · organization · doctors · staff · assistants · chambers · notifications · audit · feature-flags · backups · cms/content · cms/theme · cms/settings · blood/donors · blood/requests · blood/contacts · blood/emails · account · help

**Total: ~113 distinct screens.**

---

## 7. Cross-cutting concerns

### Internationalization (EN / বাংলা)
- String Catalog (`Localizable.xcstrings`) with EN base + bn translations.
- `LanguageManager` (`@Observable`) persists choice in `UserDefaults`. Views read `@Environment(\.locale)`.
- Bangla text: `HindSiliguri` font applied via `\.font` modifier. Never bake text in images.
- Status labels always icon + text (never color-only). Requirement from `CLAUDE.md` non-negotiables.

### Dark mode
- System-automatic via `@Environment(\.colorScheme)` + manual toggle persisted in `UserDefaults`.
- All `CCColor` tokens have explicit dark variants matching `[data-theme=dark]` from `tokens.css`.

### Payments
- bkash / nagad / rocket / sslcommerz / portwallet: all open in `SFSafariViewController`.
- Return via Universal Link (`health.connectedcare://payment-callback`) → `onOpenURL` in `App`.
- No PCI data handled natively — the web payment page handles it.

### Push notifications (APNs)
- Request permission on first login.
- Register APNs device token → `POST /push/register` (FCM-compatible endpoint).
- `UNUserNotificationCenterDelegate`: parse notification `data.screen` → deep-link via `NavigationPath`.

### File handling
- Image upload: `PhotosPicker` → `UIImage` → multipart `POST`.
- Document upload: `.fileImporter` → URL → multipart `POST`.
- Prescription PDF: download bytes → `PDFDocument` → `PDFView` in sheet → share via `UIActivityViewController`.

### Accessibility
- Hit targets ≥ 44×44pt everywhere (`.frame(minWidth:44, minHeight:44)`).
- All interactive elements: `.accessibilityLabel`, `.accessibilityHint`.
- Status never by color alone (icon + label).
- Focus management for modal/sheet opening.
- Respect `accessibilityReduceMotion`.

### AI (doctor portal `/app/ai`)
- Server-side Claude via `/ai/chat` endpoint (already exists in backend).
- Native chat UI (message bubbles, streaming via `URLSession` async bytes).

### Teleconsult (`/app/teleconsult/:apptId`)
- Open meeting URL in `SFSafariViewController` (same as web) unless a native WebRTC SDK is later integrated.

---

## 8. Build phases

| Phase | Deliverable | Key work |
|-------|-------------|----------|
| **P0** | Foundation | Xcode project, DI, all DesignSystem components, APIClient, SessionStore, L10n setup, CCColor dark+portal accents, all Codable models |
| **P1** | Auth + Public | Login (password+OTP+2FA), register (patient/doctor/assistant), forgot/reset, landing/website/portals pages, `RootView` routing |
| **P2** | Patient + Blood | Patient portal shell + 2 patient screens + all 7 blood screens |
| **P3** | Doctor portal | All 18 doctor screens; prescription form (complex); drug search; AI chat; teleconsult |
| **P4** | Assistant portal | All 11 assistant screens; patient register queue form |
| **P5** | Admin portal | All 28 admin+blood-admin screens; platform-only guard |
| **P6** | Org portal | 3 screens |
| **P7** | Backend portal | All 34 backend screens |
| **P8** | Polish + Ship | APNs push, universal links, payment callbacks, a11y audit, snapshot tests, TestFlight submission, App Store metadata |

---

## 9. Decisions & constraints

| Decision | Choice | Reason |
|----------|--------|--------|
| iOS min version | iOS 16 | `NavigationSplitView`, `@Observable` pattern (via `Observation` back-compat) |
| Language runtime | Swift 5.9+ | Needed for `@Observable` macro |
| Auth method | SMS OTP + password + 2FA | Firebase PNV is Android-only carrier verify; backend OTP fallback already supported |
| State management | `@Observable` + `@State` / `@Environment` | No extra framework; SwiftUI-native |
| Persistence | Keychain (auth), UserDefaults (prefs), no local DB | Online-first, mirrors web SPA |
| Payments | `SFSafariViewController` | 5 BD gateways redirect-based; no PCI handled natively |
| Video calls | `SFSafariViewController` | Mirrors Android WebView approach; native WebRTC later |
| Icons | SF Symbols + custom SVG assets | SF Symbols for standard; Lucide-equivalent SVGs for custom |
| Directory | `ios/connected-care-ios/` | Isolated from web/backend/mobile; nothing else modified |
| Target count | 1 (all-portals) | Patient-only target addable later from same codebase |

---

## 10. Non-negotiables (from `design-reference/design_handoff/CLAUDE.md`)

- OTP-first auth; secrets server-side only; per-clinic data isolation; audit-log every clinical/admin mutation (backend already enforces — iOS just displays).
- Bilingual EN/বাংলা for all patient-facing copy via String Catalog.
- Status always color + icon + label (never color alone).
- AI is server-side Claude (backend `/ai/chat`), never free medical advice (guardrails in backend).
- Reproduce visuals from DESIGN_TOKENS.md faithfully — high-fidelity native equivalents.
