// Tokyo Night seen alone, from a room: somebody leans on the sill, smoking, before the moon and
// the tower; a cat keeps them company, or not. The room is dark: all that is seen of it, and of
// them, is the edge the city lights, cold on the moon's side, warm on the tower's.
// The two, the smoke and the cat are layers: whatever moves outside goes behind them.
import { mix, clamp, hash } from "../scene/kit.js";
import { M, SW, SH } from "../scene/cells.js";
import { city } from "./tokyo-bay.js";

const inks = (s, p) => ({
  moonlit: s.color(mix(p.bright_foreground, p.blue, 0.2)), towerlit: s.color(p.bright_yellow), room: s.color(mix(p.magenta, p.background, 0.55)), smoke: s.color(mix(p.foreground, p.magenta, 0.2)),
  ember: s.color(p.bright_yellow), eye: s.color(p.bright_green), shut: s.color(p.foreground), zzz: s.color(p.bright_foreground), // the eyes' green is nowhere else
});

// ---- bodies: round cones [x0, y0, r0, x1, y1, r1, how they melt together], in heads, y up from
// the floor as a negative

const cone = (x, y, [ax, ay, ra, bx, by, rb]) => { const dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - ax - dx * k, y - ay - dy * k) - (ra + (rb - ra) * k); };
const melt = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h); };

// at: { x, y, size }, size: a head, in samples. least: how lit its edge is where no light falls.
// floor: nothing under it.
function* body(s, c, { x, y, size }, parts, { part = 0, least = 0, rim = 2.6, floor = Infinity } = {}) {
  const d = (px, py) => { const u = (px - x) / size, v = (py - y) / size; let m = 9; for (const q of parts) m = melt(m, cone(u, v, q), q[6]); return m * size; };
  const ends = (i, r, sign) => parts.flatMap((q) => [q[i] + sign * q[2], q[i + 3] + sign * q[r]]);
  const x0 = Math.floor(x + Math.min(...ends(0, 5, -1)) * size) - 2, x1 = x + Math.max(...ends(0, 5, 1)) * size + 2, y0 = Math.floor(y + Math.min(...ends(1, 5, -1)) * size) - 2, y1 = Math.min(floor, y + Math.max(...ends(1, 5, 1)) * size + 2);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const v = d(px + 0.5, py + 0.5);
      if (v > 0) continue;
      let lum = 0, ink = c.room;
      if (v > -rim) {
        const nx = d(px + 1.5, py + 0.5) - v, ny = d(px + 0.5, py + 1.5) - v, moon = -nx * 0.8 - ny * 0.6, tower = nx * 0.9 - ny * 0.15, most = Math.max(moon, tower);
        if (most > 0.35 || least) { lum = Math.max(least, 0.35 + 0.6 * most); ink = moon > tower ? c.moonlit : c.towerlit; }
      }
      s.put(px, py, M.figure, ink, lum, part);
    }
    if (py % 6 === 5) yield;
  }
}

// From behind, three quarters: the weight on the sill, the cigarette held out over the city.
const HAIR = [[0.52, -5.55, 0.46, 0.48, -5.23, 0.43, 0.05], [0.28, -5.45, 0.24, 0.16, -4.93, 0.1, 0.04], [0.47, -5.25, 0.3, 0.42, -4.83, 0.12, 0.04], [0.74, -5.77, 0.18, 1.04, -5.65, 0.07, 0.03], [0.42, -5.81, 0.2, 0.16, -5.93, 0.05, 0.03], [0.64, -5.85, 0.16, 0.78, -6.05, 0.04, 0.03]];
const PERSON = [
  [0.62, -5.35, 0.39, 0.7, -5.14, 0.34, 0.1], ...HAIR, [0.5, -4.95, 0.23, 0.3, -4.65, 0.3, 0.12], [0.1, -4.76, 0.2, 0.56, -4.66, 0.18, 0.08], // head, neck, collar
  [0, -4.45, 0.46, 0.62, -4.35, 0.36, 0.15], [0.12, -4.25, 0.52, -0.32, -3.2, 0.44, 0.15], [-0.38, -2.75, 0.55, -0.1, -2.7, 0.5, 0.15], [-0.45, -3, 0.5, -0.55, -2.1, 0.5, 0.1], // back, hips
  [-0.3, -2.3, 0.5, -0.16, -0.2, 0.3, 0.1], [-0.55, -2.4, 0.44, -0.85, -0.2, 0.28, 0.1],
  [0.66, -4.3, 0.3, 1.02, -3.3, 0.2, 0.06], [1.02, -3.28, 0.2, 1.72, -3.42, 0.14, 0.04], [1.72, -3.42, 0.14, 1.98, -3.72, 0.1, 0.03], // the arm that smokes
  [-0.12, -4.3, 0.3, 0.3, -3.3, 0.22, 0.06], [0.3, -3.2, 0.2, 1.1, -3.14, 0.15, 0.04],
];

