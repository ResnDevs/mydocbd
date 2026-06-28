# Patient Android releases

Build a fresh installable APK from the repo root:

```bash
npm run mobile:build:android
cp frontend/apps/patient-pwa/android/app/build/outputs/apk/debug/app-debug.apk releases/Connected-Care-Patient.apk
```

Install on a connected device:

```bash
adb install -r releases/Connected-Care-Patient.apk
```
