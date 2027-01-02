// What moves in a scene in letters: one score, five ways to play it. The same things happen at
// the same place and time in every skin, so changing skin goes on with the same moment:
//
//   wind     crosses the sky and stirs clouds, stars and the moon's face
//   lights   climb the tower; its decks light up from end to end; its mast blinks
//   meteor   falls now and then
//   craft    crosses the sky, its light blinking
//   petals   come down with the wind
//   street   somebody goes by, at the foot of the city
//   focus    a frame closes on the moon and reads it
//   scan     a line comes down the whole sky, then the picture tears for a moment
//   climb    somebody goes up the tower with a light, meets a beast at the deck, one bolt, and
//            comes back down
//
// A skin says how: its characters, its pace (beats between two changes), the shape of what
// passes. All by whole characters, never a slide nor a fade.
//
//   ASCII  letters change in place, in ragged gusts      TUI  a cursor's straight columns
//   DOS    colours swap at once, in large tiles           CRT  lines burn, then cool; it tears
//   Rogue  everything waits for the turn
//
// None knows a given scene, only the places it names (compose's `places`, in characters, each
// optional): glass, the part of the picture it all happens in, [x, y, w, h]; moon { x, y, rx, ry }, tower { x, tip, half(row), decks: [rect] }, clouds: [rect], street: row.
//
//   pace, alt(c, t, out)   alt: the clear zone once more, stirred or lit. out: what the skin's
//                          profile answered; t: its tools, and tint(hex, to, k)
//   sprites(p, v)          v: the clear zone. petal (4 steps), meteor, craft (2), light, walker (2): { w, h, steps },
//                          a step being [[x, y, character, colour, paper?]]. Also corner (4),
//                          hero, beast (2), bolt (2), wreck
//   bite                   how many rows tear together
//   wind(x, w, v, hole, n) what it shows of `alt` while a wind w wide stands at x
//   lamp(x, y, w, hole)    the same for a light on the tower, w wide at row y
// Pure: a beat always gives the same picture. Node-tested.
import { mix } from "../base/themecolors.js";
import { hash } from "./kit.js";
import { M } from "./cells.js";

const art = (rows, colour, paper) => rows.flatMap((text, y) => [...text].flatMap((ch, x) => (ch === " " ? [] : [[x, y, ch, typeof colour === "function" ? colour(x, y, ch) : colour, paper]])));
const sprite = (...steps) => ({ w: Math.max(...steps.flat().map((c) => c[0])) + 1, h: Math.max(...steps.flat().map((c) => c[1])) + 1, steps });
const overlaps = (r, v) => r.x < v.x + v.w && r.x + r.w > v.x && r.y < v.y + v.h && r.y + r.h > v.y;
// What two rectangles share; w or h is 0 when they share nothing.
export const common = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) }; };
const mod = (a, n) => ((a % n) + n) % n;
const sky = (c) => c.mat === M.cloud || c.mat === M.star || c.mat === M.moon, tower = (c) => c.mat === M.beam || c.mat === M.deck;
// A meteor's colours, from its tail to its head.
const burn = (p, n) => (x) => [p.blue, p.magenta, p.red, p.orange, p.yellow, p.bright_foreground][Math.min(5, Math.floor((x / (n - 1)) * 5.99))];
const pink = (p) => mix(p.magenta, p.red, 0.35), pale = (p) => mix(pink(p), p.bright_foreground, 0.5);

