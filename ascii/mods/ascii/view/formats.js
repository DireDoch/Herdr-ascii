// Which files the Images panel opens, and the command that turns each into a picture Herdr
// can draw. Pure, node-tested. Herdr draws PNG, JPEG, GIF and WebP itself, moving ones
// included; the rest goes through the same kind of outside decoders as yazi's previews.
const NATIVE = ["png", "jpg", "jpeg", "jfif", "gif", "webp"];
const DECODED = ["apng", "avif", "avifs", "heic", "heif", "hif", "jxl", "jp2", "j2k", "jpf", "tif", "tiff", "bmp", "dib", "ico", "cur", "icns",
  "psd", "psb", "xcf", "tga", "dds", "exr", "hdr", "qoi", "pcx", "ppm", "pgm", "pbm", "pnm", "pam", "pfm", "xpm", "xbm", "sgi", "dpx", "fits", "ff", "mng",
  "dng", "cr2", "cr3", "nef", "arw", "raf", "orf", "rw2", "pef", "srw"];
const KINDS = { svg: "svg", svgz: "svg", pdf: "pdf", ai: "pdf", eps: "ps", ps: "ps" };
for (const e of [...NATIVE, ...DECODED]) KINDS[e] = "raster";

// Several pictures in one file: moments of an animation, pages, or parts of one picture.
const MOVING = new Set(["gif", "webp", "png", "apng", "avif", "avifs", "jxl", "mng"]);
const PAGED = new Set(["tif", "tiff", "ico", "cur", "icns"]);

// mod.json repeats this pattern: Herdr reads it without running us.
export const LINK_PATTERN = `(?i)\\.(${Object.keys(KINDS).join("|")})$`;

export const TIER = 2048; // longest side of a prepared picture; zooming in asks for twice that
const PIXELS = 8e6; // a file up to this size is drawn as it is
export const ANIM_PIXELS = 48e6; // all the frames of an animation: 192 MB once decoded

export const extOf = (path) => /[^/]\.([^./]+)$/.exec(path)?.[1].toLowerCase() ?? "";
export const kindOf = (path) => (Object.hasOwn(KINDS, extOf(path)) ? KINDS[extOf(path)] : null);

// `identify`: a "width height count orientation" line per picture, then "animated" when
// probeCommand found the marker of a moving PNG or AVIF.
export function parseProbe(text, ext) {
  const lines = text.trim().split("\n"), marked = lines.at(-1) === "animated";
  const all = lines.map((l) => /^(\d+) (\d+) (\d+) ?(\w*)/.exec(l)).filter(Boolean);
  if (!all.length) throw new Error("not a picture, or a damaged one");
  let first = 0;
  if (ext === "ico" || ext === "icns") all.forEach((m, i) => { if (Number(m[1]) > Number(all[first][1])) first = i; });
  const [, w, h, n, turn] = all[first], count = Number(n), side = /^(LeftTop|RightTop|RightBottom|LeftBottom)$/.test(turn);
  return {
    w: Number(side ? h : w), h: Number(side ? w : h),
    frames: MOVING.has(ext) ? Math.max(count, marked ? 2 : 1) : 1,
    pages: PAGED.has(ext) ? count : 1, first: first + 1,
    upright: !turn || turn === "Undefined" || turn === "TopLeft",
  };
}
const PROBE = `identify -ping -format '%w %h %n %[orientation]\\n' "$1" || exit 1
head -c 4096 "$1" | grep -qaE 'acTL|ftypavis' && echo animated; exit 0`;
export const probeCommand = (path) => ["sh", "-c", PROBE, "probe", path];

export function parsePdf(text) {
  const pages = Number(/^Pages:\s+(\d+)/m.exec(text)?.[1]);
  if (!pages) throw new Error("no pages");
  const turned = new Map([...text.matchAll(/^Page\s+(\d+) rot:\s+(\d+)/gm)].map((m) => [m[1], m[2] % 180 !== 0]));
  const sizes = [...text.matchAll(/^Page\s+(\d+) size:\s+([\d.]+) x ([\d.]+)/gm)].map(([, n, w, h]) => (turned.get(n) ? { w: +h, h: +w } : { w: +w, h: +h }));
  return { pages, sizes };
}

