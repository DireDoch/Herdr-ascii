#!/bin/sh
# ./sync.sh against throwaway Herdr homes, from a throwaway copy of the repo.
# Run: sh tests/sync.test.sh
cd "$(dirname "$0")/.."
REPO=$(pwd)
pass=0 fail=0
ok()  { pass=$((pass + 1)); echo "  ok   $1"; }
bad() { fail=$((fail + 1)); echo "  FAIL $1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | sed 's/^/       /'; }

# A fresh copy of the repo and an empty Herdr home for each case.
setup() {
  T=$(mktemp -d)
  mkdir -p "$T/repo" "$T/home"
  cp -r "$REPO/ascii" "$REPO/check.py" "$REPO/sync.sh" "$T/repo/"
  mkdir -p "$T/repo/tests" && cp "$REPO/tests/check_art.py" "$T/repo/tests/"
  export HERDR_APP_HOME="$T/home"
}
run() { out=$(cd "$T/repo" && SYNC_SKIP_HERDR_CHECK=1 ./sync.sh "$@" 2>&1); code=$?; }

echo "sync.sh"

setup; run
if [ $code -eq 0 ] && [ -f "$T/home/layouts/ascii.json" ] && [ -f "$T/home/themes/gothic-light.json" ] \
   && [ -f "$T/home/mods/ascii/main.js" ] && [ -f "$T/home/mods/ascii-new-menu/mod.json" ]; then
  ok "copies layouts, themes and both mods into HERDR_APP_HOME"
else bad "copies layouts, themes and both mods into HERDR_APP_HOME" "exit $code: $out"; fi
printf '%s' "$out" | grep -q "sync done" && ok "says when it is done" || bad "says when it is done" "$out"
rm -rf "$T"

setup; printf '{"background": "not-a-colour"}' > "$T/repo/ascii/themes/gothic-dark.json"; run
if [ $code -ne 0 ] && [ ! -e "$T/home/mods" ]; then ok "a failing check.py stops the sync before anything is copied"
else bad "a failing check.py stops the sync before anything is copied" "exit $code: $out"; fi
printf '%s' "$out" | grep -q "sync failed" && ok "says that it failed" || bad "says that it failed" "$out"
rm -rf "$T"

setup; mkdir -p "$T/home/mods/ascii" "$T/home/mods/win98" "$T/home/data/ascii"
echo old > "$T/home/mods/ascii/removed-long-ago.js"; echo mine > "$T/home/mods/win98/main.js"
echo '{"best":1}' > "$T/home/data/ascii/games.json"; run
if [ $code -eq 0 ] && [ ! -e "$T/home/mods/ascii/removed-long-ago.js" ]; then ok "drops files the repo no longer has from its own mods"
else bad "drops files the repo no longer has from its own mods" "exit $code: $out"; fi
if [ "$(cat "$T/home/mods/win98/main.js")" = mine ] && [ -f "$T/home/data/ascii/games.json" ]; then ok "leaves other mods and saved data alone"
else bad "leaves other mods and saved data alone" "$out"; fi
rm -rf "$T"

setup; printf '{"global": {"ctrl-q": "app.quit"}, "layout:ascii": {"ctrl-shift-s": "old.thing", "f5": "mine"}}' > "$T/home/keys.json"; run
keys=$(python3 -c "import json,sys;d=json.load(open(sys.argv[1]));print(d['global']['ctrl-q'],d['layout:ascii']['f5'],d['layout:ascii']['ctrl-shift-s'],d['layout:ascii']['ctrl-shift-g'])" "$T/home/keys.json" 2>&1)
[ "$keys" = "app.quit mine ascii.picker ascii.games" ] && ok "merges the layout's keys into keys.json, keeping the person's own" \
  || bad "merges the layout's keys into keys.json, keeping the person's own" "$keys / $out"
[ -f "$T/home/keys.json.bak" ] && ok "keeps a backup of the keys.json it changed" || bad "keeps a backup of the keys.json it changed" "$out"
rm -rf "$T"

setup; printf '{"global": ' > "$T/home/keys.json"; run
if [ $code -ne 0 ] && [ ! -e "$T/home/mods" ] && printf '%s' "$out" | grep -q "keys.json"; then ok "a broken keys.json stops the sync before anything is copied, and says why"
else bad "a broken keys.json stops the sync before anything is copied, and says why" "exit $code: $out"; fi
rm -rf "$T"

setup; run
[ "$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['layout:ascii']['ctrl-shift-s'])" "$T/home/keys.json" 2>&1)" = ascii.picker ] \
  && ok "creates keys.json when there is none" || bad "creates keys.json when there is none" "$out"
rm -rf "$T"

# A stand-in herdr-app on PATH: `check` passes or fails as told.
fake_herdr() { mkdir -p "$T/bin"; printf '#!/bin/sh\necho "check said: $*"\nexit %s\n' "$1" > "$T/bin/herdr-app"; chmod +x "$T/bin/herdr-app"; }
runh() { out=$(cd "$T/repo" && PATH="$T/bin:$PATH" ./sync.sh 2>&1); code=$?; }

setup; fake_herdr 1; runh
if [ $code -ne 0 ] && printf '%s' "$out" | grep -q "herdr-app check" && printf '%s' "$out" | grep -q "sync failed"; then ok "reports a mod that herdr-app check rejects"
else bad "reports a mod that herdr-app check rejects" "exit $code: $out"; fi
rm -rf "$T"

setup; fake_herdr 0; runh
if [ $code -eq 0 ] && printf '%s' "$out" | grep -q "mods/ascii-new-menu"; then ok "runs herdr-app check on every installed mod"
else bad "runs herdr-app check on every installed mod" "exit $code: $out"; fi
rm -rf "$T"

echo "$pass passed, $fail failed"
[ $fail -eq 0 ]
