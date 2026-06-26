# Connected Care

Multi-tenant clinic platform — doctor, assistant, admin, patient portals with live API, prescriptions, queue, and CMS.

## Quick start (full stack)

```bash
npm install

# 1. Start infrastructure
docker compose -f backend/docker-compose.yml up -d

# 2. Database
npm run db:push
npm run db:seed

# 3. Run API + web (two terminals)
npm run dev:api    # http://localhost:3000
npm run dev        # http://localhost:5173
```

Open **http://localhost:5173** — choose a portal and sign in.

### Demo accounts (after seed)

One phone number maps to exactly one portal (SaaS isolation), so each demo role has a distinct number:

| Role | Phone | Password | OTP (dev) |
|------|-------|----------|-----------|
| Doctor | 01711042309 | demo1234 | 123456 |
| Assistant | 01816552091 | demo1234 | 123456 |
| Patient | 01710000005 | demo1234 | 123456 |
| Organization owner | 01710000001 | demo1234 | 123456 |
| Admin (platform staff) | 01710000002 | demo1234 | 123456 |
| Backend admin (owner) | 01710000003 | demo1234 | 123456 |

## Portals

| Portal | URL | Auth |
|--------|-----|------|
| Hub | `/` | Public |
| Doctor | `/app/*` | Doctor JWT |
| Assistant | `/desk/*` | Assistant JWT |
| Admin | `/admin/*` | Admin JWT |
| Backend console | `/backend/*` | Admin JWT |
| Patient | `/patient`, `/patient/desktop` | Patient JWT |
| Public prescription (SMS link) | `/rx/:token` | None |

## Product features

- **Secure login** — password + OTP, session per role, auto logout on expiry
- **Live queue** — check-in, call next, complete (PostgreSQL + optional WebSocket)
- **Prescriptions** — issue prints A4 Rx, syncs to patient portal, sends SMS link
- **Patient app** — medicines from API, history with prescription links
- **CMS** — bilingual content, theme, feature flags (Backend Console)
- **Multi-tenant API** — Fastify, Prisma, PostgreSQL, Redis

## Production checklist

Full runbook: **[backend/docs/DEPLOYMENT.md](backend/docs/DEPLOYMENT.md)**

**Quick Docker staging:**

```bash
cp .env.production.example .env.production
npm run docker:prod:up    # http://localhost:8080
```

1. Copy `backend/.env.example` → `backend/.env` — set strong `JWT_SECRET`, `PUBLIC_WEB_URL`, `CORS_ORIGIN`, `NODE_ENV=production`, clear `DEMO_OTP`
2. Use `npm run db:migrate` (not `db:push`) in production
3. Build all apps: `npm run build:all`
4. Configure integrations in Backend Console (`/backend/status` shows live checklist)
5. Verify: `npm run smoke` (API must be running after seed)
6. CI: GitHub Actions runs build + smoke on every PR (see `.github/workflows/ci.yml`)

## Repository layout

| Path | Purpose |
|------|---------|
| `frontend/apps/web/` | Main SPA |
| `frontend/apps/patient-pwa/` | Patient mobile UI — web `/patient` or Capacitor native app |
| `backend/apps/api/` | REST API |
| `backend/packages/db/` | Prisma schema & seed |
| `backend/docs/` | Architecture & API contracts |

## Commands

```bash
npm run dev          # Web app :5173
npm run dev:api      # API :3000
npm run build        # Production web build
npm run db:push      # Sync schema (dev)
npm run db:seed      # Demo data
npm run build:all    # API + web + patient PWA
npm run ci           # build:all alias (matches CI build job)
npm run smoke        # E2E API smoke test (needs dev:api + db:seed)
npm run mobile:sync  # Capacitor build + sync (see patient-pwa/MOBILE.md)
npm run docker:prod:up   # Full Docker stack on :8080
```
