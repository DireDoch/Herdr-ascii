// Tokyo Night seen alone, once the panels step aside: the city from across its bay. A great
// moon on the left, the tower on the right, and between them the city comes down to a bridge;
// the water gives it all back. A picture of its own, not the other one (tokyo-night.js) cropped.
// Each colour has its part: blue and violet for the night, orange for the tower, the warm ones
// and a few cold for windows, the vivid ones for the signs, which stay rare.
import { mix, clamp, lerp, smooth, hash, noise } from "../scene/kit.js";
import { M, SW, SH } from "../scene/cells.js";
import { half, street, buildings, windowOf, moonOn, starsOn, cloudsOn, towerOn, decksOf, placesOf } from "./tokyo.js";

export function inks(s, p) {
  const white = p.bright_foreground, night = mix(p.darker_background, p.blue, 0.22), violet = mix(p.magenta, p.blue, 0.4), all = (list) => list.map(s.color);
  return {
    sky: s.between(night, violet), dusk: s.between(violet, mix(p.magenta, p.bright_yellow, 0.6)), halo: s.between(violet, mix(p.blue, white, 0.45)),
    star: s.color(white), cool: s.color(p.bright_cyan), moon: s.between(mix(white, p.yellow, 0.35), mix(p.blue, p.magenta, 0.5)),
    cloud: s.between(mix(p.magenta, p.blue, 0.6), mix(white, p.bright_magenta, 0.3)), cloudWarm: s.color(mix(p.magenta, p.orange, 0.6)),
    steel: s.color(p.orange), hot: s.between(p.bright_yellow, mix(p.yellow, white, 0.25)), high: s.between(p.orange, p.bright_red), red: s.color(p.bright_red), white: s.color(white), lamp: s.color(mix(p.yellow, white, 0.35)),
    planes: [0, ...all([mix(p.magenta, p.blue, 0.45), mix(p.blue, p.magenta, 0.2), mix(p.blue, p.background, 0.15)])],
    // Windows, the usual ones first.
    homes: all([p.yellow, p.bright_yellow, p.yellow, p.orange, p.brown ?? mix(p.orange, p.background, 0.5)]), offices: all([p.foreground, p.bright_blue, p.cyan, p.foreground, p.bright_cyan]), far: all([mix(p.blue, p.magenta, 0.4), mix(p.magenta, p.orange, 0.5), p.cyan]),
    signs: all([p.bright_red, p.bright_cyan, p.bright_magenta, p.bright_green]), water: s.between(night, mix(p.blue, p.cyan, 0.4)), pale: s.color(mix(white, p.blue, 0.2)),
  };
}
const SHINES = new Set([M.window, M.beam, M.deck, M.sign, M.moon, M.lamp, M.cloud, M.roof]);

