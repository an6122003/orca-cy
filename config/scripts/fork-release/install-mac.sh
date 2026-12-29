#!/bin/bash
# Installs one Orca Cy release on an Apple-silicon Mac in place of the Orca that is running there.
# Attached to the release as install-mac.sh, with VERSION and SHA256 set to that release's zip:
#   bash -c "$(curl -fsSL https://github.com/an6122003/orca-cy/releases/latest/download/install-mac.sh)"
# The replaced app and a copy of its data stay in ~/Orca-before-<version>.
set -uo pipefail

VERSION=1.4.318-cy.3
TAG="v$VERSION"
SHA256=fe0e5ba62e8a37935bcc5f521dee8cb2776c24a314233e88a9af27a42d32ae53
ZIP="Orca-Cy-$VERSION-macos-arm64.zip"
URL="https://github.com/an6122003/orca-cy/releases/download/$TAG/$ZIP"
DATA="$HOME/Library/Application Support/orca"
KEEP="$HOME/Orca-before-$VERSION"

say() { printf '%s\n' "$*"; }
die() {
  printf 'Stopped: %s\n' "$*" >&2
  exit 1
}

# "<pid> <app path>" of each Orca window process. Its helpers and the terminal daemon run a script or have other names.
running() {
  ps -axww -o pid=,args= |
    sed -nE 's#^ *([0-9]+) (/.*\.app)/Contents/MacOS/Orca( --[^ ]+)*$#\1 \2#p'
}
installer_running() { ps -axww -o args= | grep -q '/ShipIt com\.stablyai\.orca\.ShipIt'; }

quit_orca() {
  local round pid _
  for round in 1 2 3; do
    for pid in $(running | cut -d' ' -f1); do
      kill -TERM "$pid" 2>/dev/null
    done
    for _ in $(seq 1 60); do
      [[ -z "$(running)" ]] && break
      sleep 0.5
    done
    # Quitting can start an update Orca had already downloaded, which would write over this install.
    sleep 3
    for _ in $(seq 1 120); do
      installer_running || break
      sleep 1
    done
    [[ -z "$(running)" ]] && return 0
  done
  return 1
}

[[ "$(sysctl -n hw.optional.arm64 2>/dev/null)" == 1 ]] || die "this build needs an Apple-silicon Mac."
[[ "$(id -u)" != 0 ]] || die "run this without sudo."
[[ -z "${ORCA_TERMINAL_HANDLE:-}${ORCA_CHAT_SCRATCH_DIR:-}" ]] ||
  die "run this in the Terminal app, not inside Orca (Orca has to close)."

app="$(running | head -1 | cut -d' ' -f2-)"
if [[ -z "$app" ]]; then
  for candidate in "/Applications/Orca Cy.app" /Applications/Orca.app "$HOME/Applications/Orca Cy.app" \
    "$HOME/Applications/Orca Sessions.app" "$HOME/Applications/Orca.app"; do
    [[ -d "$candidate" ]] && app="$candidate" && break
  done
fi
app="${app:-/Applications/Orca Cy.app}"
case "$app" in
  /Volumes/* | /private/var/folders/*) die "Orca is running from $app. Move it to Applications and open it from there first." ;;
esac
[[ -w "$(dirname "$app")" ]] || die "this account can't change $(dirname "$app"). Use an administrator account."
[[ ! -e "$KEEP" ]] || die "$KEEP already exists from an earlier install. Move it away, then run this again."

work="$(mktemp -d)" || die "no temporary folder."
trap 'rm -rf "$work"' EXIT

say "Downloading Orca $VERSION (about 270 MB)..."
curl -fL --progress-bar --retry 3 -o "$work/$ZIP" "$URL" || die "the download failed. Nothing was changed."
[[ "$(shasum -a 256 "$work/$ZIP" | cut -d' ' -f1)" == "$SHA256" ]] ||
  die "the download is damaged (wrong checksum). Nothing was changed."
ditto -x -k "$work/$ZIP" "$work/new" || die "could not unzip the download. Nothing was changed."
new="$work/new/Orca Cy.app"
xattr -dr com.apple.quarantine "$new" 2>/dev/null
codesign --verify --deep --strict "$new" || die "the app in the download is damaged. Nothing was changed."

say "Closing Orca..."
quit_orca || die "Orca did not close. Quit it from its menu, then run this again. Nothing was changed."

say "Keeping the current app and data in $KEEP..."
mkdir -m 700 "$KEEP" || die "could not create $KEEP. Nothing was changed."
if [[ -d "$DATA" ]]; then
  # -c clones on APFS, so the copy takes almost no room. Sockets can't be copied and don't matter.
  cp -Rcp "$DATA" "$KEEP/data" 2>/dev/null
  [[ -d "$KEEP/data/profiles" || ! -d "$DATA/profiles" ]] ||
    { rm -rf "$KEEP"; die "could not copy Orca's data. Nothing was changed; open Orca again."; }
fi
# Not named .app, so macOS never opens the old copy by mistake.
if [[ -d "$app" ]]; then
  mv "$app" "$KEEP/previous-app" || die "could not move $app. Nothing was changed; open Orca again."
fi

restore() {
  say "Putting the previous Orca back..."
  quit_orca
  rm -rf "$app"
  if [[ -d "$KEEP/previous-app" ]]; then
    ditto "$KEEP/previous-app" "$app"
    if [[ -d "$KEEP/data" && -d "$DATA" ]]; then
      mv "$DATA" "$KEEP/data-from-$VERSION" && cp -Rcp "$KEEP/data" "$DATA" 2>/dev/null
    fi
    open "$app"
  fi
  die "$1 The previous Orca is back; its copy is also in $KEEP."
}

say "Installing to $app..."
ditto "$new" "$app" || restore "The new version could not be copied."
codesign --verify --deep --strict "$app" || restore "The installed copy is damaged."
open "$app" || restore "The new version did not open."
sleep 20
[[ -n "$(running)" ]] || restore "The new version did not stay open."

say ""
say "Done: Orca $VERSION is installed at $app."
say "Once you're happy with it, you can delete $KEEP."
