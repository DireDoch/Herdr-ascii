// What the views of Tokyo are made of (tokyo-night.js, tokyo-bay.js, tokyo-window.js): its moon, its clouds,
// its streets and its tower, as things and light. Lengths are samples unless said.
import { clamp, lerp, smooth, hash, noise, fbm } from "../scene/kit.js";
import { M, EDGE, SW, SH } from "../scene/cells.js";

// The tower's half width, in parts of its height, from the ground (0) to the tip (1): the
// real one's proportions (333 m; decks at 150 and 250 m), a little wider to leave room
// for its bracing.
const PROFILE = [[0, 0.183], [0.07, 0.144], [0.15, 0.11], [0.25, 0.08], [0.35, 0.061], [0.45, 0.046], [0.6, 0.032], [0.75, 0.02], [0.8, 0.01], [0.9, 0.005], [1, 0.001]];
export function half(f) {
  let i = 1; while (i < PROFILE.length - 1 && PROFILE[i][0] < f) i++;
  const [a, b] = [PROFILE[i - 1], PROFILE[i]];
  return lerp(a[1], b[1], clamp((f - a[0]) / (b[0] - a[0])));
}
// The moon's seas and craters: x, y, radius, in parts of its own.
const SEAS = [[-0.62, -0.1, 0.34], [-0.42, -0.42, 0.3], [-0.5, 0.25, 0.26], [-0.2, -0.3, 0.2], [0.12, -0.3, 0.2], [0.3, -0.14, 0.22], [0.52, 0.06, 0.17], [0.66, -0.3, 0.11], [-0.18, 0.34, 0.16]];
const CRATERS = [[-0.1, 0.62, 0.1], [0.5, 0.42, 0.08], [-0.45, 0.55, 0.07]];
// Clouds: heaps placed by hand, on a flat base. x, y, radius of each puff.
const HEAPS = [
  [[0, 0.02, 0.3], [0.5, -0.1, 0.42], [1.05, -0.34, 0.56], [1.6, -0.22, 0.5], [2.2, -0.06, 0.42], [2.8, 0.02, 0.32], [3.4, 0.06, 0.22]],
  [[0, -0.1, 0.5], [0.55, -0.34, 0.56], [1.1, -0.18, 0.5], [1.65, -0.44, 0.6], [2.25, -0.2, 0.5], [2.8, -0.04, 0.4], [3.4, 0.04, 0.28]],
  [[0, 0.04, 0.3], [0.5, -0.12, 0.44], [1, -0.42, 0.6], [1.5, -0.66, 0.6], [2, -0.4, 0.62], [2.6, -0.24, 0.55], [3.2, -0.1, 0.5]],
];
const heapEnd = (heap) => HEAPS[heap].at(-1)[0];

// One row of buildings, in cells: its silhouette, its kind of window, how awake it is.
export function street(cols, base, seed, { wide, low, tall, rise }) {
  const all = [];
  for (let x = -1, i = 0; x < cols; i++) {
    const w = Math.round(lerp(wide[0], wide[1], hash(i, 1, seed))), h = Math.max(3, Math.round(lerp(low, tall, hash(i, 2, seed) ** 1.6) * rise(x + w / 2)));
    all.push({ x, w, top: base - h, i, seed, kind: Math.floor(hash(i, 7, seed) * 6), style: Math.floor(hash(i, 8, seed) * 5), warm: hash(i, 6, seed) > 0.45, lit: 0.5 + 0.5 * hash(i, 5, seed) });
    x += w + (hash(i, 3, seed) > 0.6 ? 1 : 0);
  }
  return all;
}
const BAY = [2, 1, 2, 1, 1], FLOOR = [1, 1, 2, 1, 2];

