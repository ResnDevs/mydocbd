# Patient app — Android & iOS (Capacitor)

Wrap the patient PWA as a native store app with FCM push notifications and Firebase Phone Number Verification (Android).

## Prerequisites

- Node.js 20+
- **Android:** Android Studio, JDK 17+ (JDK 25 works with Gradle 8.14.4+), Android SDK, Android SDK
- **iOS:** Xcode 15+ (macOS only)
- Firebase project with Cloud Messaging enabled
- FCM service account configured in Backend → Push (`/backend/push`)

## One-time setup

```bash
# From repo root
npm install

cd frontend/apps/patient-pwa

# Build web assets for Capacitor (relative asset paths + production API)
VITE_API_URL=https://drchamber-api.vercel.app/api/v1 npm run build:mobile

# Add native projects (first time only)
npx cap add android
npx cap add ios

# Sync web build into native shells
npm run cap:sync
```

`google-services.json` is committed at `android/app/google-services.json` (package `health.connectedcare.patient`, Firebase project `doctor-d2a55`).

## Firebase configuration

### Android

1. Firebase Console → Android app → package `health.connectedcare.patient`
2. `google-services.json` lives at `android/app/google-services.json` (copied from repo root)
3. Root `android/build.gradle` applies the Google services plugin; app module includes Firebase BOM + `firebase-pnv`

### iOS

1. Firebase Console → Add iOS app → bundle ID `health.connectedcare.patient`
2. Download `GoogleService-Info.plist` → add to Xcode project under `App/App/`
3. Enable **Push Notifications** capability in Xcode → Signing & Capabilities
4. Upload APNs key to Firebase

## Build & run

```bash
# From patient-pwa after code changes:
VITE_API_URL=https://drchamber-api.vercel.app/api/v1 npm run build:mobile
npm run cap:sync

npm run cap:android   # opens Android Studio
npm run cap:ios       # opens Xcode
```

**Important:** Set `VITE_API_URL` to the **direct API** at build time — the native shell has no Vite dev proxy. Production: `https://drchamber-api.vercel.app/api/v1` (the API auto-allows Capacitor origins `https://localhost`).

### Debug APK (command line)

```bash
# From repo root (build + sync + assemble debug APK)
npm run mobile:build:android

# Or manually:
cd frontend/apps/patient-pwa/android
./gradlew assembleDebug
```

Debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`

Install on a connected device:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

## App UI

The native app uses **DesktopPage** (mobile-optimized layout with bottom nav) — not the PhoneShell demo. Unauthenticated users are redirected to `/login` (phone + password, optional Firebase PNV on Android).

## Firebase Phone Number Verification (Android)

Carrier-based sign-in via Firebase PNV (no SMS OTP on supported Android devices).

1. Firebase Console → **Phone verification** → **Testing** → generate test session token (7-day TTL).
2. Set on API (Vercel env): `FIREBASE_PROJECT_NUMBER`, `FIREBASE_PROJECT_ID`, `FIREBASE_PNV_TEST_TOKEN`.
3. Remove `DEMO_OTP` from production (demo code `123456` must not work when PNV is enabled).
4. Plugin `@connected-care/capacitor-firebase-pnv` is included — run `npm run cap:sync` after `cap add android`.
5. In app: **Verify with Firebase (carrier)** on login → JWT → `POST /auth/pnv/login`.

Test mode returns a synthetic phone number; register an account with that number or use production SIM.

## Push token flow

1. Patient logs in → `registerAllPatientPush()` runs
2. On native: Capacitor requests permission → FCM token → `POST /me/push-token` with `platform: android|ios`
3. Backend delivers via FCM HTTP v1 (service account JSON in Backend Console)

## Dev live reload (optional)

Uncomment in `capacitor.config.ts`:

```ts
server: {
  url: 'http://YOUR_LAN_IP:5174',
  cleartext: true,
},
```

Run `npm run dev` in patient-pwa, then `npx cap run android`.

## Repo root shortcuts

```bash
npm run mobile:sync           # build:mobile + cap sync
npm run mobile:android        # open Android Studio
npm run mobile:ios            # open Xcode
npm run mobile:build:android  # build + sync + assembleDebug
```

## Custom WebView shells

If not using Capacitor, call from your native code after login:

```javascript
window.__CC_onNativePushToken(fcmToken, 'android'); // or 'ios'
```
