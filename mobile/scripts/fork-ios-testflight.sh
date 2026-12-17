#!/usr/bin/env bash
# Builds the phone app for iOS under your own App Store record and uploads it to TestFlight.
# Signing is Xcode's automatic signing with the Apple account signed in to Xcode on this Mac,
# so no API key is needed. The App Store Connect app for the bundle id must exist before upload.
#
#   scripts/fork-ios-testflight.sh            archive, then upload
#   scripts/fork-ios-testflight.sh archive    generate ios/, install pods, archive
#   scripts/fork-ios-testflight.sh upload     export the last archive and upload it
#
# Override any default with the variable of the same name.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${ORCA_IOS_BUNDLE_ID:=com.annguyen.orcasessions}"
: "${ORCA_IOS_APPLE_TEAM_ID:=QUV7VD99GR}"
: "${ORCA_IOS_DISPLAY_NAME:=Orca Sessions}"
# App Store Connect needs a higher build number on every upload of a version.
: "${ORCA_IOS_BUILD_NUMBER:=$(date +%Y%m%d%H%M)}"
export ORCA_IOS_BUNDLE_ID ORCA_IOS_APPLE_TEAM_ID ORCA_IOS_DISPLAY_NAME ORCA_IOS_BUILD_NUMBER
export ORCA_IOS_APS_ENVIRONMENT=production

ARCHIVE=build/OrcaSessions.xcarchive
EXPORT_DIR=build/OrcaSessions-export
step="${1:-all}"

if [[ "$step" == all || "$step" == archive ]]; then
  echo "== Orca iOS $ORCA_IOS_BUNDLE_ID build $ORCA_IOS_BUILD_NUMBER"
  node_modules/.bin/expo prebuild --platform ios --clean --no-install
  (cd ios && pod install)
  rm -rf "$ARCHIVE"
  xcodebuild archive \
    -workspace ios/Orca.xcworkspace \
    -scheme Orca \
    -configuration Release \
    -destination generic/platform=iOS \
    -archivePath "$ARCHIVE" \
    -allowProvisioningUpdates \
    DEVELOPMENT_TEAM="$ORCA_IOS_APPLE_TEAM_ID" \
    CODE_SIGN_STYLE=Automatic
fi

if [[ "$step" == all || "$step" == upload ]]; then
  options="$(mktemp -d)/ExportOptions.plist"
  cat > "$options" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>${ORCA_IOS_APPLE_TEAM_ID}</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
  <key>testFlightInternalTestingOnly</key><true/>
</dict>
</plist>
PLIST
  rm -rf "$EXPORT_DIR"
  xcodebuild -exportArchive \
    -archivePath "$ARCHIVE" \
    -exportPath "$EXPORT_DIR" \
    -exportOptionsPlist "$options" \
    -allowProvisioningUpdates
  echo "== Uploaded. It shows in App Store Connect > TestFlight after Apple processes it (5-30 min)."
fi