const BLOWN = { ".": "'", ":": "~", o: "=", O: "%", 0: "$", 8: "&", "@": "#", "*": "+", "+": "*", "=": "~", "-": "~" };
const ascii = {
  pace: 2, bite: 1,
  alt(c, t, out) {
    if (sky(c)) { out.ch = BLOWN[out.ch] ?? out.ch; if (out.fg) out.fg = t.tint(out.fg, t.p.bright_foreground, 0.25); }
    else if (tower(c)) { out.ch = c.mat === M.deck ? "@" : "*"; out.fg = t.tint(t.p.yellow, t.p.bright_foreground, 0.4); }
  },
  sprites: (p) => ({
    petal: sprite(art(["'"], pink(p)), art(["`"], pale(p)), art([","], pink(p)), art(["*"], pale(p))),
    meteor: sprite(art(["..        ", "  `-      ", "    `\\    ", "      `\\\\ ", "        `*"], burn(p, 10))),
    craft: sprite(art(["  __  ", "-=##=o"], (x) => (x === 5 ? p.red : p.foreground)), art(["  __  ", "-=##=."], p.foreground)),
    corner: sprite(art(["+-"], p.cyan), art(["-+"], p.cyan), art(["+-"], p.cyan), art(["-+"], p.cyan)),
    hero: sprite(art(["\\o/"], p.bright_foreground)), beast: sprite(art(["/^{}^\\"], p.red), art(["\\_{}_/"], p.red)), bolt: sprite(art(["<-"], p.yellow), art(["<="], p.yellow)), wreck: sprite(art(["%;"], p.red)),
    light: sprite(art(["(*)"], p.red)), walker: sprite(art(["o-"], p.yellow), art(["o="], p.yellow)),
  }),
  wind: (x, w, v, hole, n) => { const high = Math.max(2, Math.ceil(v.h / 20)); return Array.from({ length: Math.ceil(v.h / high) }, (_, i) => hole(x - i + Math.floor(hash(i, n, 4) * 9), v.y + i * high, w - 7 + Math.floor(hash(i, n, 3) * 12), high)); },
  lamp: (x, y, w, hole) => [hole(x, y, w, 1)],
};

const tui = {
  pace: 2, bite: 1,
  alt(c, t, out) {
    if (sky(c)) { if (out.fg) out.fg = t.tint(out.fg, t.p.cyan, 0.85); } else if (c.mat === M.deck) { out.ch = "■"; out.fg = t.shade(t.p.green, 1); } else if (tower(c)) out.fg = t.shade(t.p.green, 1);
  },
  sprites: (p, v) => ({
    petal: sprite(art(["▪"], pink(p)), art(["▫"], pink(p)), art(["◆"], pale(p)), art(["·"], pale(p))),
    meteor: sprite(art(["··        ", "  ─┐      ", "   └─┐    ", "     └━┐  ", "       ┃◆ "], burn(p, 10))),
    craft: sprite(art(["┌──┐  ", "│▪▪┼━◆"], (x) => (x === 5 ? p.red : p.cyan)), art(["┌──┐  ", "│▪▪┼━·"], p.cyan)),
    corner: sprite(art(["┌─"], p.cyan), art(["─┐"], p.cyan), art(["└─"], p.cyan), art(["─┘"], p.cyan)),
    hero: sprite(art(["│◉│"], p.bright_foreground)), beast: sprite(art(["╲━◆◆━╱"], p.red), art(["╱━◆◆━╲"], p.red)), bolt: sprite(art(["◆━"], p.green), art(["◆─"], p.green)), wreck: sprite(art(["▫▪"], p.red)),
    light: sprite(art(["─◆─"], p.red)), walker: sprite(art(["▪─"], p.yellow), art(["▪·"], p.yellow)),
    edge: sprite(Array.from({ length: v.h }, (_, y) => [0, y, "│", mix(p.darker_background, p.cyan, 0.55)])),
  }),
  wind: (x, w, v, hole) => [hole(x, v.y, w, v.h), hole(x - 1, v.y, 1, v.h, { pic: "edge" }), hole(x + w, v.y, 1, v.h, { pic: "edge" })],
  lamp: (x, y, w, hole) => [hole(x, y, w, 1)],
};

