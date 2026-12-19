#!/bin/sh
# Copy the layout into Herdr's home (Herdr doesn't watch through symlinks).
# Usage: ./sync.sh            HERDR_APP_HOME picks another home than ~/.config/herdr-app
set -u

REPO=$(cd "$(dirname "$0")" && pwd)
SRC="$REPO/ascii"
DEST="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"

say()  { printf '%s\n' "$*"; }
fail() { printf 'x sync failed: %s\n' "$*" >&2; exit 1; }

say "1/3 checking skins and themes (check.py)"
python3 "$REPO/check.py" || fail "check.py found problems above; nothing was copied"

# The layout's key bindings, merged into keys.json now so a broken file stops
# the sync before anything changes; written after the copy.
KEYS_NEW=$(mktemp) || fail "no temp file"
trap 'rm -f "$KEYS_NEW"' EXIT
python3 - "$SRC/keys.json" "$DEST/keys.json" "$KEYS_NEW" <<'PY' || fail "could not merge keys.json (see above); nothing was copied"
import json, sys
ours_path, theirs_path, out = sys.argv[1:]
ours = json.load(open(ours_path))
try:
    theirs = json.load(open(theirs_path))
except FileNotFoundError:
    theirs = {}
except ValueError as e:
    sys.exit(f"{theirs_path} is not valid JSON: {e}")
if not isinstance(theirs, dict):
    sys.exit(f"{theirs_path} is not a JSON object")
for scope, binds in ours.items():
    theirs[scope] = {**theirs.get(scope, {}), **binds}
open(out, "w").write(json.dumps(theirs, indent=2) + "\n")
PY

say "2/3 copying into $DEST"
mkdir -p "$DEST/layouts" "$DEST/themes" "$DEST/mods" || fail "could not create folders in $DEST"
cp "$SRC"/layouts/*.json "$DEST/layouts/" || fail "could not copy layouts"
cp "$SRC"/themes/*.json "$DEST/themes/" || fail "could not copy themes"
# Each of our mods is replaced whole, so files deleted here don't linger there.
# Staged next to it first: a failed copy leaves the installed mod as it was.
for mod in "$SRC"/mods/*/; do
  name=$(basename "$mod")
  stage="$DEST/mods/.$name.sync-new"
  rm -rf "$stage"
  cp -r "$mod" "$stage" || { rm -rf "$stage"; fail "could not copy mod $name"; }
  rm -rf "$DEST/mods/$name" && mv "$stage" "$DEST/mods/$name" || fail "could not replace mod $name"
done
if ! cmp -s "$KEYS_NEW" "$DEST/keys.json"; then
  [ -f "$DEST/keys.json" ] && { cp "$DEST/keys.json" "$DEST/keys.json.bak" || fail "could not back up keys.json"; }
  cp "$KEYS_NEW" "$DEST/keys.json" || fail "could not write keys.json"
  say "  keys.json updated (previous one in keys.json.bak)"
fi

# Herdr reloads the files it sees change; this loads each mod once to catch a
# mod that won't run before the window shows "could not be rendered".
if [ -n "${SYNC_SKIP_HERDR_CHECK:-}" ]; then
  say "3/3 herdr-app check skipped (SYNC_SKIP_HERDR_CHECK)"
elif ! command -v herdr-app >/dev/null 2>&1; then
  say "3/3 herdr-app not found: copied, but the mods were not checked"
else
  say "3/3 checking the installed mods (herdr-app check)"
  for mod in "$SRC"/mods/*/; do
    name=$(basename "$mod")
    herdr-app check "$DEST/mods/$name" || fail "copied, but herdr-app check rejects mods/$name (see above); fix it and run ./sync.sh again"
  done
fi
say "sync done: $DEST"
