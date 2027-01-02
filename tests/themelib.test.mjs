// The theme library: ascii/mods/ascii/themes/themelib.js over real folders. `node --test tests/`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { machine, colors, NORD, MOCHA } from "./omarchy-home.mjs";
import { createLibrary } from "../ascii/mods/ascii/themes/themelib.js";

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

test("a copy remembers the theme it was made from, across edits and restarts", async (t) => {
  const { m, lib } = await open(t);
  const copy = await lib.create({ from: "official:nord" });
  assert.equal(copy.sourceTheme, "official:nord");
  await lib.update(copy.id, { name: "Tokyo", colors: { background: "#000011" } });
  const restarted = createLibrary(m.io);
  await restarted.refresh();
  assert.equal(restarted.get(copy.id).sourceTheme, "official:nord");
});

test("a copy of one's own theme keeps the first theme's origin", async (t) => {
  const { lib } = await open(t);
  const first = await lib.create({ from: "user:my-mocha" });
  await lib.remove((await lib.create({ from: first.id })).id);
  assert.equal((await lib.create({ from: first.id })).sourceTheme, "user:my-mocha");
});

test("the origin is never guessed: a blank theme has none, whatever its name and colours", async (t) => {
  const { m, lib } = await open(t);
  const nord = lib.get("official:nord");
  assert.equal((await lib.create({ name: "Nord", colors: nord.palette })).sourceTheme, null);
  // A theme saved before origins were kept.
  const file = `${m.app}/data/ascii/themes.json`, saved = JSON.parse(await m.io.readTextFile(file));
  m.put(file, JSON.stringify({ themes: [{ id: "custom:old", name: "Nord", colors: saved.themes[0].colors }] }));
  await lib.refresh();
  assert.equal(lib.get("custom:old").sourceTheme, null);
});

test("the origin can be set, changed and cleared on one's own themes", async (t) => {
  const { m, lib } = await open(t);
  const a = await lib.create({ name: "A" });
  assert.equal((await lib.update(a.id, { sourceTheme: "official:nord" })).sourceTheme, "official:nord");
  assert.equal((await lib.update(a.id, { sourceTheme: "user:my-mocha" })).name, "A");
  await assert.rejects(lib.update(a.id, { sourceTheme: "official:no-such-theme" }), /no longer exists/);
  await assert.rejects(lib.update(a.id, { sourceTheme: a.id }), /own/);
  assert.equal(lib.get(a.id).sourceTheme, "user:my-mocha");
  // The origin's theme is uninstalled: what was recorded stays.
  m.remove(`${m.user}/my-mocha`);
  await lib.refresh();
  assert.equal((await lib.update(a.id, { name: "B", sourceTheme: "user:my-mocha" })).sourceTheme, "user:my-mocha");
  assert.equal((await lib.update(a.id, { sourceTheme: null })).sourceTheme, null);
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

test("custom themes: one that can't be read stays in the file when another changes", async (t) => {
  const m = machine();
  t.after(m.dispose);
  const path = `${m.app}/data/ascii/themes.json`, fine = { background: "#101010", foreground: "#eeeeee", accent: "#ff8800" };
  const broken = { id: "custom:typo", name: "Mine", colors: { ...fine, background: "#10101" } };
  m.put(path, JSON.stringify({ note: "by hand", themes: [broken, { id: "custom:b", name: "Other", colors: fine }, "what"] }));
  const lib = createLibrary(m.io);
  await lib.refresh();
  const file = async () => JSON.parse(await m.io.readTextFile(path));
  await lib.update("custom:b", { name: "Renamed" });
  assert.deepEqual((await file()).themes.map((x) => x.name ?? x), ["Mine", "Renamed", "what"]);
  const made = await lib.create({ name: "New" });
  await lib.remove("custom:b");
  assert.deepEqual(await file(), { note: "by hand", themes: [broken, "what", (await file()).themes[2]] });
  assert.equal((await file()).themes[2].name, "New");
  assert.deepEqual(lib.all().filter((x) => x.kind === "custom").map((x) => x.id), [made.id]);
});

test("one theme file that can't be read hides that theme only", async (t) => {
  const m = machine(), read = m.io.readTextFile;
  t.after(m.dispose);
  m.io.readTextFile = async (path) => { if (path.includes("my-mocha")) throw new Error("not UTF-8"); return read(path); };
  const lib = createLibrary(m.io);
  await lib.refresh();
  assert.ok(lib.get("official:nord")); assert.equal(lib.get("user:my-mocha"), null);
});
