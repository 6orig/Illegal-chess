#!/usr/bin/env bash
# Builds the illChess APK using only the Android SDK command-line tools
# (no Gradle). Needs: ANDROID_HOME (or ANDROID_SDK_ROOT) with build-tools and a platform, plus a JDK.
#
# Usage: android/build.sh [version_code] [version_name]
# Signing (optional env vars; falls back to the bundled debug key):
#   KEYSTORE_FILE, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AND="$ROOT/android"
OUT="$AND/out"
VERSION_CODE="${1:-1}"
VERSION_NAME="${2:-2.6}"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[ -n "$SDK" ] || { echo "ANDROID_HOME is not set" >&2; exit 1; }

BT="$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -1)"
PLATFORM="$(for p in $(ls -d "$SDK"/platforms/android-*/ | sort -V); do [ -f "$p/android.jar" ] && echo "$p"; done | tail -1)"
ANDROID_JAR="$PLATFORM/android.jar"
echo "build-tools: $BT"
echo "platform:    $PLATFORM"

rm -rf "$OUT"
mkdir -p "$OUT/compiled" "$OUT/classes" "$OUT/dex" "$OUT/assets/www"

# 1. Bundle the web app
cp "$ROOT/index.html" "$OUT/assets/www/"
cp -r "$ROOT/css" "$ROOT/js" "$ROOT/pieces" "$ROOT/img" "$ROOT/fonts" "$ROOT/boards" "$ROOT/sounds" "$ROOT/data" "$OUT/assets/www/"

# 2. Compile & link resources
"$BT/aapt2" compile --dir "$AND/res" -o "$OUT/compiled/res.zip"
"$BT/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest "$AND/AndroidManifest.xml" \
  --min-sdk-version 21 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  -A "$OUT/assets" \
  --java "$OUT/gen" \
  -o "$OUT/unsigned.apk" \
  "$OUT/compiled/res.zip"

# 3. Compile Java -> dex
javac --release 8 -nowarn -classpath "$ANDROID_JAR" -d "$OUT/classes" \
  $(find "$AND/src" "$OUT/gen" -name '*.java')
"$BT/d8" --release --min-api 21 --lib "$ANDROID_JAR" --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -j "$OUT/unsigned.apk" classes.dex)

# 4. Align & sign
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
KS="${KEYSTORE_FILE:-$AND/debug.p12}"
"$BT/apksigner" sign \
  --ks "$KS" \
  --ks-pass "pass:${KEYSTORE_PASSWORD:-android}" \
  --ks-key-alias "${KEY_ALIAS:-illegalchess}" \
  --key-pass "pass:${KEY_PASSWORD:-${KEYSTORE_PASSWORD:-android}}" \
  --out "$OUT/IllegalChess.apk" \
  "$OUT/aligned.apk"
"$BT/apksigner" verify --print-certs "$OUT/IllegalChess.apk" | head -3

echo "Built $OUT/IllegalChess.apk ($(du -h "$OUT/IllegalChess.apk" | cut -f1))"
