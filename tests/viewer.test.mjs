// The Images panel's pure logic: formats, decoding plans, the folder list, fitting, SVG timing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kindOf, extOf, LINK_PATTERN, parseProbe, parsePdf, SVG_MOVES, plan, motion, TIER, ANIM_PIXELS } from "../ascii/mods/ascii/view/formats.js";
import { parseListing, scrollTo, neighbours, spaceFolder } from "../ascii/mods/ascii/view/folder.js";
import { fit, clampPan } from "../ascii/mods/ascii/view/fit.js";
import { timeline, clock } from "../ascii/mods/ascii/view/timeline.mjs";

test("formats: known by extension, whatever its case", () => {
  assert.equal(kindOf("/a/Photo.JPG"), "raster");
  assert.equal(kindOf("scan.HEIC"), "raster");
  assert.equal(kindOf("raw.cr2"), "raster");
  assert.equal(kindOf("logo.svg"), "svg");
  assert.equal(kindOf("paper.pdf"), "pdf");
  assert.equal(kindOf("fig.eps"), "ps");
  assert.equal(kindOf("notes.txt"), null);
  assert.equal(kindOf("/a.png/README"), null);
  assert.equal(kindOf(".png"), null, "a dot file has no extension");
  assert.equal(extOf("a.tar.PNG"), "png");
});

test("terminal links: mod.json carries the pattern of formats.js", () => {
  const mod = JSON.parse(readFileSync(new URL("../ascii/mods/ascii/mod.json", import.meta.url)));
  assert.deepEqual(mod.link_handlers, [{ kind: "file", pattern: LINK_PATTERN }]);
});

test("probe: size, frames, and a sideways photo's real size", () => {
  assert.deepEqual(parseProbe("300 200 1 Undefined\n", "png"), { w: 300, h: 200, frames: 1, pages: 1, first: 1, upright: true });
  assert.deepEqual(parseProbe("300 200 1 RightTop\n", "jpg"), { w: 200, h: 300, frames: 1, pages: 1, first: 1, upright: false });
  assert.equal(parseProbe("10 10 3 Undefined\n10 10 3 Undefined\n10 10 3 Undefined\n", "gif").frames, 3);
  const png = parseProbe("10 10 1 Undefined\n89504e47000000086163544c0000003c00000000", "png");
  assert.equal(png.frames, 60, "an APNG reads as one picture: its acTL chunk has the count");
  assert.equal(parseProbe("10 10 1 Undefined\n89504e47", "png").frames, 1);
  const tiff = parseProbe("10 10 2 Undefined\n20 30 2 Undefined\n", "tiff");
  assert.deepEqual([tiff.pages, tiff.frames], [2, 1], "TIFF pages are pages, not frames");
  assert.equal(parseProbe("16 16 2 Undefined\n64 64 2 Undefined\n", "ico").first, 2, "an icon opens on its largest picture");
  assert.equal(parseProbe("90 80 5 Undefined\n10 10 5 Undefined\n", "psd").pages, 1, "a PSD shows its composite, not its layers");
  assert.throws(() => parseProbe("", "png"));
});

test("pdf: pages with their own size, turned when the page is", () => {
  const doc = parsePdf("Title: x\nPages:           2\nPage    1 size:  612 x 792 pts (letter)\nPage    1 rot:   0\nPage    2 size:  612 x 792 pts (letter)\nPage    2 rot:   90\n");
  assert.equal(doc.pages, 2);
  assert.deepEqual(doc.sizes, [{ w: 612, h: 792 }, { w: 792, h: 612 }]);
  assert.throws(() => parsePdf("nothing"));
});

const svgMoves = (text) => new RegExp(SVG_MOVES, "m").test(text);
test("svg: tells a moving one from a still one", () => {
  assert.equal(svgMoves('<svg><circle><animate attributeName="r"/></circle></svg>'), true);
  assert.equal(svgMoves("<svg><style>@keyframes a{} g{animation:a 1s}</style></svg>"), true);
  assert.equal(svgMoves("<svg><svg:animateTransform/></svg>"), true);
  assert.equal(svgMoves("<svg><set\n attributeName='x'/></svg>"), true);
  assert.equal(svgMoves("<svg><title>animate me</title></svg>"), false);
});

