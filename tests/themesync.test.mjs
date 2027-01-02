// Following Omarchy, and the two other modes: ascii/mods/ascii/themes/themesync.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { machine, colors, NORD } from "./omarchy-home.mjs";
import { createLibrary } from "../ascii/mods/ascii/themes/themelib.js";
import { createSync } from "../ascii/mods/ascii/themes/themesync.js";

const until = async (what, ok) => {
  for (let i = 0; i < 200; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 10)); }
  assert.fail(`timed out: ${what}`);
};
const quiet = () => new Promise((r) => setTimeout(r, 150));

// A running sync; `shown` is every theme Herdr was told to show, in order.
async function run(t, { choice = { mode: "follow" }, ...opts } = {}) {
  const m = machine(opts), shown = [], lib = createLibrary(m.io);
  const s = { choice };
  const sync = createSync({ io: m.io, library: lib, choice: () => s.choice, show: async (x) => { shown.push(x); }, wait: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 20))) });
  t.after(async () => { sync.stop(); await quiet(); m.dispose(); });
  await sync.start();
  return { m, lib, sync, shown, s, bg: () => shown.at(-1)?.theme.background };
}

test("follow: shows Omarchy's active theme at start, then each change", async (t) => {
  const { m, bg, shown } = await run(t);
  assert.equal(bg(), "#2e3440");
  m.setTheme("catppuccin-latte");
  await until("latte", () => bg() === "#eff1f5");
  assert.equal(shown.at(-1).light, true);
  m.setTheme("my-mocha");
  await until("mocha", () => bg() === "#1e1e2e");
});

test("follow: a switch that lands while the files are being read is not missed", async (t) => {
  const { m, bg } = await run(t);
  const read = m.io.readTextFile;
  let slow = true;
  m.io.readTextFile = async (path) => {
    const text = await read(path);
    // Omarchy switches again right after we read the first switch's colours.
    if (slow && path.includes("/current/")) { slow = false; m.setTheme("my-mocha"); await quiet(); }
    return text;
  };
  m.setTheme("catppuccin-latte");
  await until("the last switch", () => bg() === "#1e1e2e");
});

test("manual and custom: Omarchy's changes don't touch what is shown", async (t) => {
  const { m, lib, sync, s, bg } = await run(t);
  s.choice = { mode: "manual", manual: "official:catppuccin-latte" };
  await sync.update();
  assert.equal(bg(), "#eff1f5");
  m.setTheme("my-mocha");
  await until("the library to see the switch", () => lib.active()?.slug === "my-mocha");
  await quiet();
  assert.equal(bg(), "#eff1f5");

  const mine = await lib.create({ name: "Mine", colors: { background: "#010203", foreground: "#ffffff" } });
  s.choice = { ...s.choice, mode: "custom", custom: mine.id };
  await sync.update();
  assert.equal(bg(), "#010203");
  m.setTheme("nord");
  await until("the library to see the switch", () => lib.active()?.slug === "nord");
  assert.equal(bg(), "#010203");

  // Each mode remembers its own pick; follow is back on Omarchy at once.
  s.choice = { ...s.choice, mode: "manual" };
  await sync.update();
  assert.equal(bg(), "#eff1f5");
  s.choice = { ...s.choice, mode: "follow" };
  await sync.update();
  assert.equal(bg(), "#2e3440");
});

test("editing one's own Omarchy theme shows at once when it is the active one", async (t) => {
  const { m, bg, lib } = await run(t);
  m.setTheme("my-mocha");
  await until("mocha", () => bg() === "#1e1e2e");
  m.addUser("my-mocha", colors({ background: "#0a0a0a", foreground: "#ffffff" }));
  await until("the edit", () => bg() === "#0a0a0a");
  assert.equal(lib.get("user:my-mocha").theme.background, "#0a0a0a");
});

test("nothing is shown again when the colours are the same", async (t) => {
  const { m, shown, lib } = await run(t);
  m.setTheme("nord");
  m.addUser("other", colors({ background: "#111111", foreground: "#ffffff" }));
  await until("the new theme", () => lib.get("user:other"));
  await quiet();
  assert.equal(shown.length, 1);
});

test("a selected theme that disappears leaves the last colours on screen", async (t) => {
  const { m, lib, sync, s, shown, bg } = await run(t);
  const mine = await lib.create({ colors: { background: "#010203", foreground: "#ffffff" } });
  s.choice = { mode: "custom", custom: mine.id };
  await sync.update();
  await lib.remove(mine.id);
  await sync.update();
  assert.equal(bg(), "#010203");
  s.choice = { mode: "follow" };
  m.remove(m.current);
  await lib.refresh();
  const count = shown.length;
  await sync.update();
  assert.equal(shown.length, count);
});

