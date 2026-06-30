#!/usr/bin/env bash
# Create auth_otps table on production Postgres (fixes OTP verify on Vercel serverless).
# Uses Supabase DIRECT_URL / DATABASE_URL from Vercel drchamber-api.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/.env.vercel.production"
SQL="$ROOT/packages/db/prisma/migrations/20250629000000_auth_otps/migration.sql"

cd "$ROOT"

echo "Pulling production env from Vercel (drchamber-api)…"
vercel env pull "$ENV_FILE" --environment=production --yes

set -a
# shellcheck disable=SC1091
source "$ENV_FILE"
set +a

DB_URL="${DIRECT_URL:-${DATABASE_URL:-}}"
if [[ -z "$DB_URL" ]]; then
  echo ""
  echo "ERROR: DIRECT_URL and DATABASE_URL are both empty on Vercel."
  echo ""
  echo "Do this manually in Supabase:"
  echo "  1. Supabase Dashboard → your project → SQL Editor"
  echo "  2. Paste and run:"
  echo ""
  cat "$SQL"
  echo ""
  echo "Or add connection strings to Vercel → drchamber-api → Environment Variables:"
  echo "  DATABASE_URL  = Supabase → Settings → Database → Connection string (pooler)"
  echo "  DIRECT_URL    = Supabase → Settings → Database → Direct connection"
  rm -f "$ENV_FILE"
  exit 1
fi

echo "Creating auth_otps table on production DB…"
DATABASE_URL="$DB_URL" npx prisma db execute --file "$SQL" --schema packages/db/prisma/schema.prisma

rm -f "$ENV_FILE"
echo "Done. OTP codes will persist across API requests."
echo "Tip: redeploy API if needed: cd backend && vercel deploy --prod --yes"