// The city and its sky, standing on row `quay`. tower: where, in parts of the width. bay: with
// its water, and the tall houses close by; signs: how many of the four colours they have.
export function city({ cols, rows, quay, moon, tower, bay = true, signs = 4 }) {
  const W = cols * SW, H = rows * SH, foot = quay * SH, h = Math.round(Math.min(foot - H * 0.05, W * 0.8)), tx = Math.round(cols * tower), T = { x: tx * SW + 1.5, y: foot, h }, decks = decksOf(T);
  const clouds = [ // heap, x, y, size, how dense: a bank the moon rests on, and a few alone
    [2, moon.x - moon.r * 1.9, moon.y + moon.r * 1.02, moon.r * 0.46, 1], [1, moon.x + moon.r * 0.25, moon.y + moon.r * 0.9, moon.r * 0.34, 0.95], [0, moon.x - moon.r * 1.75, moon.y - moon.r * 0.5, moon.r * 0.26, 0.8],
    [0, W * 0.52, H * 0.15, moon.r * 0.23, 0.7], [1, W * 0.83, H * 0.36, moon.r * 0.32, 0.85],
  ];
  return {
    places: { ...placesOf(moon, T, decks, clouds), street: quay },
    subject: { x: moon.x - moon.r, y: Math.min(moon.y - moon.r, foot - h), w: T.x + half(0) * h - moon.x + moon.r, h: foot - Math.min(moon.y - moon.r, foot - h) },
    *paint(s, p) {
      const c = inks(s, p);
      for (let y = 0; y < rows; y++) {
        const sy = (y + 0.5) * SH, low = smooth(0.45, 1, sy / foot);
        for (let x = 0; x < cols; x++) {
          const sx = (x + 0.5) * SW, glow = Math.exp(-(((sx - T.x) / (h * 0.5)) ** 2 + ((sy - foot + h * 0.2) / (h * 0.5)) ** 2)), halo = 0.42 * Math.exp(-Math.max(0, Math.hypot(sx - moon.x, sy - moon.y) / moon.r - 1) * 2);
          s.cell(x, y, M.sky, halo > 0.04 && halo > glow * 0.5 ? c.halo(halo * 2) : glow > 0.1 || low > 0.75 ? c.dusk(Math.max(glow * 0.9, low * 0.35)) : c.sky(0.25 + low), 0.07 + 0.2 * low + 0.25 * glow + halo);
        }
        if (y % 3 === 2) yield;
      }
      starsOn(s, c, { many: cols * 0.9, low: quay * 0.7, seed: 151, moon, T });
      yield;
      yield* moonOn(s, c, moon);
      yield* cloudsOn(s, c, clouds, moon, T);

      // Low in the middle, rising to both sides; lower still before the tower.
      const arc = (x) => lerp(0.42, 1, smooth(0, 0.5, Math.abs(x / cols - 0.5))), off = (x) => Math.abs(x - tx) * SW / h, u = Math.min(quay, h * 1.15 / SH);
      const lamp = (depth) => (b, x, y) => windowOf(c, depth, b, x, y);
      const sign = (depth, least) => (b) => (b.w > 6 && hash(b.i, 21, b.seed) > least ? c.signs[b.i % signs] : null);
      const row = (depth, edge, seed, wide, low, tall, rise, more = {}) => buildings(s, c, street(cols, quay - 1, seed, { wide, low: u * low, tall: u * tall, rise }), edge, { depth, base: quay - 1, rows, lamp: lamp(depth), mast: (b) => off(b.x + b.w / 2) > 0.15 && Math.abs((b.x + b.w / 2) * SW - moon.x) > moon.r, ...more });
      yield* row(1, 0.26, 111, [5, 10], 0.2, 0.56, arc);
      yield* row(2, 0.38, 229, [7, 14], 0.14, 0.46, (x) => arc(x) * (off(x) < 0.1 ? 0.55 : 1), { sign: sign(2, 0.6) });

      // The bridge, where the city is low.
      const b0 = W * 0.36, b1 = W * 0.62, deck = foot - SH * 3.5, high = Math.min(H * 0.15, (b1 - b0) * 0.4), posts = [lerp(b0, b1, 0.27), lerp(b0, b1, 0.73)], middle = (b0 + b1) / 2, reach = posts[1] - middle;
      const cable = (x) => deck - high * (x < posts[0] ? ((x - b0) / (posts[0] - b0)) ** 2 : x > posts[1] ? ((b1 - x) / (b1 - posts[1])) ** 2 : 0.15 + 0.85 * ((x - middle) / reach) ** 2);
      s.line(b0, deck, b1, deck, 2.4, M.roof, c.pale, 0.55);
      for (let x = b0; x < b1; x += 3) s.line(x, cable(x), x + 3, cable(Math.min(b1, x + 3)), 1.5, M.roof, c.pale, 0.6, 1);
      for (const x of posts) for (let y = deck - high; y < foot; y++) for (let q = 0; q < SW; q++) s.put(Math.floor(x / SW) * SW + q, y, M.beam, c.pale, 0.9, 9);
      for (let x = b0; x < b1; x += 15) for (let q = 0; q < 4; q++) s.put(x + (q & 1), deck - 4 + (q >> 1), M.lamp, c.cool, 1, 1);
      yield;
      yield* towerOn(s, c, T, decks);
      yield* row(3, 0.44, 337, [8, 16], 0.07, 0.24, (x) => arc(x) * (off(x) < 0.17 || Math.abs(x / cols - 0.49) < 0.13 ? 0.3 : 1), { sign: sign(3, 0.25) });
      if (!bay) return;
      // Tall and close, one on each side: they hold the picture.
      const close = (x, w, high, i, kind, style, warm) => ({ x, w, top: quay - 1 - Math.round(u * high), i, seed: 400, kind, style, warm, lit: 0.75 });
      yield* buildings(s, c, [close(-3, 17, 0.38, 4, 2, 2, true), close(cols - 13, 16, 0.32, 2, 1, 1, false)], 0.5, { depth: 3, base: quay - 1, rows, lamp: lamp(3), mast: () => false, sign: sign(3, 0) });

      // The quay, then the water: what stands over it, upside down and in broken strokes.
      for (let x = 0; x < cols; x++) s.cell(x, quay, M.ground, c.planes[2], 0.3);
      for (let y = quay + 1; y < rows; y++) {
        const d = y - quay, up = Math.max(0, quay - Math.round(d * (quay / (rows - quay)) * 0.9));
        for (let x = 0; x < cols; x++) {
          const shift = Math.round((noise(x / 9, y * 1.7, 31) - 0.5) * d * 0.35), i = (up * SH + 2) * W + clamp(x + shift, 0, cols - 1) * SW + 1, broken = noise(x / 3.2, y * 2.3, 33), on = broken > 0.36 && SHINES.has(s.mat[i]);
          s.cell(x, y, M.water, on ? s.ink[i] : c.water(0.3 + 0.4 * broken), on ? s.lum[i] * (s.mat[i] === M.cloud ? 0.45 : 0.75) * (1 - (d / (rows - quay)) * 0.35) : 0.05 + 0.08 * broken);
        }
        if (d % 3 === 0) yield;
      }
    },
  };
}

export default {
  id: "tokyo-bay",
  letters: true,
  compose({ cols, rows }) {
    const W = cols * SW, H = rows * SH;
    return city({ cols, rows, quay: Math.round(rows * 0.8), tower: 0.765, moon: { x: W * 0.27, y: H * 0.35, r: Math.max(8, Math.min(H * 0.235, W * 0.16)) } });
  },
};
