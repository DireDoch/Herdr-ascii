// The Theme page draws the cards on screen only: Herdr drops a render that takes 50 ms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { H, cx } from "./herdr.mjs";

const { ThemePanel, onScreen } = await import("../ascii/mods/ascii/picker/themepanel.js");
const { knownTheme } = await import("../ascii/mods/ascii/themes/themefallback.js");

test("which cards are on screen", () => {
  const tops = [24, 78, 132, 186];
  assert.equal(onScreen(tops, 0, 0), null); // before the first layout
  assert.deepEqual(onScreen(tops, 0, 100), [0, 1]);
  assert.deepEqual(onScreen(tops, 130, 60), [2, 3]);
  assert.equal(onScreen(tops, 900, 100), null);
});

test("of a long list, a few cards are drawn", () => {
  H.checking = true;
  const { palette, theme } = knownTheme("nord"), all = Array.from({ length: 40 }, (_, i) => ({ id: `official:t${i}`, kind: "official", slug: `t${i}`, name: `T${i}`, palette, theme }));
  const page = new ThemePanel(cx()), drawn = [];
  page.list = () => all; page.card = (_x, i) => { drawn.push(i); return null; };
  page.render();
  assert.deepEqual(drawn, [0, 1, 2, 3, 4, 5, 6]);
  page.scroll = { offset: () => ({ x: 0, y: 1000 }), viewport_size: () => ({ width: 400, height: 300 }) };
  assert.ok(page.scrolled());
  drawn.length = 0; page.render();
  assert.ok(drawn.length < 15 && drawn.includes(20), `${drawn}`);
  assert.ok(!page.scrolled());
});
