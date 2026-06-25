# Connected Care — Launch Readiness v3 (SaaS Platform)

**Date:** June 2026  
**Audience:** Product, engineering, operators  
**Scope:** Full multi-tenant SaaS — doctor, assistant, clinic admin, patient PWA, backend console, platform admin  
**Baseline:** [connected-care-deep-audit-v2.md](../connected-care-deep-audit-v2.md) §12 + full-repo review June 2026

---

## 1. Executive summary

### Readiness by layer

| Layer | Score | Verdict |
|-------|-------|---------|
| **Product (features)** | ~84% | Core clinical loop works; several broken navigation paths and partial features |
| **Security & ops** | ~85% | P0 auth/payment/teleconsult fixed; operator env + IP allowlist still manual |
| **Test & CI** | ~70% | Smoke + Playwright e2e + `productionReady` gate in CI |
| **i18n** | ~75% | Patient PWA strong; doctor/assistant/admin bodies mostly English |

### Launch verdict

**Engineering remediation complete (June 2026)** — P0–P6 code changes merged. **Operator configuration still required** before accepting paying customers (SMS, SMTP, storage, live payment keys, TLS, `RUN_SEED=false`).

### What is shippable today (demo / pilot)

- Doctor queue → patient chart → prescription issue → SMS share link
- Assistant reception, billing invoices, messages
- Patient desktop: appointments, medicines, reports, clinic messages, record share
- Backend console: integrations, CMS, webhooks, feature flags, status checklist
- API smoke: 25/25 on local seed

### Remaining operator / P2 items (post-code)

- Backups — JSON row export + `reportUploads` keys; copy `UPLOAD_DIR`/S3 separately for full DR
- Platform messages — read-only UI
- Capacitor native shells — documented in `MOBILE.md`, not in repo
- Full Bengali on doctor/assistant/admin toasts (P2)

---

## 2. Architecture

```mermaid
flowchart TB
  subgraph portals [Portals]
    Doctor["Doctor /app"]
    Assistant["Assistant /desk"]
    ClinicAdmin["Clinic Admin /admin"]
    PatientPWA["Patient PWA"]
    BackendConsole["Backend /backend"]
    PlatformAdmin["Platform Admin"]
  end
  API["API Fastify :3000"]
  DB[(Postgres)]
  Redis[(Redis)]
  Storage[S3_R2_Minio]
  SMS[SMS_Gateways]
  Email[SMTP]
  Payments[SSL_bKash_Nagad_Rocket]
  Video[Daily_Jitsi]
  portals --> API
  API --> DB
  API --> Redis
  API --> Storage
  API --> SMS
  API --> Email
  API --> Payments
  API --> Video
```

### Role completeness

| Role | Route prefix | Completeness | Gaps |
|------|--------------|-------------|------|
| Doctor | `/app` | ~88% | Signature upload; ⌘K broken; AI needs `ANTHROPIC_API_KEY` |
| Assistant | `/desk` | ~82% | No patient detail route; no 2FA setup UI |
| Clinic admin | `/admin` | ~76% | No appt/queue/Rx ops pages; CMS redirects to backend |
| Patient PWA | `/patient` | ~80% | Mobile report open broken; no ⌘K; AI single-turn |
| Backend console | `/backend` | ~91% | Backups overstated; org delete API only |
| Platform admin | `/admin` + platform nav | ~72% standalone | Messages read-only; most ops in `/backend` |

---

## 3. P0 — Launch blockers

Must fix before any paying customer or multi-tenant SaaS go-live.

### 3.1 Security & tenancy

