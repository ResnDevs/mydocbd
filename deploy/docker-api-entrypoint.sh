#!/bin/sh
set -e

echo "[api] waiting for postgres..."
until nc -z "${DB_HOST:-postgres}" "${DB_PORT:-5432}"; do
  sleep 2
done

echo "[api] applying schema..."
cd /app/backend/packages/db
if [ "${PRISMA_MODE:-migrate}" = "push" ]; then
  npx prisma db push --accept-data-loss
else
  npx prisma migrate deploy
fi

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "[api] seeding database..."
  npx tsx prisma/seed.ts
fi

echo "[api] starting server..."
cd /app/backend/apps/api
exec npx tsx src/index.ts
