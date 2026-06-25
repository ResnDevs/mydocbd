# Patient app — Android & iOS (Capacitor)

Wrap the patient PWA as a native store app with FCM push notifications.

## Prerequisites

- Node.js 20+
- **Android:** Android Studio, JDK 17
- **iOS:** Xcode 15+ (macOS only)
- Firebase project with Cloud Messaging enabled
- FCM service account configured in Backend → Push (`/backend/push`)

## One-time setup

```bash
cd frontend/apps/patient-pwa

# Install deps (from repo root: npm install)
npm install

# Build web assets for Capacitor (relative asset paths)
VITE_API_URL=https://api.yourclinic.com/api/v1 npm run build:mobile

# Add native projects (first time only)
npx cap add android
npx cap add ios

# Sync web build into native shells
npm run cap:sync
```

## Firebase configuration

### Android

1. Firebase Console → Add Android app → package `health.connectedcare.patient`
2. Download `google-services.json` → `android/app/google-services.json`
3. Ensure `android/build.gradle` includes Google services plugin (Capacitor template adds this)

### iOS

1. Firebase Console → Add iOS app → bundle ID `health.connectedcare.patient`
2. Download `GoogleService-Info.plist` → add to Xcode project under `App/App/`
3. Enable **Push Notifications** capability in Xcode → Signing & Capabilities
4. Upload APNs key to Firebase

## Build & run

```bash
# From patient-pwa after code changes:
VITE_API_URL=https://api.yourclinic.com/api/v1 npm run build:mobile
npm run cap:sync

npm run cap:android   # opens Android Studio
npm run cap:ios       # opens Xcode
```

**Important:** Set `VITE_API_URL` to your production API at build time — the native shell has no Vite dev proxy.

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
npm run mobile:sync    # build:mobile + cap sync
npm run mobile:android
npm run mobile:ios
```

## Custom WebView shells

If not using Capacitor, call from your native code after login:

```javascript
window.__CC_onNativePushToken(fcmToken, 'android'); // or 'ios'
```
