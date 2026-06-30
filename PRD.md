# Connected Care — Product Requirements Document

**Version:** 2.0  
**Date:** June 2026  
**Status:** Active Development  
**Owner:** Md Mahmudul Hoque

---

## 1. Product Overview

Connected Care is a multi-tenant clinic management platform purpose-built for Bangladesh's healthcare ecosystem. It provides end-to-end digital infrastructure for clinics, doctors, assistants, and patients — eliminating paper workflows, reducing missed appointments, and enabling real-time care coordination through a unified mobile-first experience.

### Vision
Every patient in Bangladesh can access quality healthcare with the same digital convenience as banking — same-day appointments, instant prescriptions, medicine reminders, and real-time queue tracking from a mobile phone.

### Mission
Provide a secure, affordable, bilingual (English + Bengali) clinic management platform that digitises every touchpoint from patient registration to prescription delivery, enabling clinics of any size to operate professionally without enterprise-level IT investment.

---

## 2. Users & Portals

The platform serves 8 distinct user roles, each with a dedicated portal:

| Role | Portal | Entry Point | Primary Device |
|---|---|---|---|
| Patient | `/patient` + PWA | OTP or password login | Mobile (Android/Web) |
| Doctor | `/app/dashboard` | Password login | Tablet / Android native |
| Assistant (front desk) | `/app/dashboard` | Invite-only | Mobile / Web |
| Admin (clinic admin) | `/app/dashboard` | Invite-only | Desktop / Web |
| Org Owner | `/app/org` | Setup | Desktop |
| Platform Admin | `/app/backend` | Restricted | Desktop |
| Public | `/blood`, `/` | No auth | Any |

---

## 3. Feature Catalogue

### 3.1 Authentication & Onboarding

**Must Have:**
- OTP-first login via SMS (Bangladesh mobile numbers, `01XXXXXXXXX`)
- Password login as secondary option
- Firebase Phone Number Verification (carrier-grade, bypasses OTP for native apps)
- 2-Factor Authentication (TOTP) for admin / backend roles
- Multi-role accounts (one phone can be doctor + org owner)
- Invite-only assistant registration
- Forgot password via SMS OTP or email link
- Biometric unlock (Android Keystore) on native app
- Session persistence with AES-256-GCM encrypted token storage (Android)
- Automatic session expiry (7-day JWT)

**Account types:**
- Patient: self-registration via OTP
- Doctor: self-registration with BMDC number + clinic
- Assistant: admin/doctor-issued invite link
- Admin: created by org owner
- Org Owner: onboarding flow
- Platform Admin: platform-level seeding

---

### 3.2 Patient Portal

**Dashboard / Home:**
- Greeting with name, blood group, age
- Next upcoming appointment card
- Unread alerts / notifications
- Quick links: Book appointment, View medicines, View history

**Appointments:**
- View all confirmed appointments (date, time, doctor, chamber, type)
- Request new appointment (pending doctor approval)
- Appointment reminders via SMS (configurable)
- Teleconsult link (Jitsi video call) when appointment type = video
- Intake form submission pre-visit

**Medicines & Reminders:**
- Active medicine schedule from latest prescription
- Mark dose as taken per day
- Medication reminders (configurable SMS/push times)
- Refill request to clinic

**Medical History:**
- Chronological event timeline (visits, diagnoses, labs)
- Past prescriptions list (with public share token for PDF)
- Vitals history (BP, weight, temperature, SpO2, etc.)
- Conditions, chronic conditions, allergies
- Problem list (derived from conditions + prescriptions)

**Care Plan:**
- Active diagnosis
- Medicine schedule
- Doctor advice / care instructions

**Profile:**
- Name, phone, email, age, sex, blood group
- Location
- Blood donor registration
- Profile photo upload
- Notification preferences (SMS for appointments, prescriptions, reminders)

**Family Members:**
- Add/remove family members
- View family member profiles (limited)

**Record Sharing:**
- Generate share code for record access
- Revoke access
- Import shared record from another clinic

