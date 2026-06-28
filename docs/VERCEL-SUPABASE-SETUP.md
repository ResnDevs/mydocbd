# Vercel + Supabase production setup

Deploy targets:
- **Web:** [drchamber.vercel.app](https://drchamber.vercel.app) (root `vercel.json`)
- **API:** [drchamber-api.vercel.app](https://drchamber-api.vercel.app) (`backend/vercel.json`, Root Directory = `backend`)
- **DB:** [Supabase project](https://supabase.com/dashboard/project/iibxxqyiifhboloccqow)

## Why login failed

1. **API rewrite loop** — `backend/vercel.json` rewrote `/api/v1/*` → `/api` infinitely (`INFINITE_LOOP_DETECTED`, HTTP 508). Fixed with `api/[...slug].ts` catch-all (no rewrites).
2. **Missing / wrong env** — API needs Supabase `DATABASE_URL`, strong `JWT_SECRET`, `CORS_ORIGIN`, `PUBLIC_WEB_URL`.
3. **Empty DB** — run migrations + seed once against Supabase.

## Vercel project settings

### drchamber (web)

| Setting | Value |
|---------|--------|
| Root Directory | `.` (repo root) |
| Framework | Other |
| Build Command | `npm run build -w @connected-care/web` |
| Output | `frontend/apps/web/dist` |

Uses `vercel.json` rewrites to proxy `/api/*` → `drchamber-api.vercel.app`.

### drchamber-api (API)

| Setting | Value |
|---------|--------|
| Root Directory | `backend` |
| Build Command | from `backend/vercel.json` |

## Required env vars (drchamber-api)

Set in Vercel → drchamber-api → Settings → Environment Variables:

```env
NODE_ENV=production
JWT_SECRET=<openssl rand -base64 48>
PLATFORM_ORG_SLUG=connected-care-platform

# Supabase → Settings → Database → Connection string (URI)
# Use "Transaction" pooler (port 6543) for runtime:
DATABASE_URL=postgresql://postgres.iibxxqyiifhboloccqow:[PASSWORD]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true

# Use "Session" direct (port 5432) for migrations — optional if migrate runs locally:
DIRECT_DATABASE_URL=postgresql://postgres.iibxxqyiifhboloccqow:[PASSWORD]@aws-0-[region].pooler.supabase.com:5432/postgres

PUBLIC_WEB_URL=https://drchamber.vercel.app
CORS_ORIGIN=https://drchamber.vercel.app

# MUST be empty in production (demo OTP blocked by loadEnv)
DEMO_OTP=

# First deploy only — set false after seed
RUN_SEED=true
PRISMA_MODE=migrate
```

The API also auto-allows Capacitor mobile app origins (`https://localhost`, etc.) so the Android/iOS patient app can call `https://drchamber-api.vercel.app/api/v1` directly.

### drchamber (web) — optional

Only if not using proxy (current setup uses relative `/api/v1` — **no VITE_API_URL needed**).

## One-time database setup (local, against Supabase)

```bash
cd backend
# Paste Supabase URLs into .env
export DATABASE_URL="postgresql://..."
export DIRECT_DATABASE_URL="postgresql://..."  # if using directUrl

npx prisma migrate deploy --schema packages/db/prisma/schema.prisma
npx tsx packages/db/prisma/seed.ts
```

Or set `RUN_SEED=true` on API and redeploy once (if seed runs on cold start — check API bootstrap).

## Verify after deploy

```bash
curl -s https://drchamber-api.vercel.app/api/health | jq .
curl -s https://drchamber.vercel.app/health | jq .

curl -s -X POST https://drchamber.vercel.app/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"phone":"01711042309","password":"demo1234","role":"doctor"}' | jq .
```

Expect `accessToken` in response. Demo users exist after seed.

## Demo logins (after seed)

| Role | Phone | Password |
|------|-------|----------|
| Doctor | `01711042309` | `demo1234` |
| Assistant | `01816552091` | `demo1234` org `popular-diagnostics` |
| Patient | `01711042309` | `demo1234` |

## Redeploy

```bash
git push origin main
```

Both Vercel projects should auto-deploy from GitHub `evanmahmud/drchamber`.
