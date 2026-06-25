# Blood Module Launch & n8n Plan

**Status:** Implemented (engineering complete — operator steps remain)  
**Audience:** Product owner / operator  
**Last updated:** June 2026

---

## Implementation checklist (dev — done)

| Item | Status |
|------|--------|
| **0.2** `BLOOD_EMERGENCY_HOTLINE` env + `GET /blood/stats` exposes hotline | Done |
| **0.3** Seed ensures admin users have email | Done |
| **1.1** Bengali i18n on `/blood/*` with EN/BN toggle | Done |
| **1.2** Open Graph + meta description (`usePageMeta`) | Done |
| **1.3** Patient portal nav → `/blood/knock-us` | Done |
| **1.4** Donor count on `/blood` home via `GET /blood/stats` | Done |
| **2A** Webhook events `blood.request.created`, `blood.contact.created` | Done |
| **2A** `dispatchWebhook()` after blood POSTs | Done |
| **2A** Backend Console webhooks event picker updated | Done |
| **2A** `docs/N8N-BLOOD-WORKFLOW.md` | Done |
| **2A** Optional n8n service in `backend/docker-compose.yml` (profile `n8n`) | Done |
| **2B** n8n operator setup documented in N8N doc | Done |
| Builds: `npm run build -w @connected-care/web`, `npm run build:api` | Verify locally |

---

## 1. Executive summary

The Blood Donor & Emergency Blood Support module is **feature-complete and UI-polished** for a controlled pilot launch. **Launch blockers are operational**, not engineering: production SMTP, real contact numbers, admin accounts with email, and a short QA pass.

**n8n recommendation:** **Do not block launch on n8n.** Ship with the built-in SMTP email path first. Add **n8n after launch** (Phase 2) for multi-channel alerts (SMS, Slack, WhatsApp, escalation rules) by extending the existing webhook pattern — not by moving core logic out of the API.

---

## 2. Launch readiness — what's done vs remaining

### Done (engineering)

| Area | Status |
|------|--------|
| Donor DB + admin/backend CRUD | Done |
| Public search, Knock Us, Contact, Guidelines | Done |
| Email on submit + `BloodEmailLog` | Done |
| Rate limit on public POST (10/min) | Done |
| Backend Console `/backend/blood/*` | Done |
| Public CTAs on `/`, `/site`, `/blood/*` | Done |
| UI polish (forms, validation, empty states) | Done |
| Configurable hotline via `BLOOD_EMERGENCY_HOTLINE` | Done |
| Bengali i18n + OG meta on blood pages | Done |
| Patient nav link to blood emergency form | Done |
| Donor count social proof on `/blood` | Done |
| Blood webhook events for n8n | Done |
| `npm run build` (web + API) | Passes |
| DB migrations + seed sample donors | Done |

### Remaining (operator — before public launch)

| # | Task | Owner | Notes |
|---|------|-------|-------|
| 1 | **Configure SMTP** | Operator | Backend Console → `/backend/email` or env: `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`. Without this, emails log as `demo` only. |
| 2 | **Replace placeholder hotline** | Operator | Set `BLOOD_EMERGENCY_HOTLINE` to real 24/7 blood desk number (default `01711 000 000`). |
| 3 | **Ensure admin users have email** | Operator | Re-run seed or verify DB; blood admin notifications go to org `admin` role emails. |
| 4 | **Production env** | Operator | See `.env.production.example` + `backend/docs/PRODUCTION-ENV-CHECKLIST.md`: `NODE_ENV=production`, `RUN_SEED=false`, `JWT_SECRET`, TLS, DB backups. |
| 5 | **Run migrations on prod** | Operator | Fresh DB: `npm run db:migrate`. Existing push DB: `npm run db:baseline` once, then `npm run db:migrate`. |
| 6 | **QA checklist** (below) | Operator + dev | 30–60 min manual pass |
| 7 | **Pilot scope** | Operator | Launch blood module for **one org** (`popular-diagnostics`) first; expand org picker later. |
| 8 | **n8n (optional post-launch)** | Operator | Deploy n8n, register webhook — see `docs/N8N-BLOOD-WORKFLOW.md` |

### Optional (nice for launch, not blockers)

- Donor self-registration portal
- SMS on urgent blood requests (n8n or direct SMS provider)

---

## 3. Pre-launch QA checklist

### Public

- [ ] `/` — “Need blood?” CTA visible, links to `/blood/knock-us`
- [ ] `/blood` — hero, mission, quick links, donor count
- [ ] `/blood/search` — filter by group/district; empty state shows Knock Us CTA
- [ ] `/blood/knock-us` — submit valid form → success card + reference; check admin inbox
- [ ] `/blood/contact` — submit → confirmation email (if SMTP on)
- [ ] `/blood/guidelines` — eligibility, FAQs, **real** emergency number from env
- [ ] BN/EN toggle on blood pages

### Admin / Backend

- [ ] `/backend/blood/donors` — list, add, edit, deactivate, export CSV
- [ ] `/backend/blood/requests` — view, update status (Pending → In progress → Fulfilled → Closed)
- [ ] `/backend/blood/contacts` — read submissions
- [ ] `/backend/blood/emails` — sent/failed logs after form submit
- [ ] `/backend/webhooks` — blood events available in picker

### API

- [ ] `GET /api/v1/blood/stats`
- [ ] `GET /api/v1/blood/donors/search?bloodGroup=O+&district=Dhaka`
- [ ] `POST /api/v1/blood/requests` → 201 + webhook (if configured)
- [ ] Spam POST → 429 after rate limit

---

## 4. Should you implement n8n?

### What n8n is (here)

