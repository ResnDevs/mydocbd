# Android releases

## All portals (recommended)

**Login-first app** — all six roles via one sign-in.

| File | Purpose |
|------|---------|
| `Connected-Care-All-Portals.apk` | Share with testers (`adb install -r`) |
| `Connected-Care-All-Portals.aab` | Google Play Console upload |

Rebuild:

```bash
npm run mobile:all:build:android   # debug APK
npm run mobile:all:bundle:android    # release AAB (needs keystore.properties)
```

## Patient-only (legacy Capacitor)

`Connected-Care-Patient.apk` — patient portal only from `mobile/connected-care-patient/`.

```bash
npm run mobile:build:android
```
