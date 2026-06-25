# Architecture

## Recommended stack
This is a guide, not a mandate — match an existing codebase if one exists.

- **Frontend (web portals — Doctor / Assistant / Admin):** React + TypeScript + Vite, React Router, TanStack Query (server state), Tailwind (map `DESIGN_TOKENS.md` into the theme) or CSS variables straight from `tokens.css`. Component library optional; the prototype components are simple.
- **Patient app:** React Native (Expo) or a responsive PWA. It is mobile-first and bilingual. The prototype is a phone-framed web mock; treat it as the RN screen spec.
- **Backend:** Node (NestJS or Fastify) **or** Django/DRF. REST (see `API_SPEC.md`). WebSocket/SSE for the live queue.
- **Database:** PostgreSQL. **Cache/realtime:** Redis (queue state, OTP store, pub/sub).
- **Auth:** phone OTP → JWT (access + refresh). See `BACKEND.md`.
- **SMS:** a Bangladesh provider (see `BACKEND.md` → SMS).
- **File storage:** S3-compatible (reports, scanned Rx) with signed URLs.
- **AI:** Anthropic Claude, called **server-side only** (never expose keys client-side).
- **PDF:** server-side render (Playwright/Puppeteer or a PDF lib) of the prescription.

## Roles & access
Five actor types; one shared patient record.

| Role | Logs into | Can do |
|------|-----------|--------|
| Patient | Patient app | View own records, book/cancel appointments, reminders, AI (own record only) |
| Assistant | Assistant portal | Register patients, manage queue, upload reports, confirm appointments, billing |
| Doctor | Doctor portal | Full clinical: history, prescribe, drug search, queue, follow-ups, teleconsult, clinical AI |
| Admin | Admin console | Manage doctors/staff/chambers, billing, analytics, audit log, settings |
| Accountant | Admin console (scoped) | Billing & revenue only — no clinical records |

Enforce **row-level access**: a doctor sees patients in their clinic; an assistant is scoped to their doctor/chamber; a patient sees only themselves. Every clinical read/write is audit-logged.

## Public + auth routes
| Route | Prototype file | Purpose |
|-------|----------------|---------|
| `/` | `website.html` | Marketing landing page |
| `/login` | `login.html` | Role pick → phone + password OR OTP → role-based redirect; includes password reset |
| `/onboarding` | `onboarding.html` | Patient first-run: language → phone → OTP → profile → link records → consent |
| `/portals` | `index.html` | Demo launcher (dev only) |
| `/demo` | `demo.html` | Guided walkthrough (dev/sales only) |

## Doctor portal routes (`/app/*`)
| Route | File | Purpose |
|-------|------|---------|
| `/app/dashboard` | `dashboard.html` | KPIs, live queue, up-next, follow-ups, new reports |
| `/app/queue` | `queue.html` | Live queue: call next, complete, skip, reorder |
| `/app/patients` | `patients.html` | Searchable/filterable patient list; bulk follow-up reminders |
| `/app/patients/:id` | `patient-history.html` | **Hero.** Unified history, 3 views (Timeline / Dossier / Chronicle), call popover |
| `/app/prescribe/:patientId` | `prescription.html` | Rx builder: dx, investigations, medicines w/ dosing, advice, follow-up, live preview, print PDF |
| `/app/appointments` | `appointments.html` | Week calendar, requests, create-appointment modal (incl. video) |
| `/app/teleconsult/:apptId` | `teleconsult.html` | Video visit: stream, controls, record snapshot, in-call chat, notes |
| `/app/drugs` | `drug-search.html` | BD drug DB, favorites, alternatives, multi-drug "prescription tray" |
| `/app/follow-ups` | `follow-up.html` | Overdue/upcoming tracking, send reminders |
| `/app/analytics` | `analytics.html` | Practice analytics |
| `/app/ai` | `doctor-ai.html` | Clinical AI assistant (record-grounded, patient context switcher) |
| `/app/profile` | `profile.html` | Credentials, chamber schedule, signature |
| `/app/settings` | `doctor-settings.html` | Account, Rx defaults, notifications |

## Assistant portal routes (`/desk/*`)
| Route | File | Purpose |
|-------|------|---------|
| `/desk` | `assistant.html` | Today overview, tasks, schedule |
| `/desk/register` | `assistant-register.html` | **Search-or-create** registration (dedupe by phone/name) |
| `/desk/queue` | `assistant-queue.html` | Check-in arrivals, assign tokens, reorder |
| `/desk/appointments` | `assistant-appointments.html` | Confirm/decline/reschedule requests |
| `/desk/upload` | `assistant-upload.html` | Attach reports to a patient (drag-drop) |
| `/desk/patients` | `assistant-patients.html` | Directory; check-in shortcuts |
| `/desk/billing` | `assistant-billing.html` | Collect fees, issue receipts |
| `/desk/settings` | `assistant-settings.html` | Desk preferences |

## Admin console routes (`/admin/*`)
| Route | File | Purpose |
|-------|------|---------|
| `/admin` | `admin.html` | Clinic-wide KPIs, revenue, top doctors, activity |
| `/admin/analytics` | `admin-analytics.html` | Clinic-wide analytics |
| `/admin/billing` | `admin-billing.html` | Revenue, collections, invoices |
| `/admin/doctors` | `admin-doctors.html` | Doctor cards, add-doctor modal w/ permissions |
| `/admin/staff` | `admin-staff.html` | Staff & roles, access toggles |
| `/admin/chambers` | `admin-chambers.html` | Branches/chambers |
| `/admin/audit` | `admin-audit.html` | Filterable audit log |
| `/admin/settings` | `admin-settings.html` | Clinic profile + platform toggles |

## Patient app screens
Single mock at `patient.html` (phone-framed). Tabs: **Home, Medicines, History, Appointments, Profile**, plus a center "+" quick-action (book / scan Rx / AI chat). Bilingual EN/বাং toggle persists per user. AI chat is record-grounded (see `BACKEND.md`).

## Shared shell
The prototype injects chrome via `assets/shell.js` (doctor), `assistant-shell.js`, `admin-shell.js` — each defines the sidebar nav, topbar (breadcrumb, global search, notifications), and the notification dropdown (`assets/notifications.js`). In the real app this becomes a `<PortalLayout role>` component with a nav config per role. Global search and notifications are real features (see `API_SPEC.md`).
