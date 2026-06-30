#!/usr/bin/env bash
# One-time: set VITE_FIREBASE_* on the Vercel web project (drchamber).
# Run from repo root after `vercel link` (or set VERCEL_WEB_PROJECT).
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT="${VERCEL_WEB_PROJECT:-drchamber}"

add_env() {
  local name="$1"
  local value="$2"
  echo "→ $name (production) on $PROJECT"
  printf '%s' "$value" | vercel env add "$name" production --yes --force 2>/dev/null \
    || printf '%s' "$value" | vercel env add "$name" production --yes
}

# Connected Care — Firebase Console project doctor-d2a55, Web app "Connected Care"
add_env VITE_FIREBASE_API_KEY "AIzaSyBxT4EUz5Lh5qFOLaGW4ksJNgeCKnYHNtQ"
add_env VITE_FIREBASE_AUTH_DOMAIN "doctor-d2a55.firebaseapp.com"
add_env VITE_FIREBASE_PROJECT_ID "doctor-d2a55"
add_env VITE_FIREBASE_STORAGE_BUCKET "doctor-d2a55.firebasestorage.app"
add_env VITE_FIREBASE_MESSAGING_SENDER_ID "807492693104"
add_env VITE_FIREBASE_APP_ID "1:807492693104:web:8a13e4848f5e2ec6e298b5"
add_env VITE_FIREBASE_MEASUREMENT_ID "G-YG9BJ7XG8R"

echo ""
echo "Done. Redeploy web: vercel --prod --yes"