| # | Issue | Location | Acceptance criteria |
|---|-------|----------|---------------------|
| P0-1 | Weak `JWT_SECRET` / `DEMO_OTP` defaults | `backend/packages/shared/src/env.ts` | `NODE_ENV=production` refuses boot if JWT &lt; 32 chars or `DEMO_OTP` set |
| P0-2 | Production env placeholders | `.env.production.example` | Document rotation; `RUN_SEED=false` after first boot |
| P0-3 | `productionReady` gate | `production-security.ts`, `StatusPage.tsx` | `/health` → `productionReady: true` before launch |
| P0-4 | **Prescription auth bypass** | `prescriptions.ts` PUT/issue/void | Only owning `doctorId` can mutate draft/issue/void (org-scoped admin exception documented) |
| P0-5 | Platform IP allowlist unset | `ip-allowlist.ts` | Document + warn in status when empty in production |
| P0-6 | HTTPS | `docker-compose.prod.yml`, `deploy/nginx.conf` | TLS at load balancer; `PUBLIC_WEB_URL` https |

### 3.2 Payments (live money)

| # | Issue | Location | Acceptance criteria |
|---|-------|----------|---------------------|
| P0-7 | SSL Commerz sandbox default | `sslcommerz.ts`, env | `SSLCOMMERZ_SANDBOX=false` + live creds in prod |
| P0-8 | **bKash no server verify** | `payment-confirm.ts`, `bkash.ts` | Execute/query API before marking paid |
| P0-9 | Rocket URLs unvalidated | `rocket.ts` | Configurable base URL; documented DBBL alignment |
| P0-10 | Nagad live keys | `nagad.ts`, Backend Console | Real PG public key + merchant creds |

### 3.3 Data & deploy

| # | Issue | Location | Acceptance criteria |
|---|-------|----------|---------------------|
| P0-11 | No Prisma migrations | `backend/packages/db/` | `prisma migrate deploy` in prod entrypoint |
| P0-12 | `db push --accept-data-loss` fallback | `deploy/docker-api-entrypoint.sh` | Migrations only in production |

### 3.4 Teleconsult privacy

| # | Issue | Location | Acceptance criteria |
|---|-------|----------|---------------------|
| P0-13 | Public Jitsi guessable rooms | `teleconsult.ts`, `jitsi-jwt.ts` | `DAILY_API_KEY` or `JITSI_APP_ID`+`SECRET`; or documented risk acceptance |

---

## 4. P1 — SaaS launch gaps

Ship in first release window after P0.

### 4.1 Broken user flows

| Flow | Bug | Fix |
|------|-----|-----|
| Doctor ⌘K → patient | Navigates to `/app/patients/:id/history` | Use `/app/patients/:id` |
| Doctor ⌘K → Rx | `/app/prescription/:id` | Use `/app/prescribe/:patientId` |
| Assistant ⌘K → patient | `/desk/patients/:id` — no route | Add route or navigate to list with highlight |
| Mobile patient reports | `HistoryPage` cannot open file | Add `shareUrl` to report history events or link `/me/reports` |

**Files:** `GlobalSearchPalette.tsx`, `App.tsx`, `HistoryPage.tsx`, `patients.ts`

### 4.2 Prescription / clinical

| Issue | File | Fix |
|-------|------|-----|
| Advice + clinical note + draft restore | Done in recent work | Verify after P0-4 |
| `MedicineDose` always `morning` | `prescriptions.ts` issue | Map from `timing` / dose pattern |
| `smsSentAt` before SMS success | `prescriptions.ts` | Set after `sendPrescriptionSms` resolves |
| Silent draft fetch errors | `PrescriptionPage.tsx` | Toast on non-404 errors; don’t reset form |

### 4.3 Platform SaaS ops

| Item | Status | Target |
|------|--------|--------|
| Org delete | API only | Button on `OrganizationsPage.tsx` |
| Backups | JSON 10k cap, no files | pg_dump + storage export or honest UI labels |
| Platform messages | Read-only | Thread/reply or document as intentional |

### 4.4 Product completeness

- Doctor digital signature upload (`ProfilePage.tsx`)
- 2FA setup: assistant + patient settings
- Clinic admin: read-only appointments, queue, prescriptions
- Patient AI multi-turn (`ChatPage.tsx` → pass `history` like doctor)
- Capacitor `android/` / `ios/` for store (see `MOBILE.md`)

### 4.5 Testing & CI

- Expand `scripts/smoke-test.mjs`: patient `/me/*`, PUT draft, webhook stubs
- Playwright: login → prescribe → issue → `/rx/:token`
- CI: `npm run verify` + optional `productionReady` on staging