test("without Omarchy it starts, shows nothing, and still serves one's own themes", async (t) => {
  const { lib, sync, s, shown, bg } = await run(t, { omarchy: false });
  assert.equal(shown.length, 0);
  const mine = await lib.create({ colors: { background: "#010203", foreground: "#ffffff" } });
  s.choice = { mode: "custom", custom: mine.id };
  await sync.update();
  assert.equal(bg(), "#010203");
});

test("stop: no watch stays open and later changes do nothing", async (t) => {
  const { m, sync, shown } = await run(t);
  await until("the watches", () => m.watches.size === 2);
  sync.stop();
  await quiet();
  assert.equal(m.watches.size, 0);
  m.setTheme("catppuccin-latte");
  await quiet();
  assert.equal(shown.length, 1);
  assert.equal(m.watches.size, 0);
});

test("stop during the first look: nothing starts afterwards", async (t) => {
  const { m, lib } = await run(t);
  let shown = 0;
  const sync = createSync({ io: m.io, library: lib, choice: () => ({ mode: "follow" }), show: async () => { shown++; }, wait: async () => {} });
  const before = m.watches.size, starting = sync.start();
  sync.stop();
  await starting;
  await quiet();
  assert.equal(m.watches.size, before);
  assert.equal(shown, 0);
});

test("one of Herdr's own palettes can be picked in manual mode", async (t) => {
  const m = machine();
  t.after(m.dispose);
  const pair = { id: "builtin:gothic", kind: "builtin", name: "Gothic", palette: {}, theme: {}, light: false };
  const lib = createLibrary(m.io, { builtin: () => [pair] }), shown = [];
  const sync = createSync({ io: m.io, library: lib, choice: () => ({ mode: "manual", manual: "builtin:gothic" }), show: async (x) => { shown.push(x.id); }, wait: async () => {} });
  await sync.start();
  sync.stop();
  assert.deepEqual(shown, ["builtin:gothic"]);
  assert.deepEqual(lib.all().map((x) => x.kind), ["official", "official", "user", "builtin"]);
  await assert.rejects(lib.remove("builtin:gothic"), /read-only/);
});

// A sync over made-up themes: show() is the test's.
const made = (show, extra = {}) => {
  const s = { pick: "a" }, lib = { refresh: async () => {}, active: () => null, folders: () => [], get: (id) => ({ id, kind: "custom", theme: { id } }), ...extra };
  const sync = createSync({ io: {}, library: lib, choice: () => ({ mode: "manual", manual: s.pick }), show, wait: async () => {} });
  return { s, sync };
};

test("two picks in a row end on the last, one shown after the other", async () => {
  let screen = null, busy = 0, most = 0;
  const { s, sync } = made(async (x) => { most = Math.max(most, ++busy); await new Promise((r) => setTimeout(r, x.id === "a" ? 60 : 5)); screen = x.id; busy--; });
  const first = sync.start();
  await new Promise((r) => setTimeout(r, 20));
  s.pick = "b";
  await sync.update(); await first;
  assert.deepEqual([screen, most], ["b", 1]);
  sync.stop();
});

test("a theme that could not be shown is tried again, at once then at the next change", async () => {
  const calls = []; let fail = 1;
  const { s, sync } = made(async (x) => { calls.push(x.id); if (fail-- > 0) throw new Error("stale snapshot"); });
  await sync.start();
  assert.deepEqual(calls, ["a", "a"]);
  s.pick = "b"; fail = 100;
  await assert.rejects(sync.update(), /stale/);
  fail = 0;
  const before = calls.length;
  await sync.update();
  assert.deepEqual(calls.slice(before), ["b"]);
  await sync.update();
  assert.equal(calls.length, before + 1); // shown: nothing more to do
  sync.stop();
});

test("a first look that fails does not stop following Omarchy", async (t) => {
  const m = machine(), lib = createLibrary(m.io), shown = [], exec = m.io.exec;
  let broken = true;
  m.io.exec = async (...a) => { if (broken) throw new Error("no"); return exec(...a); };
  const sync = createSync({ io: m.io, library: lib, choice: () => ({ mode: "follow" }), show: async (x) => { shown.push(x.slug); }, wait: async () => { await quiet(); } });
  t.after(async () => { sync.stop(); await quiet(); m.dispose(); });
  await sync.start();
  broken = false;
  m.setTheme("catppuccin-latte");
  await until("latte", () => shown.at(-1) === "catppuccin-latte");
});
