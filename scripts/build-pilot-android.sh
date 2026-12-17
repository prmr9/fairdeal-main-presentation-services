#!/usr/bin/env bash
# Creates a signed, explicitly labelled DEMO pilot APK. Does not publish/distribute it.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
: "${EXPO_PUBLIC_API_URL:?Set the reserved HTTPS pilot endpoint}"
export EXPO_PUBLIC_APP_ENV=pilot
export KIRANA_ANDROID_VERSION_CODE="${KIRANA_ANDROID_VERSION_CODE:-2}"
export KIRANA_ANDROID_KEYSTORE="${KIRANA_ANDROID_KEYSTORE:-$root/ci-output/android-signing/pilot.p12}"
password_file="${KIRANA_ANDROID_PASSWORD_FILE:-$root/ci-output/android-signing/pilot-password.txt}"
[[ -f "$KIRANA_ANDROID_KEYSTORE" && -f "$password_file" ]] || { echo 'Run init-android-signing.py first' >&2; exit 1; }
export KIRANA_ANDROID_KEYSTORE_PASSWORD
KIRANA_ANDROID_KEYSTORE_PASSWORD="$(cat "$password_file")"
tool_root="$(cd ../.. && pwd)/work/tools"
export ANDROID_HOME="${ANDROID_HOME:-$tool_root/android-sdk}"
export JAVA_HOME="${JAVA_HOME:-$tool_root/jdk/Contents/Home}"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$tool_root/../gradle-cache}"
cd mobile
npx expo prebuild --platform android --no-install
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > android/local.properties
./android/gradlew -p android assembleRelease -PreactNativeArchitectures="${KIRANA_ANDROID_ARCHS:-arm64-v8a}" --console=plain
mkdir -p "$root/dist"
output="$root/dist/Kirana-Quick-Pilot-Demo.apk"
cp android/app/build/outputs/apk/release/app-release.apk "$output"
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --verbose --print-certs "$output"
shasum -a 256 "$output" > "$output.sha256"
printf 'Signed DEMO pilot APK: %s\n' "$output"
