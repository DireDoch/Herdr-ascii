#!/bin/sh
# `herdr-app check` loads a mod with no props, so main.js picks no part. Check
# every part: copy the mod to a temp folder, force one role, check it. The git
# and usage panels get the test fixtures through a demo() hook so their full
# render (graph rows, stat, change list, usage sections) is materialized too;
# the budgets popup gets three demo spaces (ok / near / over) with their bars.
# usage:stale renders the estimate path (no fresh statusLine reading).
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
printf "%-12s " new-menu; herdr-app check ascii/mods/ascii-new-menu >/dev/null 2>&1 && echo ok || { echo FAILED; failed=1; }
node tests/demo-fixtures.mjs > "$tmp/demo.js"
DEMO_LIMITS=stale node tests/demo-fixtures.mjs > "$tmp/demo-stale.js"
for role in sidebar tabs status pane picker sort games git:tree git:diff git:changes git:help git:branches git:search git:stashes usage usage:stale budgets viewer viewer:error; do
  rm -rf "$tmp/ascii" && cp -r ascii/mods/ascii "$tmp/ascii" && cp "$tmp/demo.js" "$tmp/ascii/demo.js"
  r=${role%%:*}; mode=${role#*:}
  [ "$mode" = stale ] && cp "$tmp/demo-stale.js" "$tmp/ascii/demo.js"
  sed -i "s/return p.role ??/return \"$r\" ??/" "$tmp/ascii/main.js"
  grep -q "return \"$r\" ??" "$tmp/ascii/main.js" || { echo "x main.js no longer picks its part with 'return p.role ??': nothing would be checked" >&2; exit 1; }
  # git:<box>: the tree with that box open (search typed). git:diff: a commit's diff, enlarged.
  cat >> "$tmp/ascii/git/environment.js" <<JS
import { demoGit } from "../demo.js";
const box = ["help", "branches", "search", "stashes"].includes("$mode") ? { ...K.openBox("$mode"), query: "$mode" === "search" ? "login" : "" } : null;
Environment.prototype.demo = function () { demoGit.call(this, "$mode" === "changes" ? "changes" : "tree", box, "$mode" === "diff"); };
JS
  cat >> "$tmp/ascii/usage/usage.js" <<'JS'
import { demoUsage } from "../demo.js";
Usage.prototype.demo = demoUsage;
JS
  # The Images panel on a page of a document, and on a file it can't show.
  cat >> "$tmp/ascii/view/viewer.js" <<JS
Viewer.prototype.demo = function () {
  this.folder = "/pics"; this.list = [{ name: "sub", dir: true }, { name: "a.pdf", dir: false, size: 2048, time: "1" }]; this.sel = 1;
  if ("$mode" === "error") this.error = "damaged";
  else this.pic = { image: "icons/claude.svg", w: 600, h: 800, page: 2, pages: 3, vector: true };
};
JS
  cat >> "$tmp/ascii/usage/budgetstate.js" <<'JS'
{ const w = (p) => periodWindow(p), now = Date.now();
  DEMO.config = { amount: 1e7 };
  DEMO.spaces = [{ id: "s-ok", name: "web", folders: ["/w"] }, { id: "s-near", name: "api", folders: ["/a"] }, { id: "s-over", name: "docs", folders: ["/d"] }];
  DEMO.usage = { at: now, windows: { daily: w("daily"), weekly: w("weekly") },
    used: { "s-ok": { daily: 2e6, weekly: 9e6 }, "s-near": { daily: 8.5e6, weekly: 2e7 }, "s-over": { daily: 1.3e7, weekly: 3e7 } } }; }
import { periodWindow } from "./budgets.js";
JS
  printf '%-12s ' "$role"
  if out=$(herdr-app check "$tmp/ascii" 2>&1); then echo "ok"; else echo "FAILED"; echo "$out"; failed=1; fi
done
exit ${failed:-0}
