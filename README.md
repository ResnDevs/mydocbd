<h1 align="center">
  <br>
  🏥 Connected Care
  <br>
</h1>

<h3 align="center">
  Enterprise clinic management for Bangladesh's healthcare ecosystem
</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Web%20%7C%20Android%20%7C%20PWA-0A5A8A?style=flat-square" />
  <img src="https://img.shields.io/badge/Backend-Fastify%20%2B%20Prisma-00C994?style=flat-square" />
  <img src="https://img.shields.io/badge/Android-Jetpack%20Compose-3DDC84?style=flat-square" />
  <img src="https://img.shields.io/badge/Language-TypeScript%20%7C%20Kotlin-3178C6?style=flat-square" />
  <img src="https://img.shields.io/badge/Database-PostgreSQL-316192?style=flat-square" />
  <img src="https://img.shields.io/badge/Security-OWASP%20Hardened-FF4040?style=flat-square" />
  <img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square" />
</p>

<p align="center">
  <a href="PRD.md">📋 Full PRD</a> •
  <a href="#portals">Portals</a> •
  <a href="#features">Features</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#security">Security</a> •
  <a href="#android">Android</a>
</p>

---

## What is Connected Care?

Connected Care is a **multi-tenant clinic management platform** built for Bangladesh's healthcare market. It covers the entire patient journey — from SMS-based check-in to AI-powered prescriptions — with real-time queue management, a 200k+ drug catalog, bilingual UI, and full billing support for bKash, Nagad, Rocket, and SSLCommerz.

**One platform. 8 portals. Every role covered.**

---

## Portals

| Portal | Role | Key Features |
|---|---|---|
| 🏥 **Patient** | Patients | Appointments, medicines, prescriptions, medical history, vitals, care plan, blood support |
| 👨‍⚕️ **Doctor** | Doctors | Live queue, Rx engine, drug search, analytics, chambers, AI assistant, teleconsult |
| 🖥 **Assistant** | Front desk | Queue check-in, patient registration, billing, appointments |
| ⚙️ **Admin** | Clinic admins | Full org management, analytics, CMS, staff, blood, payments, audit |
| 🏢 **Org Owner** | Clinic owners | Doctor seats, billing, overview |
| 🔧 **Backend** | Platform admins | Multi-org management, feature flags, subscriptions, system health |
| 🩸 **Blood Support** | Public | Donor search, emergency requests, donor registration |
| 🔐 **Auth** | All | OTP, password, 2FA TOTP, Firebase carrier verification |

---

## Features

### Core
- ✅ **OTP-first auth** — SMS + carrier-grade Firebase PNV for `01XXXXXXXXX` numbers
- ✅ **Live queue** — Real-time via WebSocket + Redis pub/sub, JWT-verified connections
- ✅ **Prescription engine** — 200k+ drug catalog, SMS delivery to patients
- ✅ **Teleconsult** — Jitsi JWT-authenticated video consultations
- ✅ **Blood support** — Public donor search + emergency requests
- ✅ **AI clinical assistant** — Claude-powered, grounded on patient record
- ✅ **Bilingual** — English + Bengali (CMS-managed strings)

### Security (OWASP Hardened)
- ✅ **Bcrypt cost-12** — no plaintext password storage (enforced at DB schema level)
- ✅ **CSPRNG OTP** — `crypto.randomInt`, 6 digits, 5-min TTL, deleted after use
- ✅ **2FA (TOTP)** for admin / backend roles
- ✅ **Brute-force protection** — IP block after 10 failed logins (Redis-backed, 30-min)
- ✅ **DDoS mitigation** — 500 req/min burst limit → 5-min block per IP
- ✅ **Rate limiting** — 5 req/min on all auth + registration, 200 req/min global
- ✅ **WebSocket JWT auth** — every queue subscription verified before acceptance
- ✅ **Encrypted token storage** — AES-256-GCM on Android (Android Keystore)
- ✅ **Network Security Config** — HTTPS pinned for API domain (Android)
- ✅ **CSP + HSTS (2yr) + security headers** — full OWASP header set
- ✅ **Audit log** — every staff write action logged with actor + IP + timestamp
- ✅ **FLAG_SECURE** — screenshots blocked on sensitive Android screens

### Integrations
- 💳 **Payments** — bKash, Nagad, Rocket, PortWallet, SSLCommerz
- 📲 **SMS** — InfoBIP, Twilio, custom HTTP gateway
- 📧 **Email** — SMTP, Resend
- 📦 **Storage** — AWS S3, Cloudflare R2
- 🔔 **Push** — Firebase FCM (Android + Web Push VAPID)
- 🤖 **AI** — Anthropic Claude, OpenAI

---

## Quick Start

### Prerequisites
```bash
node >= 18  |  pnpm  |  Docker  |  Java 21 (for Android)
```

### 1. Backend
```bash
cd backend
cp apps/api/.env.example apps/api/.env
# Edit .env: POSTGRES_URL, JWT_SECRET, CORS_ORIGIN, etc.

docker compose up -d postgres
pnpm install
pnpm db:push && pnpm db:seed
pnpm dev:api
# API → http://localhost:3001
```

### 2. Web Frontend
```bash
cd frontend/apps/web
cp .env.example .env
# Set VITE_API_BASE=http://localhost:3001/api/v1
pnpm install && pnpm dev
# Web → http://localhost:5173
```

### 3. Android Native
```bash
cd android/connected-care-native
# Open in Android Studio (Java 21 bundled), sync Gradle, Run
```