const info = (over) => ({ w: 800, h: 600, frames: 1, pages: 1, first: 1, upright: true, ...over });

test("plan: what Herdr can draw is shown as is", () => {
  assert.equal(plan("raster", "png", "IN", "OUT", info()).native, true);
  assert.deepEqual(plan("raster", "gif", "IN", "OUT", info({ frames: 10 })), { native: true, playing: true });
  assert.equal(plan("raster", "png", "IN", "OUT", info({ frames: 10 })).playing, false, "Herdr doesn't play a moving PNG");
  assert.equal(plan("raster", "png", "IN", "OUT", info({ w: 9000, h: 9000 })).native, undefined, "too big: reduced");
  assert.equal(plan("raster", "jpg", "IN", "OUT", info({ upright: false })).native, undefined, "sideways: turned");
  assert.equal(plan("raster", "heic", "IN", "OUT", info()).native, undefined);
});

test("plan: the decoder of each format, one page, one size", () => {
  const cmd = (...a) => plan(...a).argv.join(" ");
  assert.match(cmd("raster", "heic", "IN", "OUT", info()), /^magick .*IN\[0\] .*OUT\.png$/);
  assert.match(cmd("raster", "jpg", "IN", "OUT", info({ w: 9000, h: 9000 })), /jpeg:size=2048x2048 IN\[0\] -auto-orient .*OUT\.jpg$/);
  assert.match(cmd("raster", "tiff", "IN", "OUT", info({ pages: 3 }), { page: 2 }), /IN\[1\]/);
  assert.match(cmd("raster", "xcf", "IN", "OUT", info()), /IN -background none -layers merge/);
  assert.match(cmd("pdf", "pdf", "IN", "OUT", { pages: 9 }, { page: 4 }), /^pdftocairo -f 4 -l 4 -singlefile -scale-to 2048 -jpeg .*IN OUT$/);
  assert.match(cmd("svg", "svg", "IN", "OUT", {}, { tier: TIER * 2 }), /^rsvg-convert .*-w 4096 -h 4096/);
  assert.match(cmd("ps", "eps", "IN", "OUT", {}), /^gs .*-dSAFER/);
});

test("motion: a second pass only for what moves and Herdr can't play itself", () => {
  assert.equal(motion("raster", "gif", "IN", "OUT", info({ frames: 9 })), null, "already playing");
  assert.equal(motion("raster", "png", "IN", "OUT", info()), null);
  assert.match(motion("raster", "png", "IN", "OUT", info({ frames: 2 })).argv.join(" "), /^ffmpeg .*OUT\.webp$/);
  assert.match(motion("raster", "jxl", "IN", "OUT", info({ frames: 9 })).argv.join(" "), /^magick IN -coalesce/);
  assert.equal(motion("svg", "svg", "IN", "OUT", { moves: false }), null);
  assert.equal(motion("svg", "svg", "IN", "OUT", { moves: true }, { script: "S" }).argv[1], "S");
});

test("motion: a huge animation is reduced to the memory budget", () => {
  const big = info({ w: 1920, h: 1080, frames: 300 });
  assert.equal(plan("raster", "gif", "IN", "OUT", big).native, undefined);
  const [, w, h] = motion("raster", "gif", "IN", "OUT", big).argv.join(" ").match(/scale=(\d+):(\d+)/);
  assert.ok(w * h * 300 <= ANIM_PIXELS * 1.02, `${w}x${h}`);
});