**Help & Support:**
- FAQ
- Clinic contact info
- Emergency blood support link

---

### 3.3 Doctor Portal

**Dashboard:**
- Today's queue preview (current patient + waiting count)
- KPI tiles: patients seen today, prescriptions issued, follow-ups due
- Quick prescription from dashboard

**Queue (Live):**
- Real-time queue state via WebSocket
- Current patient card with Call Next / Complete / Skip actions
- Prescribe button for current patient
- Waiting list with token, name, initial diagnosis
- Check-in is done by assistant

**Prescriptions:**
- Full prescription form: diagnosis, drug search (name or generic), medication lines (drug, dose, timing, duration), clinical note
- Drug catalog search (200k+ drugs)
- Drug favorites
- Issue prescription → triggers SMS to patient
- View issued prescriptions
- Void and resend
- Public prescription page (QR code / share link)

**Patients:**
- Searchable patient list
- Patient detail: demographics, vitals, conditions, past prescriptions, history
- Vital logging for patient
- Upload patient report (image/PDF)

**Appointments:**
- List all appointments (all chambers)
- Confirm / cancel / reschedule
- Teleconsult room link generation

**Follow-ups:**
- Patients due for follow-up (overdue sorted first)
- Follow-up date, last diagnosis

**Chambers:**
- List own chambers (name, city, phone, active status)
- Create / edit / delete chamber
- Chamber logo upload
- Max 10 chambers per doctor

**Availability:**
- Set weekly availability windows per chamber
- Day-level overrides (holidays, special hours)
- Auto-computed available slots

**Analytics:**
- Total patients, prescriptions, revenue
- Weekly visit volume table
- Revenue by chamber breakdown

**Assistants:**
- List linked assistants
- Invite new assistant (email + SMS link)
- Revoke assistant access

**Messages:**
- Inbox of patient message threads
- Reply to patient messages

**AI Chat:**
- Claude AI-powered clinical assistant (grounded on patient record)
- Guardrail prompts preventing harmful medical advice
- Context-aware: knows patient conditions, meds, history

**Teleconsult:**
- Jitsi-based video consultation
- Doctor-initiated, patient joins via link

**Billing / Payments:**
- View subscription plan and renewal date
- Subscription payment history
- Invoice receipts

**Profile:**
- Name, specialty, BMDC number, fees, bio, avatar, signature upload
- Blood donor profile

**Settings:**
- Change password
- Notification preferences
- FAQ

---

### 3.4 Assistant (Front Desk) Portal

**Dashboard:**
- Today's KPIs: patients checked in, appointments, queue status

**Queue:**
- Live queue view for active chamber
- Check-in patient (name, phone, initial complaint, chamber)
- Call next patient
- Real-time updates

**Patient Registration:**
- Register new patient: name, mobile, age, sex, blood group
- Duplicate detection by phone number

**Patients:**
- Searchable patient list
- Patient detail (demographics only, no clinical data)

**Appointments:**
- View today's appointments
- Create / confirm / cancel appointment
- Reschedule

**Billing (Desk):**
- Create invoice for appointment
- Mark invoice as paid
- Print receipt (HTML)
- Today's billing summary

**Messages:**
- Patient message inbox
- Send / receive patient messages

**Document Upload:**
- Upload patient lab reports / images

**Settings:**
- Change password
- Notification preferences
- FAQ

---

### 3.5 Admin (Clinic Admin) Portal

**Dashboard:**
- KPI tiles: total patients, doctors, appointments today, revenue
- Top doctors by patient volume
- Recent activity feed
- Revenue by chamber bar chart

**Patients:**
- Full patient list with search
- Patient detail view (full clinical access)
- CSV export

**Doctors:**
- List all doctors with subscription status
- Add / deactivate doctor
- Update doctor subscription plan

**Appointments:**
- All appointments across org
- Confirm / cancel / reschedule

**Prescriptions:**
- All prescriptions across org
- Searchable by patient or doctor
- CSV export

**Queue:**
- Overview of all active chamber queues

