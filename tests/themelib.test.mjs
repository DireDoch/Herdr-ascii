// The theme library: ascii/mods/ascii/themelib.js over real folders. `node --test tests/`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { machine, colors, NORD, MOCHA } from "./omarchy-home.mjs";
import { createLibrary } from "../ascii/mods/ascii/themelib.js";

async function open(t, opts) {
  const m = machine(opts);
  t.after(m.dispose);
  const lib = createLibrary(m.io);
  await lib.refresh();
  return { m, lib };
}

test("finds Omarchy's own themes and the person's, and tells them apart", async (t) => {
  const { lib } = await open(t);
  assert.deepEqual(lib.all().map((x) => [x.id, x.kind, x.name, x.light]), [
    ["official:catppuccin-latte", "official", "Catppuccin Latte", true],
    ["official:nord", "official", "Nord", false],
    ["user:my-mocha", "user", "My Mocha", false],
  ]);
  assert.equal(lib.get("official:nord").theme.background, "#2e3440");
  assert.equal(lib.active().name, "Nord");
});

test("only reads again the files that changed", async (t) => {
  const { m, lib } = await open(t);
  m.reads.length = 0;
  await lib.refresh();
  const themeReads = () => m.reads.filter((p) => p.endsWith("colors.toml"));
  assert.deepEqual(themeReads(), []);
  m.addUser("my-mocha", colors({ background: "#000000", foreground: "#ffffff" }));
  await lib.refresh();
  assert.equal(themeReads().length, 1);
  assert.equal(lib.get("user:my-mocha").theme.background, "#000000");
});

test("a machine without Omarchy has no themes and no active one", async (t) => {
  const { lib } = await open(t, { omarchy: false });
  assert.deepEqual(lib.all(), []);
  assert.equal(lib.active(), null);
});

test("a theme file that breaks keeps its last good colours; a deleted theme goes", async (t) => {
  const { m, lib } = await open(t);
  m.addUser("my-mocha", "<<<<<<< not a theme");
  m.addUser("never-valid", "nothing here");
  await lib.refresh();
  assert.equal(lib.get("user:my-mocha").theme.background, "#1e1e2e");
  assert.equal(lib.get("user:never-valid"), null);
  m.remove(`${m.user}/my-mocha`);
  await lib.refresh();
  assert.equal(lib.get("user:my-mocha"), null);
});

test("an official theme whose files can't be read uses the known palette", async (t) => {
  const { m, lib } = await open(t);
  m.addOfficial("gruvbox", '{"moved": "to json"}');
  m.addOfficial("brand-new", '{"moved": "to json"}');
  m.remove(`${m.official}/nord/colors.toml`);
  await lib.refresh();
  assert.equal(lib.get("official:gruvbox").theme.background, "#282828");
  assert.equal(lib.get("official:nord").fallback, true);
  assert.equal(lib.get("official:catppuccin-latte").fallback, undefined);
  assert.equal(lib.get("official:brand-new"), null);
});

test("editing the active theme's own file wins over the copy Omarchy staged", async (t) => {
  const { m, lib } = await open(t);
  m.setTheme("my-mocha");
  await lib.refresh();
  assert.equal(lib.active().theme.background, "#1e1e2e");
  m.addUser("my-mocha", colors({ background: "#101014", foreground: "#ffffff" }));
  await lib.refresh();
  assert.equal(lib.active().theme.background, "#101014");
});

test("a copy of an Omarchy theme is a new theme of one's own, saved across restarts", async (t) => {
  const { m, lib } = await open(t);
  const before = m.omarchyFiles();
  const copy = await lib.create({ name: "My Nord", from: "official:nord" });
  assert.equal(copy.kind, "custom");
  assert.equal(copy.theme.background, "#2e3440");
  await lib.update(copy.id, { name: "Night Nord", colors: { background: "#000011" } });
  assert.equal(lib.get("official:nord").theme.background, "#2e3440");

  const restarted = createLibrary(m.io);
  await restarted.refresh();
  const again = restarted.get(copy.id);
  assert.equal(again.name, "Night Nord");
  assert.equal(again.theme.background, "#000011");
  assert.equal(again.palette.accent, "#81a1c1");
  assert.equal(restarted.all().at(-1).id, copy.id);
  assert.deepEqual(m.omarchyFiles(), before);
});

test("a new theme can start blank, and names never clash", async (t) => {
  const { lib } = await open(t);
  const a = await lib.create({}), b = await lib.create({}), c = await lib.create({ name: "  Deep   Sea " });
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.name, b.name);
  assert.equal(c.name, "Deep Sea");
  assert.match(a.theme.background, /^#[0-9a-f]{6}$/);
});

test("changing a main colour also changes the brighter shade derived from it", async (t) => {
  const { m, lib } = await open(t);
  m.addUser("bright", colors({ background: "#000000", foreground: "#ffffff", red: "#aa0000", bright_red: "#ff00ff" }));
  await lib.refresh();
  const copy = await lib.create({ from: "user:bright" });
  assert.equal(copy.theme.ansi[9], "#ff00ff");
  assert.notEqual((await lib.update(copy.id, { colors: { red: "#cc3300" } })).theme.ansi[9], "#ff00ff");
});

test("deletes one's own theme for good", async (t) => {
  const { m, lib } = await open(t);
  const a = await lib.create({ name: "A" }), b = await lib.create({ name: "B" });
  await lib.remove(a.id);
  const restarted = createLibrary(m.io);
  await restarted.refresh();
  assert.equal(restarted.get(a.id), null);
  assert.equal(restarted.get(b.id).name, "B");
});

test("Omarchy's themes refuse edits and deletion", async (t) => {
  const { m, lib } = await open(t);
  const before = m.omarchyFiles();
  for (const id of ["official:nord", "user:my-mocha"]) {
    await assert.rejects(lib.update(id, { name: "Mine" }), /read-only/);
    await assert.rejects(lib.remove(id), /read-only/);
  }
  assert.deepEqual(m.omarchyFiles(), before);
});

test("a colour that isn't one is refused and nothing is saved", async (t) => {
  const { lib } = await open(t);
  const a = await lib.create({ from: "official:nord" });
  await assert.rejects(lib.update(a.id, { colors: { accent: "#12" } }), /#rrggbb/);
  assert.equal(lib.get(a.id).palette.accent, "#81a1c1");
});

test("a damaged themes file is never overwritten", async (t) => {
  const { m } = await open(t);
  const file = `${m.app}/data/ascii/themes.json`;
  m.put(file, "{ half a file");
  const lib = createLibrary(m.io);
  await lib.refresh();
  assert.equal(lib.all().length, 3);
  await assert.rejects(lib.create({ name: "X" }), /themes\.json/);
  assert.equal(await m.io.readTextFile(file), "{ half a file");
});
