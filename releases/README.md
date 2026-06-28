# Patient Android releases

## Install

**Latest APK:** `Connected-Care-Patient.apk` (also copied to your Downloads folder when built locally)

```bash
adb install -r releases/Connected-Care-Patient.apk
```

## Rebuild from source

Android project lives in **`mobile/connected-care-patient/`** (separate from the web PWA).

```bash
npm run mobile:build:android
cp mobile/connected-care-patient/android/app/build/outputs/apk/debug/app-debug.apk releases/Connected-Care-Patient.apk
```

## What’s included

Same mobile-optimized patient portal as web `/patient/desktop`:

- Home, Medicines, History, Appointments, Profile
- Sign in, Create account, Forgot password, Help & FAQ
- Firebase carrier sign-in (Android), push notifications
- API: `https://drchamber-api.vercel.app/api/v1`
