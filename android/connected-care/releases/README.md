# Connected Care — Native Android Release Artifacts

| Field | Value |
|-------|-------|
| Version | 1.3.0 (versionCode 4) |
| Package / applicationId | `health.connectedcare.nativeapp` |
| minSdk / targetSdk / compileSdk | 26 / 35 / 35 |
| API backend | `https://drchamber-api.vercel.app/api/v1` |
| Signing | V1+V2, release keystore (CN=Connected Care, O=Connected Care Health, C=BD) |
| Build type | R8 minify + resource shrink + proguard keep rules |
| Firebase | project `doctor-d2a55`, Android app `health.connectedcare.nativeapp` (PNV wired) |

## Files
- `ConnectedCare-v1.3.0-release.apk` — signed release APK (sideload / direct install)
- `ConnectedCare-v1.3.0-release.aab` — signed Android App Bundle (Play Store upload)

## What's new in 1.3.0 — full feature parity + fixes
- **Theme fix:** `forceDarkAllowed=false` (values + values-v29) — OEM/system dark
  mode no longer inverts the light app. In-app Light/Dark/System toggle owns theming.
- **JSON hardening:** `ApiJson` now `coerceInputValues`/`isLenient`/`explicitNulls=false`;
  serialization errors surface a friendly message instead of "can't connect".
- **Auth-screen parity:** register has confirm-password + show/hide, district, area,
  blood-donor, terms; login has show/hide password.
- **Firebase PNV:** carrier-verified SMS-code sign-in wired (`firebase-pnv` 16.1.1,
  conditional google-services plugin). Real-SIM verify.
- **Feature actions (were view-only):** driven by a mechanized web-vs-native endpoint
  audit (`docs/superpowers/plans/2026-07-03-native-feature-gap-audit.md`). Now wired:
  - Backend: org create/subscription/delete, plans create/edit, add staff, payment
    refund, backups run, doctor subscription, feature-flag toggles, integration tests,
    AI model, broadcast, SMS templates, cross-org Rx void/resend, patient delete/purge,
    notifications read, user suspend/reset-pw/delete (verified live).
  - Admin: add/suspend/delete doctor, chambers CRUD, medicine catalog add/delete,
    org settings edit, feature flags.
  - Shared: change password (every portal Settings).
  - Org: add doctor + chamber. Doctor: subscription pay (gateway Custom Tab).

## Rebuild
```bash
cd android/connected-care
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
./gradlew :app:assembleRelease :app:bundleRelease
```
Signing reads gitignored `keystore.properties`; `app/google-services.json` enables
Firebase. Neither is committed.

## QC (signed R8 release, emulator API 35, system-dark ON)
Theme stayed light (force-dark blocked). Backend Users loaded live with plaintext
`pw:` + per-user Suspend/Reset-pw/Delete; a live Suspend→Activate round-trip against
production succeeded (`PATCH /platform/users/:id`). Password login works all 6 roles.
