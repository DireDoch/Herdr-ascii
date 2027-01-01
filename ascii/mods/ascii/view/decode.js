// Files -> pictures Herdr can draw, prepared outside the app and kept in data/ascii-viewer/.
// image() only reads inside Herdr's home, so an original is reached through a link. Names
// come from the file's path, date and size: a file that changes gets a new name, since Herdr
// never re-reads a name it has drawn. Herdr drops old pictures from memory by itself.
import { appHome, exec } from "herdr";
import { extOf, kindOf, parseProbe, parsePdf, plan, motion, movesCommand, probeCommand, TIER } from "./formats.js";

const FOLDER = "data/ascii-viewer", DAYS = 3;
const NEEDS = { magick: "ImageMagick", identify: "ImageMagick", pdftocairo: "poppler", pdfinfo: "poppler", "rsvg-convert": "librsvg", gs: "Ghostscript", node: "Node.js", ffmpeg: "FFmpeg" };
const needs = (program) => new Error(`needs ${NEEDS[program] ?? program} (${program})`);

const hash = (s) => {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};

// A decoder's first complaint without our cache's paths and its source line.
const plain = (text) => text.trim().split("\n")[0].replace(/ @ \S+$/, "").replace(/\s*[`'"]?\/\S*ascii-viewer\/\S*/g, "").replace(/^\w+: /, "").slice(0, 200);

async function tool(argv, timeout = 60000) {
  let r;
  try { r = await exec(argv[0], argv.slice(1), { timeout }); } catch (e) {
    const why = String(e?.message ?? e);
    throw /not found|no such file/i.test(why) ? needs(argv[0]) : new Error(why);
  }
  // Most run under sh (MAKE, the probes), which reports a missing one itself.
  const missing = r.code !== 0 && /([\w.-]+): (?:command )?not found|spawn (\S+) ENOENT/.exec(r.stderr);
  if (missing) throw needs(missing[1] ?? missing[2]);
  if (r.code !== 0) throw new Error(plain(r.stderr) || `${argv[0]} failed`);
  return r.stdout;
}

// Written under another name first: a picture that exists is a whole one.
const MAKE = 'final=$1 part=$2; shift 2; [ -s "$final" ] && exit 0; "$@" && mv -f "$part" "$final" || { c=$?; rm -f "$part"; exit $c; }';
let parts = 0;

export class Decoder {
  constructor() { this.sources = new Map(); this.done = new Map(); this.root = `${appHome()}/${FOLDER}`; }

  start() {
    return (this.ready ??= exec("sh", ["-c", 'mkdir -p "$1" && find "$1" -mindepth 1 -maxdepth 1 -mtime +"$2" -delete', "clean", this.root, `${DAYS}`]));
  }

  // file: { path, size, time } -> what is known of it, read once.
  source(file) {
    const key = hash(`${file.path}\n${file.size}\n${file.time}`);
    if (!this.sources.has(key)) {
      const p = this.read(file, key);
      this.sources.set(key, p);
      p.catch(() => this.sources.delete(key));
    }
    return this.sources.get(key);
  }

  async read(file, key) {
    await this.start();
    const ext = extOf(file.path), kind = kindOf(file.path), name = `${key}.${ext === "apng" ? "png" : ext}`, src = `${this.root}/${name}`;
    await tool(["ln", "-sfn", file.path, src]); // also gives the decoders a name without surprises
    let info = {};
    if (kind === "raster") info = parseProbe(await tool(probeCommand(src)), ext);
    else if (kind === "pdf") info = parsePdf(await tool(["pdfinfo", "-f", "1", "-l", "-1", src]));
    else if (kind === "svg") info.moves = (await tool(movesCommand(src))) !== "";
    return { key, ext: ext === "apng" ? "png" : ext, kind, name, src, info };
  }

  make(base, p) {
    const final = `${this.root}/${base}.${p.ext}`;
    return tool(["sh", "-c", MAKE, "make", final, `${p.part}.${p.ext}`, ...p.argv]).then(() => `${FOLDER}/${base}.${p.ext}`);
  }
  part() { return `${this.root}/part-${Date.now().toString(36)}-${parts++}`; }

  id(file, { page, tier = TIER, still = false }) { return [file.path, file.size, file.time, page ?? "", tier, still].join("\n"); }
  // A picture prepared earlier, at once.
  peek(file, want) { return this.done.get(this.id(file, want)) ?? null; }

  // want: { page (null: the file's own first), tier, still }
  // -> { image, w, h, page, pages, vector, playing, source }
  async open(file, want) {
    const id = this.id(file, want), known = this.done.get(id);
    if (known) return known;
    const s = await this.source(file), pages = s.info.pages ?? 1, page = want.page ?? s.info.first ?? 1, tier = want.tier ?? TIER;
    const part = this.part(), p = plan(s.kind, s.ext, s.src, part, s.info, { page, tier, still: want.still });
    const image = p.native ? `${FOLDER}/${s.name}` : await this.make(`${s.key}-${page}-${tier}`, { ...p, part });
    let size = s.kind === "pdf" ? s.info.sizes[page - 1] : s.info;
    if (!size?.w || s.info.pages > 1 && s.kind === "raster") { const m = parseProbe(await tool(probeCommand(p.native ? s.src : `${appHome()}/${image}`)), "png"); size = { w: m.w, h: m.h }; }
    const pic = { image, w: size.w, h: size.h, page, pages, vector: s.kind !== "raster", playing: Boolean(p.playing), native: Boolean(p.native), source: s };
    this.done.set(id, pic);
    return pic;
  }

  // Stops what play() is making: nobody will look at it. Its name is in its command line.
  stop() {
    if (this.playing) exec("pkill", ["-f", `^(node|ffmpeg|magick) .*${this.playing}`]).catch(() => {});
    this.playing = null;
  }

  // The moving version of a still picture, or null. One at a time: starting another, or
  // stop(), ends the one before.
  async play(pic) {
    this.stop();
    const s = pic.source, part = this.part(), m = pic.playing ? null : motion(s.kind, s.ext, s.src, part, s.info, { script: `${appHome()}/mods/ascii/view/svgfilm.mjs` });
    if (!m) return null;
    const name = (this.playing = part.split("/").pop());
    try { return { ...pic, image: await this.make(`${s.key}-play`, { ...m, part }), playing: true }; } finally { if (this.playing === name) this.playing = null; }
  }
}
