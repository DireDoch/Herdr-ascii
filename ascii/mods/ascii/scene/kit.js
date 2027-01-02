// What a scene is drawn with: a grid of square cells holding halftone dots, plus shapes and
// strokes placed on the same grid, and the noise that keeps it from looking mechanical.
// Pure and deterministic (no Math.random, no clock), node-tested.
export { mix } from "../base/themecolors.js";

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

// ---- chance, always the same for the same place

export function hash(x, y = 0, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
// Smooth noise, 0..1. wrap: repeats every that many units along x.
export function noise(x, y, seed = 0, wrap = 0) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  const at = (a, b) => hash(wrap ? ((a % wrap) + wrap) % wrap : a, b, seed);
  return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
}
export function fbm(x, y, seed = 0, octaves = 4, wrap = 0) {
  let sum = 0, amp = 0.5, all = 0;
  for (let o = 0; o < octaves; o++) { sum += amp * noise(x, y, seed + o * 17, wrap); all += amp; x *= 2; y *= 2; wrap *= 2; amp *= 0.5; }
  return sum / all;
}

// ---- time: pure functions of the beat, so a loop closes by construction

// 0..1..0 over `period` beats, starting at `shift`.
export const wave = (t, period, shift = 0) => 0.5 - 0.5 * Math.cos(((t + shift) / period) * 2 * Math.PI);
// Something that happens now and then: `t` is cut in slots, each holds one run of `length`
// beats at a place of its own. -> beats since it began, or -1. Repeats after `slots`.
export function now(t, slot, length, seed, slots = 16) {
  const k = Math.floor(t / slot), start = Math.floor(hash(((k % slots) + slots) % slots, 3, seed) * (slot - length));
  const at = t - k * slot - start;
  return at >= 0 && at < length ? at : -1;
}

// ---- the grid

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const DOTS = [0.26, 0.44, 0.64, 0.86]; // a dot's width, in cells
// Characters as strokes in a cell's square, so they sit on the grid at any size.
const GLYPHS = {
  "+": "M0 .5H1M.5 0V1", x: "M.1 .1L.9 .9M.9 .1L.1 .9", "*": "M0 .5H1M.5 0V1M.18 .18L.82 .82M.82 .18L.18 .82",
  "/": "M1 0L0 1", "\\": "M0 0L1 1", "|": "M.5 0V1", "-": "M0 .5H1", _: "M0 1H1", "=": "M0 .3H1M0 .7H1", "^": "M0 .8L.5 .2L1 .8", v: "M0 .2L.5 .8L1 .2",
  "#": "M.3 0V1M.7 0V1M0 .3H1M0 .7H1", o: "M.5 .1A.4 .4 0 1 1 .49 .1Z", "(": "M.7 0Q.2 .5 .7 1", ")": "M.3 0Q.8 .5 .3 1", "~": "M0 .6Q.25 .2 .5 .5T1 .4",
};
const n2 = (v) => String(Math.round(v * 100) / 100);

export function grid(w, h) {
  const fill = new Array(w * h).fill(null), ink = new Array(w * h).fill(null), size = new Uint8Array(w * h);
  const under = [], over = [], at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1);
  let ids = 0;
  const g = {
    w, h, fill, ink, size, under, over,
    // A whole cell; what was drawn there goes.
    block(x, y, color) { const i = at(x, y); if (i >= 0) { fill[i] = color; ink[i] = null; } },
    // One dot, 0 to 3 by size.
    dot(x, y, color, s = 1) { const i = at(x, y); if (i >= 0) { ink[i] = color; size[i] = s; } },
    // Halftone: v (0..1) decides whether there is a dot here, and how big.
    tone(x, y, color, v, grain = 0.5) {
      const k = v + ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * grain;
      if (k > 0.14) g.dot(x, y, color, k < 0.34 ? 0 : k < 0.56 ? 1 : k < 0.8 ? 2 : 3);
    },
    clear(x, y) { const i = at(x, y); if (i >= 0) { fill[i] = null; ink[i] = null; } },
    // Under the cells: smooth light and round things. Numbers are cells.
    wash(stops, y0 = 0, y1 = h) {
      const id = `w${ids++}`;
      under.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient><rect y="${n2(y0)}" width="${w}" height="${n2(y1 - y0)}" fill="url(#${id})"/>`);
    },
    glow(x, y, rx, ry, color, strength) {
      const id = `g${ids++}`;
      under.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${n2(strength)}"/><stop offset=".45" stop-color="${color}" stop-opacity="${n2(strength * 0.38)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient><ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="url(#${id})"/>`);
    },
    disc(x, y, r, color) { under.push(`<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fill="${color}"/>`); },
    // Over the cells: lines and characters.
    line(points, color, width = 0.3) { over.push(`<path d="M${points.map(([x, y]) => `${n2(x)} ${n2(y)}`).join("L")}" stroke="${color}" stroke-width="${n2(width)}"/>`); },
    shape(points, color) { over.push(`<path d="M${points.map(([x, y]) => `${n2(x)} ${n2(y)}`).join("L")}Z" fill="${color}" stroke="none"/>`); },
    glyph(x, y, char, color, scale = 1, width = 0.24) {
      if (GLYPHS[char]) over.push(`<path transform="translate(${n2(x + 0.5 - scale / 2)} ${n2(y + 0.5 - scale / 2)}) scale(${n2(scale)})" d="${GLYPHS[char]}" stroke="${color}" stroke-width="${n2(width / scale)}"/>`);
    },
  };
  return g;
}

// ---- the grid -> SVG, a few rows at a time (a generator: the caller rests between them)

export function* body(g) {
  const { w, h, fill, ink, size } = g, blocks = new Map(), dots = new Map();
  const add = (map, key, text) => { const l = map.get(key); if (l) l.push(text); else map.set(key, [text]); };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; ) {
      const c = fill[y * w + x]; let n = 1;
      while (x + n < w && fill[y * w + x + n] === c) n++;
      if (c) add(blocks, c, `M${x} ${y}h${n}v1h-${n}z`);
      x += n;
    }
    for (let x = 0; x < w; ) {
      const i = y * w + x, c = ink[i], s = size[i]; let n = 1;
      while (x + n < w && ink[i + n] === c && (!c || size[i + n] === s)) n++;
      if (c) add(dots, `${c} ${s}`, `M${x + 0.5} ${y + 0.5}h${n - 1 || ""}${n > 1 ? ".01" : ".01"}`);
      x += n;
    }
    if (y % 8 === 7) yield;
  }
  let out = g.under.join("");
  for (const [c, d] of blocks) out += `<path fill="${c}" shape-rendering="crispEdges" d="${d.join("")}"/>`;
  yield;
  if (dots.size) {
    out += `<g fill="none" stroke-linecap="round" stroke-dasharray="0 1">`;
    for (const [key, d] of dots) { const [c, s] = key.split(" "); out += `<path stroke="${c}" stroke-width="${DOTS[s]}" d="${d.join("")}"/>`; }
    out += "</g>";
  }
  if (g.over.length) out += `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${g.over.join("")}</g>`;
  return out;
}
// r: the part shown, in cells; scale: its size in px a cell, which is what it costs in memory.
export const svg = (r, scale, inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(r.w * scale)}" height="${n2(r.h * scale)}" viewBox="${n2(r.x)} ${n2(r.y)} ${n2(r.w)} ${n2(r.h)}">${inner}</svg>`;