const dos = {
  pace: 4, bite: 3,
  alt(c, t, out) {
    const { p } = t;
    if (c.mat === M.deck) { out.fg = t.shade(p.red, 1); out.bg = t.shade(p.yellow, 1); } else if (tower(c)) out.fg = t.shade(p.yellow, 1);
    else if (c.mat === M.cloud) out.fg = t.shade(c.lum > 0.45 ? p.cyan : p.blue, 1);
    else if (c.mat === M.moon) { out.fg = t.shade(c.lum > 0.6 ? p.yellow : p.orange, 1); if (out.bg) out.bg = t.shade(p.orange, 1); }
  },
  sprites: (p) => ({
    petal: sprite(art(["▀"], pink(p)), art(["▌"], p.magenta), art(["▄"], pink(p)), art(["▐"], p.magenta)),
    meteor: sprite(art(["░░▒       ", "  ▒▒▓     ", "    ▓▓█   ", "      ███ ", "        ██"], burn(p, 10))),
    craft: sprite(art([" ▄▄▄▄   ", "▀██████■"], (x, y) => (x === 7 ? p.red : y ? p.foreground : p.cyan)), art([" ▄▄▄▄   ", "▀██████ "], (x, y) => (y ? p.foreground : p.cyan))),
    corner: sprite(art(["█▀"], p.yellow), art(["▀█"], p.yellow), art(["█▄"], p.yellow), art(["▄█"], p.yellow)),
    hero: sprite(art(["▐█▌"], p.bright_foreground)), beast: sprite(art(["▀▄██▄▀"], p.red), art(["▄▀██▀▄"], p.red)), bolt: sprite(art(["██"], p.yellow), art(["▓▒"], p.yellow)), wreck: sprite(art(["▓▒"], p.red)),
    light: sprite(art(["▐█▌"], p.red)), walker: sprite(art(["▄█▄"], p.yellow), art(["▄█▄"], p.orange)),
  }),
  // Tiles of 6 x 3, every other row a tile ahead; a row over the next, or a seam shows.
  wind(x, w, v, hole) {
    const out = [], x0 = Math.floor((x - 6) / 6) * 6;
    const high = 3 * Math.ceil(v.h / 60);
    for (let y = v.y, r = 0; y < v.y + v.h; y += high, r++) out.push(hole(x0 + (r & 1 ? 6 : 0), y, Math.round(w / 6) * 6 + 6, high + 1));
    return out;
  },
  lamp: (x, y, w, hole) => [hole(x, y, w, 2)],
};

const crt = {
  pace: 2, bite: 1,
  alt(c, t, out) { if ((sky(c) || tower(c)) && out.fg) out.fg = t.tint(out.fg, t.p.bright_foreground, 0.65); },
  sprites: (p) => ({
    petal: sprite(art(["•"], p.cyan), art(["·"], p.cyan), art(["○"], p.cyan), art(["·"], p.cyan)),
    meteor: sprite(art(["··        ", "  ·•      ", "    •○    ", "      ○◉  ", "        ◉●"], (x) => mix(p.cyan, p.bright_foreground, x / 12))),
    craft: sprite(art(["  ··  ", "-○○○-●"], (x) => (x === 5 ? p.orange : p.cyan)), art(["  ··  ", "-○○○-·"], p.cyan)),
    corner: sprite(art(["/-"], p.cyan), art(["-\\"], p.cyan), art(["\\-"], p.cyan), art(["-/"], p.cyan)),
    hero: sprite(art(["(●)"], p.bright_foreground)), beast: sprite(art(["•○◉◉○•"], p.orange), art(["·•◉◉•·"], p.orange)), bolt: sprite(art(["●-"], p.bright_foreground), art(["○-"], p.bright_foreground)), wreck: sprite(art(["•·"], p.orange)),
    light: sprite(art(["-●-"], p.orange)), walker: sprite(art(["•·"], p.orange), art(["·•"], p.orange)),
  }),
  // Burning at the front, cooling behind it.
  wind: (x, w, v, hole) => [[x + w - 8, 8, 1], [x + w - 16, 8, 0.6], [x + w - 26, 10, 0.3]].map(([at, wide, a]) => hole(at, v.y, wide, v.h, { a })),
  lamp: (x, y, w, hole) => [hole(x, y, w, 1), hole(x, y + 1, w, 1, { a: 0.6 }), hole(x, y + 2, w, 1, { a: 0.3 })],
};

const rogue = {
  pace: 4, bite: 3,
  alt(c, t, out) {
    if (c.mat === M.cloud && out.ch !== " ") { out.ch = { "'": ",", "~": "=", "%": "&" }[out.ch] ?? out.ch; out.fg = t.tint(out.fg, t.p.cyan, 0.5); }
    else if (c.mat === M.star) out.ch = "+";
    else if (c.mat === M.moon && out.ch !== " ") out.ch = { ",": ".", o: "c", O: "0" }[out.ch] ?? out.ch;
    else if (tower(c)) { out.ch = c.mat === M.deck ? "$" : "^"; out.fg = t.shade(t.p.yellow, 1); }
  },
  sprites(p) {
    const dark = p.darker_background;
    return {
      petal: sprite(art([","], pink(p)), art(["'"], pink(p)), art(["?"], pale(p)), art(["'"], pink(p))),
      meteor: sprite(art(["'         ", "  '       ", "    +     ", "      +   ", "        * "], burn(p, 10))),
      craft: sprite(art(["~^vv^~"], p.magenta, dark), art(["~v^^v~"], p.magenta, dark)),
      corner: sprite(art(["[~"], p.cyan, dark), art(["~]"], p.cyan, dark), art(["[~"], p.cyan, dark), art(["~]"], p.cyan, dark)),
      hero: sprite(art([" @ "], p.bright_foreground, dark)), beast: sprite(art(["<{DD}>"], p.red, dark), art(["-{DD}-"], p.red, dark)), bolt: sprite(art(["*-"], p.yellow, dark), art(["+-"], p.yellow, dark)), wreck: sprite(art(["%!"], p.red, dark)),
      light: sprite(art([" ! "], p.red, dark)), walker: sprite(art(["@ g"], (x) => (x ? p.green : p.bright_foreground), dark), art(["@g "], (x) => (x ? p.green : p.bright_foreground), dark)),
    };
  },
  wind: (x, w, v, hole) => [0, 1, 2].map((i) => hole(x + i * 3, v.y + Math.floor((i * v.h) / 3), w - 4, Math.ceil(v.h / 3))),
  lamp: (x, y, w, hole) => [hole(x, y, w, 1)],
};

