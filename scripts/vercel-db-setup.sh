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

# Prefer direct connection for migrations (pooler can hang).
MIGRATE_URL="${DIRECT_URL:-${DATABASE_URL:-}}"
RUNTIME_URL="${DATABASE_URL:-${DIRECT_URL:-}}"

if [[ -z "$MIGRATE_URL" ]]; then
  echo "ERROR: Neither DIRECT_URL nor DATABASE_URL is set on Vercel."
  echo "Add Supabase connection strings in drchamber-api → Settings → Environment Variables."
  exit 1
fi

if [[ -z "${DATABASE_URL:-}" && -n "${DIRECT_URL:-}" ]]; then
  echo "DATABASE_URL empty on Vercel — setting from DIRECT_URL for runtime…"
  printf '%s' "$DIRECT_URL" | vercel env add DATABASE_URL production --force 2>/dev/null || true
  export DATABASE_URL="$DIRECT_URL"
fi

echo "Running migrations…"
DATABASE_URL="$MIGRATE_URL" npx prisma migrate deploy --schema "$SCHEMA"

echo "Seeding demo data…"
DATABASE_URL="$RUNTIME_URL" npx tsx packages/db/prisma/seed.ts

echo "Done. Redeploy API: cd backend && vercel deploy --prod --yes"