// A row of them. lamp(b, x, y, k): the colour of a window, k its chance. mast(b): may it have one.
// sign(b): the colour of a sign down its side, or nothing.
export function* buildings(s, c, list, edge, { depth, base, rows, lamp, mast, sign = () => null }) {
  const ink = c.planes[depth];
  for (const b of list) {
    // Roofs: set back in steps, cut on one side, tapered or flat.
    const left = (r) => (b.kind === 1 && r < 2 ? 2 : b.kind === 2 && r < 1 ? 1 : b.kind === 3 && r < 4 ? Math.max(0, 3 - r) : 0), right = (r) => (b.kind === 1 && r < 2 ? 2 : b.kind === 2 && r < 3 ? b.w >> 1 : b.kind === 4 && r < 2 ? 1 : 0), side = Math.max(1, Math.round(b.w * 0.28));
    const strip = b.style === 1 || b.style === 4;
    for (let y = b.top; y < base + 1; y++) {
      const r = y - b.top, l = left(r), e = b.w - right(r), haze = depth === 1 ? 0.16 * smooth(rows * 0.35, rows * 0.9, y) : depth === 2 ? 0.05 * smooth(rows * 0.5, rows, y) : 0, floorLit = hash(b.i, y, 91) > 0.45 ? 1.3 : 0.55;
      if (e - l < 2) continue;
      for (let x = l; x < e; x++) {
        const cx = b.x + x, roof = r === 0 || x < left(r - 1) || x >= b.w - right(r - 1), first = x === l, last = x === e - 1, shade = (x < side ? 0.13 : 0.06) * (depth === 1 ? 1.5 : 1) + haze;
        s.cell(cx, y, M.wall, ink, shade, 0, depth);
        if (roof) { const part = first ? EDGE.topLeft : last ? EDGE.topRight : EDGE.top; for (let q = 0; q < SW; q++) s.put(cx * SW + q, y * SH, M.edge, ink, edge + 0.14, part, depth); }
        if (first || last) { const part = roof ? (first ? EDGE.topLeft : EDGE.topRight) : first ? EDGE.left : EDGE.right; for (let q = 0; q < SH; q++) s.put(cx * SW + (first ? 0 : SW - 1), y * SH + q, M.edge, ink, first ? edge + 0.14 : edge, part, depth); continue; }
        if (roof || y >= base || (x - l - 1) % BAY[b.style] || r % FLOOR[b.style] || hash(strip ? x >> 2 : x, y, b.seed + b.i * 7) >= b.lit * floorLit) continue;
        const k = hash(x, y, 8), v = depth === 1 ? 0.3 + 0.25 * k : 0.5 + 0.5 * k;
        for (let q = 0; q < 9; q++) s.put(cx * SW + q % 3, y * SH + 2 + (q / 3 | 0), M.window, lamp(b, x, y, k), v, b.style, depth);
      }
    }
    // A mast with its red light, on a few.
    if (b.kind === 5 && hash(b.i, 12, b.seed) > 0.35 && mast(b)) {
      const mx = b.x + (b.w >> 1); for (let y = b.top - 3; y < b.top; y++) for (let q = 0; q < SH; q++) s.put(mx * SW, y * SH + q, M.edge, ink, edge + 0.1, EDGE.left, depth);
      for (let q = 0; q < 4; q++) s.put(mx * SW + (q & 1), (b.top - 4) * SH + 3 + (q >> 1), M.lamp, c.red, 1, 1, depth);
    }
    // Its sign, on a wall it lights.
    const colour = sign(b), high = Math.min(9, base - b.top - 2), wide = depth === 3 && b.w > 9 ? 2 : 1, x = b.x + (hash(b.i, 22, b.seed) > 0.5 ? 2 : b.w - 4);
    if (colour !== null && high > 1) for (let y = -1; y <= high; y++) for (let q = -1; q <= wide; q++) { const inside = y >= 0 && y < high && q >= 0 && q < wide; s.cell(x + q, b.top + 2 + y, inside ? M.sign : M.wall, colour, inside ? 0.95 : 0.5, 0, depth); }
    yield;
  }
}

// A window's colour: a house is warm, an office cold, and far away one colour does for a building.
export const windowOf = (c, depth, b, x, y) => (depth === 1 ? c.far[b.i % 3] : (b.warm ? c.homes : c.offices)[Math.floor(hash(x >> 1, y, b.seed + b.i) ** 1.5 * 5)]);

