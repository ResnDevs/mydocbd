# Connected Care — All Portals (Kotlin Android)

Login-first Android app: opens **web login** (`/login?app=android`) with **Need blood** emergency links, then loads the correct portal automatically after sign-in.

- **Package:** `health.connectedcare`
- **Web:** `https://drchamber.vercel.app`
- **API:** `https://drchamber-api.vercel.app/api/v1`

## Build shareable test APK

```bash
cd "/Users/m3air/Downloads/Cursor/Doctors Chamber"
npm run mobile:all:build:android
```

Output: `releases/Connected-Care-All-Portals.apk`

Install:

```bash
/Users/m3air/Library/Android/sdk/platform-tools/adb install -r releases/Connected-Care-All-Portals.apk
```

## Google Play release AAB

1. Copy `android/keystore.properties.example` → `android/keystore.properties`
2. Generate upload keystore (once):

```bash
cd mobile/connected-care-android/android
keytool -genkey -v -keystore connected-care-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias connected-care -storepass YOUR_PASSWORD -keypass YOUR_PASSWORD -dname "CN=Connected Care, OU=Mobile, O=Connected Care, L=Dhaka, C=BD"
```

3. Fill `keystore.properties` with your passwords
4. Build:

```bash
npm run mobile:all:bundle:android
```

Output: `releases/Connected-Care-All-Portals.aab` — upload to Google Play Console.

## Open in Android Studio

```bash
npm run mobile:all:android
```

## Web changes required

Android UI fixes live in `frontend/packages/ui/src/theme/android-app.css` and `LoginPage.tsx` (`app=android`). **Deploy web to Vercel** so the WebView loads updated login + mobile CSS.

## Firebase (PNV + FCM)

Phone sign-in and **Create account** use **Firebase Phone Number Verification** (carrier verify) on Android — not SMS OTP in production.

1. Firebase Console → project `doctor-d2a55` → add Android app `health.connectedcare`
2. Download `google-services.json` → `android/app/google-services.json`
3. Enable Phone Number Verification in Firebase; copy the **test session token** (7-day) for dev builds
4. API env (Vercel): `FIREBASE_PROJECT_NUMBER`, `FIREBASE_PROJECT_ID`, `FIREBASE_PNV_TEST_TOKEN`

The WebView injects `window.__CC_FIREBASE_PNV__` via `CcAndroid` in `AppWebViewActivity`. Rebuild the APK after changing native Firebase code.

## Play Console checklist

- App icon 512×512, feature graphic, phone screenshots
- Privacy policy URL
- Content rating questionnaire
- Upload `Connected-Care-All-Portals.aab`

### Debug SHA-1 (Firebase Console)

Add this fingerprint for local/debug builds:

`CD:55:25:1E:F5:3A:DA:D0:BB:E3:C0:CD:14:30:66:10:C4:FA:31:B0`
