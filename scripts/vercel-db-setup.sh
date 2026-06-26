#!/usr/bin/env bash
# One-time / CI: migrate + seed Supabase using Vercel env (DIRECT_URL for migrations).
set -euo pipefail
cd "$(dirname "$0")/../backend"

echo "Pulling production env from Vercel (drchamber-api)…"
vercel env pull .env.vercel.production --environment=production --yes

set -a
# shellcheck disable=SC1091
source .env.vercel.production
set +a

SCHEMA=packages/db/prisma/schema.prisma

if [[ -n "${DIRECT_URL:-}" ]]; then
  echo "Running migrations via DIRECT_URL…"
  DATABASE_URL="$DIRECT_URL" npx prisma migrate deploy --schema "$SCHEMA"
else
  echo "Running migrations via DATABASE_URL…"
  npx prisma migrate deploy --schema "$SCHEMA"
fi

echo "Seeding demo data…"
npx tsx packages/db/prisma/seed.ts

echo "Done. Redeploy API if needed: cd backend && vercel deploy --prod --yes"
