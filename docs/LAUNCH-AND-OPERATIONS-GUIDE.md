# Connected Care — Operator Launch & Operations Guide

**Audience:** Non-technical operators, clinic owners, and the small team launching Connected Care in Bangladesh  
**Last updated:** June 2026  
**Companion docs:** [LAUNCH-READINESS-v3.md](./LAUNCH-READINESS-v3.md) · [PRODUCTION-ENV-CHECKLIST.md](../backend/docs/PRODUCTION-ENV-CHECKLIST.md) · [DEPLOYMENT.md](../backend/docs/DEPLOYMENT.md)

> This guide is operational, not legal advice. Consult a qualified lawyer for contracts, licensing, and regulatory filings.

---

## Table of contents

1. [Executive summary](#1-executive-summary)
2. [Competitor comparison](#2-competitor-comparison)
3. [What you have built](#3-what-you-have-built)
4. [Pre-launch checklist (technical)](#4-pre-launch-checklist-technical)
5. [Launch day — step by step](#5-launch-day--step-by-step)
6. [Post-launch operations](#6-post-launch-operations)
7. [Patient-first go-to-market](#7-patient-first-go-to-market)
8. [Legal & compliance notes (Bangladesh)](#8-legal--compliance-notes-bangladesh)
9. [Team roles](#9-team-roles)
10. [90-day roadmap after launch](#10-90-day-roadmap-after-launch)

---

## 1. Executive summary

### What Connected Care is

**Connected Care** is a multi-tenant clinic SaaS platform built for Bangladesh: one shared patient record across doctor, assistant, clinic admin, patient mobile/web, and a platform operator console. A single deployment can serve many clinics (organizations) with isolated data per tenant.

### Positioning vs world-class competitors

| Competitor type | Examples | Their strength | Connected Care’s angle |
|-----------------|----------|----------------|------------------------|
| **Patient marketplace** | Zocdoc (US), Practo Reach (India) | Discovery, SEO, insurance networks | You are **clinic software**, not a marketplace — sell to clinics that already have patients |
| **All-in-one EU stack** | Doctolib (France/EU) | Booking + EHR + teleconsult + govt integration | Similar **clinical loop** (queue → chart → Rx → SMS) but localized for **BD payments (bKash/Nagad/Rocket/SSL Commerz)**, **Bengali patient PWA**, **21k BD medicine catalog** |
| **Consumer super-app** | Halodoc (Indonesia), Practo (India) | Pharmacy delivery, insurance, 24/7 on-demand doctors | Connected Care is **B2B clinic ops** — the clinic owns the relationship; you power their chamber, not compete for patients |
| **Wellness / solo practice** | Jane App (Canada), Charm EHR (US) | Charting, billing, insurance claims, polished onboarding | Connected Care targets **multi-role clinics** (doctor + reception + admin) with **live queue**, **assistant desk**, and **platform admin** for your SaaS business |
| **Hospital EMR** | Practo Insta, enterprise HIS | Inpatient, labs, insurance | Out of scope for v1 — you win on **speed to deploy** for chambers and diagnostic centers |

**One-line pitch:** *“Doctolib-grade clinic workflow for Bangladesh — queue, prescriptions, patient app, and local payments — without building custom software per clinic.”*

### Readiness snapshot (June 2026)

Engineering remediation for launch blockers is **complete** (see [LAUNCH-READINESS-v3.md](./LAUNCH-READINESS-v3.md) §11). **You still must configure production** before accepting paying clinics: env secrets, SMS/SMTP, storage, live payment keys, TLS, medicine import, and `RUN_SEED=false`.

---

## 2. Competitor comparison

How global leaders handle the capabilities operators care about — and where Connected Care fits.

| Capability | Practo (India) | Doctolib (EU) | Zocdoc (US) | Halodoc (Indonesia) | Charm EHR / Jane App | **Connected Care** |
|------------|----------------|---------------|-------------|---------------------|----------------------|-------------------|
| **Patient records** | Ray EMR; digitize via app camera | Integrated EHR; templates, drug library | Intake forms; EHR integrations | Digital records + insurance linkage | Full SOAP charts, flowsheets, documents | Demographics, vitals, history, reports upload, GDPR purge, record share |
| **Prescriptions** | e-Rx in Ray; online consult Rx | Drug library + e-prescription send | Via partner EHRs | e-Rx after teleconsult; pharmacy fulfillment | e-Rx to 70k+ pharmacies (US) | Issue A4 Rx, SMS link `/rx/:token`, ~21k BD drug catalog, dose/timing |
| **Teleconsult** | Practo Consult (India) | Built-in encrypted video | Video visits (Practice Solutions) | 24/7 chat/voice/video | Secure video in portal | Daily.co or signed Jitsi; appointment-linked |
| **Payments** | Subscriptions, Prime, SaaS tiers | In-consult payment (EU) | Marketplace; billing roadmap | Insurance cashless, in-app pay | Integrated billing + insurance | SSL Commerz (subscriptions), bKash/Nagad/Rocket (invoices), server-side verify |
| **Mobile** | Practo Pro + patient app | Patient + doctor apps | Patient booking app | #1 health super-app | Jane for Clients; Charm Health app | Patient PWA `/patient` + Capacitor path (`MOBILE.md`); doctor web-first |
| **Launch model** | Marketplace + SaaS sales to clinics | Country-by-country, regulatory trust | SEO + provider network | Consumer app + pharmacy network | White-glove onboarding, data import | **Pilot one clinic** → prove queue/Rx/SMS → expand tenants via Backend Console |
| **Compliance posture** | India healthcare + data norms | GDPR, HDS (France) | HIPAA via partners | ISO 27001 | HIPAA, PIPEDA, GDPR | BD telemedicine guidelines, consent logs, audit trail; **operator must harden hosting** |

### What competitors do at launch (patterns to copy)

1. **Doctolib / Jane:** Dedicated onboarding — import schedules, train staff, go live on one workflow first (booking or charting).
2. **Practo / Halodoc:** Strong **patient SMS/app loop** — every Rx and appointment generates a touchpoint.
3. **Charm / Jane:** **Status dashboard** for integrations — you already have this at `/backend/status`.
4. **Zocdoc:** Reduce waiting-room friction — your **assistant queue + check-in** is the equivalent.

---

## 3. What you have built

Brief map of the product (detail in [LAUNCH-READINESS-v3.md](./LAUNCH-READINESS-v3.md)).

### Portals

| Portal | URL | Who uses it |
|--------|-----|-------------|
| Hub | `/` | Public marketing / portal picker |
| Doctor | `/app/*` | Physicians — queue, patients, Rx, teleconsult, analytics |
| Assistant | `/desk/*` | Reception — register, queue, billing, uploads |
| Clinic admin | `/admin/*` | Org settings, staff (limited ops vs backend) |
| Backend console | `/backend/*` | **You (platform operator)** — integrations, CMS, orgs, backups |
| Patient PWA | `/patient`, `/patient/desktop` | Patients — appointments, medicines, reports, messages |
| Public Rx | `/rx/:token` | Anyone with SMS link — no login |

### Core clinical loop (demo-ready)

```
Check-in (assistant) → Queue (doctor) → Patient chart → Prescribe → Issue Rx → SMS link → Patient portal
```

### Stack (production)

```text
Browser → nginx (:8080) → SPA + /api proxy → Fastify API (:3000) → PostgreSQL + Redis
                                                      ↓
                              SMS, SMTP, S3/R2, bKash/Nagad/Rocket/SSL Commerz, Daily/Jitsi
```

**One-command production stack:**

```bash
cp .env.production.example .env.production
# Edit secrets (see §4)
npm run docker:prod:up
```

Services: `postgres`, `redis`, `api`, `web` (see `docker-compose.prod.yml`).

### Demo logins (after seed)

Use these on staging or first boot **only**. Change before public launch.

| Role | Phone | Password | Org slug |
|------|-------|----------|----------|
| Doctor | `01711042309` | `demo1234` | `popular-diagnostics` |
| Assistant | `01816552091` | `demo1234` | `popular-diagnostics` |
| Admin / Backend | `01711042309` | `demo1234` | Pick **Admin** at multi-account screen |
| Patient | `01711042309` | `demo1234` | Pick **Patient** at multi-account screen |

Same phone can have multiple roles — always choose the correct account on the picker.

### Live health gate

Open **`/backend/status`** (or `GET /health`) and confirm `productionReady: true`:

- `jwtStrong: true`
- `demoOtpDisabled: true`
- `platformOrgConfigured: true`
- `corsConfigured: true`
- `publicUrlHttps: true` (production)

---

## 4. Pre-launch checklist (technical)

Work through this **before** pointing a real domain at the app. Check items off in `/backend/status` as you go.

### 4.1 Server & domain

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | Provision a VM or cloud host (2+ vCPU, 4GB+ RAM, 40GB+ disk) | SSH access, Ubuntu 22.04+ or similar |
| 2 | Install Docker + Docker Compose | `docker compose version` works |
| 3 | Clone repo, `npm install` at repo root | No install errors |
| 4 | Register domain e.g. `app.yourclinic.com` | DNS A/AAAA → server IP |
| 5 | TLS certificate | Let’s Encrypt or cloud LB — **HTTPS required** for Web Push and payment callbacks |
| 6 | Point `PUBLIC_WEB_URL` and `CORS_ORIGIN` to `https://app.yourclinic.com` | `/health` → `publicUrlHttps: true` |

**TLS placement:** Terminate SSL at a reverse proxy or load balancer in front of port `8080`. The bundled nginx in Docker serves HTTP internally; production should not expose plain HTTP to the public internet.

### 4.2 Environment file

```bash
cp .env.production.example .env.production
```

Edit `.env.production`:

| Variable | What to set |
|----------|-------------|
| `JWT_SECRET` | `openssl rand -base64 48` — minimum 32 characters |
| `POSTGRES_PASSWORD` | Strong unique password |
| `PUBLIC_WEB_URL` | `https://app.yourclinic.com` |
| `CORS_ORIGIN` | Same as public URL |
| `PLATFORM_ORG_SLUG` | `connected-care-platform` (must match seed) |
| `DEMO_OTP` | **Leave empty** |
| `RUN_SEED` | `true` **first boot only**, then `false` |
| `PRISMA_MODE` | `migrate` (default — do not use `db push` in prod) |
| `BACKEND_IP_ALLOWLIST` | Comma-separated office IPs for `/backend` access |

Optional but recommended:

- `DAILY_API_KEY` — teleconsult (or configure Jitsi JWT)
- `ANTHROPIC_API_KEY` — AI assistant (falls back without it)
- `SSLCOMMERZ_*` — can also set in Backend Console

Full list: [PRODUCTION-ENV-CHECKLIST.md](../backend/docs/PRODUCTION-ENV-CHECKLIST.md).

### 4.3 Docker deploy (staging first)

```bash
npm run docker:prod:up
```

This runs: `docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build`

| Check | Command |
|-------|---------|
| Health | `curl -s http://localhost:8080/health \| jq .` |
| Smoke tests | `API_BASE=http://localhost:8080 npm run smoke` |
| Production gate | `API_BASE=http://localhost:8080 npm run check:production-ready` |
| Full verify | `npm run verify` (build + smoke + gate — API must be up) |

**Logs:** `npm run docker:prod:logs`

**Stop:** `npm run docker:prod:down`

### 4.4 Database & catalog

| Step | Command | When |
|------|---------|------|
| Migrations | Automatic on API boot (`PRISMA_MODE=migrate`) | Every deploy |
| Baseline (dev only) | `npm run db:baseline` | Once per DB that was set up with `db:push` before migrate history existed (fixes Prisma P3005) |
| Seed demo org | Automatic if `RUN_SEED=true` | First boot only |
| Medicine catalog | `npm run db:import-medicines` | After first seed (~21k rows) |

After successful first boot: set `RUN_SEED=false` in `.env.production` and run `npm run docker:prod:up` again.

### 4.5 Backend Console integrations

Log in as platform admin (`connected-care-platform` org) → configure:

| Page | Path | Purpose |
|------|------|---------|
| API status | `/backend/status` | Live checklist — **your launch dashboard** |
| SMS | `/backend/sms` | SSL Wireless / BulkSMS BD — OTP, Rx links, reminders |
| Email | `/backend/email` | SMTP override for OTP, password reset |
| Storage | `/backend/storage` | S3 / R2 / MinIO — report & avatar uploads |
| Payment gateway | `/backend/gateway` | SSL Commerz, bKash, Nagad, Rocket **live** credentials |
| Push | `/backend/push` | FCM + VAPID for patient notifications |
| Backups | `/backend/backups` | Manual export + schedule awareness |
| Organizations | `/backend/organizations` | Create real clinic tenants |

**Payments — production flags:**

- `SSLCOMMERZ_SANDBOX=false` + live store ID/password
- bKash: merchant credentials in console; server verifies via execute API
- Nagad: real PG public key (not placeholder)
- Rocket: DBBL-provided API base URL when available

### 4.6 Security hardening

- [ ] `DEMO_OTP` empty — fixed OTP `123456` must not work in production
- [ ] `BACKEND_IP_ALLOWLIST` set for operator IPs
- [ ] Change all demo passwords from `demo1234`
- [ ] Restrict SSH and database ports to private network only
- [ ] Confirm prescription ownership (only issuing doctor can mutate Rx)

### 4.7 Pre-launch sign-off

| Role | Sign-off |
|------|----------|
| Tech | `npm run smoke` all pass; `/backend/status` green |
| Operator | SMS test to real phone; test payment sandbox → live |
| Doctor champion | Full loop: check-in → consult → issue Rx → patient sees medicines |
| Legal advisor | Teleconsent + privacy policy published (§8) |

---

## 5. Launch day — step by step

Assume you have completed §4 on a **staging** URL first, then repeat for **production**.

### Phase A — Morning: staging validation (T-4 hours)

| Time | Step | Details |
|------|------|---------|
| 0:00 | Deploy staging | `npm run docker:prod:up` on staging host |
| 0:15 | Health | Browse `https://staging.yourclinic.com/backend/status` — all critical flags green |
| 0:30 | Automated tests | `API_BASE=https://staging.yourclinic.com npm run smoke` |
| 0:45 | Doctor path | Login doctor → Queue → Call next → Open patient → Prescribe → **Issue** → Print |
| 1:00 | Patient path | Open SMS Rx link `/rx/:token` → Login patient → Medicines + appointment |
| 1:15 | Assistant path | Register walk-in → Check in → Create invoice → Test MFS demo checkout |
| 1:30 | Teleconsult | Book tele-appointment → Join from doctor + patient — confirm video loads |
| 1:45 | Fix blockers | Only deploy to prod after smoke + manual loop pass |

### Phase B — Production cutover (T-0)

| Step | Action |
|------|--------|
| 1 | Copy tested `.env.production` to prod server — update `PUBLIC_WEB_URL` / `CORS_ORIGIN` to production domain |
| 2 | `RUN_SEED=false` unless this is the **first ever** production boot |
| 3 | `npm run docker:prod:up` |
| 4 | `curl -s https://app.yourclinic.com/health \| jq .security.productionReady` → `true` |
| 5 | `API_BASE=https://app.yourclinic.com npm run smoke` |
| 6 | Open `/backend/status` — screenshot baseline for your runbook |

### Phase C — Smoke script (what automation covers)

`npm run smoke` hits critical API paths (auth, queue, patients, prescriptions, appointments, etc.). It requires a running API and seeded DB. Run after every deploy.

### Phase D — First real clinic onboard (T+1 hour)

| Step | Owner | Action |
|------|-------|--------|
| 1 | Operator | Backend → **Organizations** → Create org (name, slug, plan) |
| 2 | Operator | Create clinic admin user; send invite / temp password securely |
| 3 | Clinic admin | `/admin` → Add doctors, assistants, chambers |
| 4 | Operator | Configure org-specific SMS sender if applicable |
| 5 | Doctor champion | `/app/profile` → Signature, schedule, chambers |
| 6 | Assistant | `/desk/register` → Register first real patients (or import CSV if available) |
| 7 | Doctor | Run first real consultation → Issue first production Rx |
| 8 | Patient | Send real SMS link — patient opens `/rx/:token` and installs PWA |
| 9 | Operator | `/backend/audit` — confirm actions logged |

### Phase E — Launch comms

- Clinic WhatsApp/SMS: “Book and get your prescription on your phone.”
- Poster at chamber: QR to `https://app.yourclinic.com/patient`
- Support number for login issues (OTP/SMS)

### Rollback plan

1. `npm run docker:prod:down` → redeploy previous image/build artifact  
2. Restore PostgreSQL from last backup if migration failed — **never** `db push --accept-data-loss` on production  
3. Revert DNS only after API is healthy on previous version  

Detail: [DEPLOYMENT.md](../backend/docs/DEPLOYMENT.md) §9.

---

## 6. Post-launch operations

### 6.1 Daily (operator or tech on-call)

| Task | How |
|------|-----|
| Health check | `GET /health` or UptimeRobot on `https://app.yourclinic.com/health` |
| Glance at status page | `/backend/status` — integration badges |
| Scan API logs | `npm run docker:prod:logs` — payment failures, SMS errors |
| Support queue | Login/OTP issues → check SMS balance and gateway config |

### 6.2 Weekly

| Task | Details |
|------|---------|
| **Backups** | `/backend/backups` → manual snapshot before releases; export JSON + copy `UPLOAD_DIR` or S3 bucket |
| **Backup restore drill** | Quarterly: restore Postgres to staging and open one patient record |
| **Review audit log** | `/backend/audit` — unusual Rx voids, purges, admin actions |
| **Login logs** | `/backend/login-logs` — failed login spikes |
| **Medicine catalog** | After DGDA/regulatory updates: `npm run db:import-medicines` on staging, verify, then prod |
| **SSL/TLS** | Confirm cert expiry > 30 days |
| **Disk space** | Docker volumes (`pgdata_prod`) and upload storage |

### 6.3 Monthly

| Task | Details |
|------|---------|
| **Dependency updates** | Pull repo, `npm run verify`, deploy staging first |
| **Payment reconciliation** | Compare SSL Commerz / bKash dashboards vs `/backend/payments` |
| **Subscription billing** | Review clinic plans in `/backend/subscriptions` |
| **CMS content** | `/backend/cms` — update Bengali copy, feature flags |
| **Security** | Rotate `JWT_SECRET` only with planned logout; review `BACKEND_IP_ALLOWLIST` |
| **Metrics** | Active orgs, Rx issued, SMS sent, failed teleconsults |

### 6.4 Monitoring checklist

| Signal | Tool | Alert if |
|--------|------|----------|
| API up | `/health` `ok: true`, `db: up` | 2+ consecutive failures |
| `productionReady` | `/health` `.security.productionReady` | `false` in production |
| Disk | `df -h` | > 85% |
| Postgres | `pg_isready` | unhealthy |
| Redis | healthcheck in compose | restarts > 3/day |
| SMS gateway | test OTP weekly | delivery > 60s or failures |

### 6.5 Medicine catalog updates

```bash
# On server or CI — API should be stopped or run against staging first
npm run db:import-medicines
```

Source data: `backend/packages/db/data/bd-medicines/`. Document each import in your operator log (date, row count, who approved).

### 6.6 Support playbooks

| Issue | First response |
|-------|----------------|
| OTP not received | Check `/backend/sms` config + provider balance; confirm phone format `01XXXXXXXXX` |
| Payment stuck | Check gateway sandbox flag; bKash execute logs; patient can retry from billing page |
| Rx link 404 | Token expired or voided — re-issue from doctor portal |
| Upload failed | Storage integration — bucket permissions, `PUBLIC_WEB_URL` |
| “Not authorized” on `/backend` | User must be in `connected-care-platform` org; check IP allowlist |

---

## 7. Patient-first go-to-market

Competitors win by making the **patient** feel the product on day one. Your GTM should do the same.

### 7.1 Choose the first clinic deliberately

Ideal pilot:

- 1–3 doctors, 1–2 reception staff
- Already issues paper prescriptions
- Willing “doctor champion” who promotes the patient app at desk
- Diagnostic center or busy chamber with repeat patients

Avoid as first pilot: large hospital, multi-branch chaos, or clinics with no smartphone patients.

### 7.2 Week −2: clinic preparation

| Activity | Owner |
|----------|-------|
| Sign clinic agreement (data processor terms, support SLA) | Operator + legal |
| Train assistant: register, check-in, billing | Operator |
| Train doctor: queue, Rx issue, SMS | Doctor champion |
| Print QR poster → `/patient` | Clinic |
| Prepare Bengali one-pager: “How to see your prescription on phone” | Operator |

### 7.3 Week −1: soft launch

- 10–20 loyal patients registered by assistant
- Doctor issues Rx with SMS on every visit
- Collect feedback: OTP, link open rate, Bengali UI clarity

### 7.4 Launch week: patient loop

```text
Visit chamber → Assistant checks in → Doctor consults → Rx issued
      → Patient SMS: "View prescription: https://app…/rx/…"
      → Patient saves PWA → Sees medicines + next appointment
```

**KPIs for first 30 days:**

| Metric | Target |
|--------|--------|
| Rx issued digitally | > 80% of visits |
| SMS link opened | > 50% |
| Patient accounts created | > 30% of unique patients |
| Teleconsult bookings | Baseline — grow month 2 |

### 7.5 Messaging that works (Bangladesh context)

- Lead with **prescription on phone**, not “AI” or “platform”
- Bengali + English in patient PWA — doctor can stay English initially
- Trust: show clinic name on SMS and Rx PDF
- WhatsApp follow-up is fine for **support**, but clinical consent and Rx should flow through the app

### 7.6 Second clinic and beyond

1. Clone org in `/backend/organizations`  
2. Use first clinic as case study (time saved, SMS opens)  
3. Standardize onboarding deck + 2-hour training  
4. Consider chamber-specific subdomain later (`clinic2.app.yourclinic.com`) — single deployment supports multi-tenant today via org slug  

---

## 8. Legal & compliance notes (Bangladesh)

**Practical operator checklist — not legal advice.** Engage a lawyer familiar with health IT in Bangladesh.

### 8.1 Telemedicine

- **Bangladesh Guidelines (July 2020)** under BMDC amend the Medical and Dental Council Act — telemedicine is permitted for registered medical practitioners (RMPs).
- **Explicit patient consent** is required for teleconsultation — use Connected Care consent logs and appointment type flags.
- RMPs must be registered in Bangladesh; cross-border consult as treating doctor is not permitted under the guidelines.
- Permitted channels include phone, video, and approved digital platforms — document which channel you use in clinic policy.
- **Records:** Guidelines expect telemedicine records to be retained and, where applicable, aligned with national digital health direction (SeHR / NDHIE — see below).

**Operator action:** Publish a clinic-facing teleconsent snippet in CMS; ensure teleconsult appointments are only booked with consent checkbox.

### 8.2 Data privacy & health records

- There is **no single dedicated health data privacy law** yet; Digital Security Act 2018 and ICT Act apply to unauthorized collection/use of identity data.
- **Bangladesh Digital Health Strategy 2023–2027** emphasizes security, confidentiality, localization, and eventual **Health Information Exchange** integration.
- National **Shared Health Record (SHR)** initiative envisions consent-based sharing — long-term, plan for export/interop; short-term, ensure **consent + audit trail** in Connected Care satisfies clinic duties.

**Operator actions:**

| Item | Implementation in Connected Care |
|------|----------------------------------|
| Consent | `ConsentLog` + registration `acceptedTerms` |
| Access control | Role-based JWT per portal |
| Audit | `/backend/audit` |
| Patient erasure | GDPR-style purge API — use only per legal process |
| Data location | Prefer hosting in Bangladesh or approved cloud region; document subprocessors (SMS, storage, video) |
| Minimize data | Do not collect unrelated device data in patient PWA |

### 8.3 Payments

| Gateway | Use in Connected Care | Compliance note |
|---------|----------------------|-----------------|
| **SSL Commerz** | Clinic SaaS subscriptions | PCI handled by gateway; use live keys only on HTTPS |
| **bKash / Nagad / Rocket** | Patient invoices, MFS checkout | Merchant KYC with providers; keep settlement records |
| **Cash at desk** | Record in assistant billing | Clinic’s tax/receipt rules apply |

**Operator action:** Contracts with each MFS/aggregator; reconcile weekly; never store raw card/MFS PIN data in Connected Care DB.

### 8.4 Prescriptions

- Digital Rx via SMS link is a **convenience copy** — clinic must follow national prescribing norms (RMP signature, clinic identification — use doctor signature upload in `/app/profile`).
- Controlled substances: confirm local rules before enabling auto-suggest from catalog.

### 8.5 Policies you should publish before launch

1. Privacy policy (patient + clinic data, retention, subprocessors)  
2. Terms of service (SaaS subscription, uptime, support)  
3. Telemedicine consent & clinic responsibility  
4. Incident response contact (breach notification process)  

---

## 9. Team roles

Minimum viable team for launch and steady state.

| Role | Who | Responsibilities |
|------|-----|------------------|
| **Platform operator** | You / business owner | Clinic contracts, pricing, org creation, CMS, support escalation, `/backend/status` ownership |
| **Doctor champion** | Senior doctor at pilot clinic | Workflow validation, staff training, promotes patient SMS/Rx loop, clinical feedback |
| **Clinic admin** | Office manager | Staff accounts, chamber hours, local billing reconciliation |
| **Assistant lead** | Head reception | Patient registration quality, queue discipline, first-line support |
| **Tech / DevOps** | Contractor or part-time engineer | Docker deploys, backups, `npm run smoke`, integration keys, on-call for outages |
| **Legal / compliance advisor** | External | Telemedicine policy, DPA with clinics, payment merchant agreements |

### RACI for critical events

| Event | Operator | Doctor champion | Tech |
|-------|----------|-----------------|------|
| Production deploy | Informed | Informed | **Responsible** |
| New clinic onboard | **Responsible** | Consulted | Informed |
| SMS gateway failure | Accountable | Informed | **Responsible** |
| Payment outage | Accountable | Informed | **Responsible** |
| Clinical workflow change | Consulted | **Responsible** | Consulted |

### Escalation

1. Assistant → clinic admin  
2. Clinic admin → operator (support channel)  
3. Operator → tech if `/health` fails or integrations red on `/backend/status`  

---

## 10. 90-day roadmap after launch

### Days 1–30: Stabilize pilot

| Goal | Actions |
|------|---------|
| Production stable | Daily health checks; weekly backups |
| One clinic live | 80%+ digital Rx; train all desk staff |
| Patient adoption | QR posters; SMS on every Rx |
| Fix friction | Log top 5 support issues; patch CMS/FAQs |
| Metrics baseline | Rx count, active patients, SMS delivery rate |

### Days 31–60: Product + ops hardening

| Goal | Actions |
|------|---------|
| Clinic #2 onboard | Reuse playbook; shorten training to 90 min |
| Bengali polish | Patient-first strings done; start doctor toast Bengali (P2) |
| Mobile | Evaluate Capacitor build per `frontend/apps/patient-pwa/MOBILE.md` |
| DR test | Full restore drill to staging |
| Payments live | All clinics on live bKash/Nagad where applicable |

### Days 61–90: Scale SaaS

| Goal | Actions |
|------|---------|
| 3–5 paying clinics | Subscription plans in `/backend/subscriptions` |
| Referral growth | Doctor champion case study |
| Integrations | Webhooks for external lab partners if needed |
| Compliance | Review data hosting; legal refresh on SHR/NDHIE updates |
| Roadmap | Platform messages two-way; invoice PDF; nginx WebSocket for live queue |

### Engineering backlog (from LAUNCH-READINESS v3 — post-launch)

- Full Bengali on doctor/assistant/admin surfaces  
- App Store / Play Store via Capacitor  
- Honest backup labels + pg_dump automation  
- CSP hardening on nginx  
- Deeper Playwright coverage in CI  

---

## Quick reference card

```bash
# Start production stack
cp .env.production.example .env.production
npm run docker:prod:up          # → http://localhost:8080 or your domain

# Verify
curl -s http://localhost:8080/health | jq .security.productionReady
API_BASE=http://localhost:8080 npm run smoke
npm run check:production-ready

# Logs / stop
npm run docker:prod:logs
npm run docker:prod:down

# Medicines (after seed)
npm run db:import-medicines

# Live dashboard
open https://app.yourclinic.com/backend/status
```

**Demo logins:** see §3 or [PRODUCTION-ENV-CHECKLIST.md](../backend/docs/PRODUCTION-ENV-CHECKLIST.md) §9.

---

*Document version: 1.0 — June 2026. For engineering detail see [LAUNCH-READINESS-v3.md](./LAUNCH-READINESS-v3.md).*
