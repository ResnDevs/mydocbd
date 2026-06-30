# Connected Care — Backend API

<p>
  <img src="https://img.shields.io/badge/Runtime-Node.js%2018+-339933?style=flat-square" />
  <img src="https://img.shields.io/badge/Framework-Fastify%205-00C994?style=flat-square" />
  <img src="https://img.shields.io/badge/ORM-Prisma-2D3748?style=flat-square" />
  <img src="https://img.shields.io/badge/Language-TypeScript%20Strict-3178C6?style=flat-square" />
  <img src="https://img.shields.io/badge/Database-PostgreSQL-316192?style=flat-square" />
  <img src="https://img.shields.io/badge/Cache-Redis-DC382D?style=flat-square" />
</p>

Multi-tenant Fastify API serving 8 portals with 200+ endpoints, real-time WebSocket queue, drug catalog, AI assistant, and full Bangladesh payment gateway integration.

---

## Quick Start

```bash
cp apps/api/.env.example apps/api/.env
# Edit .env (see Environment Variables section)

docker compose up -d postgres
pnpm install
pnpm db:push      # apply schema to dev DB
pnpm db:seed      # seed demo data
pnpm dev:api      # http://localhost:3001
```

---

## Project Structure

```
backend/
├── apps/
│   └── api/src/
│       ├── index.ts          # Server bootstrap, plugins, routes
│       ├── routes/           # 29 route files
│       ├── services/         # Business logic (auth, queue, billing…)
│       ├── lib/              # Redis, CORS, security headers, DDoS, brute-force
│       └── plugins/          # Fastify plugins (auth guard, IP block)
└── packages/
    ├── db/
    │   └── prisma/
    │       ├── schema.prisma  # Database schema
    │       ├── migrations/    # SQL migration history
    │       └── seed.ts        # Demo data seeder
    └── shared/
        ├── src/env.ts         # Typed environment variables (Zod)
        └── src/schemas.ts     # Shared Zod request/response schemas
```

---

## Route Inventory (200+ endpoints)

| Prefix | File | Description |
|---|---|---|
| `/auth/*` | auth.ts | Login, OTP, register, password, 2FA, sessions |
| `/me/*` | me.ts | Current user profile, preferences, contact update |
| `/patients/*` | patients.ts | Patient CRUD, health records, vitals, history |
| `/queue/*` | queue.ts | Chamber queue state, check-in, call next |
| `/prescriptions/*` | prescriptions.ts | Issue, void, view, share, PDF |
| `/appointments/*` | appointments.ts | Book, confirm, cancel, reschedule |
| `/drugs/*` | drugs.ts | Drug catalog search, org-specific drugs |
| `/billing/*` | billing.ts, payments.ts | Invoices, payment gateways, receipts |
| `/admin/*` | admin-mgmt.ts | Admin org management |
| `/platform/*` | platform.ts | Platform admin — all orgs, all users |
| `/blood/*` | blood-support.ts | Donors, emergency requests |
| `/ai/*` | ai.ts | Claude AI clinical assistant |
| `/desk/*` | desk.ts | Assistant desk operations |
| `/org/*` | org.ts | Org owner portal |
| `/cms/*` | cms.ts | CMS content, theme, FAQ, settings |
| `/setup/*` | setup.ts | Organization onboarding |
| `/ws/queue` | index.ts | WebSocket live queue (JWT-authenticated) |
| `/health` | index.ts | System health check |

---

## Security Architecture

All security fixes applied and verified:

| Concern | Solution |
|---|---|
| Plaintext passwords | `passwordPlain` column removed from schema + migration |
| Weak OTP entropy | `crypto.randomInt(100000, 1000000)` (CSPRNG) |
| Bcrypt cost | Cost factor 12 |
| Auth brute-force | `lib/brute-force.ts` — 10 failures → 30-min IP block |
| DDoS | `lib/ddos-protection.ts` — 500 req/min → 5-min IP block |
| Registration abuse | `authLimit` (5/min) applied to all `/auth/register/*` routes |
| WebSocket auth | JWT verified via `api.jwt.verify(token)` before queue sub |
| CORS wildcard | Strict allowlist; wildcard blocked in production |
| Security headers | CSP, HSTS 2yr+preload, X-Frame-Options, nosniff, XSS-Protection |
| Request ID | `X-Request-Id` on every request (audit traceability) |
| IP blocking plugin | `plugins/ip-block.ts` — preHandler on all `/auth/` routes |

---

## Environment Variables

```bash
# Required
POSTGRES_URL=postgresql://user:pass@host:5432/dbname
JWT_SECRET=<openssl rand -base64 48>        # 64+ chars
PUBLIC_WEB_URL=https://your-domain.com
NODE_ENV=production                         # or development

# CORS (no wildcard in prod)
CORS_ORIGIN=https://your-domain.com,https://app.your-domain.com

# Redis (optional — graceful degradation without it)
REDIS_URL=redis://...

# Demo mode (leave empty in production)
DEMO_OTP=

# Platform admin restriction
BACKEND_IP_ALLOWLIST=x.x.x.x              # comma-separated IPs

# SMS
SMS_PROVIDER=infobip                        # infobip | twilio | custom
INFOBIP_API_KEY=...
INFOBIP_BASE_URL=...
INFOBIP_SENDER=ConnectedCare

# Email
SMTP_HOST=... SMTP_PORT=587 SMTP_USER=... SMTP_PASS=...

# Storage
STORAGE_PROVIDER=s3                         # s3 | r2 | local
AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... AWS_S3_BUCKET=...

# Firebase (for push + phone verification)
FIREBASE_PROJECT_ID=...
FIREBASE_CLIENT_EMAIL=...
FIREBASE_PRIVATE_KEY=...

# AI
ANTHROPIC_API_KEY=sk-ant-...

# Payment (Bangladesh gateways)
BKASH_APP_KEY=... BKASH_APP_SECRET=... BKASH_USERNAME=... BKASH_PASSWORD=...
SSLCOMMERZ_STORE_ID=... SSLCOMMERZ_STORE_PASS=...
```

Full reference: [`apps/api/.env.example`](apps/api/.env.example)

---

## Database

```bash
# Apply all pending migrations
pnpm prisma migrate deploy

# Reset dev database
pnpm prisma migrate reset

# Open Prisma Studio
pnpm prisma studio

# Generate Prisma client after schema change
pnpm prisma generate
```

Key models: `User`, `Organization`, `DoctorProfile`, `PatientProfile`, `Chamber`, `Queue`, `Prescription`, `Drug`, `Appointment`, `LoginLog`, `AuditLog`, `BloodDonor`, `BloodRequest`

---

## Deployment

API deploys to Vercel as serverless functions via `vercel.json`.

```bash
# Deploy to production
vercel --prod

# Environment variables — set via Vercel dashboard or CLI
vercel env add JWT_SECRET production
```

Database: Supabase PostgreSQL (managed). Redis: Upstash.

---

## Development Scripts

```bash
pnpm dev:api          # Start API with hot reload
pnpm build            # TypeScript compile
pnpm typecheck        # Type check without emit
pnpm lint             # ESLint
pnpm db:push          # Push schema to dev DB (no migration file)
pnpm db:seed          # Seed demo data
pnpm db:studio        # Open Prisma Studio
```
