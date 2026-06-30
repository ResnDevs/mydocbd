# Connected Care — Native Android (Jetpack Compose)

Fully **native** Android app (no WebView). Multi-module Compose + Material 3, MVVM, Hilt, Retrofit. Parallels the approved iOS SwiftUI app and connects to the same backend.

- **Package / applicationId:** `health.connectedcare.app` (coexists with `health.connectedcare` and `health.connectedcare.patient`)
- **Backend API:** `https://drchamber-api.vercel.app/api/v1` (unchanged)
- **Min/Target SDK:** 26 / 35 · **Spec:** `docs/superpowers/specs/2026-06-30-android-native-compose-design.md` · **Plan:** `docs/superpowers/plans/2026-06-30-android-native-p0-foundation.md`

> `native` is a reserved Java keyword, so the package is `health.connectedcare.app`, not `…native` — only the directory is named `connected-care-native`.

## Build requirements

- **JDK 21** — use Android Studio's bundled JBR (do **not** use a JDK 25 from Homebrew, AGP rejects it):
  ```bash
  export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
  ```
- Android SDK at `/Users/m3air/Library/Android/sdk` (platforms 34/35 installed). `local.properties` points to it (git-ignored).
- Gradle is provided by the wrapper (8.14.4) — no system Gradle needed.

## Build commands

From the **repo root** (npm scripts, recommended):

| Output | Command | Result |
|--------|---------|--------|
| Debug APK | `npm run native:android:debug` | `releases/Connected-Care-Native-debug.apk` |
| Release APK (signed) | `npm run native:android:apk` | `releases/Connected-Care-Native.apk` |
| Release AAB (Play) | `npm run native:android:aab` | `releases/Connected-Care-Native.aab` |
| Unit tests | `npm run native:android:test` | all modules |
| Open in Studio | `npm run native:android` | — |

Or directly with Gradle from `android/connected-care-native/`:
```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
./gradlew :app:assembleDebug      # debug APK
./gradlew :app:assembleRelease    # signed release APK (needs keystore.properties)
./gradlew :app:bundleRelease      # signed release AAB (needs keystore.properties)
./gradlew testDebugUnitTest       # unit tests
```

Install on a device/emulator:
```bash
/Users/m3air/Library/Android/sdk/platform-tools/adb install -r releases/Connected-Care-Native.apk
```

## Signing (release)

Release builds are signed from `keystore.properties` (git-ignored). If it's absent, release builds are produced **unsigned** (the signing config is conditional) — fine for CI compile checks, but Play needs a signed AAB.

**Generate your own upload keystore for production** (do not reuse a key whose password lives in a repo):
```bash
cd android/connected-care-native
keytool -genkeypair -v -keystore connected-care-upload.jks -alias connected-care \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Connected Care, OU=Mobile, O=Connected Care, L=Dhaka, C=BD"
cp keystore.properties.example keystore.properties   # then fill in your passwords
```
Whoever holds this key controls all future updates of the app on Google Play. Keep it and its password secret and backed up. Consider enabling **Play App Signing** (Google holds the app signing key; you keep only the upload key).

### SHA-1 / SHA-256 (Firebase PNV + FCM, Play App Signing)
List your key's fingerprints and register them in Firebase project `doctor-d2a55` (and Play):
```bash
keytool -list -v -keystore connected-care-upload.jks -alias connected-care
```

## Google Play upload format

Upload the **AAB** (`releases/Connected-Care-Native.aab`) to Play Console (AAB is required; Play generates per-device APKs).

Store-listing assets and questionnaire answers live in `play/` (Fastlane-`supply` compatible):
```
play/
  listings/en-US/{title,short-description,full-description}.txt
  listings/bn-BD/{title,short-description,full-description}.txt
  release-notes/en-US/default.txt
  graphics/                 # icon 512×512, feature graphic 1024×500, phone + tablet screenshots
  data-safety.md            # answers for the Data Safety form
  content-rating.md         # IARC questionnaire answers
  privacy-policy-url.txt
  review-account.md         # demo login + steps for the Google reviewer
```

Play Console checklist:
- Upload `Connected-Care-Native.aab`, bump `versionCode` each upload (`app/build.gradle.kts`).
- App icon 512×512, feature graphic 1024×500, ≥2 phone screenshots, 7" + 10" tablet screenshots.
- Privacy policy URL · Data Safety form · Content rating (IARC) · Target audience · Health apps declaration.
- App access: provide a demo account (reviewers can't carrier-verify phone) — see `play/review-account.md`.

## Push notifications (FCM) — enable

FCM code ships but is **inert until** a `google-services.json` for `health.connectedcare.app` is added:
1. Firebase console → project `doctor-d2a55` → add Android app `health.connectedcare.app` (+ debug suffix `.debug` if testing debug builds). Register the keystore SHA-1/SHA-256 (see above).
2. Download `google-services.json` → `app/google-services.json` (git-ignored).
3. In `app/build.gradle.kts` add `id("com.google.gms.google-services")` and in root add the classpath/plugin `com.google.gms:google-services`.
4. Rebuild. `CloudMessagingService` then receives tokens (→ `POST /me/push-token`) and messages; tap routes via `screen` extra into `DeepLinkBus`.

## Deep links / App Links

- Custom scheme `health.connectedcare.app://…` (payment callbacks, push) and `https://drchamber.vercel.app/*` App Links are declared in the manifest.
- To auto-verify the https links, host `/.well-known/assetlinks.json` on `drchamber.vercel.app` with this app's package + signing SHA-256.
- Incoming links land in `MainActivity` → `DeepLinkBus`; nested portal routing reads from there.

## Status

**P0 (foundation) complete and building** — multi-module Gradle, design system (tokens + theme + components), networking (Retrofit + auth interceptor + error model), session store (EncryptedSharedPreferences), Hilt DI graph, adaptive scaffold, signed APK/AAB pipeline, Play metadata scaffold. The app currently shows a smoke screen proving theme + DI + network wiring.

Next phases (own plans): **P1** auth + public · **P2** patient + blood · **P3** doctor · **P4** assistant · **P5** admin · **P6** org · **P7** backend · **P8** FCM/deep-links/payments/a11y/tests + final Play assets.
