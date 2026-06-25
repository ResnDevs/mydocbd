# Connected Care — Production Deployment Runbook

Use this checklist when deploying to staging or production. The live checklist in **Backend Console → API status** (`/backend/status`) mirrors `/health` integration and security flags.

**Full env variable list:** [PRODUCTION-ENV-CHECKLIST.md](./PRODUCTION-ENV-CHECKLIST.md)

## 1. Prerequisites

| Requirement | Notes |
|---|---|
| PostgreSQL 15+ | Managed (RDS, Cloud SQL) or self-hosted |
| Redis 7+ | Optional but recommended for queue WebSocket pub/sub |
| Node.js 20 LTS | API runtime |
| HTTPS reverse proxy | nginx, Caddy, or cloud load balancer — **required for Web Push** |
| Domain | e.g. `app.yourclinic.com` (web), `api.yourclinic.com` (API) |

## 2. Environment variables

Copy `backend/.env.example` → `backend/.env` on the API host.

**Critical (must change from defaults):**

```env
NODE_ENV=production
JWT_SECRET=<64-char-random-hex-or-base64>
DEMO_OTP=                    # empty — disables fixed OTP
PUBLIC_WEB_URL=https://app.yourclinic.com
CORS_ORIGIN=https://app.yourclinic.com
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
PLATFORM_ORG_SLUG=connected-care-platform
```

Generate a strong JWT secret:

```bash
openssl rand -base64 48
```

Verify security flags after deploy:

```bash
curl -s https://api.yourclinic.com/health | jq .security
```

All of `jwtStrong`, `demoOtpDisabled`, `corsConfigured`, and `publicUrlHttps` should be `true` in production.

## 3. Database

**First deploy:**

```bash
npm install
npm run db:migrate -w @connected-care/db   # prefer migrations in prod
npm run db:seed -w @connected-care/db     # once — demo data or customize seed
```

**Subsequent deploys:**

```bash
npm run db:migrate -w @connected-care/db
```

Development-only shortcut (not for production):

```bash
npm run db:push -w @connected-care/db
```

## 4. Build & run API

### Option A — Docker (recommended for staging/production)

One-command full stack (Postgres, Redis, API, nginx web):

```bash
cp .env.production.example .env.production
# Edit JWT_SECRET, POSTGRES_PASSWORD; set RUN_SEED=true for first boot only

npm run docker:prod:up
# Open http://localhost:8080 — demo logins after seed
```

Services:

| Service | Port | Role |
|---|---|---|
| `web` | 8080 | nginx → SPA + `/api` proxy |
| `api` | internal 3000 | Fastify API |
| `postgres` | internal | PostgreSQL 16 |
| `redis` | internal | Redis 7 |

Files: `docker-compose.prod.yml`, `deploy/Dockerfile.api`, `deploy/Dockerfile.web`, `deploy/nginx.conf`

After first successful boot, set `RUN_SEED=false` in `.env.production` and redeploy.

Smoke via Docker:

```bash
curl -sf http://localhost:8080/health
API_BASE=http://localhost:8080 npm run smoke
```

### Option B — Manual build

```bash
npm run build -w @connected-care/api
npm run build -w @connected-care/web
npm run build -w @connected-care/patient-pwa   # if serving patient app separately

# API (use pm2, systemd, or container orchestrator)
cd backend/apps/api && node dist/index.js
# Or: npm run start -w @connected-care/api
```

Expose port `3000` (or `PORT` from env) internally; do not expose PostgreSQL publicly.

## 5. Serve frontend

Build output:

| App | Path | Suggested URL |
|---|---|---|
| Doctor / Assistant / Admin / Backend | `frontend/apps/web/dist` | `https://app.yourclinic.com` |
| Patient PWA | `frontend/apps/patient-pwa/dist` | `https://app.yourclinic.com/patient` or subdomain |

**nginx example** (single host):

```nginx
server {
  listen 443 ssl http2;
  server_name app.yourclinic.com;

  root /var/www/connected-care/web/dist;
  index index.html;

  location /api/ {
    proxy_pass http://127.0.0.1:3000/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }

  location /health {
    proxy_pass http://127.0.0.1:3000/health;
  }

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

Set `VITE_API_URL=/api/v1` at build time if the API is proxied under `/api` (default in dev proxy).

## 6. Backend Console integrations

Log in as platform admin (`connected-care-platform` org) → configure:

| Page | Purpose |
|---|---|
| `/backend/gateway` | SSL Commerz, bKash, Nagad, Rocket |
| `/backend/sms` | SSL Wireless / BulkSMS BD |
| `/backend/email` | SMTP (or use env SMTP_*) |
| `/backend/storage` | S3 / R2 for reports & avatars |
| `/backend/push` | FCM service account JSON + VAPID keys |
| `/backend/backups` | Manual snapshot + weekly cron counts |
| `/backend/status` | Live deployment checklist |

## 7. Post-deploy verification

Automated smoke test (API must be running, DB seeded):

```bash
npm run smoke
# Or against staging:
API_BASE=https://api.yourclinic.com npm run smoke
```

**CI:** Every push/PR to `main` runs `.github/workflows/ci.yml` — build all apps + Postgres smoke test. Locally mirror with:

```bash
docker compose -f backend/docker-compose.yml up -d postgres redis
npm run db:push && npm run db:seed
npm run build:all && npm run dev:api &
npm run smoke
```

Manual spot checks:

1. Doctor login → Queue → call next patient
2. Issue prescription → print receipt → SMS link opens `/rx/:token`
3. Patient PWA login → appointments → book slot
4. Backend → Status — all critical checks green
5. Doctor billing → demo MFS checkout → subscription activates

## 8. Demo accounts (after seed)

| Role | Phone | Password | Org slug |
|---|---|---|---|
| Doctor | 01711042309 | demo1234 | popular-diagnostics |
| Assistant | 01816552091 | demo1234 | popular-diagnostics |
| Platform admin | 01711042309 | demo1234 | connected-care-platform |

Change all demo passwords before exposing to the public.

## 9. Rollback

1. Revert API container/process to previous build artifact
2. If a migration failed, restore DB snapshot — do not run `db push --accept-data-loss` on production
3. Frontend: redeploy previous `dist` tarball

## 10. Monitoring

- **Health:** `GET /health` — use for load balancer probes (`ok: true`, `db: up`)
- **Logs:** watch for `[Security]` startup warnings and payment gateway fallback messages
- **Backups:** `/backend/backups` — run manual snapshot before major releases

## 11. Patient mobile app (Capacitor)

See **[frontend/apps/patient-pwa/MOBILE.md](../frontend/apps/patient-pwa/MOBILE.md)** for Android/iOS store builds with native FCM push.

```bash
VITE_API_URL=https://api.yourclinic.com/api/v1 npm run mobile:sync
npm run mobile:android   # or mobile:ios
```