**n8n** is a workflow automation tool. Connected Care would **emit events** (webhooks); n8n would **react** — send SMS, post to Slack, route by urgency, retry failures, call external APIs — without hard-coding every integration in the API.

### Decision matrix

| Criterion | Built-in SMTP (now) | n8n (later) |
|-----------|---------------------|-------------|
| Time to launch | **Fast** — already wired | Slower — infra + workflows |
| Email admin on blood request | Yes | Yes |
| SMS / WhatsApp / Slack | No (unless coded) | **Yes**, visual workflows |
| Escalation (urgent → call tree) | Manual | **Automatable** |
| Ops complexity | Low | Medium (host n8n, monitor) |
| Core clinical data | Stays in API ✓ | Stays in API ✓ |

### Recommendation

| Phase | n8n? | Why |
|-------|------|-----|
| **Launch (now)** | **No** | SMTP + in-app admin is enough for pilot. Fewer moving parts. |
| **Post-launch (30–90 days)** | **Yes, selectively** | When you need SMS for urgent blood, Slack for ops, or multi-step escalation without deploys. |

**Do not put in n8n:** auth, queue logic, prescriptions, payments, donor CRUD, or anything that must be transactional inside the API.

**Good n8n use cases for Connected Care:**

1. **Blood request submitted** → email admin + SMS on-call + Slack `#blood-desk`
2. **Urgent request** → wait 15 min → if status still `pending`, escalate SMS
3. **Contact form** → ticket in Notion/Linear + auto-reply
4. **Existing events** (`prescription.issued`, `appointment.confirmed`) → clinic-specific automations per tenant

---

## 5. Where to implement n8n (architecture)

```
┌─────────────────────────────────────────────────────────────┐
│  Connected Care API (:3000)                                  │
│  • Saves BloodRequest / BloodContact to PostgreSQL           │
│  • sendEmail() for launch path                               │
│  • dispatchWebhook() → POST to configured URLs               │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS webhook (signed)
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  n8n (self-hosted Docker OR n8n.cloud)                      │
│  • Webhook trigger node                                      │
│  • Branch on urgency / blood group                           │
│  • SendGrid / Twilio / Slack / WhatsApp Business nodes       │
└─────────────────────────────────────────────────────────────┘
```

### Hosting options

| Option | Best for | Notes |
|--------|----------|-------|
| **n8n.cloud** | Fastest start, low ops | Paid; webhook URL is public |
| **Docker sidecar** (same VPS as API) | BD single-VPS deploy | Add `n8n` service to `docker-compose.yml`; internal network |
| **Separate VPS** | Scale / isolation | API webhooks point to `https://n8n.yourdomain.com` |

**Where in repo:**

| Layer | Location | Change |
|-------|----------|--------|
| API events | `backend/apps/api/src/services/webhooks.ts` | `blood.request.created`, `blood.contact.created` ✓ |
| Blood routes | `backend/apps/api/src/routes/blood-support.ts` | `dispatchWebhook()` after DB save ✓ |
| Backend UI | `/backend/webhooks` | Event picker includes blood events ✓ |
| Infra | `backend/docker-compose.yml` | Optional n8n profile ✓ |
| Docs | `docs/N8N-BLOOD-WORKFLOW.md` | Workflow + HMAC verify ✓ |

**No n8n code inside `frontend/`** — n8n is backend/ops only.

---

## 6. How to implement n8n (operator)

See **[N8N-BLOOD-WORKFLOW.md](./N8N-BLOOD-WORKFLOW.md)** for step-by-step setup, HMAC verification snippet, and example workflow.

---

## 7. Implementation phases

### Phase 0 — Launch blockers — **engineering done; operator steps remain**

| Step | Action | Status |
|------|--------|--------|
| 0.1 | Set production SMTP | Operator |
| 0.2 | Set `BLOOD_EMERGENCY_HOTLINE` + review Guidelines copy | Operator (env wired) |
| 0.3 | Confirm admin emails in DB | Operator (seed updated) |
| 0.4 | Run QA checklist §3 | Operator |
| 0.5 | Deploy API + web; `db:migrate` on prod | Operator |
| 0.6 | Monitor `/backend/blood/emails` for 48h | Operator |

### Phase 1 — Launch polish — **done**

| Step | Action | Status |
|------|--------|--------|
| 1.1 | Bengali strings for `/blood/*` | Done |
| 1.2 | Open Graph meta for social sharing | Done |
| 1.3 | Patient portal nav link → `/blood/knock-us` | Done |
| 1.4 | Donor count on home (social proof) | Done |

### Phase 2 — n8n integration — **API wired; operator deploy pending**

| Step | Action | Status |
|------|--------|--------|
| 2.1 | Add blood webhook events in API | Done |
| 2.2 | Deploy n8n instance | Operator |
| 2.3 | Build urgent blood workflow (SMS + email) | Operator |
| 2.4 | Register webhook in Backend Console | Operator |
| 2.5 | Test with fake request; verify escalation | Operator |

### Phase 3 — Advanced automation (later)

- Donor availability alerts when search finds zero matches
- Weekly donor digest email
- Per-clinic custom workflows via `/backend/webhooks`
- n8n template library for new tenants

---

## 8. References

- [LAUNCH-AND-OPERATIONS-GUIDE.md](./LAUNCH-AND-OPERATIONS-GUIDE.md)
- [LAUNCH-READINESS-v3.md](./LAUNCH-READINESS-v3.md)
- [N8N-BLOOD-WORKFLOW.md](./N8N-BLOOD-WORKFLOW.md)
- [PRODUCTION-ENV-CHECKLIST.md](../backend/docs/PRODUCTION-ENV-CHECKLIST.md)
- Backend webhooks: `/backend/webhooks`
- Blood admin: `/backend/blood/donors`