**Analytics:**
- Extended analytics across all doctors
- Revenue breakdown by doctor
- Weekly / monthly charts

**Staff:**
- List all assistants and admin users
- Add new staff
- Deactivate staff

**Chambers:**
- List all chambers
- Create / edit / delete chamber

**Drug Catalog:**
- Browse global drug catalog
- Add org-specific drugs
- Edit / delete org drugs

**Payments:**
- All payment transactions
- Payment receipts
- Billing status

**Blood Support (Admin):**
- Manage blood donors (edit, delete, activate/deactivate)
- Manage blood requests (approve, fulfill, reject)

**Audit Log:**
- System activity log: who did what, when, from which IP
- Filter by action type, date range

**Login History:**
- All login attempts for org
- Success / failure, IP, device, timestamp

**Messages:**
- All patient message threads for org

**CMS:**
- Edit bilingual content (patient-facing pages)
- Theme customization (colors, fonts)
- Settings key-value store
- Feature flags per org
- FAQ management

**Gateways:**
- Configure SMS gateway (InfoBIP, Twilio, etc.)
- Configure email provider
- Configure payment gateways (bKash, Nagad, Rocket, SSLCommerz)
- Configure file storage (S3, Cloudflare R2)
- Configure push notifications (Firebase FCM)
- Configure AI (Anthropic, OpenAI)
- Configure webhooks

**Settings:**
- Org profile (name, support phone, timezone)
- Security (password change)
- Notification preferences

**FAQ (admin-facing):**
- Platform FAQ

---

### 3.6 Org Owner Portal

**Overview:**
- Total doctors, patients
- Seat usage (active / limit)
- Subscription status

**Doctors:**
- List doctors in org
- Add / activate / deactivate doctor seat

**Billing:**
- Active plan, price per seat, monthly total
- Seat limit management

---

### 3.7 Platform Admin (Backend) Portal

**Overview:**
- Platform KPIs: total orgs, users, payments, logins

**Organizations:**
- Full list of all orgs
- Create / update / delete org
- Org detail: users, chambers, subscription, settings

**Users:**
- All platform users
- Search by name / phone / org
- Update / delete user
- Reset any user password (admin override)

**Subscriptions:**
- Per-org subscription rows: plan, seats, renewal, billing amount
- Override subscription for any org
- Plan management (create / edit / delete plans)

**Feature Flags:**
- Toggle platform-wide feature flags (live)
- Enable / disable features per toggle

**Login Logs:**
- Platform-wide login attempt history
- IP, device, user agent, success/fail

**Payments:**
- All payment transactions across platform
- Receipts

**Audit Log:**
- Platform-wide audit trail

**Reports:**
- Prescriptions across platform
- Appointments across platform
- Patient counts

**Backups:**
- Manual backup trigger
- List past backups
- Database restore from backup
- Export: CSV, JSON, SQL dump, ZIP archive

**Gateways (platform):**
- SMS gateway configuration
- Email provider configuration
- Push notification (FCM) setup
- File storage configuration
- AI provider (Anthropic, OpenAI) settings

**Webhooks:**
- Configure outbound webhook endpoints
- Event subscription per endpoint

**Notifications:**
- Broadcast push notification to all users

**Drugs:**
- Import bulk drug catalog
- Edit / update global drug entries

**Status:**
- System health (DB, Redis, uptime)
- Integration status (SMS, email, storage, push)
- API endpoint map

---

### 3.8 Blood Support (Public)

**Home:**
- Donor count, available donors
- Emergency hotline

**Search:**
- Filter by blood group and district
- Donor list: name, blood group, area, availability

**Donor Registration:**
- Self-registration: name, mobile, blood group, district, area

**Emergency Blood Request:**
- Patient name, contact person, mobile, blood group, bags needed, hospital, reason
- Triggers admin notification

**Guidelines:**
- Donation guidelines page

**Contact:**
- Contact form for blood support team

---

## 4. Android Native App

The Android native app (`health.connectedcare.app`) is a Kotlin Jetpack Compose multi-module application supporting all 8 portals.

