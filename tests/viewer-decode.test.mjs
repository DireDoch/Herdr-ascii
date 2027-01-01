// The Images panel's decoder against real files and the real programs, for each format.
// A format whose program isn't installed is skipped (a CI runner has few of them).
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { gzipSync } from "node:zlib";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

let missing = null; // a program to pretend away
const home = mkdtempSync(join(tmpdir(), "viewer-test-"));
globalThis.fakeHerdr = {
  appHome: () => home,
  exec: (cmd, args, o) => new Promise((resolve, reject) => execFile(cmd === missing ? "/nowhere" : cmd, args, { timeout: o?.timeout, maxBuffer: 8 << 20 }, (e, stdout, stderr) =>
    (e?.code === "ENOENT" ? reject(new Error(`cannot start ${cmd}: program not found`)) : resolve({ code: e ? e.code ?? 1 : 0, stdout, stderr })))),
};
registerHooks({
  resolve: (s, c, next) => (s === "herdr" ? { url: "data:text/javascript,export const {appHome,exec}=globalThis.fakeHerdr", shortCircuit: true } : next(s, c)),
});
const { Decoder } = await import("../ascii/mods/ascii/view/decode.js");
test.after(() => rmSync(home, { recursive: true, force: true }));

const has = (...names) => names.every((n) => { try { execFileSync("sh", ["-c", `command -v ${n}`], { stdio: "ignore" }); return true; } catch { return false; } });
const magick = (...a) => execFileSync("magick", a, { stdio: ["ignore", "ignore", "ignore"] });
const IM = has("magick", "identify");
const need = (t, ok) => { if (!ok) t.skip("program not installed"); return ok; };
const file = (path) => ({ path, size: statSync(path).size, time: String(statSync(path).mtimeMs) });
const make = (name, ...a) => { const p = join(home, name); magick(...(a.length ? a : ["-size", "64x40", "gradient:red-blue"]), p); return p; };
const seen = (pic) => execFileSync("identify", ["-format", "%w %h\n", join(home, pic.image)]).toString().split("\n")[0];
const MOVES = ["-size", "30x20", "-delay", "10", "-loop", "0", "xc:red", "xc:lime", "xc:blue"];
const SVG = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="9" height="9">${inner}</rect></svg>`;

for (const ext of ["png", "jpg", "gif", "webp", "bmp", "tiff", "tga", "psd", "ico", "qoi", "pcx", "ppm", "dds", "hdr", "exr", "jp2", "sgi", "dpx", "fits", "heic", "avif", "jxl"]) {
  test(`${ext} becomes a picture`, async (t) => {
    if (!need(t, IM)) return;
    let path;
    try { path = make(`a.${ext}`); } catch { return t.skip(`this ImageMagick can't write ${ext}`); }
    const pic = await new Decoder().open(file(path), {});
    assert.deepEqual([pic.w, pic.h, pic.pages], [64, 40, 1]);
    assert.equal(seen(pic), "64 40");
  });
}

test("file names can't be taken for options, patterns or other formats", async (t) => {
  if (!need(t, IM)) return;
  for (const name of ["-a [1] %d*.bmp", "x:y.bmp", "it's $(id) \"q\".bmp"]) {
    make("plain.bmp");
    const path = join(home, name);
    writeFileSync(path, readFileSync(join(home, "plain.bmp")));
    assert.equal((await new Decoder().open(file(path), {})).w, 64, name);
  }
});

test("a sideways photo is turned; a changed file gets a new picture", async (t) => {
  if (!need(t, IM)) return;
  const d = new Decoder(), path = make("side.jpg");
  // As a phone writes it: an EXIF block saying "turn me a quarter".
  const exif = Buffer.from("ffe1002245786966000049492a0008000000010012010300010000000600000000000000", "hex"), jpg = readFileSync(path);
  writeFileSync(path, Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]));
  const pic = await d.open(file(path), {});
  assert.deepEqual([pic.w, pic.h, seen(pic)], [40, 64, "40 64"]);
  make("side.jpg"); utimesSync(path, 1, 1);
  assert.notEqual((await d.open(file(path), {})).image, pic.image);
});

