// The scenes: what each one promises the engine (ascii/mods/ascii/scene/build.js), at the
// sizes a panel really has, and which theme gets which.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SCENES, COMMON, everyScene, scenesFor, pickedIn, sceneFor } from "../ascii/mods/ascii/scene/index.js";
import { plan, look, looks, build, cellFor, MOST, MOST_LETTERS, SLOW, SOFT } from "../ascii/mods/ascii/scene/build.js";
import { now, wave, noise } from "../ascii/mods/ascii/scene/kit.js";
import { canvas, cells, read, calm, M } from "../ascii/mods/ascii/scene/cells.js";
import { PROFILES, profileFor } from "../ascii/mods/ascii/scene/profiles.js";
import { MOTIONS, motionFor } from "../ascii/mods/ascii/scene/motion.js";
import { SKINS } from "../ascii/mods/ascii/base/art.js";
import { catAt } from "../ascii/mods/ascii/scene/scenes/tokyo-window.js";
import { SCENERY } from "../ascii/mods/ascii/base/inks.js";
import { place, placeAlone } from "../ascii/mods/ascii/base/layout.js";
import { completePalette, readTheme, contrast, mix } from "../ascii/mods/ascii/base/themecolors.js";

const SIZES = [[1200, 675], [905, 540], [2540, 1380], [1500, 520], [760, 330], [905, 1300]];
const omarchy = (name) => readTheme(readFileSync(new URL(`./fixtures/omarchy/${name}.toml`, import.meta.url), "utf8")).palette;
const DARK = omarchy("tokyo-night"), LIGHT = omarchy("white");
// Every scene twice: seen alone it has the whole panel, else the panels lie over it.
const [BAY, WINDOW] = SCENES["tokyo-night"].map((x) => x.scene), CAT = SCENES["tokyo-night"][1].cat, RIDGES = COMMON[0].scene;
const alone = new Set(everyScene), under = everyScene.map((x) => ({ ...x, id: `${x.id}, under panels` })), all = [...alone, ...under], underOf = (scene) => under[everyScene.indexOf(scene)];
const rectsOf = (scene, size) => (alone.has(scene) ? placeAlone : place)(size);
const planned = (scene, [width, height], palette = DARK, skin = "ascii") => plan(scene, { width, height }, rectsOf(scene, { width, height }), palette, skin);
const moving = all.filter((s) => !s.letters), lettered = all.filter((s) => s.letters), skins = Object.keys(PROFILES);
const run = (work) => { let s, slices = 0; while (!(s = work.next()).done) slices++; return { ...s.value, slices }; };

