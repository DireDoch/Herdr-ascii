// A scene made of characters, in two steps that know nothing of each other.
//
//   1. The scene paints samples (3 x 6 a cell): a material, a colour of the theme, how lit.
//      Shapes, depth and light are decided here. It never names a character.
//   2. A profile (profiles.js, one for each skin) reads what each cell holds and answers a
//      character and its colours.
//
// Pure and deterministic, node-tested. The long loops are generators: Herdr's engine is slow
// and nothing may wait for a picture.
import { mix, contrast } from "../base/themecolors.js";
import { clamp, hash } from "./kit.js";
import { GLYPHS } from "./glyphs.js";

export const SW = 3, SH = 6; // samples in a cell; a cell is twice as high as wide, so samples are square
export const M = { none: 0, sky: 1, star: 2, moon: 3, cloud: 4, wall: 5, edge: 6, window: 7, beam: 8, deck: 9, leaf: 10, ground: 11, lamp: 12, roof: 13, water: 14, sign: 15, room: 16, figure: 17, smoke: 18, eye: 19, zzz: 20 };
// Which part of a building an edge is.
export const EDGE = { left: 1, top: 2, topLeft: 3, topRight: 4, right: 5 };

// ---- 1. samples

// x0, y0: for a piece of a picture, the cell it starts at; what paints it counts from the whole one's.
export function canvas(cols, rows, x0 = 0, y0 = 0) {
  const left = x0 * SW, top = y0 * SH;
  const W = cols * SW, H = rows * SH, n = W * H, inks = [], known = new Map();
  const c = {
    cols, rows, W, H, inks, mat: new Uint8Array(n), ink: new Uint16Array(n), lum: new Float32Array(n), part: new Uint8Array(n), depth: new Uint8Array(n),
    // A colour of the scene -> its number. Mixes come in 12 steps, so a picture has few colours.
    color(hex) { let i = known.get(hex); if (i === undefined) { i = inks.length; known.set(hex, i); inks.push(hex); } return i; },
    between(a, b) { const all = Array.from({ length: 13 }, (_, k) => c.color(mix(a, b, k / 12))); return (k) => all[Math.round(clamp(k) * 12)]; },
    // part: whatever the material needs told apart (which edge, which kind of window).
    put(x, y, mat, ink, lum, part = 0, depth = 0) {
      x -= left; y -= top;
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = (y | 0) * W + (x | 0);
      c.mat[i] = mat; c.ink[i] = ink; c.lum[i] = lum; c.part[i] = part; c.depth[i] = depth;
    },
    // A whole cell, by its column and row.
    cell(cx, cy, mat, ink, lum, part = 0, depth = 0) {
      cx -= x0; cy -= y0;
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return;
      for (let y = cy * SH; y < cy * SH + SH; y++) { const i = y * W + cx * SW; for (let k = i; k < i + SW; k++) { c.mat[k] = mat; c.ink[k] = ink; c.lum[k] = lum; c.part[k] = part; c.depth[k] = depth; } }
    },
    line(x0, y0, x1, y1, width, mat, ink, lum, part = 0, depth = 0) {
      const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1, r = width / 2, steep = Math.abs(dy) > Math.abs(dx);
      // Along its longer side, and only what is near it.
      const reach = r * Math.sqrt(l2) / Math.max(Math.abs(dx), Math.abs(dy), 1e-6) + 1, [from, to] = steep ? [Math.min(y0, y1) - r, Math.max(y0, y1) + r] : [Math.min(x0, x1) - r, Math.max(x0, x1) + r];
      for (let a = Math.floor(from); a <= to; a++) {
        const m = steep ? x0 + dx * clamp((a + 0.5 - y0) / (dy || 1)) : y0 + dy * clamp((a + 0.5 - x0) / (dx || 1));
        for (let o = Math.floor(m - reach); o <= m + reach; o++) {
          const x = steep ? o : a, y = steep ? a : o, px = x + 0.5 - x0, py = y + 0.5 - y0, k = clamp((px * dx + py * dy) / l2), ex = px - k * dx, ey = py - k * dy;
          if (ex * ex + ey * ey <= r * r) c.put(x, y, mat, ink, lum, part, depth);
        }
      }
    },
  };
  return c;
}

// What wins a cell it shares, and from how many of its 18 samples. Anything else: the most.
// The last ones give way to the trees in front of them.
const CLAIMS = [[M.eye, 7], [M.zzz, 7], [M.smoke, 2], [M.figure, 7], [M.room, 9], [M.sign, 4], [M.beam, 2], [M.roof, 3], [M.deck, 5], [M.lamp, 2]], BEHIND = [[M.star, 1], [M.window, 4], [M.edge, 3]];

