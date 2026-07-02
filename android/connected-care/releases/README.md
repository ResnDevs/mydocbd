# Connected Care — Native Android Release Artifacts

| Field | Value |
|-------|-------|
| Version | 1.3.0 (versionCode 4) |
| Package / applicationId | `health.connectedcare.nativeapp` |
| minSdk / targetSdk / compileSdk | 26 / 35 / 35 |
| API backend | `https://drchamber-api.vercel.app/api/v1` |
| Signing | V1+V2, release keystore (CN=Connected Care, O=Connected Care Health, C=BD) |
| Build type | R8 minify + resource shrink + proguard keep rules |

## Files

- `ConnectedCare-v1.3.0-release.apk` — signed release APK (sideload / direct install)
- `ConnectedCare-v1.3.0-release.aab` — signed Android App Bundle (Play Store upload)

## Feature parity (F1–F6, all live-verified, R8-clean)

Full web/webshell parity across every portal:
- **F1** — Light/Dark/System theme toggle (default Light) + shared Settings/Help on all portals
- **F2 Doctor** — Messages, Drug Search, Follow-ups, Analytics, My Assistants, My Chambers, AI Chat, Profile, Subscription, Help
- **F3 Patient** — History, Health tools (vitals/reminders/refills), Family, Ask AI, Need blood?, Help
- **F4 Assistant** — Register Patient, Appointments, Messages, Upload Reports (file-picker multipart), Help
- **F5 Org+Admin** — Org Help; Admin Doctors/Prescriptions/Analytics/Reviews/Feature flags/Help
- **F6 Backend** — Doctors (cross-org), Plans, Integrations, Blood donors, Feature flags, Backups, Help

**v1.2.0:** Firebase Phone Number Verification wired (google-services.json registered for
`health.connectedcare.nativeapp` in project `doctor-d2a55`, both SHA-1s attached).
Login → Code tab → "Verify my number & sign in" runs carrier verify → POST /auth/pnv/login;
falls back to SMS OTP when unavailable. Emulator shows the expected API_UNAVAILABLE fallback —
final carrier verify needs a real device with a SIM.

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
