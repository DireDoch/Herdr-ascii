// The scenes: what each one promises the engine (ascii/mods/ascii/scene/build.js), at the
// sizes a panel really has, and which theme gets which.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SCENES, FALLBACK, sceneFor } from "../ascii/mods/ascii/scene/index.js";
import { plan, look, build, cellFor, MOST, SLOW, SOFT } from "../ascii/mods/ascii/scene/build.js";
import { now, wave, noise } from "../ascii/mods/ascii/scene/kit.js";
import { place } from "../ascii/mods/ascii/env/layout.js";
import { completePalette, readTheme } from "../ascii/mods/ascii/themecolors.js";

const SIZES = [[1200, 675], [905, 540], [2540, 1380], [1500, 520], [760, 330], [905, 1300]];
const omarchy = (name) => readTheme(readFileSync(new URL(`./fixtures/omarchy/${name}.toml`, import.meta.url), "utf8")).palette;
const DARK = omarchy("tokyo-night"), LIGHT = omarchy("white");
const all = [...Object.values(SCENES), FALLBACK];
const planned = (scene, [width, height], palette = DARK) => plan(scene, { width, height }, place({ width, height }), palette);
const run = (work) => { let s, slices = 0; while (!(s = work.next()).done) slices++; return { ...s.value, slices }; };

for (const scene of all) {
  test(`${scene.id}: the subject stands in the clear zone at every size`, () => {
    for (const size of SIZES) {
      const { clear } = place({ width: size[0], height: size[1] }), { subject: s, cell } = planned(scene, size), slack = cell;
      assert.ok(s.w > 0 && s.h > 0 && s.x * cell >= clear.x - slack && s.y * cell >= clear.y - slack && (s.x + s.w) * cell <= clear.x + clear.w + slack && (s.y + s.h) * cell <= clear.y + clear.h + slack, `${size}: ${JSON.stringify(s)}`);
    }
  });

  test(`${scene.id}: pictures are whole, small enough to be written, and drawn in slices`, () => {
    for (const size of SIZES) for (const palette of [DARK, LIGHT]) {
      const p = planned(scene, size, palette), { back, front, sheets, slices } = run(build(p));
      for (const [name, text] of Object.entries({ back, front, ...sheets })) {
        assert.ok(text.length < 1 << 20, `${size} ${name}: ${text.length}`);
        assert.doesNotMatch(text, /NaN|undefined|null|Infinity/, `${size} ${name}`);
      }
      assert.ok(p.w * p.h <= MOST * 1.05 && slices > 20);
      const px = Object.values(p.sprites).reduce((n, s) => n + s.w * s.h * (s.steps ?? 1) * (s.soft ? SOFT ** 2 : 1), 0) * p.cell ** 2;
      assert.ok(px <= Math.max(500_000, size[0] * size[1]), `${size}: sprites hold ${Math.round(px / 1000)}k px`);
    }
  });

  test(`${scene.id}: every colour comes from the theme`, () => {
    // A theme with no hue at all: a colour of the scene's own would show.
    const grey = completePalette(Object.fromEntries(Object.keys(DARK).map((k, i) => [k, k === "background" ? "#222222" : `#${(80 + (i * 7) % 150).toString(16).padStart(2, "0").repeat(3)}`])));
    const { front, back, sheets } = run(build(planned(scene, SIZES[1], grey)));
    for (const [, r, g, b] of [front, back, ...Object.values(sheets)].join("").matchAll(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/g)) assert.ok(r === g && g === b, `#${r}${g}${b}`);
  });

  test(`${scene.id}: the same place and theme give the same picture; every movement closes on itself`, () => {
    const a = planned(scene, SIZES[1]), b = planned(scene, SIZES[1]);
    assert.equal(run(build(a)).front, run(build(b)).front);
    for (const actor of a.actors) {
      assert.ok(a.sprites[actor.sprite], actor.sprite);
      const round = actor.period * SLOW; // the first beat on which both the loop and its pace start again
      for (let t = 0; t < 400; t += 7) {
        const l = look(actor, a, t);
        assert.deepEqual(l, look(actor, a, t + round), `${actor.sprite} at ${t}`);
        assert.ok(l.alpha >= 0 && l.alpha <= 1 && Number.isFinite(l.x) && Number.isFinite(l.y) && l.step >= 0, `${actor.sprite} at ${t}`);
      }
    }
  });

  test(`${scene.id}: without animations, one picture holds it all and there is no sheet`, () => {
    const p = planned(scene, SIZES[1]), still = run(build(p, { still: true }));
    assert.deepEqual(still.sheets, {});
    assert.ok(still.front.length > run(build(p)).front.length);
    assert.equal(still.front, run(build(planned(scene, SIZES[1]), { still: true })).front);
  });
}

test("moving things redraw at most every other beat, but for the rare fast one", () => {
  for (const scene of all) {
    const p = planned(scene, SIZES[1]), seen = (t) => p.actors.map((a) => { const l = look(a, p, t); return l.alpha ? `${l.alpha},${l.step},${l.x},${l.y}` : "-"; }).join(" ");
    let changes = 0; const beats = 2400;
    for (let t = 1; t < beats; t++) if (seen(t) !== seen(t - 1)) changes++;
    assert.ok(changes / beats < 0.8, `${scene.id}: ${changes} redraws in ${beats} beats`);
    assert.ok(changes > 100, `${scene.id} moves`);
  }
});

test("a theme has its own scene, a custom one that of its origin, anything else the common one", () => {
  const tokyo = SCENES["tokyo-night"];
  assert.equal(sceneFor({ id: "official:tokyo-night", kind: "official" }), tokyo);
  assert.equal(sceneFor({ id: "user:tokyo-night", kind: "user" }), tokyo);
  assert.equal(sceneFor({ id: "custom:1", kind: "custom", name: "Mine", sourceTheme: "official:tokyo-night" }), tokyo);
  for (const theme of [null, { id: "custom:2", kind: "custom", name: "Tokyo Night", sourceTheme: null }, { id: "builtin:gothic", kind: "builtin" }, { id: "official:constructor", kind: "official" }, { id: "builtin:tokyo-night", kind: "builtin" }]) assert.equal(sceneFor(theme), FALLBACK);
});

test("tools: the cell grows with the panel; rare events stay in their slot; noise wraps", () => {
  assert.equal(cellFor({ width: 900, height: 500 }), 4);
  assert.ok(cellFor({ width: 2540, height: 1380 }) > 8);
  for (let slot = 0; slot < 8; slot++) {
    const beats = Array.from({ length: 100 }, (_, i) => now(slot * 100 + i, 100, 30, 5)).filter((b) => b >= 0);
    assert.deepEqual(beats, Array.from({ length: 30 }, (_, i) => i));
  }
  assert.ok(Math.abs(wave(0, 40) - wave(40, 40)) < 1e-9 && wave(20, 40) === 1);
  for (let y = 0; y < 3; y += 0.7) assert.ok(Math.abs(noise(0.3, y, 1, 6) - noise(6.3, y, 1, 6)) < 1e-9);
});