// Cells in reading order, one object used again and again: { x, y, mat, ink, lum, part,
// depth, cover (0..1), zones (where the material is, 18 of 0 or 1), lums (the samples' light),
// light (of the whole cell), tint (the ink that gives most of it) }.
export function* cells(c, each) {
  const { cols, rows, W, mat, ink, lum, part, depth } = c, n = new Uint8Array(21), at = new Int32Array(18);
  const o = { zones: new Float32Array(18), lums: new Float32Array(18) };
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      n.fill(0);
      let k = 0, light = 0, most = -1, tint = 0;
      for (let y = 0; y < SH; y++) for (let x = 0, i = (cy * SH + y) * W + cx * SW; x < SW; x++, i++) { at[k++] = i; n[mat[i]]++; light += lum[i]; if (lum[i] > most) { most = lum[i]; tint = ink[i]; } }
      let m = -1;
      for (const [q, least] of CLAIMS) if (n[q] >= least) { m = q; break; }
      if (m < 0 && n[M.leaf] + n[M.ground] < 9) for (const [q, least] of BEHIND) if (n[q] >= least) { m = q; break; }
      if (m < 0) { m = 0; for (let q = 1; q < n.length; q++) if (n[q] > n[m]) m = q; }
      let sum = 0, top = -1;
      for (k = 0; k < 18; k++) {
        const i = at[k], own = mat[i] === m;
        o.zones[k] = own ? 1 : 0; o.lums[k] = own ? lum[i] : 0;
        if (own) { sum += lum[i]; if (lum[i] > top) { top = lum[i]; o.ink = ink[i]; o.part = part[i]; o.depth = depth[i]; } }
      }
      o.x = cx; o.y = cy; o.mat = m; o.cover = n[m] / 18; o.lum = sum / (n[m] || 1); o.light = light / 18; o.tint = tint;
      each(o);
    }
    if (cy & 1) yield;
  }
}

// ---- 2. what profiles choose with

const inkOf = (ch) => { let s = 0; for (const z of GLYPHS[ch][1]) s += +z; return s; };
// Characters from light to dark by their real ink; a space first when `blank`.
export const ramp = (chars, blank = false) => [...(blank ? " " : ""), ...[...chars].sort((a, b) => inkOf(a) - inkOf(b))];
// The character whose ink lies most like the cell's. -> (zones) => character
export function matcher(chars) {
  const all = [...chars].map((ch) => { const z = [...GLYPHS[ch][1]].map(Number), most = Math.max(...z); return [ch, z.map((v) => v / most)]; });
  return (zones) => {
    let win = " ", least = Infinity;
    for (const [ch, z] of all) { let d = 0; for (let i = 0; i < 18 && d < least; i++) { const e = z[i] - zones[i]; d += e * e; } if (d < least) { least = d; win = ch; } }
    return win;
  };
}
// Bayer's 8 x 8 matrix: where the next dot of a halftone goes. 0..1, 0.5 on average.
const B8 = (() => { let m = [[0]]; while (m.length < 8) { const s = m.length, big = []; for (let y = 0; y < 2 * s; y++) big.push(Array.from({ length: 2 * s }, (_, x) => 4 * m[y % s][x % s] + [[0, 2], [3, 1]][y < s ? 0 : 1][x < s ? 0 : 1])); m = big; } return m.flat().map((v) => (v + 0.5) / 64); })();
export const bayer = (x, y) => B8[(y & 7) * 8 + (x & 7)];
// A tone (0..1) on a ramp, the steps between two characters made of both.
export const halftone = (chars, v, x, y) => chars[clamp(Math.floor(v * chars.length + bayer(x, y) - 0.5), 0, chars.length - 1)];
export { hash };

// ---- cells + profile -> SVG

