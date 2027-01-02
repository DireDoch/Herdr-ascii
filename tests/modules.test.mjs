// Every module of the mods loads, and every part draws: a typo anywhere fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { H, cx, draw } from "./herdr.mjs";

const ROOT = new URL("../ascii/mods/", import.meta.url);
const files = readdirSync(ROOT, { recursive: true }).filter((f) => /\.m?js$/.test(f) && !f.endsWith("draw.mjs") && !f.endsWith("svgfilm.mjs") && !f.endsWith("scan.mjs")).sort();

for (const f of files) test(`loads: ${f}`, async () => { await import(new URL(f, ROOT)); });

test("every part draws", async () => {
  const { default: Ascii } = await import(new URL("ascii/main.js", ROOT));
  H.spaces = [{ id: "s1", name: "web", active: true, folder: "/w", index: 1, tabs: [{ id: "t1", index: 1, active: true }] }];
  H.panes = [{ pane: "p1", tab: "t1", terminal: "x", cwd: "/w", program: { name: "fish", shell: true } }];
  H.exec = async () => ({ code: 1, stdout: "", stderr: "not a git repository" });
  for (const role of ["sidebar", "tabs", "status", "pane", "picker", "sort", "git", "usage", "games", "budgets", "viewer"]) {
    H.props = { role, pane: "p1", space: "s1" };
    assert.ok(draw(new Ascii({}, cx())), role);
  }
});

// Folders from the bottom up. A file imports from its own folder or a lower floor, so there is
// never a loop and a change below can be read without what is above.
const FLOORS = [["base"], ["ui"], ["themes"], ["scene"], ["usage", "git", "view", "games"], ["picker", "bar"], ["."]];
const floor = (dir) => FLOORS.findIndex((f) => f.includes(dir));

test("folders: nothing imports from above or beside", () => {
  const bad = [];
  for (const f of readdirSync(new URL("ascii/", ROOT), { recursive: true }).filter((f) => /\.m?js$/.test(f))) {
    const here = f.includes("/") ? f.split("/")[0] : ".", url = new URL(`ascii/${f}`, ROOT);
    assert.ok(floor(here) >= 0, `${here}/ has no floor: add it to FLOORS`);
    for (const [, spec] of readFileSync(url, "utf8").matchAll(/(?:from|import)\s*\(?"(\.[^"]+)"/g)) {
      const to = new URL(spec, url).href.slice(new URL("ascii/", ROOT).href.length), there = to.includes("/") ? to.split("/")[0] : ".";
      if (there !== here && floor(there) >= floor(here)) bad.push(`${f} -> ${to}`);
    }
  }
  assert.deepEqual(bad, []);
});
