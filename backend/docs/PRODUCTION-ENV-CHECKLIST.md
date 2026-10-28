# Production environment checklist

Copy this list before go-live. Values marked **required** will break core flows if missing.

---

## 1. Core API (`backend/.env` or Docker `.env.production`)

| Variable | Required | Example / notes |
|----------|----------|-----------------|
| `DATABASE_URL` | **Yes** | `postgresql://user:pass@host:5432/connectedcare` |
| `REDIS_URL` | **Yes** | `redis://redis:6379` (queue WebSocket, rate limits) |
| `JWT_SECRET` | **Yes** | `openssl rand -base64 48` — min 32 chars, never use default |
| `NODE_ENV` | **Yes** | `production` |
| `PORT` | No | Default `3000` |
| `PLATFORM_ORG_SLUG` | **Yes** | `connected-care-platform` (platform admin org) |
| `PUBLIC_WEB_URL` | **Yes** | `https://app.yourclinic.com` — payment callbacks, SMS links |
| `CORS_ORIGIN` | **Yes** | Comma-separated allowed origins, e.g. `https://app.yourclinic.com` |
| `DEMO_OTP` | **Clear in prod** | Leave empty — disables fixed OTP `123456` |
| `RUN_SEED` | Docker first boot only | `true` once, then `false` |

---

## 2. Docker Compose (`.env.production`)

| Variable | Required | Notes |
|----------|----------|-------|
| `POSTGRES_USER` | **Yes** | Not default `connectedcare` in prod |
| `POSTGRES_PASSWORD` | **Yes** | Strong password |
| `POSTGRES_DB` | **Yes** | `connectedcare` |
| `WEB_PORT` | No | Default `8080` |
| `JWT_SECRET` | **Yes** | Same as API |
| `PUBLIC_WEB_URL` | **Yes** | Must match how users reach the app |
| `CORS_ORIGIN` | **Yes** | Same as public URL |

---

## 3. Email (env fallback + Backend Console → Email)

| Variable | Required for | Notes |
|----------|--------------|-------|
| `SMTP_HOST` | OTP, password reset, reminders | e.g. `smtp.sendgrid.net` |
| `SMTP_PORT` | Email | Usually `587` |
| `SMTP_USER` | Email | |
| `SMTP_PASSWORD` | Email | |
| `EMAIL_FROM` | Email | `Connected Care <noreply@yourdomain.com>` |

---

## 4. Payments (env fallback + Backend Console → Payment gateway)

| Variable | Required for | Notes |
|----------|--------------|-------|
| `SSLCOMMERZ_STORE_ID` | Clinic subscriptions | Or configure in console |
| `SSLCOMMERZ_STORE_PASSWORD` | SSL Commerz | |
| `SSLCOMMERZ_SANDBOX` | Testing | `false` in production |
| `ALLOW_DEMO_PAYMENTS` | **Leave unset in prod** | Unset = demo checkout refused in production. `true` lets a clinic mark its own subscription paid with no money moving |

MFS (bKash / Nagad / Rocket): configure merchant IDs in **Backend Console → Payment gateway** (not env).

---

## 5. Integrations (Backend Console — stored in org settings)

Configure after deploy via `/backend`:

| Integration | Path | Required for |
|-------------|------|--------------|
| SMS | `/backend/sms` | Appointment/Rx SMS, OTP |
| Email | `/backend/email` | Overrides SMTP env |
| Storage | `/backend/storage` | S3/R2/local — report & avatar uploads |
| Push | `/backend/push` | FCM service account + VAPID keys |
| Payment gateway | `/backend/gateway` | bKash, Nagad, Rocket live checkout |

---

## 6. Optional API keys

| Variable | Feature |
|----------|---------|
| `ANTHROPIC_API_KEY` | AI clinical assistant (falls back to CMS responses) |
| `DAILY_API_KEY` | Daily.co teleconsult (falls back to Jitsi) |
| `UPLOAD_DIR` | Local upload path if not using S3/R2 |
| `BLOOD_EMERGENCY_HOTLINE` | 24/7 blood coordinator number on `/blood/guidelines` (default placeholder) |

---

## 7. SaaS platform launch (operator)

| Item | Required | Notes |
|------|----------|-------|
| `BACKEND_IP_ALLOWLIST` | **Recommended** | Comma-separated IPs for `/platform` and `/integrations` |
| `PRISMA_MODE` | Docker | Default `migrate` — uses `prisma migrate deploy` (not `db push`) |
| `RUN_SEED` | First boot only | `true` once, then **`false`** |
| bKash live creds | Live MFS | Backend Console → Payment gateway; server verifies via execute API |
| Nagad PG public key | Live MFS | `NAGAD_PG_PUBLIC_KEY_PRODUCTION` or console `pgPublicKey` |
| Rocket API base | Live MFS | `ROCKET_API_BASE_PRODUCTION` when DBBL provides URL |
| `DAILY_API_KEY` or Jitsi JWT | Teleconsult | Production blocks public `meet.jit.si` without signing |
| Medicine catalog | After seed | `npm run db:import-medicines` (~21k rows) |
| Backup drill | DR | Export JSON via `/platform/backups` + copy `UPLOAD_DIR` / S3 bucket |

**`productionReady` gate** — open `/backend/status` or `GET /health` and confirm:

- `jwtStrong: true`
- `demoOtpDisabled: true`
- `platformOrgConfigured: true`
- `corsConfigured: true`
- In production: `publicUrlHttps: true`

---

## 8. Pre-launch verification

```bash
# Local / staging
npm run db:seed -w @connected-care/db
npm run dev:api          # :3000
npm run dev              # :5173
npm run build:all
npm run smoke            # API must be running

# Docker staging
cp .env.production.example .env.production
npm run docker:prod:up
curl http://localhost:8080/health
API_BASE=http://localhost:8080 npm run smoke
```

**Manual checks:**

- [ ] `/health` → `jwtStrong: true`, `demoOtpDisabled: true`, `db: up`
- [ ] Doctor login → queue → prescribe → issue Rx → SMS demo/log
- [ ] Patient portal: `/patient/desktop` (demo) + patient login for live `/me` data
- [ ] Backend Console → Status page shows integration badges
- [ ] HTTPS enabled (required for Web Push in browsers)

---

## 9. Demo logins (after seed)

| Role | Phone | Password | Org slug |
|------|-------|----------|----------|
| Doctor | `01711042309` | `demo1234` | `popular-diagnostics` |
| Assistant | `01816552091` | `demo1234` | `popular-diagnostics` |
| Admin / Backend | `01711042309` | `demo1234` | pick **Admin** at multi-account |
| Patient | `01711042309` | `demo1234` | pick **Patient** at multi-account |

Same phone has multiple roles — always choose the correct account on the picker screen.

---

## 10. Do not change in production (stable surfaces)

See **14 stable features** in `connected-care-full-audit.md` → *Do not touch* section. These are wired, tested, and should only receive config changes (keys/URLs), not refactors.
