# 01 — Architecture

## Overview

Connected Care backend is a **multi-tenant SaaS** API that replaces `@connected-care/mock-data`. All portals (doctor, assistant, patient, admin) and public pages consume REST + WebSocket endpoints. Copy, theme, and operational settings are **CMS-driven** so changes do not require frontend deploys.

## Stack

| Layer | Technology |
|-------|------------|
| Runtime | Node.js 20+ |
| Language | TypeScript 5.4+ |
| HTTP | Fastify 4 |
| WebSocket | `@fastify/websocket` |
| ORM | Prisma 5 |
| Database | PostgreSQL 16 |
| Cache / pub-sub | Redis 7 |
| Object storage | MinIO (S3-compatible) |
| Validation | Zod 3 |
| Auth | JWT (access) + Redis OTP challenges |

## Monorepo layout

```
backend/
├── apps/
│   └── api/                 # HTTP + WebSocket server
├── packages/
│   ├── db/                  # Prisma schema, client, migrations
│   ├── cms/                 # Content key registry, seed scripts
│   └── shared/              # Zod schemas, env, utilities
├── docs/                    # Design documentation
├── design/                  # Pointer to Canvas artifact
├── docker-compose.yml       # Postgres, Redis, MinIO
└── package.json
```

Root `package.json` workspaces include `backend/apps/*` and `backend/packages/*`.

## Services

### API gateway (`apps/api`)

- Registers routes under `/api/v1`
- Tenant middleware: extracts `orgId` from JWT, attaches to request context
- Role middleware: `doctor`, `assistant`, `admin`, `patient`
- Permission middleware: assistant `PermissionKey` checks per route

### Auth service

- `POST /auth/otp/send` — stores 6-digit code in Redis (5 min TTL)
- `POST /auth/otp/verify` — validates code, issues JWT
- `POST /auth/login` — phone + password (bcrypt)
- Demo seed: phone `01711042309`, OTP `123456`, password `demo1234`

### CMS service

- Content resolution: `tenant override → org default → platform default`
- Theme JSON mapped to CSS variables from `tokens.css`
- Versioned publishes for audit trail

### Realtime

- Channel: `org:{orgId}:chamber:{chamberId}:queue`
- Events: `queue.updated`, `patient.called`, `patient.completed`
- Redis pub/sub fan-out to WebSocket connections

## Deployment sketch

```
                    ┌─────────────┐
   Browser/PWA ───►│  CDN / Vite │
                    └──────┬──────┘
                           │ HTTPS
                    ┌──────▼──────┐
                    │  API (Fastify)│◄──► Redis
                    └──────┬──────┘
                           │
              ┌────────────┼────────────┐
              ▼            ▼            ▼
         PostgreSQL     MinIO      SMS (future)
```

## Environment variables

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | PostgreSQL connection |
| `REDIS_URL` | OTP + pub/sub |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Report/Rx storage |
| `JWT_SECRET` | Token signing |
| `PORT` | API port (default 3000) |

## Shared types

`@connected-care/types` (frontend package) is the contract for API responses. Backend validates with Zod schemas in `@connected-care/backend-shared` that mirror those types.
