# Build Plan (for Claude Code)

A phased path from this handoff to a deployable app. Each phase is shippable; verify before moving on. Match an existing codebase's conventions if one exists; otherwise use the stack in `ARCHITECTURE.md`.

## Phase 0 — Foundations
- Scaffold monorepo: `apps/web` (portals), `apps/patient` (RN/PWA), `apps/api` (server), `packages/ui` (design system), `packages/types` (shared DTOs).
- Port `DESIGN_TOKENS.md` into `packages/ui` (theme + base components: Button, Badge, Chip, Input, Card, Modal, Toast, KPI, PortalLayout, Sidebar, Topbar, NotificationMenu). Build these once; every screen reuses them.
- DB: implement `DATA_MODEL.md` as migrations. Seed with the prototype's sample data (Bangladeshi names, Dhaka/Chittagong chambers, BD drug list from `drug-search.html` / `prescription.html`).

## Phase 1 — Auth & onboarding
- OTP request/verify + JWT + refresh rotation + role middleware (`BACKEND.md` §1).
- SMS provider behind `SmsService` (§3) — start with a sandbox/log driver, swap to a BD provider later.
- Screens: `login.html` (role pick, OTP, password, reset), `onboarding.html` (7-step patient flow incl. record-link + consent).
- Gate: a user of each role can log in and land on the right portal.

## Phase 2 — Patient record core (the spine)
- Entities: patient, visit, prescription(+medicines), report, drug.
- Screens: `patients.html` (list, search, filters), `patient-history.html` (**the hero** — 3 views, all from `GET /patients/:id/history`), `assistant-register.html` (search-or-create dedupe).
- Drug DB + search + favorites + prescription tray (`drug-search.html`).
- Prescription builder + issue + **PDF render** (`prescription.html`, `BACKEND.md` §7).
- Gate: register a patient → write & issue a prescription → it appears in their history.

## Phase 3 — Live clinic ops (realtime)
- Queue with Redis mirror + WS/SSE (`BACKEND.md` §5). Screens: `queue.html` (doctor), `assistant-queue.html` (check-in/token).
- Appointments + requests + create modal (`appointments.html`, `assistant-appointments.html`).
- Report upload via signed URLs (`assistant-upload.html`).
- Dashboards: `dashboard.html`, `assistant.html`.
- Gate: assistant checks a patient in → it appears live on the doctor's queue.

## Phase 4 — Patient app
- Bilingual RN/PWA: Home, Medicines (+reminders/adherence), History, Appointments (book/cancel), Profile. EN/বাং toggle persisted.
- Push notifications (FCM/APNs).
- Gate: patient sees a prescription issued in Phase 2 and gets a reminder.

## Phase 5 — Follow-ups, billing, teleconsult
- Follow-up tracking + SMS/push reminders (`follow-up.html`).
- Billing/invoices/receipts (`assistant-billing.html`, `admin-billing.html`).
- Teleconsult via WebRTC provider (`teleconsult.html`, `BACKEND.md` §8).

## Phase 6 — AI assistants
- Server-side Claude, both surfaces, grounded in DB-assembled context with the prototype's guardrail prompts (`BACKEND.md` §4). Patient: `patient.html` chat. Doctor: `doctor-ai.html`.
- Gate: ask "summarise this patient" → grounded, accurate, no invented data.

## Phase 7 — Admin & hardening
- Admin: doctors, staff/roles, chambers, analytics, audit log, settings.
- Notifications + global search wired everywhere.
- Audit logging on all clinical/admin mutations; per-clinic isolation; rate limits; security review (`BACKEND.md` §10).

## Cross-cutting (every phase)
- **Access control**: enforce role + clinic row-scoping on each endpoint; test with each role.
- **i18n**: no hardcoded patient-facing strings.
- **Status = color + icon + label.**
- Keep the prototype open side-by-side for exact visuals; this package is the spec, `prototype/` is the reference.

## Acceptance: the end-to-end loop
Assistant registers a walk-in → assigns a token (live queue) → doctor opens the patient's history → writes & issues a prescription (PDF) → it lands in the patient's app with a reminder → admin sees the visit and revenue roll up. When that loop works for real, the core product is done.