// The cat, in parts of its height sitting; y from the sill.
const ears = (x, y, l = 0, r = 0) => [[x - 0.085, y - 0.06, 0.085, x - 0.15 - l, y - 0.25 + l, 0.008, 0.015], [x + 0.085, y - 0.06, 0.085, x + 0.15 + r, y - 0.25 + r, 0.008, 0.015]];
const SITTING = [[-0.1, -0.17, 0.2, 0.1, -0.17, 0.2, 0.08], [0, -0.3, 0.21, 0, -0.58, 0.115, 0.1]], LYING = [[-0.3, -0.19, 0.19, -0.05, -0.17, 0.17, 0.08], [-0.05, -0.17, 0.17, 0.2, -0.13, 0.13, 0.08], [-0.44, -0.07, 0.05, -0.52, 0.12, 0.042, 0.03], [-0.52, 0.12, 0.042, -0.44, 0.28, 0.03, 0.03]];
const head = (x, y, more = []) => [[x - 0.045, y, 0.125, x + 0.045, y, 0.125, 0.05], ...(more.length ? more : ears(x, y))];
// parts, eyes: where; shut: closed.
const SIT = [
  { parts: [...SITTING, ...head(0, -0.76)] }, { parts: [...SITTING, ...head(0, -0.76, ears(0, -0.76, 0.06))] }, // to the city; an ear turns
  { parts: [...SITTING, ...head(0.05, -0.75)], eyes: [[0.015, -0.75], [0.125, -0.75]] }, { parts: [...SITTING, ...head(0.05, -0.75)], eyes: [[0.015, -0.75], [0.125, -0.75]], shut: true }, // to its master
];
const LIE = [
  { parts: [...LYING, [0.2, -0.22, 0.12, 0.33, -0.36, 0.1, 0.06], ...head(0.35, -0.42)], eyes: [[0.315, -0.42], [0.425, -0.42]] },
  { parts: [...LYING, [0.16, -0.05, 0.05, 0.56, -0.045, 0.045, 0.02], ...head(0.37, -0.17)], eyes: [[0.315, -0.15], [0.425, -0.15]], shut: true }, // on its paws
];
// Sitting, its tail hangs from the sill, in three places.
const TAIL = [-0.17, 0, 0.17].map((d) => [[0.13, -0.05, 0.05, 0.19, 0.13, 0.042, 0.03], [0.19, 0.13, 0.042, 0.19 + d * 0.55, 0.32, 0.038, 0.03], [0.19 + d * 0.55, 0.32, 0.038, 0.19 + d * 1.25, 0.41, 0.03, 0.03]]);
const Z = [[0, 0, 0], [1, -2, 0], [0, -4, 1]]; // columns, rows; small or large