export const svgMoves = (text) => /<(?:\w+:)?(?:animate(?:Transform|Motion|Color)?|set)[\s/>]|@(?:-\w+-)?keyframes\b/.test(text);

const moves = (info) => info.frames > 1;
const light = (info) => info.w * info.h * info.frames <= (moves(info) ? ANIM_PIXELS : PIXELS);

// Herdr plays these itself; it shows a moving PNG as a still one.
const plays = (ext, info) => NATIVE.includes(ext) && ext !== "png" && moves(info) && light(info);

// The picture to show -> { native: true, playing } or { argv, ext }. Commands write `out`.`ext`.
// still: animations are off, so a moving file shows its first moment.
export function plan(kind, ext, src, out, info, { page = 1, tier = TIER, still = false } = {}) {
  if (kind === "pdf") return { ext: "jpg", argv: ["pdftocairo", "-f", `${page}`, "-l", `${page}`, "-singlefile", "-scale-to", `${tier}`, "-jpeg", "-jpegopt", "quality=92", src, out] };
  if (kind === "svg") return { ext: "png", argv: ["rsvg-convert", "--keep-aspect-ratio", "-w", `${tier}`, "-h", `${tier}`, "-f", "png", "-o", `${out}.png`, src] };
  if (kind === "ps") return { ext: "png", argv: ["gs", "-q", "-dSAFER", "-dBATCH", "-dNOPAUSE", "-dEPSCrop", "-dFirstPage=1", "-dLastPage=1", "-dTextAlphaBits=4", "-dGraphicsAlphaBits=4", "-sDEVICE=png16m", `-r${tier > TIER ? 288 : 144}`, `-sOutputFile=${out}.png`, src] };
  if (NATIVE.includes(ext) && info.upright && light(info) && !(still && moves(info))) return { native: true, playing: plays(ext, info) };
  const jpeg = ["jpg", "jpeg", "jfif"].includes(ext), to = jpeg ? "jpg" : "png", box = `${tier}x${tier}`;
  return { ext: to, argv: ["magick", ...(jpeg && Math.max(info.w, info.h) > tier ? ["-define", `jpeg:size=${box}`] : []),
    ...(ext === "xcf" ? [src, "-background", "none", "-layers", "merge"] : [`${src}[${page - 1}]`]),
    "-auto-orient", "-colorspace", "sRGB", "-thumbnail", `${box}>`, "-depth", "8",
    ...(jpeg ? ["-quality", "90"] : ["-define", "png:compression-level=1"]), `${out}.${to}`] };
}

// The moving version, prepared while the still one is on screen; null when there is none to
// make. Everything becomes an animated WebP, which Herdr plays without running the mod.
export function motion(kind, ext, src, out, info, { script } = {}) {
  if (kind === "svg") return info.moves ? { ext: "webp", argv: ["node", script, src, `${out}.webp`] } : null;
  if (kind !== "raster" || !moves(info) || plays(ext, info)) return null;
  const k = Math.min(1, Math.sqrt(ANIM_PIXELS / (info.w * info.h * info.frames)));
  const w = Math.max(1, Math.floor(info.w * k)), h = Math.max(1, Math.floor(info.h * k));
  if (ext === "webp" || ext === "jxl" || ext === "mng") return { ext: "webp", argv: ["magick", src, "-coalesce", "-resize", `${w}x${h}!`, "-loop", "0", "-quality", "80", `${out}.webp`] };
  return { ext: "webp", argv: ["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", `scale=${w}:${h}`, "-an", "-c:v", "libwebp_anim", "-quality", "80", "-loop", "0", `${out}.webp`] };
}
