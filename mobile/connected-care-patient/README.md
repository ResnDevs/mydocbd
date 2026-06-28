# Connected Care — Patient Android App

Standalone Capacitor project for the **mobile-optimized patient portal** (same `DesktopPage` UI as web `/patient/desktop`).

## Structure

```
mobile/connected-care-patient/
  capacitor.config.ts    → webDir: patient-pwa dist
  android/               → native Android project (Gradle)
  google-services.json   → Firebase (package health.connectedcare.patient)
```

Web UI source: `frontend/apps/patient-pwa/` (shared with web app patient portal).

## Build installable APK

From repo root:

```bash
npm install
npm run mobile:build:android
```

APK output:

```
mobile/connected-care-patient/android/app/build/outputs/apk/debug/app-debug.apk
```

Copy for distribution:

```bash
cp mobile/connected-care-patient/android/app/build/outputs/apk/debug/app-debug.apk releases/Connected-Care-Patient.apk
```

## Open in Android Studio

```bash
npm run mobile:android
```

## API

Production: `https://drchamber-api.vercel.app/api/v1`

Set at build time via `VITE_API_URL` (included in `npm run mobile:build:android`).

## Features (parity with web mobile patient portal)

- Home, Medicines, History, Appointments, Profile (bottom nav)
- Login, Register, Forgot password
- Help & FAQ
- Firebase PNV carrier sign-in (Android)
- Push notifications (FCM)
- Live API data when signed in as patient