test("animations play, or stand still when asked", async (t) => {
  if (!need(t, IM && has("ffmpeg"))) return;
  const d = new Decoder(), gif = file(make("m.gif", ...MOVES));
  const pic = await d.open(gif, {});
  assert.equal(pic.playing, true);
  assert.equal(await d.play(pic), null, "Herdr plays the file itself");
  const still = await d.open(gif, { still: true });
  assert.equal(still.playing, false);
  assert.match(still.image, /\.png$/);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", gif.path, "-f", "apng", join(home, "m.png")]);
  const film = await d.play(await d.open(file(join(home, "m.png")), {}));
  assert.equal(film.playing, true);
  assert.equal(execFileSync("identify", [join(home, film.image)]).toString().trim().split("\n").length, 3);
});

test("pdf: each page, its size", async (t) => {
  if (!need(t, IM && has("pdfinfo", "pdftocairo"))) return;
  let path;
  try { path = make("d.pdf", "-size", "60x40", "xc:red", "-size", "30x90", "xc:blue"); } catch { return t.skip("this ImageMagick can't write PDF"); }
  const d = new Decoder(), one = await d.open(file(path), {}), two = await d.open(file(path), { page: 2 });
  assert.deepEqual([one.page, one.pages, two.page], [1, 2, 2]);
  assert.ok(one.w > one.h && two.w < two.h);
  assert.notEqual(one.image, two.image);
});

test("svg: drawn sharp; a moving one is filmed", async (t) => {
  if (!need(t, IM && has("rsvg-convert"))) return;
  const path = join(home, "v.svg"), d = new Decoder();
  writeFileSync(path, SVG(""));
  const pic = await d.open(file(path), {});
  assert.equal(seen(pic), "2048 1024");
  assert.equal(await d.play(pic), null);
});

test("svg: a moving one is filmed, its scripts ignored", async (t) => {
  if (!need(t, IM && has("rsvg-convert", "ffmpeg") && (has("google-chrome-stable") || has("chromium")))) return;
  mkdirSync(join(home, "mods"), { recursive: true });
  symlinkSync(fileURLToPath(new URL("../ascii/mods/ascii", import.meta.url)), join(home, "mods/ascii"));
  const path = join(home, "w.svg"), d = new Decoder();
  writeFileSync(path, SVG('<animate attributeName="x" values="0;30;0" dur="0.5s" repeatCount="indefinite"/>').replace("</svg>", "<script>document.documentElement.remove()</script></svg>"));
  const film = await d.play(await d.open(file(path), {}));
  assert.equal(film.playing, true);
  const zipped = join(home, "w.svgz");
  writeFileSync(zipped, gzipSync(readFileSync(path)));
  assert.equal((await d.open(file(zipped), {})).source.info.moves, true);
  // Left behind: it ends at once instead of filming for nobody.
  writeFileSync(path, readFileSync(path, "utf8").replace("0.5s", "9s")); utimesSync(path, 1, 1);
  const long = d.play(await d.open(file(path), {})), start = Date.now();
  setTimeout(() => d.stop(), 400);
  await assert.rejects(long);
  assert.ok(Date.now() - start < 2500, "stopped");
  assert.equal(execFileSync("identify", [join(home, film.image)]).toString().trim().split("\n").length, 12, "0.5 s at 24 a second");
});

test("a damaged file says so without our own paths, and leaves nothing behind", async (t) => {
  if (!need(t, IM)) return;
  const bad = join(home, "bad.bmp");
  writeFileSync(bad, "junk");
  await assert.rejects(new Decoder().open(file(bad), {}), (e) => e.message.length > 5 && !e.message.includes("ascii-viewer"));
  assert.deepEqual(readdirSync(join(home, "data/ascii-viewer")).filter((n) => n.startsWith("part-")), []);
});

test("a missing program is named", async () => {
  const path = join(home, "n.pdf");
  writeFileSync(path, "%PDF");
  missing = "pdfinfo";
  try { await assert.rejects(new Decoder().open(file(path), {}), /needs poppler \(pdfinfo\)/); } finally { missing = null; }
  // Under sh, without the program in PATH.
  const bare = join(home, "bin"), real = process.env.PATH, svg = join(home, "n.svg");
  mkdirSync(bare);
  for (const n of ["sh", "ln", "mkdir", "find", "gzip", "grep", "mv", "rm"]) symlinkSync(execFileSync("sh", ["-c", `command -v ${n}`]).toString().trim(), join(bare, n));
  writeFileSync(svg, SVG(""));
  process.env.PATH = bare;
  try { await assert.rejects(new Decoder().open(file(svg), {}), /^Error: needs librsvg \(rsvg-convert\)$/); } finally { process.env.PATH = real; }
});
