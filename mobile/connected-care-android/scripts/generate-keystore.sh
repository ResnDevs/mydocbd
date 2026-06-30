#!/usr/bin/env bash
# Run once to create a Play Console upload keystore (not committed to git).
set -euo pipefail
cd "$(dirname "$0")/../android"
read -rsp "Keystore password: " STORE_PASS
echo
read -rsp "Key password (Enter for same): " KEY_PASS
echo
KEY_PASS="${KEY_PASS:-$STORE_PASS}"
keytool -genkey -v \
  -keystore connected-care-upload.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias connected-care \
  -storepass "$STORE_PASS" -keypass "$KEY_PASS" \
  -dname "CN=Connected Care, OU=Mobile, O=Connected Care, L=Dhaka, ST=Dhaka, C=BD"
cat > keystore.properties <<EOF
storeFile=connected-care-upload.jks
storePassword=$STORE_PASS
keyAlias=connected-care
keyPassword=$KEY_PASS
EOF
echo "Created connected-care-upload.jks and keystore.properties"
