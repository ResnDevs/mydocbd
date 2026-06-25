# Connected Care — Backend

Multi-tenant Node.js/TypeScript API with CMS-driven copy, theme, and clinical operations.

## Quick start

```bash
# From repo root (Postgres on port 5433 — avoids conflict with local Postgres on 5432)
docker compose -f backend/docker-compose.yml up -d
cp backend/.env.example backend/.env

npm install
npm run db:push
npm run db:seed
npm run dev:api
```

API: http://localhost:3000/api/v1  
Health: http://localhost:3000/health

## Demo credentials

| Role | Phone | Password | OTP |
|------|-------|----------|-----|
| Doctor | 01711042309 | demo1234 | 123456 |
| Patient | 01711042309 | demo1234 | 123456 |
| Assistant | 01816552091 | demo1234 | 123456 |
| Admin | 01711000000 | demo1234 | 123456 |

Org slug: `popular-diagnostics`

## Design docs

- [Architecture](docs/01-architecture.md)
- [Domain model](docs/02-domain-model.md)
- [API contract](docs/03-api-contract.md)
- [Flows](docs/04-flows.md)
- [CMS & i18n](docs/05-cms-and-i18n.md)
- [Mock migration](docs/06-migration-from-mock.md)
- [Content key registry](docs/07-content-key-registry.md)

Interactive Canvas: see [design/README.md](design/README.md)

## Structure

```
backend/
├── apps/api/          # Fastify HTTP + WebSocket
├── packages/db/       # Prisma schema + seed
├── packages/cms/      # Content flattening + platform keys
├── packages/shared/   # Env, Zod schemas, theme defaults
├── docs/              # Design documentation
└── docker-compose.yml
```
