# Connected Care — Native Android Release Artifacts

| Field | Value |
|-------|-------|
| Version | 1.0.0 (versionCode 1) |
| Package / applicationId | `health.connectedcare.nativeapp` |
| minSdk / targetSdk / compileSdk | 26 / 35 / 35 |
| API backend | `https://drchamber-api.vercel.app/api/v1` |
| Signing | V1+V2, release keystore (CN=Connected Care, O=Connected Care Health, C=BD) |
| Build type | R8 minify + resource shrink + proguard keep rules |

## Files

- `ConnectedCare-v1.0.0-release.apk` — signed release APK (sideload / direct install)
- `ConnectedCare-v1.0.0-release.aab` — signed Android App Bundle (Play Store upload)

## Rebuild

```bash
cd android/connected-care
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
./gradlew :app:assembleRelease :app:bundleRelease
```

Signing reads `android/connected-care/keystore.properties` (gitignored). Without it the
release still assembles unsigned. The keystore and its passwords are **never** committed.

## QC — verified on emulator (API 35 arm64), signed R8 release build

All 6 roles authenticate against live production and load real data — proving R8
minification preserved kotlinx-serialization serializers and Retrofit interfaces:

| Role | Login | Live data verified |
|------|-------|--------------------|
| Doctor | 01711042309 | Dashboard KPIs (Waiting/Patients/Pending) |
| Patient | 01710000005 | Home (appointments + medicines, profile-404 degrades to "?") |
| Assistant | 01816552091 | Dashboard (In queue / Arrived / schedule) |
| Org owner | 01710000001 | Overview (doctors/patients/seats, ৳ billing, subscription) |
| Admin | 01710000002 | Platform overview (patients/prescriptions/doctors, top doctors, activity) |
| Backend admin | 01701077793 | Overview (orgs/users/payments/logins) + Users with plaintext `pw:` field |

Backend production-readiness gate (`npm run check:production-ready`): **productionReady=true**
(JWT strong, demo-OTP disabled, CORS + HTTPS + platform org configured).