export const MOTIONS = { ascii, tui, dos, crt, rogue };

// ---- the score

const WIND = 176, BLOW = 112, METEOR = 264, FALL = 30, TURN = 4; // beats. Between two winds: the focus or the scan, in turn

// -> { sprites, at(t) }. An item is { pic, x, y, w, h, step, dx, dy, a }, in characters, cut to
// what can be seen: pic is "alt" or "front", seen through a hole and moved by dx, dy, or a
// sprite; one that leaves the clear zone takes its calm half (steps past its own), one that
// leaves the glass is behind a wall.
export function motionFor(id, { p, cols, rows, view, places = {} }) {
  const g = places.glass, glass = g && { x: g[0], y: g[1], w: g[2], h: g[3] }, v = glass ? common(glass, view) : view, skin = MOTIONS[id], sprites = skin.sprites(p, v), { tower, street, moon } = places, decks = (tower?.decks ?? []).filter((d) => overlaps(d, v));
  // Who matters stands out from what lies behind.
  for (const name of ["hero", "beast", "bolt", "wreck"]) for (const step of sprites[name].steps) for (const c of step) c[4] ??= p.darker_background;
  const hole = (x, y, w, h, { pic = "alt", dx = 0, dy = 0, a = 1 } = {}) => {
    const x0 = Math.max(x, v.x), y0 = Math.max(y, v.y), x1 = Math.min(x + w, v.x + v.w), y1 = Math.min(y + h, v.y + v.h);
    return x1 > x0 && y1 > y0 ? { pic, x: x0, y: y0, w: x1 - x0, h: y1 - y0, step: 0, dx, dy, a } : null;
  };
  const put = (pic, x, y, step = 0) => {
    const s = sprites[pic], inside = (r) => x >= r.x && y >= r.y && x + s.w <= r.x + r.w && y + s.h <= r.y + r.h, open = inside(v);
    if (glass && !inside(glass)) return null;
    return { pic, x, y, w: s.w, h: s.h, step: (step % s.steps.length) + (open ? 0 : s.steps.length), dx: 0, dy: 0, a: 1 };
  };
  // The climb, in turns: up to the deck, the beast crosses the sky, one bolt, back down.
  const foot = Math.min(v.y + v.h, street ?? Infinity) - 1, post = tower ? Math.max(v.y + 3, Math.min(foot, ...decks.map((d) => d.y)) - 1) : 0, up = foot - post;
  const reach = tower ? Math.max(6, Math.min(16, tower.x - v.x - 8)) : 0, way = tower ? Math.max(1, Math.ceil((tower.x - reach - v.x) / 2)) : 0, shoot = Math.max(up, 4 + way) + 3, hit = shoot + Math.ceil(reach / 3), down = hit + 5, CLIMB = down + up + 50;
  function climb(n) {
    const row = n < up ? foot - n : n < down ? post : post + n - down, out = [];
    if (row <= foot) {
      const x = tower.x + (row === post && n >= up && n < down ? -3 : 0);
      for (const [dy, h, w] of [[-2, 1, 6], [-1, 3, 9], [2, 1, 6]]) out.push(hole(x - w, row + dy, 2 * w + 1, h)); // what the light falls on
      out.push(put("hero", x - 1, row));
    }
    const d = n - 4, x = v.x - 4 + Math.min(d, way) * 2;
    if (d >= 0 && n < hit) out.push(put("beast", x, post + (d < way ? [0, -1, -1, 0, 1, 1][d % 6] : 0), n));
    else if (n >= hit && post + n - hit <= foot) out.push(put("wreck", x + 2, post + n - hit));
    if (n >= shoot && n < hit) out.push(put("bolt", tower.x - 6 - (n - shoot) * 3, post, n));
    return out;
  }
  const FRAME = moon && { x: moon.x - moon.rx - 1, y: moon.y - moon.ry, w: 2 * moon.rx + 3, h: 2 * moon.ry + 1 };
  function focus(k) { // k: 0 to 63
    const { x, y, w, h } = FRAME, far = k < 4 ? 4 : k < 8 ? 2 : 0, R = 10, seen = k < 12 || k >= 52 ? [] : skin.wind(x - R + Math.round(((w + R) * (k - 12)) / 40), R, FRAME, (a, b, c, d, more) => { const x0 = Math.max(a, x), y0 = Math.max(b, y); return hole(x0, y0, Math.min(a + c, x + w) - x0, Math.min(b + d, y + h) - y0, more); }, 0);
    return [...seen, put("corner", x - far, y - (far >> 1), 0), put("corner", x + w - 2 + far, y - (far >> 1), 1), put("corner", x - far, y + h - 1 + (far >> 1), 2), put("corner", x + w - 2 + far, y + h - 1 + (far >> 1), 3)];
  }
  function scan(k, n) {
    if (k < 54) return skin.lamp(v.x, v.y + Math.floor((v.h * k) / 54), v.w, hole);
    return k >= 62 ? [] : [0, 1, 2, 3].map((i) => hole(v.x, v.y + Math.floor(hash(i, n, 32) * v.h), v.w, skin.bite, { pic: "front", dx: [-3, 2, -2, 4][(i + (k >> 2)) & 3] }));
  }
  const at = (beat) => {
    const t = beat - (beat % skin.pace), u = t >> 1, out = [];
    const k = t % WIND, W = 18;
    if (k < BLOW) out.push(...skin.wind(v.x - W + Math.round(((v.w + 2 * W) * k) / BLOW), W, v, hole, Math.floor(t / WIND) % 5));
    else { const n = Math.floor(t / WIND); if (n & 1) out.push(...scan(k - BLOW, n % 7)); else if (FRAME) out.push(...focus(k - BLOW)); }
    if (tower) {
      for (let y = foot; y >= tower.tip; y--) if (mod(y + u, 8) === 0) { const w = tower.half(y) + 1; out.push(...skin.lamp(tower.x - w, y, 2 * w + 1, hole)); }
      for (const d of decks) out.push(hole(d.x, d.y, Math.min(d.w, (u >> 1) % (d.w + 8)), d.h));
      if ((t >> 3) & 1) out.push(put("light", tower.x - 1, Math.max(v.y, tower.tip - 1)));
      out.push(...climb(Math.floor(t / TURN) % CLIMB));
    }
    out.push(put("craft", (Math.floor(u / 2) % (cols + 40)) - 10, v.y + 2, t >> 2));
    for (let i = 0; i < 12; i++) {
      const life = 70 + Math.floor(hash(i, 1, 9) * 50), age = u + Math.floor(hash(i, 2, 9) * life), a = age % life, n = Math.floor(age / life) % 4, near = i < 8; // most where they can be seen
      out.push(put("petal", (near ? v.x - 12 : 0) + Math.floor(hash(i, n, 10) * (near ? v.w * 0.8 : cols * 0.5)) + a, (near ? v.y - 6 : 0) + Math.floor(hash(i, n, 11) * (near ? v.h * 0.7 : rows * 0.6)) + Math.floor(a / 3) - (a % 12 > 8 ? 1 : 0), a >> 1));
    }
    const m = t % METEOR, f = Math.floor(t / METEOR) % 5;
    if (m < FALL) out.push(put("meteor", v.x - 6 + Math.floor(hash(f, 1, 21) * v.w * 0.5) + m * 2, v.y - 5 + m));
    if (street) for (const [i, back] of [[0, false], [1, true]]) { const x = (Math.floor(u / 2) + i * 61) % (cols + 6); out.push(put("walker", back ? cols - x : x - 3, street, t >> 2)); }
    return out.filter((i) => i && i.x < cols && i.y < rows && i.x + i.w > 0 && i.y + i.h > 0);
  };
  return { sprites, at };
}
