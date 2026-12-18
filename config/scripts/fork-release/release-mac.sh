#!/usr/bin/env bash
# Orca Cy Mac release for one tag: builds the Apple-silicon app, signs it with the team's
# "Developer ID Application" certificate (hardened runtime), notarizes and staples it with the
# notarytool keychain profile, then checks the dmg, zip, blockmaps and latest-mac.yml in dist/.
#
#   config/scripts/fork-release/release-mac.sh v1.4.214-cy.5 [--skip-build] [--allow-dirty] [--upload]
#
#   --skip-build   reuse the current out/ and native builds (e.g. to retry after a notarization error)
#   --allow-dirty  build even though tracked files have uncommitted changes
#   --upload       attach the checked files to that tag's existing GitHub release (draft or published);
#                  nothing is uploaded without it
#
# One-time setup on the Mac (team, profile and repo come from src/shared/fork/orca-cy-identity.json):
#   - the Developer ID Application certificate of team QUV7VD99GR, with its private key, in the login keychain
#   - xcrun notarytool store-credentials orca-cy --apple-id <Apple ID> --team-id QUV7VD99GR
# No Apple secret is read from the environment or a file.
#
# A release: create a draft release for the tag, run this with --upload, run the
# "Orca Cy Windows and Linux release" workflow for the tag, then publish the release. The updater reads
# releases/latest, so only a published, non-prerelease release reaches installed copies.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$root"

die() {
  echo "release-mac: $*" >&2
  exit 1
}

# Homebrew keeps Node 24 (package.json engines, with corepack) and rustup's cargo off the PATH.
for dir in /opt/homebrew/opt/rustup/bin /opt/homebrew/opt/node@24/bin; do
  if [[ -d "$dir" ]]; then
    PATH="$dir:$PATH"
  fi
done
export PATH
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 24 ]] || die "needs Node 24 on the PATH"
command -v corepack >/dev/null || die "needs corepack (it ships with Node 24)"

identity() {
  node -p "require('./src/shared/fork/orca-cy-identity.json').$1"
}

tag=""
upload=0
skip_build=0
allow_dirty=0
for arg in "$@"; do
  case "$arg" in
    --upload) upload=1 ;;
    --skip-build) skip_build=1 ;;
    --allow-dirty) allow_dirty=1 ;;
    -*) die "unknown option $arg" ;;
    *)
      [[ -z "$tag" ]] || die "give one tag"
      tag="$arg"
      ;;
  esac
done
[[ -n "$tag" ]] || die "usage: release-mac.sh v<package version>-cy.<N> [--skip-build] [--allow-dirty] [--upload]"
[[ "$tag" =~ ^v([0-9]+\.[0-9]+\.[0-9]+)-cy\.(0|[1-9][0-9]*)$ ]] || die "the tag must look like v1.4.214-cy.5, not $tag"
base_version="${BASH_REMATCH[1]}"
version="${tag#v}"
package_version="$(node -p "require('./package.json').version")"
[[ "$base_version" == "$package_version" ]] || die "$tag is not for package.json's version $package_version"
[[ "$(uname -s)" == Darwin && "$(uname -m)" == arm64 ]] || die "run this on an Apple-silicon Mac"
if [[ $allow_dirty -eq 0 ]] && ! git diff --quiet HEAD --; then
  die "tracked files have uncommitted changes (commit them, or pass --allow-dirty)"
fi

product_name="$(identity productName)"
mac_app_id="$(identity macAppId)"
mac_executable="$(identity macExecutableName)"
team_id="$(identity macTeamId)"
notary_profile="$(identity macNotaryKeychainProfile)"
release_repo="$(identity releaseRepoOwner)/$(identity releaseRepoName)"

# The certificate's SHA-1 names it exactly; codesign and electron-builder both take it.
signing_identity="$({ security find-identity -v -p codesigning || true; } |
  awk -v team="($team_id)\"" '/"Developer ID Application: / && !/CSSMERR_/ && index($0, team) { print $2; exit }')"
[[ -n "$signing_identity" ]] ||
  die "no valid \"Developer ID Application: … ($team_id)\" certificate with its private key in the keychain"