// moon: { x, y, r }
export function* moonOn(s, c, moon) {
  // Moon: lit from the upper left, its edge in shade.
  for (let y = Math.floor(moon.y - moon.r); y < moon.y + moon.r; y++) {
    for (let x = Math.floor(moon.x - moon.r); x < moon.x + moon.r; x++) {
      const mx = (x + 0.5 - moon.x) / moon.r, my = (y + 0.5 - moon.y) / moon.r, d = mx * mx + my * my;
      if (d > 1) continue;
      const grain = fbm(mx * 4 + 9, my * 4 + 3, 63, 3) - 0.5; let sea = 0, ring = 0;
      for (const [a, b, r] of SEAS) sea = Math.max(sea, smooth(r, r * 0.5, Math.hypot(mx - a, my - b) + grain * 0.62));
      for (const [a, b, r] of CRATERS) { const e = Math.hypot(mx - a, my - b) / r; if (e < 2) ring = Math.max(ring, Math.exp(-((e - 1) ** 2) * 8) - (e < 0.8 ? 0.3 : 0)); }
      const light = smooth(-0.95, 0.35, Math.sqrt(1 - d) * 0.75 - mx * 0.42 - my * 0.5);
      s.put(x, y, M.moon, c.moon(sea * 0.75), clamp((0.98 - sea * 0.5 + ring * 0.25 + grain * 0.14) * (0.22 + 0.78 * light), 0.06, 1));
    }
    if (y % 4 === 3) yield;
  }
}

// Some of them cold; none by the moon or the tower. low: no lower than that row.
export function starsOn(s, c, { many, low, seed, moon, T }) {
  for (let i = 0; i < many; i++) {
    const x = Math.floor(hash(i, 1, seed) * s.cols), y = Math.floor(hash(i, 2, seed) ** 1.5 * low);
    if (Math.hypot((x + 0.5) * SW - moon.x, (y + 0.5) * SH - moon.y) < moon.r * 1.3 || Math.abs((x + 0.5) * SW - T.x) < T.h * 0.08) continue;
    s.put(x * SW + 1, y * SH + 3, M.star, hash(i, 4, seed) > 0.6 ? c.cool : c.star, 0.3 + 0.7 * hash(i, 3, seed) ** 2);
  }
}

// clouds: [heap, x, y, size, how dense]. T: the tower, which warms what is near it.
export function* cloudsOn(s, c, clouds, moon, T) {
  const { W, H } = s, { y: foot, h } = T;
  // Clouds. Noise only frays them: their shape is the heap's.
  for (const [heap, ox, oy, size, dense] of clouds) {
    const puffs = HEAPS[heap], end = puffs.at(-1)[0], x1 = Math.min(W, ox + size * (end + 0.7));
    for (let y = Math.max(0, Math.floor(oy - size * 1.4)); y < Math.min(H, oy + size * 0.5); y++) {
      const v = (y - oy) / size;
      for (let x = Math.max(0, Math.floor(ox - size * 0.7)); x < x1; x++) {
        const u = (x - ox) / size; let f = -1, sum = 0, all = 0;
        for (const [a, b, r] of puffs) { const e = 1 - Math.hypot(u - a, v - b) / r; if (e < -1.2) continue; f = Math.max(f, e); const q = Math.exp(e * 7); sum += q * clamp(0.5 - ((v - b) * 0.62 + (u - a) * 0.22 * (ox + a * size > moon.x ? 1 : -1)) / r); all += q; }
        if (f < -0.3) continue;
        const ragged = fbm(u * 1.9 + 3, v * 2.6, 71, 3) - 0.5; f += ragged * 0.5 + (noise(u * 7, v * 11, 72) - 0.5) * 0.14;
        f = Math.min(f, (0.26 + 0.1 * Math.sin(u * 2.3) + ragged * 0.25 - v) * 1.7);
        if (f < 0.03) continue;
        const light = clamp((sum / all) * 0.75 + smooth(0.45, -0.95, v) * 0.45 + ragged * 0.5 - 0.1) ** 1.3, near = Math.exp(-Math.hypot(x - moon.x, y - moon.y) / (moon.r * 2.2)), warm = clamp(1.1 - Math.hypot(x - T.x, y - foot + h * 0.2) / (h * 0.6)) * smooth(0.6, 0.2, light);
        s.put(x, y, M.cloud, warm > 0.3 ? c.cloudWarm : c.cloud(light + near * 0.3), clamp(smooth(0, 0.3, f) * (0.1 + 0.68 * light + 0.25 * near + 0.2 * warm) * dense + 0.05));
      }
      if (y % 2) yield;
    }
  }
}