test("folder: folders first, natural order, hidden and foreign files left out", () => {
  const raw = ["f 5 1.5 img10.png", "f 5 1.5 img2.png", "d 0 1 zoo", "f 9 1 notes.txt", "f 9 1 .hidden.png", "d 0 1 .git", "f 7 2.25 a b.pdf"].join("\0") + "\0";
  assert.deepEqual(parseListing(raw).map((e) => e.name), ["zoo", "a b.pdf", "img2.png", "img10.png"]);
  assert.deepEqual(parseListing(raw)[1], { name: "a b.pdf", dir: false, size: 7, time: "2.25" });
  assert.equal(parseListing(raw, ".hidden.png").some((e) => e.name === ".hidden.png"), true, "unless asked for by name");
  assert.deepEqual(parseListing(""), []);
});

test("folder: the list scrolls just enough, with a margin", () => {
  assert.equal(scrollTo(0, 0, 10, 100), 0);
  assert.equal(scrollTo(0, 9, 10, 100), 2);
  assert.equal(scrollTo(50, 40, 10, 100), 38);
  assert.equal(scrollTo(0, 99, 10, 100), 90);
  assert.equal(scrollTo(5, 1, 10, 3), 0, "all fit");
});

test("folder: neighbours to prepare, nearest first, files only", () => {
  const list = [{ dir: true }, { name: "a" }, { name: "b" }, { name: "c" }].map((e) => ({ dir: false, ...e }));
  assert.deepEqual(neighbours(list, 2).map((e) => e.name), ["c", "a"]);
  assert.deepEqual(neighbours(list, 1).map((e) => e.name), ["b"]);
});

test("folder: a space opens where its first terminal is, as its name says", () => {
  const space = { folder: "/made/here", tabs: [{ id: "a" }, { id: "b" }, { id: "c" }] };
  const panes = [{ tab: "c", terminal: "t3", cwd: "/c" }, { tab: "x", terminal: "t9", cwd: "/other" }, { tab: "a", terminal: null, mod: "ascii" }, { tab: "b", terminal: "t2", cwd: "/b", focused: false }, { tab: "c", terminal: "t4", cwd: "/focused", focused: true }];
  assert.equal(spaceFolder(space, panes), "/b");
  assert.equal(spaceFolder(space, []), "/made/here");
  assert.equal(spaceFolder(undefined, panes), null);
});

test("fit: whole picture, never blown up unless it is a drawing", () => {
  assert.deepEqual(fit({ w: 200, h: 100 }, { width: 100, height: 100 }), { width: 100, height: 50 });
  assert.deepEqual(fit({ w: 10, h: 10 }, { width: 100, height: 100 }), { width: 10, height: 10 });
  assert.deepEqual(fit({ w: 10, h: 10, vector: true }, { width: 100, height: 100 }), { width: 100, height: 100 });
  assert.deepEqual(fit({ w: 200, h: 100 }, { width: 100, height: 100 }, 2), { width: 200, height: 100 });
});

test("fit: a drag never loses the picture", () => {
  const box = { width: 100, height: 100 };
  assert.deepEqual(clampPan({ x: 500, y: 9 }, { width: 200, height: 80 }, box), { x: 50, y: 0 });
  assert.deepEqual(clampPan({ x: -500, y: 0 }, { width: 200, height: 80 }, box), { x: -50, y: 0 });
});

test("svg timing: loops close, one-shots play to the end", () => {
  assert.deepEqual(timeline([{ delay: 0, period: 2, count: Infinity }]), { start: 0, length: 2 });
  assert.deepEqual(timeline([{ delay: 0, period: 2, count: Infinity }, { delay: 1, period: 3, count: Infinity }]), { start: 1, length: 6 });
  assert.deepEqual(timeline([{ delay: 1, period: 2, count: 1 }]), { start: 0, length: 4 });
  assert.equal(timeline([{ delay: 0, period: 60, count: Infinity }]).length, 12, "capped");
  assert.equal(timeline([]), null);
  assert.deepEqual([clock("1.5s"), clock("200ms"), clock("0:01:02"), clock("2min"), clock("click"), clock(null), clock("-0.5s")], [1.5, 0.2, 62, 120, null, 0, -0.5]);
  assert.deepEqual(timeline([{ delay: -0.5, period: 2, count: Infinity }]), { start: 0, length: 2 });
});