### Demo Accounts — password: `demo1234`
| Role | Phone |
|---|---|
| Patient | `01700000001` |
| Doctor | `01700000002` |
| Assistant | `01700000003` |
| Admin | `01700000004` |
| Platform Admin | `01700000005` |

> OTP in dev/demo: set `DEMO_OTP=123456` in `.env`

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    CLIENTS                           │
│  Web (React + Vite)   │  Android Native (Compose)   │
│  Patient PWA          │  Android WebShell (Capacitor)│
└────────────────────────┬────────────────────────────┘
                         │ HTTPS / WSS
┌────────────────────────▼───────────────────────────┐
│            FASTIFY API  (Node.js / TypeScript)      │
│   Auth │ Queue WS │ Prescriptions │ Drug Catalog    │
│   Patients │ Payments │ Blood Support │ AI Chat     │
│   Rate Limit │ JWT Auth │ RBAC │ Audit │ CSP/HSTS  │
└──────────┬──────────────────────────────────────────┘
           │
┌──────────▼──────────┐    ┌──────────────────────┐
│ PostgreSQL (Supabase)│    │   Redis (Upstash)    │
│ Multi-tenant Prisma  │    │ Queue · Rate Limit   │
│ Schema + Migrations  │    │ OTP · Brute-force    │
└─────────────────────┘    └──────────────────────┘
```

### Repository Layout
```
Doctors Chamber/
├── backend/
│   ├── apps/api/src/
│   │   ├── routes/          # 29 route files, 200+ endpoints
│   │   ├── services/        # Business logic
│   │   ├── lib/             # Redis, security, DDoS, CORS
│   │   └── plugins/         # Fastify auth guard, IP block
│   └── packages/
│       ├── db/              # Prisma schema + migrations + seed
│       └── shared/          # Zod schemas, env, utils
├── frontend/
│   ├── apps/web/src/
│   │   └── pages/           # 100+ pages, 8 portals
│   └── apps/patient-pwa/    # Patient-optimised PWA
├── android/
│   └── connected-care-native/ # Kotlin Compose, all 8 portals
├── mobile/
│   └── connected-care-android/ # Capacitor WebShell
└── PRD.md                   # Full product requirements
```

---

## Security

### Backend — Defence in Depth
| Layer | Mechanism |
|---|---|
| Rate limiting | 5/min auth, 200/min global, 500/min DDoS trigger |
| Brute force | 10 failures → 30-min IP block (Redis) |
| Passwords | bcrypt cost-12, `passwordPlain` removed from schema |
| OTP | `crypto.randomInt` (CSPRNG), replay-proof (deleted on use) |
| JWT | HS256, 7-day expiry, enforced 32+ char secret |
| WebSocket | JWT verified before queue subscription |
| 2FA | TOTP RFC 6238, 300s window |
| CORS | Strict allowlist (wildcard blocked in production) |
| Headers | CSP, HSTS 2yr+preload, X-Frame-Options DENY, nosniff |
| Audit | Actor + IP + timestamp on every write |

### Android — Secure by Default
| Layer | Mechanism |
|---|---|
| Token storage | EncryptedSharedPreferences (AES-256-GCM, Keystore) |
| Network | `network_security_config.xml` — HTTPS-only, no cleartext |
| Screenshots | `FLAG_SECURE` on all activities |
| WebView | Debug disabled in release, file access off, Safe Browsing |
| Build | ProGuard/R8 minification + obfuscation |

---

## Android

### Native App (`android/connected-care-native`)
Kotlin Jetpack Compose, Material 3, MVVM + Hilt DI + StateFlow, Retrofit, Firebase PNV + FCM.

**Package:** `health.connectedcare.app` | **Min SDK:** 26 | **Target SDK:** 35

```bash
# Build (Java 21 required)
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
cd android/connected-care-native
./gradlew assembleRelease bundleRelease
```

**Outputs:**
- APK: `app/build/outputs/apk/release/app-release.apk`
- AAB: `app/build/outputs/bundle/release/app-release.aab`

### WebShell App (`mobile/connected-care-android`)
Capacitor wrapper around the production web app with native Firebase PNV bridge.

---

## Deployment

### Vercel (API + Web)
```bash
# Backend
cd backend && vercel --prod

# Frontend  
cd frontend/apps/web && vercel --prod
```

### Database Migration
```bash
cd backend/packages/db
pnpm prisma migrate deploy
```

### Required Production Env Vars
```bash
JWT_SECRET=$(openssl rand -base64 48)   # 64+ chars
CORS_ORIGIN=https://your-domain.com     # no wildcard
NODE_ENV=production
DEMO_OTP=                               # leave empty
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| API | Fastify 5 + TypeScript strict |
| ORM | Prisma + PostgreSQL |
| Cache / PubSub | Redis (Upstash) |
| Web UI | React 18 + Vite + TailwindCSS |
| Android | Kotlin + Jetpack Compose + Hilt + Retrofit |
| Auth | JWT + bcrypt + TOTP + Firebase PNV |
| AI | Anthropic Claude API |
| Deploy | Vercel (serverless) + Supabase |

---

## Documentation

- [📋 PRD.md](PRD.md) — Full product requirements (8 portals, security, roadmap)
- [🔧 backend/README.md](backend/README.md) — API setup, env vars, routes
- [🌐 frontend/README.md](frontend/README.md) — Web app setup
- [📱 android/connected-care-native/README.md](android/connected-care-native/README.md) — Android native setup

---

<p align="center">
  Built for Bangladesh healthcare · Fastify · Prisma · Jetpack Compose
</p>
