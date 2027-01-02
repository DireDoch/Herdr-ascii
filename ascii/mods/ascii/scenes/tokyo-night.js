// Tokyo Night: Tokyo Tower lit over a sleeping city, a large moon, heaps of cloud, a pagoda
// among the trees. Said once, as things and light; each skin has its way to draw it
// (scene/profiles.js). Lengths are samples unless said: scene/cells.js.
import { mix, clamp, lerp, smooth, hash, noise } from "../scene/kit.js";
import { M, SW, SH } from "../scene/cells.js";
import { half, street, buildings, windowOf, moonOn, starsOn, cloudsOn, towerOn, decksOf, placesOf } from "./tokyo.js";

function inks(s, p) {
  const white = p.bright_foreground, cool = mix(p.cyan, white, 0.25), far = mix(p.magenta, p.blue, 0.5);
  return {
    sky: s.between(mix(p.darker_background, p.blue, 0.25), mix(p.magenta, p.blue, 0.35)), dusk: s.between(mix(p.magenta, p.blue, 0.35), mix(p.magenta, p.orange, 0.6)), halo: s.between(mix(p.magenta, p.blue, 0.35), cool),
    star: s.color(white), cool: s.color(cool), moon: s.between(mix(white, p.yellow, 0.22), mix(p.foreground, p.magenta, 0.4)),
    cloud: s.between(mix(p.magenta, p.blue, 0.45), mix(p.foreground, p.magenta, 0.25)), cloudWarm: s.color(mix(p.magenta, p.orange, 0.55)),
    steel: s.color(p.orange), hot: s.between(p.orange, mix(p.yellow, white, 0.35)), high: s.between(p.orange, p.red), red: s.color(p.red), white: s.color(white),
    lamp: s.color(mix(p.yellow, white, 0.5)), amber: s.color(mix(p.yellow, p.orange, 0.3)), blue: s.color(p.blue), far: [mix(far, cool, 0.6), mix(p.magenta, p.orange, 0.5), p.cyan].map(s.color),
    homes: [p.yellow, p.bright_yellow, p.yellow, p.orange, p.brown ?? mix(p.orange, p.background, 0.5)].map(s.color), offices: [p.foreground, p.bright_blue, p.cyan, p.foreground, p.bright_cyan].map(s.color), // the usual ones first
    planes: [0, s.color(far), s.color(mix(p.blue, p.foreground, 0.2)), s.color(mix(p.blue, p.background, 0.25))], leaf: s.between(mix(p.green, p.blue, 0.45), mix(p.magenta, p.orange, 0.6)),
  };
}