for (const scene of all) {
  // A lettered scene is one picture for the whole panel: under the panels, its tower is what
  // shows: across the zone, its tip over it or well inside.
  test(`${scene.id}: the subject stands in the clear zone at every size`, () => {
    if (scene.letters && !alone.has(scene)) {
      for (const size of SIZES) { const p = planned(scene, size), { view } = rectsOf(scene, { width: size[0], height: size[1] }), { decks } = p.places.tower, d = decks.at(-1), tip = p.places.tower.tip * p.high; assert.ok(d.x * p.wide >= view.x && (d.x + d.w) * p.wide <= view.x + view.w && tip < view.y + view.h * 0.75, `${size}: ${JSON.stringify([d, tip, view])}`); }
      return;
    }
    for (const size of SIZES) {
      const clear = alone.has(scene) ? { x: 0, y: 0, w: size[0], h: size[1] } : place({ width: size[0], height: size[1] }).clear, { subject: s, cell } = planned(scene, size), slack = cell;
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
      assert.ok((scene.letters ? p.cols * p.rows <= MOST_LETTERS * 1.05 : p.w * p.h <= MOST * 1.05) && slices > 20);
      const px = Object.values(p.sprites).reduce((n, s) => n + s.w * s.h * (s.steps ?? 1) * (s.soft ? SOFT ** 2 : 1), 0) * p.cell ** 2;
      assert.ok(px <= Math.max(500_000, size[0] * size[1]) * (p.layers ? 1.5 : alone.has(scene) ? 1.25 : 1), `${size}: sprites hold ${Math.round(px / 1000)}k px`);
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
    if (p.actors.length) assert.ok(still.front.length > run(build(p)).front.length);
    assert.equal(still.front, run(build(planned(scene, SIZES[1]), { still: true })).front);
  });
}

test("moving things redraw at most every other beat, but for the rare fast one", () => {
  for (const scene of moving) {
    const p = planned(scene, SIZES[1]), seen = (t) => p.actors.map((a) => { const l = look(a, p, t); return l.alpha ? `${l.alpha},${l.step},${l.x},${l.y}` : "-"; }).join(" ");
    let changes = 0; const beats = 2400;
    for (let t = 1; t < beats; t++) if (seen(t) !== seen(t - 1)) changes++;
    assert.ok(changes / beats < 0.8, `${scene.id}: ${changes} redraws in ${beats} beats`);
    assert.ok(changes > 100, `${scene.id} moves`);
  }
});

// ---- scenes in letters: one scene, a profile for each skin

const samples = (scene, size, palette = DARK) => { const p = planned(scene, size, palette), s = canvas(p.cols, p.rows), work = p.paint(s, palette); while (!work.next().done); return { p, s }; };
const typed = (s, skin, palette = DARK) => { const work = read(s, PROFILES[skin], palette); let r; while (!(r = work.next()).done); return r.value; };

test("every skin of the picker has its profile; an unknown one is drawn in ASCII", () => {
  assert.deepEqual(SKINS.map((s) => s.id).sort(), [...skins].sort());
  for (const s of [undefined, null, "nope", "constructor"]) assert.equal(profileFor(s), PROFILES.ascii);
});

for (const scene of lettered) {
  test(`${scene.id}: each skin keeps to its own characters, and no two pictures are alike`, () => {
    const { s } = samples(scene, SIZES[1]), sets = {};
    for (const skin of skins) sets[skin] = new Set(typed(s, skin).list.map((c) => c[2]));
    for (const skin of ["ascii", "rogue"]) for (const ch of sets[skin]) assert.match(ch, /^[ -~]$/, `${skin}: ${ch}`);
    assert.ok([..."│─┌┐╳"].every((ch) => sets.tui.has(ch)) && [...sets.tui].some((ch) => ch >= "\ue000"), "box drawing and braille");
    assert.ok([..."█▀░▒"].every((ch) => sets.dos.has(ch)), "blocks and shades");
    for (const a of skins) for (const b of skins) if (a < b) { const both = [...sets[a]].filter((ch) => sets[b].has(ch)).length; assert.ok(both < Math.max(sets[a].size, sets[b].size) * 0.7, `${a} and ${b} share ${both}`); }
    const colours = new Set(typed(s, "dos").list.flatMap((c) => [c[3], c[4]]).filter(Boolean));
    assert.ok(colours.size <= 16, `DOS has ${colours.size} colours`);
  });

  test(`${scene.id}: the landmarks are in the same cells whatever the skin`, () => {
    const { s } = samples(scene, SIZES[1]), marks = new Map(), work = cells(s, (c) => { if ([M.beam, M.deck].includes(c.mat) || (c.mat === M.moon && c.cover === 1)) marks.set(`${c.x},${c.y}`, c.mat); });
    while (!work.next().done);
    assert.ok(marks.size > 300);
    for (const skin of skins) { const drawn = new Set(typed(s, skin).list.filter((c) => c[2] !== " " || c[4]).map((c) => `${c[0]},${c[1]}`)), missing = [...marks.keys()].filter((k) => !drawn.has(k)).length; assert.ok(missing <= marks.size * 0.03, `${skin}: ${missing} of ${marks.size}`); }
  });

  test(`${scene.id}: every skin holds at every size, in the theme's colours, and stays calm under text`, () => {
    for (const skin of skins) for (const size of SIZES) {
      const { back, front } = run(build(planned(scene, size, DARK, skin)));
      for (const text of [back, front]) { assert.ok(text.length < 1 << 20, `${skin} ${size}: ${text.length}`); assert.doesNotMatch(text, /NaN|undefined|null|Infinity/, `${skin} ${size}`); }
    }
    for (const palette of [DARK, LIGHT]) for (const skin of skins) {
      const ground = palette.darker_background, most = contrast(mix(ground, palette.foreground, SCENERY), ground) + 0.01;
      for (const [hex] of run(build(planned(scene, SIZES[1], palette, skin))).back.matchAll(/#[0-9a-f]{6}/g)) assert.ok(contrast(hex, ground) <= most, `${skin}: ${hex}`);
    }
  });
}

test("a scene with actors stays calm under text too, day and night", () => {
  for (const palette of [DARK, LIGHT]) {
    const ground = palette.background, most = contrast(mix(ground, palette.foreground, SCENERY), ground) + 0.01;
    for (const [hex] of run(build(planned(RIDGES, SIZES[1], palette))).back.matchAll(/#[0-9a-f]{6}\b/g)) assert.ok(contrast(hex, ground) <= most, hex);
  }
});

test("seen alone, a scene leaves nothing calm: one light from edge to edge, more of it on the moon's side", () => {
  for (const scene of alone) for (const size of SIZES) { const { clip, cell } = planned(scene, size); assert.ok(clip.x === 0 && clip.y === 0 && clip.w * cell >= size[0] - 1 && clip.h * cell >= size[1] - 1, `${scene.id} ${size}`); }
  const { s } = samples(BAY, SIZES[1]); let left = 0, right = 0, signs = 0;
  for (let i = 0; i < s.lum.length; i++) { if (i % s.W < s.W / 2) left += s.lum[i]; else right += s.lum[i]; if (s.mat[i] === M.sign) signs++; }
  assert.ok(left > right * 1.1, `${left} ${right}`);
  assert.ok(signs > 0 && signs < s.lum.length * 0.05, `signs: ${signs / s.lum.length}`);
});

test("at the window, whatever moves outside stays outside, behind the two at the sill", () => {
  for (const scene of [CAT, underOf(CAT)]) for (const skin of skins) for (const size of SIZES) {
    const p = planned(scene, size, DARK, skin), [gx, gy, gw, gh] = p.places.glass, names = Object.keys(p.layers);
    for (const l of Object.values(p.layers)) assert.ok(l.x >= 0 && l.y >= 0 && l.w > 0 && l.h > 0 && l.x + l.w <= p.cols && l.y + l.h <= p.rows, `${size}`);
    for (let t = 0; t < 1400; t += 6) {
      const items = p.moves(t), first = items.findIndex((i) => names.includes(i.pic));
      assert.ok(items.slice(first).every((i) => names.includes(i.pic)) && items.some((i) => i.pic === "person"));
      for (const i of items.slice(0, first)) assert.ok(i.x >= gx && i.y >= gy && i.x + i.w <= gx + gw && i.y + i.h <= gy + gh, `${skin} ${size} ${t}: ${i.pic}`);
    }
  }
});

test("under the panels the two at the sill are calm, and lit only in the clear", () => {
  for (const palette of [DARK, LIGHT]) for (const skin of skins) {
    const p = planned(underOf(CAT), SIZES[0], palette, skin), { sheets } = run(build(p)), ground = palette.darker_background, most = contrast(mix(ground, palette.foreground, SCENERY), ground) + 0.01;
    for (const [name, l] of Object.entries(p.layers)) {
      assert.equal(p.sprites[name].steps, l.steps * 2);
      // Each row's colours, by the half of the sheet it is in.
      for (const [, fill, body] of sheets[name].matchAll(/<(?:path|g) fill="(#[0-9a-f]{6})"([^>]*>(?:<use[^>]*>)*)/g)) {
        const ys = [...[...body.matchAll(/ y="(\d+)"/g)].map((m) => m[1] / 120), ...[...body.matchAll(/M\d+ (\d+)h/g)].map((m) => +m[1])];
        if (ys.some((y) => y >= l.h * l.steps)) assert.ok(contrast(fill, ground) <= most, `${skin} ${name}: ${fill}`);
      }
    }
    const { x, y, w, h } = p.clip;
    for (let t = 0; t < 1400; t += 14) for (const i of p.moves(t)) if (p.layers[i.pic] && i.step < p.layers[i.pic].steps) assert.ok(i.x * 3 >= x && i.y * 6 >= y && (i.x + i.w) * 3 <= x + w && (i.y + i.h) * 6 <= y + h, `${skin} ${t}: ${i.pic}`);
  }
});

test("the cat: in one place at a time, asleep more than half of it, its eyes of a colour nothing else has", () => {
  const seen = new Set(); let asleep = 0;
  for (let t = 0; t < 1600; t++) { const c = catAt(t); assert.ok((c.sit === null) !== (c.lie === null) && (c.tail === null) === (c.sit === null), `${t}`); assert.ok(c.zzz === null || c.lie === 1); if (c.lie === 1) asleep++; for (const [k, v] of Object.entries(c)) if (v !== null) seen.add(k + v); }
  assert.ok(asleep / 1600 > 0.4 && asleep / 1600 < 0.7, `${asleep}`); assert.equal(seen.size, 4 + 2 + 3 + 3);
  const { front, sheets } = run(build(planned(CAT, SIZES[1]))), green = DARK.bright_green;
  for (const name of ["sit", "lie"]) assert.ok(sheets[name].includes(green), name);
  for (const [name, text] of Object.entries({ front, ...sheets })) if (!["sit", "lie"].includes(name)) assert.ok(!text.includes(green), name);
  const still = (scene) => run(build(planned(scene, SIZES[1]), { still: true })).front;
  assert.notEqual(still(CAT), still(WINDOW)); // it is there without animations too
});

test("one score for every skin: the same things, at the same place and time", () => {
  assert.deepEqual(Object.keys(MOTIONS).sort(), [...skins].sort());
  for (const scene of lettered) for (const size of SIZES) {
    const plans = skins.map((skin) => planned(scene, size, DARK, skin)), seen = new Set();
    for (let t = 0; t < 1600; t += 4) {
      const cast = plans.map((p) => p.moves(t).filter((i) => p.sprites[i.pic]?.cells && i.pic !== "edge").map((i) => { seen.add(i.pic); return `${i.pic} ${i.x} ${i.y}`; }));
      for (const c of cast) { const a = c.filter((x) => !/craft|beast|walker|bolt|wreck/.test(x)), b = cast[0].filter((x) => !/craft|beast|walker|bolt|wreck/.test(x)); if (size === SIZES[1]) assert.deepEqual(a, b, `beat ${t}`); }
    }
    for (const name of ["petal", "meteor", "craft", "light", "walker", "corner", "hero", "beast", "bolt", "wreck"]) if (name !== "walker" || plans[0].places.street) assert.ok(seen.has(name), `${size}: ${name} never comes`);
  }
});

test("each skin plays it its own way: by whole characters, within its means, few redraws", () => {
  const P = planned(lettered[0], SIZES[1]), looks = new Map();
  for (const skin of skins) {
    const p = planned(lettered[0], SIZES[1], DARK, skin), again = planned(lettered[0], SIZES[1], DARK, skin); let last, changes = 0;
    for (let t = 0; t < 2400; t++) {
      const items = p.moves(t), now = JSON.stringify(items);
      if (now !== last) changes++;
      last = now;
      assert.ok(items.length <= 54, `${skin}: ${items.length} at ${t}`);
      for (const i of items) assert.ok([i.x, i.y, i.w, i.h, i.step, i.dx, i.dy].every(Number.isInteger) && i.w > 0 && i.h > 0 && (!p.sprites[i.pic]?.steps || i.step < p.sprites[i.pic].steps), `${skin} at ${t}: ${JSON.stringify(i)}`);
      if (t % 97 === 0) assert.equal(JSON.stringify(again.moves(t)), now);
    }
    assert.ok(changes <= 1201 && changes > 500, `${skin}: ${changes}`);
    const chars = Object.values(p.sprites).flatMap((s) => s.cells?.steps.flat() ?? []).map((c) => c[2]);
    if (skin === "ascii" || skin === "rogue") for (const ch of chars) assert.match(ch, /^[ -~]$/);
    const { sheets } = run(build(p));
    for (const other of looks.values()) for (const name of ["alt", "meteor", "beast", "hero"]) assert.notEqual(sheets[name], other[name], `${skin} ${name}`);
    looks.set(skin, sheets);
    if (skin === "dos") assert.ok(new Set((sheets.alt + run(build(p)).front).match(/#[0-9a-f]{6}/g)).size <= 17);
    motionFor(skin, { p: DARK, cols: P.cols, rows: P.rows, view: { x: 100, y: 10, w: 90, h: 20 } }).at(150); // a scene that names nothing
  }
});

test("what moves stays few in every scene, fewer under the panels", () => {
  for (const scene of lettered) for (const skin of skins) { const p = planned(scene, SIZES[2], DARK, skin); for (let t = 0; t < 2400; t += 4) { const n = p.moves(t).length; assert.ok(n <= (alone.has(scene) ? 54 : 48), `${scene.id} ${skin}: ${n} at ${t}`); } }
});

test("every scene says what moves, in letters or with actors, before the first beat too", () => {
  for (const scene of all) for (const beat of [null, 0, 7, 500]) {
    const p = planned(scene, SIZES[1]), list = looks(p, beat);
    assert.ok(Array.isArray(list) && list.length, `${scene.id} at ${beat}`);
    if (!p.moves) assert.equal(list.length, p.actors.length);
  }
});

test("a theme has its own scenes, a custom one those of its origin, anything else the common one", () => {
  const tokyo = SCENES["tokyo-night"], custom = { id: "custom:1", kind: "custom", name: "Mine", sourceTheme: "official:tokyo-night" }, official = { id: "official:tokyo-night", kind: "official" };
  for (const theme of [official, { id: "user:tokyo-night", kind: "user" }, custom]) assert.deepEqual(scenesFor(theme), { id: "tokyo-night", list: tokyo });
  for (const theme of [null, { id: "custom:2", kind: "custom", name: "Tokyo Night", sourceTheme: null }, { id: "builtin:gothic", kind: "builtin" }, { id: "official:constructor", kind: "official" }, { id: "builtin:tokyo-night", kind: "builtin" }]) { assert.equal(scenesFor(theme).list, COMMON); assert.equal(sceneFor(theme, { picks: { "tokyo-night": "window" }, cat: true }), RIDGES); }
  for (const [name, cat, scene] of [[undefined, true, BAY], ["bay", true, BAY], ["window", false, WINDOW], ["window", true, CAT], ["gone", true, BAY]]) assert.equal(sceneFor(custom, { picks: { "tokyo-night": name }, cat }), scene);
  assert.equal(pickedIn(scenesFor(official), undefined), 0);
});

test("scenes: names told apart within a theme, ids everywhere", () => {
  for (const list of [...Object.values(SCENES), COMMON]) assert.ok(list.length && new Set(list.map((x) => x.name)).size === list.length);
  assert.equal(new Set(everyScene.map((x) => x.id)).size, everyScene.length);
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

test("Node's pictures are those Herdr would draw; done ones stay, old ones go", async () => {
  const { execFileSync } = await import("node:child_process"), { mkdtempSync, mkdirSync, writeFileSync, utimesSync, readFileSync: read, readdirSync, statSync, rmSync } = await import("node:fs"), { tmpdir } = await import("node:os"), { join } = await import("node:path");
  const folder = mkdtempSync(join(tmpdir(), "scene-")), [width, height] = SIZES[1], size = { width, height };
  const draw = (jobs, more) => execFileSync("node", [new URL("../ascii/mods/ascii/scene/draw.mjs", import.meta.url).pathname, JSON.stringify({ folder, jobs, ...more })]);
  try {
    const jobs = all.flatMap((scene) => ["ascii", "dos"].map((skin) => ({ dir: `${scene.id}${skin}`.replace(/[^a-z]/g, ""), key: `${scene.id} ${skin}`, scene: scene.id.split(",")[0], size, rects: rectsOf(scene, size), skin, palette: DARK, still: false })));
    draw(jobs);
    for (const { dir, key, skin } of jobs) {
      const p = planned(all.find((s) => key === `${s.id} ${skin}`), SIZES[1], DARK, skin), made = run(build(p)), at = (name) => read(join(folder, dir, name), "utf8");
      assert.equal(at("key.txt"), key); assert.equal(at("back.svg"), made.back); assert.equal(at("front.svg"), made.front);
      Object.keys(p.sprites).forEach((name, i) => assert.equal(at(`${i}.svg`), made.sheets[name]));
      assert.ok(readdirSync(join(folder, dir)).every((name) => /\.(svg|txt)$/.test(name)));
    }
    const first = jobs[0].dir, before = statSync(join(folder, first, "back.svg")).mtimeMs;
    for (const [name, age] of [["old1", 300], ["old2", 200], ["kept", 400]]) { mkdirSync(join(folder, name)); const f = join(folder, name, "key.txt"); writeFileSync(f, name); utimesSync(f, new Date(Date.now() - age * 1000), new Date(Date.now() - age * 1000)); }
    mkdirSync(join(folder, "not-ours")); mkdirSync(join(folder, "nokey"));
    draw(jobs, { keep: ["kept"], most: jobs.length + 2 });
    assert.equal(statSync(join(folder, first, "back.svg")).mtimeMs, before);
    assert.deepEqual(readdirSync(folder).sort(), [...jobs.map((j) => j.dir), "kept", "nokey", "not-ours", "old2"].sort());
  } finally { rmSync(folder, { recursive: true }); }
});