### Tech Stack
- Language: Kotlin
- UI: Jetpack Compose + Material 3
- Architecture: MVVM + StateFlow + Hilt DI
- Networking: Retrofit + OkHttp + kotlinx.serialization
- Auth: EncryptedSharedPreferences (AES-256-GCM, Android Keystore)
- Push: Firebase Cloud Messaging
- Phone Verification: Firebase Phone Number Verification (carrier-grade)

### Module Structure
```
:core:auth       — SessionStore, FirebasePnv, AuthState
:core:common     — PhoneFormatter, Async<T>, LanguageManager
:core:data       — API interfaces, repositories per portal
:core:model      — Domain models shared by all features
:core:designsystem — CcTheme, components, tokens
:core:ui         — Shared composables (AsyncContent, PortalScaffold)
:feature:auth    — Login, Register, ForgotPassword, ResetPassword
:feature:site    — Landing screen
:feature:patient — Patient portal (5 tabs + help)
:feature:doctor  — Doctor portal (5 tabs + 10+ sub-screens)
:feature:assistant — Assistant portal (6 tabs + billing/settings/faq)
:feature:admin   — Admin portal (5 tabs + 12+ sub-screens)
:feature:org     — Org owner portal (3 tabs)
:feature:backend — Backend portal (4 tabs + 8 sub-screens)
:feature:blood   — Blood support (4 screens)
:app             — Activity, Hilt setup, navigation root
```

### Design System (LOCKED — do not modify)
- `CcTheme` — primary, secondary, surface, on-surface palette
- `LocalCcColors` — heading, text, muted, primary, success, danger, warn
- `LocalPortalAccent` — per-portal accent colour injection
- Design philosophy: calm, clinical, trustworthy. Deep navy + soft mint on white.

---

## 5. Security Requirements

### Authentication
- All auth endpoints: 5 requests/minute rate limit per IP
- Registration endpoints: 5 requests/minute rate limit per IP
- Failed login tracking: 10 failures → 30-minute IP block (Redis-backed)
- OTP: cryptographically secure (`crypto.randomInt`, 6 digits, 5-minute TTL)
- OTP deleted after first successful verification (replay prevention)
- Passwords: bcrypt with cost factor 12
- No plaintext password storage (migration removes `passwordPlain` column)
- JWT: 7-day expiry, HS256, 32+ character random secret required
- 2FA: TOTP (RFC 6238), 300s challenge TTL

### Network
- TLS required in production (HSTS 2 years + preload)
- CORS: strict origin allowlist (no wildcard in production)
- WebSocket: JWT verification before accepting queue subscription
- Content Security Policy (production)
- X-Frame-Options: DENY
- X-Content-Type-Options: nosniff
- X-XSS-Protection: 1; mode=block
- Referrer-Policy: strict-origin-when-cross-origin
- DDoS protection: 500 req/min per IP → 5-minute block (Redis-backed)
- Global rate limit: 200 req/min per IP
- Request ID header on every request (for audit trails)

### Android
- Token storage: EncryptedSharedPreferences (AES-256-GCM, Android Keystore)
- Network Security Config: HTTPS-only for API domain
- FLAG_SECURE: screenshots disabled in sensitive screens
- Safe Browsing: enabled for WebView components
- WebView debug: disabled in release builds
- File access: disabled in WebView
- ProGuard/R8: enabled in release builds

### Data
- No sensitive data in logs
- Patient data scoped to organization (multi-tenant isolation at DB query level)
- Platform admin routes: IP allowlist recommended (`BACKEND_IP_ALLOWLIST`)
- GDPR: patient purge endpoint (`DELETE /patients/:id`)
- Audit log: all staff actions logged with actor, IP, timestamp

---

## 6. Integration Requirements

### Payment Gateways (Bangladesh)
- bKash (mobile banking)
- Nagad (mobile banking)
- Rocket (mobile banking)
- PortWallet
- SSLCommerz

### SMS
- InfoBIP (primary)
- Twilio (secondary)
- Custom HTTP gateway

