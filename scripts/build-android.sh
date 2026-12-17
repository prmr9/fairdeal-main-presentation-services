#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../mobile"
KIRANA_TOOL_ROOT="$(cd ../../.. && pwd)/work/tools"
if [[ -z "${ANDROID_HOME:-}" && -d "$KIRANA_TOOL_ROOT/android-sdk" ]]; then
  export ANDROID_HOME="$KIRANA_TOOL_ROOT/android-sdk"
fi
if [[ -z "${JAVA_HOME:-}" && -d "$KIRANA_TOOL_ROOT/jdk/Contents/Home" ]]; then
  export JAVA_HOME="$KIRANA_TOOL_ROOT/jdk/Contents/Home"
fi
if [[ -z "${GRADLE_USER_HOME:-}" && -d "$KIRANA_TOOL_ROOT/../gradle-cache" ]]; then
  export GRADLE_USER_HOME="$KIRANA_TOOL_ROOT/../gradle-cache"
fi
if [[ -z "${ANDROID_HOME:-}" ]]; then
  echo 'Set ANDROID_HOME to your Android SDK directory first.' >&2
  exit 1
fi
if [[ ! -d android ]]; then npx expo prebuild --platform android --no-install; fi
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > android/local.properties
./android/gradlew -p android assembleRelease -PreactNativeArchitectures="${KIRANA_ANDROID_ARCHS:-arm64-v8a}" --console=plain
mkdir -p ../dist
cp android/app/build/outputs/apk/release/app-release.apk ../dist/Kirana-Quick-Demo.apk
printf '\nAPK: %s/dist/Kirana-Quick-Demo.apk\n' "$(cd .. && pwd)"
