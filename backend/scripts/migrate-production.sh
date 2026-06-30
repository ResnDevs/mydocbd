#!/usr/bin/env bash
# Run Prisma migrations against the **production** Postgres (Vercel drchamber-api).
# Does NOT use backend/.env localhost — pulls DATABASE_URL from Vercel.
#
# If this fails with "DATABASE_URL is empty", your DB is likely Supabase/Neon linked
# only inside Vercel runtime. Either:
#   A) Supabase Dashboard → SQL → run packages/db/prisma/migrations/20250629000000_auth_otps/migration.sql
#   B) Copy DATABASE_URL from Supabase → Vercel drchamber-api → Environment Variables
#
# Note: The API also auto-creates auth_otps on startup (no manual migrate required).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$ROOT/.env.migrate.tmp"
cd "$ROOT"

echo "Pulling production env from Vercel (drchamber-api)…"
vercel env pull "$TMP" --environment=production --yes

DATABASE_URL="$(grep '^DATABASE_URL=' "$TMP" | cut -d= -f2- | tr -d '"' | tr -d "'")"
if [ -z "$DATABASE_URL" ]; then
  echo "ERROR: DATABASE_URL is empty in Vercel production."
  echo "Set it in: https://vercel.com → drchamber-api → Settings → Environment Variables"
  rm -f "$TMP"
  exit 1
fi

export DATABASE_URL
echo "Running prisma migrate deploy (production DB)…"
npx prisma migrate deploy --schema packages/db/prisma/schema.prisma

rm -f "$TMP"
echo "Done. auth_otps table should exist — OTP verify will work on serverless."
