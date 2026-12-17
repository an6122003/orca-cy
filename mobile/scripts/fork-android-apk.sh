#!/usr/bin/env bash
# Builds the phone app's release APK for this fork, with its own home-screen name, and copies it
# to dist/. The Gradle project in android/ is generated (not committed), so the label is set here
# on every build.
#
#   scripts/fork-android-apk.sh
#
# Override with ORCA_ANDROID_APP_LABEL, JAVA_HOME or ANDROID_HOME.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${ORCA_ANDROID_APP_LABEL:=Orca Cy}"
: "${JAVA_HOME:=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
: "${ANDROID_HOME:=$HOME/Library/Android/sdk}"
export JAVA_HOME ANDROID_HOME

strings=android/app/src/main/res/values/strings.xml
[[ -f "$strings" ]] || { echo "No $strings: generate android/ first (expo prebuild --platform android)." >&2; exit 1; }
label_xml=$(printf '%s' "$ORCA_ANDROID_APP_LABEL" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g')
perl -0pi -e "s|<string name=\"app_name\">.*?</string>|<string name=\"app_name\">${label_xml//|/\\|}</string>|s" "$strings"

(cd android && ./gradlew assembleRelease -x lint -PreactNativeArchitectures=arm64-v8a)

mkdir -p ../dist
cp android/app/build/outputs/apk/release/app-release.apk ../dist/Orca-android-arm64.apk
echo "== Built ../dist/Orca-android-arm64.apk ($ORCA_ANDROID_APP_LABEL)"
