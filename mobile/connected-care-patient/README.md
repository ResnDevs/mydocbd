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

## Firebase SDK (Android)

Configured per [Firebase Android setup](https://firebase.google.com/docs/android/setup):

| Item | Location |
|------|----------|
| `google-services.json` | `android/app/google-services.json` |
| Google services plugin **4.5.0** | `android/build.gradle` (classpath) |
| Plugin applied | `android/app/build.gradle` |
| Firebase BoM **34.15.0** | `android/app/build.gradle` |
| SDKs | Analytics, Cloud Messaging (FCM), Phone Number Verification |

Project: `doctor-d2a55` · Package: `health.connectedcare.patient`

After Gradle changes:

```bash
npm run mobile:build:android
npm run mobile:android   # open Android Studio
```

In Android Studio: **File → Sync Project with Gradle Files**, then **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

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