// T: { x, y, h }: where it stands, its foot and its height. Its decks, in cells.
export const decksOf = (T) => [[0.45, 2, 0.05], [0.755, 2.3, 0.03]].map(([at, size, high]) => { const w = Math.max(1, Math.round(half(at) * T.h * size / SW)), n = Math.max(2, Math.round(high * T.h / SH)); return { x: Math.floor(T.x / SW) - w, y: Math.round(((T.y - at * T.h) - n * SH / 2) / SH), w: 2 * w + 1, h: n }; });
export function* towerOn(s, c, T, decks) {
  const { y: foot, h } = T, Y = (f) => foot - f * h, X = (f, s) => T.x + s * half(f) * h;
  // The tower. part: 1 bracing, 2 floors, 3 arch, 4 legs, 9 mast.
  const thick = (f) => Math.max(1.3, h * lerp(0.013, 0.006, f));
  for (let f = 0.115; f < 0.74;) { // crosses that get smaller with height, as its panels do
    const next = Math.min(0.755, f + Math.max(9 / h, half(f) * 1.5)), w = Math.max(1.05, thick(f) * 0.62);
    s.line(X(f, -1), Y(f), X(next, 1), Y(next), w, M.beam, c.steel, 0.62, 1); s.line(X(f, 1), Y(f), X(next, -1), Y(next), w, M.beam, c.steel, 0.62, 1);
    s.line(X(next, -1), Y(next), X(next, 1), Y(next), w, M.beam, c.hot(0.2), 0.75, 2);
    f = next;
  }
  yield;
  for (let k = 0; k < 14; k++) { const a = Math.PI * k / 14, b = Math.PI * (k + 1) / 14, R = half(0) * h * 0.62; s.line(T.x - Math.cos(a) * R, Y(0.105 * Math.sin(a)), T.x - Math.cos(b) * R, Y(0.105 * Math.sin(b)), thick(0), M.beam, c.steel, 0.8, 3); }
  for (const side of [-1, 1]) for (let k = 0; k < 20; k++) { const f = k * 0.04; s.line(X(f, side), Y(f), X(f + 0.04, side), Y(f + 0.04), thick(f) * 1.35, M.beam, f < 0.5 ? c.hot(0.3 * (1 - f)) : c.high(0.25 * f), 1, 4); }
  s.line(X(0.115, -1), Y(0.115), X(0.115, 1), Y(0.115), thick(0), M.beam, c.hot(1), 0.95, 2);
  for (const d of decks) for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) s.cell(d.x + x, d.y + y, M.deck, y < d.h - 1 ? c.lamp : c.steel, y < d.h - 1 ? 1 : 0.6);
  for (let k = 0; k < 6; k++) s.line(T.x, Y(0.79 + k * 0.035), T.x, Y(0.79 + (k + 1) * 0.035), 1.3, M.beam, k % 2 ? c.white : c.red, 1, 9);
  yield;
}

// Where things happen (scene/motion.js), in characters.
export const placesOf = (moon, T, decks, clouds) => ({
  moon: { x: Math.floor(moon.x / SW), y: Math.floor(moon.y / SH), rx: Math.ceil(moon.r / SW), ry: Math.ceil(moon.r / SH) },
  tower: { x: Math.floor(T.x / SW), tip: Math.floor((T.y - T.h) / SH), half: (row) => Math.ceil(half(clamp((T.y - (row + 0.5) * SH) / T.h)) * T.h / SW), decks },
  clouds: clouds.map(([heap, x, y, size]) => { const at = Math.floor((x - size * 0.5) / SW), up = Math.floor((y - size * 1.1) / SH); return { x: at, y: up, w: Math.ceil((x + size * (heapEnd(heap) + 0.4)) / SW) - at, h: Math.ceil((y + size * 0.5) / SH) - up }; }),
});