// Shapes no font draws the same: blocks, shades and braille. In a 60 x 120 cell.
const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h-${w}z`;
const shade = (on) => { let d = ""; for (let y = 0; y < 12; y++) for (let x = 0; x < 6; x++) if (on(x, y)) d += box(x * 10, y * 10, 10, 10); return d; };
const third = (x, y) => y % 2 === 0 && (x + y / 2) % 2 === 0;
const BLOCKS = { "█": box(0, 0, 60, 120), "▀": box(0, 0, 60, 60), "▄": box(0, 60, 60, 60), "▌": box(0, 0, 30, 120), "▐": box(30, 0, 30, 120), "░": shade(third), "▒": shade((x, y) => (x + y) % 2 === 0), "▓": shade((x, y) => !third(x, y)) };
const dots = (code) => { let d = ""; for (let k = 0; k < 8; k++) if ((code >> k) & 1) { const x = 15 + 30 * (k & 1), y = 15 + 30 * (k >> 1); d += `M${x - 11} ${y}a11 11 0 1 1 22 0a11 11 0 1 1 -22 0`; } return d; };
// Dots of a braille cell, 2 x 4, read from the low bit: left, right, then down.
export const braille = (bits) => (bits ? String.fromCharCode(0xe000 + bits) : " ");
const outline = (ch) => { const code = ch.charCodeAt(0); return code >= 0xe000 && code < 0xe100 ? dots(code - 0xe000) : BLOCKS[ch] ?? GLYPHS[ch][0]; };
// Blocks too are matched by their shape.
for (const [ch, z] of [["█", "9".repeat(18)], ["▀", "999999999000000000"], ["▄", "000000000999999999"], ["▌", "950950950950950950"], ["▐", "059059059059059059"]]) GLYPHS[ch] ??= [BLOCKS[ch], z];

// Every colour goes by its distance to the ground: 16 steps for characters, 64 for the paper
// under them, whose steps would show.
// alt: another answer for each cell, from the first (motion.js); then `alt` is a second reading.
export function* read(c, profile, p, alt = null) {
  const ground = p.darker_background, mixed = new Map(), q = profile.colors?.(p) ?? ((x) => x);
  const step = (hex, k, n) => { const s = Math.round(clamp(k) * n) / n; if (!s) return ground; const key = hex + s; let v = mixed.get(key); if (!v) mixed.set(key, v = q(mix(ground, hex, s))); return v; }, shadeOf = (hex, k) => step(hex, k, 16);
  const tools = { p, ground, color: (i) => c.inks[i], ink: (i, k) => shadeOf(c.inks[i], k), shade: shadeOf, paper: (i, k) => step(c.inks[i], k, 64), tint: (hex, to, k) => q(mix(hex, to, k)) };
  const out = [], other = [], answer = { ch: " ", fg: null, bg: null };
  yield* cells(c, (o) => {
    answer.ch = " "; answer.fg = answer.bg = null;
    profile.cell(o, tools, answer);
    const keep = (list) => { const ch = answer.fg && answer.fg !== ground ? answer.ch : " ", bg = answer.bg && answer.bg !== ground ? answer.bg : null; if (ch !== " " || bg) list.push([o.x, o.y, ch, answer.fg, bg]); };
    keep(out);
    if (alt) { alt(o, tools, answer); keep(other); }
  });
  const seen = { ground, list: out, cols: c.cols, rows: c.rows };
  return alt ? { ...seen, alt: { ...seen, list: other } } : seen;
}

// As far from the ground as text may have behind it, no further.
export function calm(ground, text, most) {
  const limit = contrast(mix(ground, text, most), ground), seen = new Map();
  return (hex) => { let v = seen.get(hex); if (!v) { v = hex; for (let k = 0.95; k > 0 && contrast(v, ground) > limit; k -= 0.05) v = mix(ground, hex, k); seen.set(hex, v); } return v; };
}

// `part`: in cells, what the picture must hold. tone: colour -> colour. rich: the profile's
// own finish (a screen's glow and lines), for what is seen sharp. bare: no ground under it.
export function* picture({ ground, list, cols, rows }, profile, { part = { x: 0, y: 0, w: cols, h: rows }, tone = (x) => x, rich = true, bare = false } = {}) {
  const paper = new Map(), fore = new Map(), used = new Map(), x1 = part.x + part.w, y1 = part.y + part.h;
  const add = (map, key, text) => { const l = map.get(key); if (l) l.push(text); else map.set(key, [text]); };
  let run = null, n = 0;
  const close = () => { if (run) add(paper, run.bg, `M${run.x} ${run.y}h${run.n}v1h-${run.n}z`); run = null; };
  for (const [x, y, ch, fg, bg] of list) {
    if (x < part.x - 1 || y < part.y - 1 || x > x1 || y > y1) continue;
    if (run && (run.bg !== bg || run.y !== y || run.x + run.n !== x)) close();
    if (bg) { if (run) run.n++; else run = { x, y, n: 1, bg }; }
    if (ch !== " ") { let id = used.get(ch); if (!id) used.set(ch, id = `c${used.size.toString(36)}`); add(fore, tone(fg), `<use href="#${id}" x="${x * 60}" y="${y * 120}"/>`); }
    if (++n % 600 === 0) yield;
  }
  close(); yield;
  let defs = ""; for (const [ch, id] of used) defs += `<path id="${id}"${BLOCKS[ch] ? ' shape-rendering="crispEdges"' : ""} d="${outline(ch)}"/>`; // blocks join without a seam
  let under = `${bare ? "" : `<rect width="${cols * SW}" height="${rows * SH}" fill="${ground}"/>`}<g transform="scale(${SW} ${SH})" shape-rendering="crispEdges">`;
  for (const [bg, d] of paper) under += `<path fill="${tone(bg)}" d="${d.join("")}"/>`;
  yield;
  let over = ""; for (const [fg, l] of fore) over += `<g fill="${fg}">${l.join("")}</g>`;
  over = `<g id="ink" transform="scale(${SW / 60})">${over}</g>`;
  return `<defs>${defs}</defs>${under}</g>${rich && profile.finish ? profile.finish(over, cols * SW, rows * SH) : over}`;
}

