// The pictures of scenes, drawn once: ascii/mods/ascii/scene/store.js. And the theme cards'.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { H, cx, sleep } from "./herdr.mjs";

const S = await import("../ascii/mods/ascii/scene/store.js");
const { sceneFor, SCENES, COMMON } = await import("../ascii/mods/ascii/scene/index.js");
const { knownTheme } = await import("../ascii/mods/ascii/themes/themefallback.js");
const home = mkdtempSync(join(tmpdir(), "store-test-")), exec = H.exec;
test.after(() => rmSync(home, { recursive: true, force: true }));
H.appHome = home; H.home = home;
mkdirSync(join(home, "mods"));
symlinkSync(fileURLToPath(new URL("../ascii/mods/ascii", import.meta.url)), join(home, "mods/ascii"));
let drawn = 0;
H.exec = async (c, a, o) => { if (c === "node") drawn++; return exec(c, a, o); };
const size = { width: 400, height: 260 }, { palette } = knownTheme("nord");
const want = (more) => ({ ...S.wanted(size), palette, still: true, ...more }), go = () => true, none = () => {};

test("asked by two at once, a picture is drawn once", async () => {
  const f = want({ skin: "tui" }), said = [];
  const [a, b] = await Promise.all([S.ready(cx(), f, go, (e) => said.push(e)), S.ready(cx(), f, go, (e) => said.push(e))]);
  assert.equal(a.key, b.key); assert.equal(drawn, 1); assert.equal(said.length, 2);
  assert.equal(S.inMemory(f).key, a.key);
  await S.ready(cx(), f, go, none); assert.equal(drawn, 1);
});

test("a view that closes while it draws does not hold the next one", async () => {
  const f = want({ skin: "dos" }), run = H.exec;
  // Closed: its tasks stop for good, without a word.
  const closed = { ...cx(), sleep: () => new Promise(() => {}) }; closed.spawn = (g) => g(closed);
  let hang = true;
  H.exec = (c, ...a) => (c === "node" && hang ? (hang = false, new Promise(() => {})) : run(c, ...a));
  S.ready(closed, f, go, none);
  await sleep(10);
  const from = Date.now(), entry = await S.ready(cx(), f, go, none);
  assert.ok(entry); assert.ok(Date.now() - from < 4000);
  H.exec = run;
});

test("cards: the scene of the panels, whatever the name; on disk, and out of their way", async () => {
  const tokyo = { id: "official:tokyo-night", kind: "official", slug: "tokyo-night", name: "Tokyo Night", palette };
  const mine = { id: "custom:x", kind: "custom", name: "Forest mix", sourceTheme: tokyo.id, palette }, nord = { id: "official:nord", kind: "official", slug: "nord", name: "Nord", palette };
  assert.deepEqual([tokyo, mine, nord].map((t) => sceneFor(t)), [SCENES["tokyo-night"][0].scene, SCENES["tokyo-night"][0].scene, COMMON[0].scene]);
  const of = (t) => S.cardPicture(t, "tui"), bay = of(tokyo);
  S.pickScene("tokyo-night", "window"); assert.notEqual(of(tokyo), bay); // the one picked
  S.pickScene("tokyo-night", "bay"); assert.equal(of(tokyo), bay);
  assert.equal(of(tokyo), of(mine)); assert.notEqual(of(tokyo), of(nord));
  drawn = 0;
  await S.cards(cx(), [tokyo, mine, nord, { id: "x", palette: {} }], "tui", go);
  assert.equal(drawn, 1);
  for (const t of [tokyo, nord]) assert.ok(existsSync(join(home, of(t))));
  // Without Node, in here.
  H.exec = async (c, ...a) => { if (c === "node") throw new Error("program not found"); return exec(c, ...a); };
  await S.cards(cx(), [nord], "dos", go);
  assert.ok(existsSync(join(home, S.cardPicture(nord, "dos"))));
});
