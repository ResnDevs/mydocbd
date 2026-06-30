# Connected Care Android — Multi-Portal Design

**Date:** 2026-06-10  
**Status:** Implemented (MVP)

## Goal

One Android app giving access to all six web portals with 100% UI/feature parity.

## Architecture

```
Kotlin shell (portal picker + login)
        ↓ POST /auth/login
Production API (drchamber-api.vercel.app)
        ↓ JWT + user
SessionStore (SharedPreferences)
        ↓ inject cc_session / cc_token
WebView → drchamber.vercel.app/{portal home}
```

## Portals

| Portal | loginRole | homePath |
|--------|-----------|----------|
| Patient | patient | /patient/desktop |
| Doctor | doctor | /app/dashboard |
| Assistant | assistant | /desk (+ orgSlug) |
| Organization | org_owner | /org |
| Admin | admin | /admin |
| Backend | backend_admin | /backend |

## Why hybrid (not full native UI)

The web SPA has 100+ screens. WebView + session injection delivers exact parity immediately; native screens can replace high-traffic flows later.

## Location

`mobile/connected-care-android/` — package `health.connectedcare`

Patient-only Capacitor app unchanged at `mobile/connected-care-patient/`.