// Beats: it sleeps most of the time.
const WATCH = 168, LOOK = 72, UP = 24, SLEEP = 420, ROUND = 2 * WATCH + LOOK + 2 * UP + SLEEP;
// -> { sit, lie, tail, zzz }: the step of each, null when it isn't there.
export function catAt(beat) {
  const t = (beat - (beat % 2)) % ROUND, none = { sit: null, lie: null, tail: null, zzz: null };
  const swing = (k) => [1, 2, 1, 0][k % 64 < 32 ? (k >> 2) % 4 : 0];
  const watch = (k) => ({ ...none, sit: k % 76 > 68 ? 1 : 0, tail: swing(k) });
  if (t < WATCH) return watch(t);
  if (t < WATCH + LOOK) { const k = t - WATCH; return { ...none, sit: k % 34 > 29 ? 3 : 2, tail: 1 }; }
  if (t < 2 * WATCH + LOOK) return watch(t - LOOK);
  const k = t - 2 * WATCH - LOOK;
  if (k < UP || k >= UP + SLEEP) return { ...none, lie: 0 };
  const z = ((k - UP) >> 2) % 5;
  return { ...none, lie: 1, zzz: z ? Math.min(z, 3) - 1 : null };
}

// What a list of parts covers, in cells, kept inside the picture.
function around({ x, y, size }, lists, { cols, rows }, floor = Infinity) {
  const all = lists.flat(), x0 = Math.floor((x + Math.min(...all.flatMap((q) => [q[0] - q[2], q[3] - q[5]])) * size) / SW) - 1, x1 = Math.ceil((x + Math.max(...all.flatMap((q) => [q[0] + q[2], q[3] + q[5]])) * size) / SW) + 1;
  const y0 = Math.floor((y + Math.min(...all.flatMap((q) => [q[1] - q[2], q[4] - q[5]])) * size) / SH) - 1, y1 = Math.ceil(Math.min(floor, y + Math.max(...all.flatMap((q) => [q[1] + q[2], q[4] + q[5]])) * size) / SH) + 1;
  const left = Math.max(0, x0), top = Math.max(0, y0);
  return { x: left, y: top, w: Math.min(cols, x1) - left, h: Math.min(rows, y1) - top };
}
const PUFFS = 19;
const scene = (id, cat) => ({
  id, letters: true,
  compose({ cols, rows }) {
    // u: what the room is measured by, so nobody is stretched on a narrow panel nor on a wide one.
    const W = cols * SW, H = rows * SH, u = Math.min(H, W / 1.45), sill = Math.round((H - 0.2 * u) / SH), y = sill * SH;
    const x0 = Math.round(cols * 0.09), x1 = Math.round(cols * 0.955), y0 = Math.max(2, Math.round(rows * 0.035)), glass = [x0, y0, x1 - x0, sill - y0];
    const moon = { x: W * 0.27, y: H * 0.31, r: Math.max(8, Math.min(H * 0.2, W * 0.15)) }, view = city({ cols, rows, quay: sill, moon, tower: 0.77, bay: false, signs: 3 });
    const size = u * 0.115, who = { x: W * 0.47, y: y + 2.17 * size, size }, hand = { x: who.x + 2.2 * size, y: who.y - 3.9 * size };
    const hx = Math.floor(hand.x / SW), hy = Math.floor(hand.y / SH), pet = { x: W * 0.25, y, size: size * 1.9 };
    const still = (box, steps, rest, paint, at) => ({ ...box, steps, rest, paint, at });
    const person = around(who, [PERSON, [[2.2, -3.9, 0.1, 2.2, -3.9, 0.1, 0]]], { cols, rows });
    const pose = (p) => function* (s, palette, i) {
      const c = inks(s, palette), { parts, eyes = [], shut } = p[i];
      yield* body(s, c, pet, parts, { part: 1, least: 0.42, rim: 2.2, floor: p === SIT ? y : Infinity });
      for (const [a, b] of eyes) s.cell(Math.floor((pet.x + a * pet.size) / SW), Math.floor((y + b * pet.size) / SH), M.eye, shut ? c.shut : c.eye, 1, shut ? 1 : 0);
    };
    const sleeper = { x: Math.floor((pet.x + 0.52 * pet.size) / SW), y: Math.floor((y - 0.52 * pet.size) / SH) };
    return {
      subject: view.subject,
      places: { ...view.places, glass, street: undefined }, // nobody walks on the sill
      layers: {
        smoke: still({ x: hx - 5, y: Math.max(y0, hy - PUFFS), w: 12, h: hy - Math.max(y0, hy - PUFFS) }, 4, 0, function* (s, p, step) {
          const c = inks(s, p);
          for (let k = 0; k < PUFFS; k++) {
            const far = k / PUFFS, turn = k - step; // a whole row up at each step
            if (hy - 1 - k < y0 || (far > 0.35 && turn % 4 === 0) || (far > 0.7 && turn % 2 === 0)) continue;
            const at = hx + Math.round(Math.sin((turn * Math.PI) / 4) * (0.6 + 2.6 * far) + far * 2);
            for (let q = 0; q < (far > 0.4 ? 2 : 1); q++) s.cell(at + q, hy - 1 - k, M.smoke, c.smoke, 0.85 - 0.6 * far);
          }
          yield;
        }, (t) => (t >> 2) % 4),
        person: still(person, 1, 0, function* (s, p) {
          const c = inks(s, p);
          yield* body(s, c, who, PERSON);
          s.line(who.x + 2 * size, who.y - 3.78 * size, hand.x, hand.y, 1.4, M.figure, c.moonlit, 0.9);
          s.cell(hx, hy, M.lamp, c.ember, 1, 1);
        }, () => 0),
        ...(cat ? {
          sit: still(around(pet, SIT.map((q) => q.parts), { cols, rows }, y), SIT.length, null, pose(SIT), (t) => catAt(t).sit),
          lie: still(around(pet, LIE.map((q) => q.parts), { cols, rows }), LIE.length, 1, pose(LIE), (t) => catAt(t).lie),
          tail: still(around(pet, TAIL, { cols, rows }), TAIL.length, null, function* (s, p, i) { yield* body(s, inks(s, p), pet, TAIL[i], { part: 1, least: 0.42, rim: 2.2 }); }, (t) => catAt(t).tail),
          zzz: still({ x: sleeper.x, y: sleeper.y - 4, w: 2, h: 5 }, 3, 2, function* (s, p, i) { const c = inks(s, p); for (const [a, b, big] of Z.slice(0, i + 1)) s.cell(sleeper.x + a, sleeper.y + b, M.zzz, c.zzz, 1, big); yield; }, (t) => catAt(t).zzz),
        } : {}),
      },
      *paint(s, p) {
        yield* view.paint(s, p);
        // The wall, a curtain drawn aside, the frame, the sill.
        const c = inks(s, p), a = x0 * SW, b = x1 * SW, top = y0 * SH, fill = (fx, fy, tx, ty, f) => { for (let py = Math.max(0, fy); py < ty; py++) for (let px = Math.max(0, fx); px < tx; px++) { const [ink, lum] = f(px, py); s.put(px, py, M.room, ink, lum); } };
        const dark = () => [c.room, 0];
        fill(0, 0, a, H, dark); fill(b, 0, W, H, dark); fill(0, 0, W, top, dark); fill(0, y, W, H, dark);
        yield;
        const drop = W * 0.07, from = Math.floor(a - SW * 2 - drop);
        fill(from, 0, a - SW * 2, H, (px, py) => [c.room, Math.sin((px + Math.sin((py / H) * 2.4) * 3) / 3.4) > 0.6 ? 0.2 : 0]);
        fill(a - SW, top - SH, a, y, (px) => [c.towerlit, px > a - 2 ? 0.45 : 0]); fill(b, top - SH, b + SW, y, (px) => [c.moonlit, px < b + 1 ? 0.55 : 0]);
        fill(a - SW, top - SH, b + SW, top, (px, py) => [c.moonlit, py > top - 2 ? 0.4 : 0]);
        fill(a - SW * 3, y, b + SW * 3, y + SH, (px, py) => [px > W * 0.55 ? c.towerlit : c.moonlit, py < y + 2 ? 0.72 : 0]);
        fill(a - SW * 3, y + SH, b + SW * 3, y + SH * 2, (px, py) => [c.room, py > y + SH * 2 - 2 ? 0.34 : 0]);
      },
    };
  },
});
export const tokyoWindow = scene("tokyo-window", false), tokyoWindowCat = scene("tokyo-window-cat", true);