xcrun notarytool history --keychain-profile "$notary_profile" >/dev/null 2>&1 ||
  die "notarytool cannot sign in with keychain profile \"$notary_profile\" (xcrun notarytool store-credentials $notary_profile --apple-id <Apple ID> --team-id $team_id)"
if [[ $upload -eq 1 ]]; then
  command -v gh >/dev/null || die "--upload needs the GitHub CLI (gh)"
  gh release view "$tag" --repo "$release_repo" --json tagName >/dev/null ||
    die "$release_repo has no release for $tag yet; create it (a draft is fine) before --upload"
fi

# electron-builder notarizes with Apple ID or API-key variables before a keychain profile: use only the profile.
unset APPLE_ID APPLE_APP_SPECIFIC_PASSWORD APPLE_TEAM_ID APPLE_API_KEY APPLE_API_KEY_ID APPLE_API_ISSUER \
  CSC_LINK CSC_KEY_PASSWORD ORCA_COMPUTER_MACOS_SIGN_IDENTITY ORCA_MAC_HOURLY ORCA_MAC_ADHOC \
  ORCA_LOCAL_BUILD_VERSION ORCA_BUILD_IDENTITY
export APPLE_KEYCHAIN_PROFILE="$notary_profile"
export CSC_NAME="$signing_identity"
export ORCA_MAC_RELEASE=1
export ORCA_CY_RELEASE_VERSION="$version"
ORCA_BUILD_COMMIT="$(git rev-parse --short=12 HEAD)"
export ORCA_BUILD_COMMIT
export ORCA_BACKGROUND_LAUNCH=1
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
export NODE_OPTIONS="--max-old-space-size=4096"

pnpm() {
  corepack pnpm "$@"
}

echo "release-mac: building $product_name $version ($ORCA_BUILD_COMMIT) for $release_repo"
if [[ $skip_build -eq 0 ]]; then
  pnpm install --frozen-lockfile
  (cd mobile && corepack pnpm install --frozen-lockfile)
  pnpm run verify:macos-entitlements
  pnpm run build:release
fi
pnpm run ensure:electron-runtime

zip="Orca-Cy-$version-macos-arm64.zip"
dmg="Orca-Cy-$version-macos-arm64.dmg"
app="dist/mac-arm64/$product_name.app"
rm -rf dist/mac-arm64 dist/latest-mac.yml dist/Orca-Cy-*-macos-arm64.*
ORCA_REUSE_PREPARED_NATIVE_RUNTIME=1 pnpm exec electron-builder \
  --config config/electron-builder.config.cjs --mac dmg zip --arm64 --publish never
# Older macOS updaters skip a build that would not launch there.
node config/scripts/desktop-distribution/macos/gate-mac-update-manifests.mjs dist

plist_value() {
  /usr/libexec/PlistBuddy -c "Print :$1" "$app/Contents/Info.plist"
}
[[ "$(plist_value CFBundleIdentifier)" == "$mac_app_id" ]] || die "$app is not $mac_app_id"
[[ "$(plist_value CFBundleExecutable)" == "$mac_executable" ]] || die "$app does not run $mac_executable"
[[ "$(plist_value CFBundleShortVersionString)" == "$version" ]] || die "$app is not version $version"
codesign --verify --deep --strict --verbose=2 "$app"
signature="$(codesign -dv --verbose=4 "$app" 2>&1)"
grep -qx "TeamIdentifier=$team_id" <<<"$signature" || die "$app is not signed by team $team_id"
grep -q "^CodeDirectory .*flags=.*runtime" <<<"$signature" || die "$app is not signed with the hardened runtime"
xcrun stapler validate "$app"
spctl --assess --type execute --verbose=2 "$app"
node config/scripts/fork-release/verify-orca-cy-release-files.mjs dist latest-mac.yml "$version" "$zip" "$dmg"

files=("dist/$zip" "dist/$zip.blockmap" "dist/$dmg" "dist/$dmg.blockmap" dist/latest-mac.yml)
if [[ $upload -eq 0 ]]; then
  echo "release-mac: checked, not uploaded (pass --upload to attach them to $tag):"
  printf '  %s\n' "${files[@]}"
  exit 0
fi
gh release upload "$tag" "${files[@]}" --repo "$release_repo" --clobber
echo "release-mac: attached the Mac files to $release_repo $tag"
