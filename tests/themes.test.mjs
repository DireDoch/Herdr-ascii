// The theme on screen and what is said of it: ascii/mods/ascii/themes/themes.js against a fake Herdr.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { H, cx, until, sleep } from "./herdr.mjs";

const T = await import("../ascii/mods/ascii/themes/themes.js");
const S = { ...await import("../ascii/mods/ascii/ui/look.js"), ...await import("../ascii/mods/ascii/ui/settings.js") };
const dir = mkdtempSync(join(tmpdir(), "themes-test-"));
H.home = dir; H.appHome = join(dir, "app");
mkdirSync(join(H.appHome, "themes"), { recursive: true }); mkdirSync(join(H.appHome, "data/ascii"), { recursive: true });
const SETTINGS = join(H.appHome, "settings.json"), saved = () => JSON.parse(readFileSync(SETTINGS, "utf8"));
const theme = (id, background, foreground) => ({ id: `custom:${id}`, name: id, colors: { background, foreground, accent: "#7aa2f7" } });
writeFileSync(join(H.appHome, "data/ascii/themes.json"), JSON.stringify({ themes: [theme("night", "#101010", "#eeeeee"), theme("day", "#fafafa", "#202020")] }));
writeFileSync(SETTINGS, "{}");
// settings() is the file, as Herdr sees it; a theme file is listed once it is written.
Object.defineProperty(H, "settings", { get: () => { const s = saved(); return { ...s, ...H.set }; } });
H.set = {}; H.store.layout = "ascii"; H.store["ascii.theme"] = {};
H.themes = ["ascii-live-dark", "ascii-live-light"].map((name) => ({ name }));
H.themes.push(...["gothic-dark", "gothic-light"].map((name) => ({ name, colors: H.theme })));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const shown = () => H.store["ascii.theme.shown"]?.id;

test("picks in a row: what is said, the file and the appearance all tell the last one", async () => {
  const stop = T.startThemes(cx());
  await until("the library", () => T.library().get("custom:night"));
  for (const id of ["night", "day", "night", "day"]) { const p = T.pickTheme({ id: `custom:${id}`, kind: "custom" }); T.followChoice(cx()); await p; T.followChoice(cx()); }
  await until("day", () => shown() === "custom:day");
  await sleep(50);
  assert.equal(saved().appearance, "light");
  assert.equal(JSON.parse(readFileSync(join(H.appHome, "themes/ascii-live-light.json"), "utf8")).background, "#fafafa");
  // The mode is for our own palettes: another theme keeps its own lightness.
  S.setMode("dark"); T.followChoice(cx());
  await sleep(50);
  assert.deepEqual([saved().appearance, shown()], ["light", "custom:day"]);
  await T.applyLook("tui.gothic.dark.off"); T.followChoice(cx());
  await until("gothic", () => shown() === "builtin:gothic");
  assert.equal(saved().appearance, "dark");
  S.setMode("light"); T.followChoice(cx());
  await until("its light half", () => saved().appearance === "light");
  stop();
});

test("settings: changes made together are all kept, and a lost one is told", async () => {
  await Promise.all(Array.from({ length: 8 }, (_, i) => S.editSettings((s) => { s[`k${i}`] = i; })));
  assert.equal(Object.keys(saved()).filter((k) => /^k\d/.test(k)).length, 8);
  const was = readFileSync(SETTINGS, "utf8");
  writeFileSync(SETTINGS, "{ oops");
  await assert.rejects(S.editSettings((s) => { s.a = 1; }), /not valid JSON/);
  assert.equal(readFileSync(SETTINGS, "utf8"), "{ oops");
  writeFileSync(SETTINGS, was);
});
