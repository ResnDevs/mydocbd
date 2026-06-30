#!/usr/bin/env bash
# Install Connected-Care-All-Portals.apk on a USB/wireless-connected Android device.
# Fixes "zsh: command not found: adb" by using the SDK path directly.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APK="$ROOT/releases/Connected-Care-All-Portals.apk"
DOWNLOADS_APK="$HOME/Downloads/Connected-Care-All-Portals.apk"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
ADB="$SDK/platform-tools/adb"

if [[ ! -x "$ADB" ]]; then
  echo "ERROR: adb not found at: $ADB"
  echo "Install Android SDK Platform-Tools or set ANDROID_HOME."
  echo "  export ANDROID_HOME=\"\$HOME/Library/Android/sdk\""
  echo "  export PATH=\"\$ANDROID_HOME/platform-tools:\$PATH\""
  exit 1
fi

if [[ ! -f "$APK" ]]; then
  echo "APK missing. Building…"
  npm run mobile:all:build:android --prefix "$ROOT"
fi

if [[ ! -f "$APK" ]]; then
  echo "ERROR: APK still missing at $APK"
  exit 1
fi

cp -f "$APK" "$DOWNLOADS_APK" 2>/dev/null || true

echo "Devices:"
"$ADB" devices -l

if ! "$ADB" get-state >/dev/null 2>&1; then
  echo "ERROR: No device connected. Enable USB debugging or wireless debugging."
  exit 1
fi

echo "Installing $APK …"
"$ADB" install -r "$APK"
echo "Done. Open Connected Care on your phone."