export default {
  id: "tokyo-night",
  letters: true, // drawn with the skin's characters
  compose({ cols, rows, clear }) {
    // The city stands at the foot of the panel and the tower takes all its height.
    const base = rows - 4, foot = base * SH, top = clear.y * SH, h = Math.round((foot - top) * 0.97), tx = Math.round(clear.x + clear.w * 0.66), T = { x: tx * SW + 1.5, y: foot, h };
    const moon = { x: (clear.x + clear.w * 0.25) * SW, y: (clear.y + clear.h * 0.46) * SH, r: Math.max(8, Math.min(clear.h * SH * 0.4, clear.w * SW * 0.2)) };

    const W = cols * SW, H = rows * SH, beside = (clear.x + clear.w * 0.42) * SW, room = clear.w * SW, tallest = clear.h * SH;
    const clouds = [ // heap, x, y, size, how dense
      [0, beside, top + tallest * 0.3, Math.min(tallest * 0.16, room * 0.05), 0.8], [0, clear.x * SW + room * 0.76, top + tallest * 0.66, Math.min(tallest * 0.24, room * 0.075), 0.95],
      [1, clear.x * SW + room * 0.02, top + tallest * 1.02, Math.min(tallest * 0.24, room * 0.1), 1], [0, W * 0.07, H * 0.24, H * 0.085, 0.9], [2, W * 0.24, H * 0.5, H * 0.11, 1], [1, 0, H * 0.58, H * 0.11, 1],
    ];
    const decks = decksOf(T);

    return {
      places: { ...placesOf(moon, T, decks, clouds), street: base + 1 },
      subject: { x: moon.x - moon.r, y: top, w: T.x + half(0.755) * h * 2.3 - moon.x + moon.r, h: Math.min(h, clear.h * SH) },
      *paint(s, p) {
        const c = inks(s, p);
        // Sky: darker up high, warm around the tower, pale around the moon. One value a cell.
        for (let y = 0; y < rows; y++) {
          const k = (y + 0.5) / rows, high = smooth(0.2, 0.95, k), city = 0.16 * smooth(0.35, 0.95, k);
          for (let x = 0; x < cols; x++) {
            const sx = (x + 0.5) * SW, sy = (y + 0.5) * SH, glow = Math.exp(-(((sx - T.x) / (h * 0.42)) ** 2 + ((sy - foot + h * 0.25) / (h * 0.5)) ** 2)), d = Math.hypot(sx - moon.x, sy - moon.y) / moon.r, halo = d < 3.4 ? 0.34 * Math.exp(-Math.max(0, d - 1) * 2.6) : 0;
            s.cell(x, y, M.sky, halo > 0.03 && halo > glow * 0.3 ? c.halo(halo * 2.4) : glow > 0.08 ? c.dusk(glow * 0.9) : c.sky(high), 0.05 + 0.2 * k * k + 0.28 * glow + city + halo);
          }
          if (y % 3 === 2) yield;
        }
        starsOn(s, c, { many: cols * 0.6, low: rows * 0.8, seed: 51, moon, T });
        yield;

        yield* moonOn(s, c, moon);
        yield* cloudsOn(s, c, clouds, moon, T);

        // The city in three planes, the tower between the second and the third.
        const u = base - clear.y, valley = (x) => lerp(0.4, 1, smooth(4, u * 0.8, Math.abs(x - tx)));
        const PLANES = [null, [street(cols, base, 11, { wide: [4, 9], low: u * 0.26, tall: u * 0.64, rise: valley }), 0.26], [street(cols, base, 29, { wide: [7, 14], low: u * 0.2, tall: u * 0.58, rise: valley }), 0.38], [street(cols, base, 37, { wide: [8, 17], low: u * 0.09, tall: u * 0.26, rise: (x) => lerp(0.2, 1, smooth(u * 0.12, u * 0.5, Math.abs(x - tx))) }), 0.42]];
        const plane = (depth) => buildings(s, c, ...PLANES[depth], { depth, base, rows, lamp: (b, x, y) => windowOf(c, depth, b, x, y), mast: (b) => Math.abs(b.x + b.w / 2 - tx) > u * 0.3 && Math.abs((b.x + b.w / 2) * SW - moon.x) > moon.r });
        yield* plane(1); yield* plane(2);
        yield* towerOn(s, c, T, decks);

        yield* plane(3);

        // In front: trees in heaps, lit from behind by the tower, and a pagoda.
        for (let x = 0; x < W; x++) {
          const near = Math.exp(-(((x - T.x) / (h * 0.5)) ** 2)), rim = foot - SH * (1.9 + 1.5 * noise(x / 46, 3, 5) + 0.9 * Math.abs(Math.sin(x / 15.5 + 3 * noise(x / 60, 1, 9))));
          for (let y = Math.floor(rim); y < H; y++) { const d = (y - rim) / SH; s.put(x, y, y >= (base + 2) * SH ? M.ground : M.leaf, y >= (base + 2) * SH ? c.blue : c.leaf(near * 0.7), y >= (base + 2) * SH ? 0.12 : d < 0.9 ? 0.26 + 0.3 * near : 0.05 + 0.12 * noise(x / 3.5, y / 3.5, 14) * (1 - clamp(d / 6)), 0, 4); }
          if (x % 24 === 23) yield;
        }
        const px = Math.round(clear.x + clear.w * 0.24), tiers = 4, storey = 3;
        for (let k = 0; k < tiers; k++) { // from the ground up, each a little narrower
          const w = Math.round(9 - k * 1.5), y = base - 3 - k * storey, l = (px - w) * SW, r = (px + w + 1) * SW;
          for (let x = -w + 3; x <= w - 3; x++) for (let q = 0; q < 2; q++) s.cell(px + x, y + q, q && x % 2 === 0 ? M.window : M.leaf, q && x % 2 === 0 ? c.amber : c.blue, q && x % 2 === 0 ? 0.9 : 0.02, 0, 3);
          s.line(l + 4, y * SH - 1, r - 4, y * SH - 1, 2, M.roof, c.planes[2], 0.8); // an eave, its corners turned up
          s.line(l, y * SH - 5, l + 5, y * SH - 1, 1.6, M.roof, c.planes[2], 0.8, 1); s.line(r, y * SH - 5, r - 5, y * SH - 1, 1.6, M.roof, c.planes[2], 0.8, 1);
        }
        const peak = base - 3 - tiers * storey + 2; s.line(px * SW + 1.5, peak * SH, px * SW + 1.5, (peak - 3) * SH, 1.3, M.beam, c.amber, 0.8, 9);
        for (let x = 5; x < cols; x += 10 + Math.floor(hash(x, 2, 88) * 7)) for (let q = 0; q < 4; q++) s.put(x * SW + (q & 1), (base + 1) * SH + 2 + (q >> 1), M.lamp, c.lamp, 1, 2);
      },
    };
  },
};
