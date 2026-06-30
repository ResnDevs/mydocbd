#!/usr/bin/env bash
# Quick health check for Firebase PNV on production API.
set -euo pipefail
API="${DRCHAMBER_API_URL:-https://drchamber-api.vercel.app}"
STATUS_URL="$API/api/v1/auth/pnv/status"
SESSION_URL="$API/api/v1/auth/pnv/test-session"

pass=0
fail=0

check_json() {
  local label="$1"
  local url="$2"
  local body
  body="$(curl -sf "$url" 2>/dev/null)" || {
    echo "FAIL  $label — request failed ($url)"
    fail=$((fail + 1))
    return
  }
  echo "OK    $label"
  echo "      $body"
  pass=$((pass + 1))
}

echo "Firebase PNV checks → $API"
echo ""

body="$(curl -sf "$STATUS_URL" 2>/dev/null)" || body=""
if [[ -z "$body" ]]; then
  echo "FAIL  GET /auth/pnv/status"
  fail=$((fail + 1))
else
  echo "OK    GET /auth/pnv/status"
  echo "      $body"
  pass=$((pass + 1))
  if echo "$body" | grep -q '"enabled":true' \
    && echo "$body" | grep -q '"testSessionAvailable":true' \
    && echo "$body" | grep -q '"demoOtpActive":false'; then
    echo "      ✓ enabled, testSessionAvailable, demoOtpActive=false"
  else
    echo "FAIL  status JSON missing expected flags"
    fail=$((fail + 1))
  fi
fi

echo ""
session_body="$(curl -sf "$SESSION_URL" 2>/dev/null)" || session_body=""
if [[ -z "$session_body" ]]; then
  echo "FAIL  GET /auth/pnv/test-session (404 or network)"
  fail=$((fail + 1))
elif echo "$session_body" | grep -q 'testSessionToken'; then
  echo "OK    GET /auth/pnv/test-session (returns testSessionToken)"
  pass=$((pass + 1))
else
  echo "FAIL  GET /auth/pnv/test-session — unexpected body: $session_body"
  fail=$((fail + 1))
fi

echo ""
echo "Manual: Firebase Console → Project doctor-d2a55 → Android app health.connectedcare"
echo "        → Add debug SHA-1: CD:55:25:1E:F5:3A:DA:D0:BB:E3:C0:CD:14:30:66:10:C4:FA:31:B0"
echo ""
if [[ "$fail" -eq 0 ]]; then
  echo "Result: PASS ($pass checks)"
  exit 0
else
  echo "Result: FAIL ($fail failed, $pass passed)"
  exit 1
fi