### Email
- SMTP (any provider)
- Resend

### File Storage
- AWS S3
- Cloudflare R2
- Local (development)

### AI
- Anthropic Claude (clinical AI assistant)
- OpenAI GPT (alternative)

### Video Calls
- Jitsi Meet (self-hosted or cloud)
- JWT-authenticated room tokens

### Push Notifications
- Firebase Cloud Messaging (Android + Web)
- Web Push (VAPID)

---

## 7. Localization

- Language 1: English (default)
- Language 2: Bengali (patient-facing UI)
- CMS-managed: patient portal strings, SMS templates, FAQ
- Date/time: Bangladesh timezone (UTC+6) default
- Currency: Bangladeshi Taka (৳ BDT)
- Phone numbers: Bangladesh mobile format (`01XXXXXXXXX`)

---

## 8. Performance Requirements

| Metric | Target |
|---|---|
| API response time (p95) | < 500ms |
| Dashboard load time | < 2s |
| Queue update latency (WebSocket) | < 200ms |
| APK size | < 10 MB |
| Web bundle size (gzip) | < 500 KB |
| Prescription issue → patient SMS | < 10s |
| Appointment reminder lead time | 24h, 1h before slot |

---

## 9. Availability & Reliability

- Target uptime: 99.5% (Vercel serverless for API, CDN for frontend)
- Database: Supabase PostgreSQL (managed, daily backups)
- Redis: Upstash (optional — graceful degradation for OTP/rate limit in-memory fallback)
- Scheduled backups: configurable interval, stored to S3/R2
- Database restore: platform admin can restore from backup via API

---

## 10. Roadmap

### Phase 1 (Completed)
- [x] Multi-tenant auth (OTP + password + 2FA + Firebase PNV)
- [x] Patient, doctor, assistant, admin, org owner, backend portals
- [x] Live queue management
- [x] Prescription engine with drug catalog
- [x] Blood support module
- [x] Android native app (Compose, all portals)
- [x] Security hardening (rate limits, DDoS, bcrypt, JWT, encryption)

### Phase 2 (In Progress)
- [ ] Teleconsult (Jitsi video) — Android native
- [ ] Offline mode for queue (local SQLite cache)
- [ ] Apple Push Notification support (APNs)
- [ ] iOS native app (SwiftUI)
- [ ] Biometric login (fingerprint/face) on Android
- [ ] Dark mode (Android native)
- [ ] Bengali UI translation in Android native
- [ ] AI assistant (Claude) in Android native

### Phase 3 (Planned)
- [ ] Patient appointment booking with slot selection
- [ ] E-prescription PDF generation and download
- [ ] Lab report ordering integration
- [ ] Wearable / vitals integration (Fitbit, Samsung Health)
- [ ] Multi-clinic patient record sharing (QR code)
- [ ] Telemedicine marketplace (find doctors outside own org)
- [ ] Insurance claim integration
- [ ] WhatsApp notification channel

---

## 11. Non-Functional Requirements

### Security
- OWASP Top 10 mitigations in place
- Healthcare data: no plaintext sensitive fields in DB
- Audit log: all write operations logged
- Role-based access control (RBAC) at every API route
- No debug endpoints in production
- Security assessment exposed only to authenticated platform admin

### Accessibility
- Material 3 accessibility compliance (Android)
- WCAG 2.1 AA for web
- Screen reader support
- Minimum touch target: 48dp

### Scalability
- Stateless API (horizontal scaling via Vercel serverless)
- Redis for shared state (queues, rate limits, sessions)
- Multi-tenant: organization-scoped data at all DB queries
- No per-customer database (shared schema, `organizationId` filtering)

### Maintainability
- TypeScript strict mode (backend + frontend)
- Kotlin with strict null safety
- Prisma ORM with migrations
- Module structure: mono-repo (Turborepo) for web, multi-module Gradle for Android
- All environment variables documented with `.env.example`

---

*This PRD is the authoritative product specification for the Connected Care platform. All feature development should reference this document. Questions: contact Md Mahmudul Hoque.*