---

## 5. P2 — Polish (post-launch or parallel)

- Full Bengali on doctor/assistant/admin page bodies
- CSP on nginx static SPA
- nginx WebSocket for live queue
- Invoice PDF (HTML receipts exist)
- ⌘K: messages, drugs
- Patient onboarding tour
- Self-hosted Jitsi Prosody JWT hardening

---

## 6. Production-ready (do not regress)

See audit §11: auth, queue WS, Rx issue/SMS, 21k drug catalog, vitals, messaging, appointments, SSL Commerz IPN, CMS, audit logs, GDPR purge, referral/consent, reminders cron.

---

## 7. Implementation phases

| Phase | Focus | Duration (est.) |
|-------|--------|-----------------|
| **0** | Ops: env, integrations, status green | 1 week |
| **1** | Security: Rx ownership, env fail-fast, IP docs | 3–5 days |
| **2** | Broken UX: ⌘K, mobile reports, Rx SMS/dose | 3–5 days |
| **3** | Payments: bKash verify, Rocket/Nagad | 1 week |
| **4** | SaaS: migrations, DR backups, org UI, admin ops | 2 weeks |
| **5** | Quality: Playwright, CI verify, smoke | 1 week |
| **6** | Product: signature, 2FA, patient AI, teleconsult | 1–2 weeks |

Detailed task breakdown: [docs/superpowers/plans/2026-06-10-saas-launch-implementation.md](./superpowers/plans/2026-06-10-saas-launch-implementation.md)

---

## 8. Launch checklist

### Operator

- [ ] Copy `.env.production.example` → `.env.production`
- [ ] `JWT_SECRET` ≥ 32 random chars; `DEMO_OTP` empty
- [ ] `PLATFORM_ORG_SLUG=connected-care-platform`
- [ ] `PUBLIC_WEB_URL` / `CORS_ORIGIN` = HTTPS production domain
- [ ] `POSTGRES_PASSWORD` strong; `RUN_SEED=true` once then `false`
- [ ] Backend Console: SMS, email, storage, payment gateways
- [ ] `SSLCOMMERZ_SANDBOX=false` + live store credentials
- [ ] `BACKEND_IP_ALLOWLIST` set for platform operators
- [ ] TLS terminates in front of `:8080` nginx
- [ ] `npm run db:import-medicines` for full catalog

### Engineering

- [ ] `curl https://your-domain/health | jq .security.productionReady` → `true`
- [ ] `API_BASE=https://your-domain npm run smoke` → all pass
- [ ] Playwright e2e green on staging
- [ ] Backup restore drill documented and tested
- [ ] P0-4 prescription ownership verified
- [ ] bKash verify tested with sandbox/live

---

## 9. Out of scope (v1)

- Rewriting audit §10 roadmap (use §12 + this doc)
- Every toast in Bengali
- App Store / Play Store submission (steps in `MOBILE.md` only)

---

## 10. Critical code references

---

## 11. Implementation status (June 2026)

| Phase | Status | Key deliverables |
|-------|--------|------------------|
| 0 Ops | Done | `PRODUCTION-ENV-CHECKLIST` §7, `.env.production.example` |
| 1 Security | Done | Rx `doctorId` scope, prod env fail-fast, IP allowlist warn |
| 2 UX | Done | ⌘K routes, mobile `reportUrl`, Rx SMS/dose/draft toast |
| 3 Payments | Done | bKash verify, Rocket/Nagad HTTPS host validation |
| 4 SaaS | Done | Prisma migration, org delete UI, admin ops pages, backup labels |
| 5 Quality | Done | Expanded smoke, Playwright `e2e/critical-path.spec.ts`, CI gates |
| 6 Product | Done | Signature upload, 2FA all roles, patient AI history, teleconsult hardening |

**Verify locally:** `npm run build:all && npm run smoke && npm run check:production-ready`

---

*Generated from launch readiness review plan. Implementation tracked in [superpowers plan](./superpowers/plans/2026-06-10-saas-launch-implementation.md) and git history.*
