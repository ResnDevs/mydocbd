# SaaS Launch Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans or subagent-driven-development per phase.

**Goal:** Close P0–P6 gaps in [LAUNCH-READINESS-v3.md](../LAUNCH-READINESS-v3.md) for multi-tenant SaaS production.

**Architecture:** Phased security → UX fixes → payments → infra → quality → product polish. Each phase ends with `npm run build:all` and `npm run smoke`.

**Tech Stack:** Fastify, Prisma, React, Playwright

**Status:** All phases complete (June 2026). Operator go-live checklist remains in LAUNCH-READINESS-v3 §8.

---

## Phase 0 — Ops documentation

- [x] `docs/LAUNCH-READINESS-v3.md`
- [x] Update `backend/docs/PRODUCTION-ENV-CHECKLIST.md` with SaaS checklist
- [x] `.env.production.example` — `PRISMA_MODE`, `RUN_SEED` comments

## Phase 1 — Security

- [x] `prescriptions.ts` — scope PUT/issue to `doctorId`; void for owner or admin
- [x] `env.ts` — fail fast in `NODE_ENV=production`
- [x] `production-security.ts` — warn when IP allowlist empty in production

## Phase 2 — Broken UX

- [x] `GlobalSearchPalette.tsx` — fix doctor/assistant/Rx paths
- [x] `patients.ts` — `reportUrl` on history events; `HistoryPage.tsx` open handler
- [x] `prescriptions.ts` — SMS after send; `inferTimeOfDay` for MedicineDose
- [x] `PrescriptionPage.tsx` — toast on draft load failure
- [x] `AssistantPatientDetailPage.tsx` — `/desk/patients/:id`

## Phase 3 — Payments

- [x] `bkash.ts` — `verifyBkashPayment`
- [x] `payment-confirm.ts` — call verify before mark success
- [x] `rocket.ts` / `nagad.ts` — `assertSafePaymentRedirectUrl`

## Phase 4 — SaaS infra

- [x] Prisma initial migration + entrypoint prefers `migrate deploy`
- [x] `backups.ts` — include report file keys; honest labels in UI
- [x] `OrganizationsPage.tsx` — delete org button
- [x] Admin ops: prescriptions, appointments, queue pages + nav

## Phase 5 — Quality

- [x] Expand `smoke-test.mjs` (PUT draft, patient `/me/*`, teleconsult)
- [x] Playwright `e2e/critical-path.spec.ts`
- [x] CI: smoke + `check:production-ready` + Playwright job

## Phase 6 — Product polish

- [x] Doctor signature upload (`dashboard.ts` + `ProfilePage.tsx`)
- [x] `TwoFactorCard` on assistant settings; patient `PatientTwoFactorSheet`
- [x] `ChatPage.tsx` — pass AI history
- [x] `teleconsult.ts` — block unsigned Jitsi in production
