// Tokyo Night: Tokyo Tower lit over a sleeping city, a large moon, clouds that take their
// time. Depth, back to front: sky, moon, clouds, far towers in the haze, the city and its
// railway, the tower, then the park and the temple roof at its feet.
import { mix, clamp, lerp, smooth, hash, noise, fbm, wave, now } from "../scene/kit.js";

function inks(p) {
  const bg = p.background, night = p.darker_background;
  return {
    night, deep: mix(night, bg, 0.5), sky: bg, dusk: mix(bg, p.blue, 0.2), haze: mix(mix(bg, p.magenta, 0.36), p.blue, 0.12), warm: mix(mix(bg, p.magenta, 0.4), p.orange, 0.3),
    grain: mix(bg, p.blue, 0.34), grainWarm: mix(bg, p.magenta, 0.55),
    star: p.bright_foreground, faint: mix(bg, p.foreground, 0.5), blueStar: mix(p.blue, p.bright_foreground, 0.4),
    moon: mix(p.bright_foreground, p.yellow, 0.16), sea: mix(p.foreground, p.magenta, 0.3), shade: mix(p.foreground, bg, 0.38), halo: mix(p.blue, p.foreground, 0.4),
    cloud: mix(bg, p.magenta, 0.5), cloudLit: mix(mix(bg, p.magenta, 0.62), p.foreground, 0.35), mist: mix(bg, p.blue, 0.42),
    far: mix(mix(bg, p.magenta, 0.26), p.blue, 0.1), farLit: mix(bg, p.cyan, 0.75), farEdge: mix(bg, p.magenta, 0.42),
    mid: mix(mix(bg, night, 0.25), p.blue, 0.1), midDark: mix(bg, p.blue, 0.2), midEdge: mix(bg, p.blue, 0.34),
    near: mix(night, bg, 0.45), nearDark: mix(bg, p.blue, 0.1), nearEdge: mix(bg, p.blue, 0.24),
    amber: p.yellow, lamp: mix(p.yellow, p.bright_foreground, 0.4), cool: mix(p.blue, p.foreground, 0.3), teal: p.cyan,
    steel: p.bright_yellow, steelHot: mix(mix(p.yellow, p.bright_yellow, 0.35), p.bright_foreground, 0.28), steelLow: mix(p.yellow, p.bright_foreground, 0.18), steelDim: mix(bg, p.orange, 0.62), inside: mix(bg, p.orange, 0.3), red: p.red, redHot: p.bright_red,
    park: mix(night, "#000000", 0.25), leaf: mix(night, p.green, 0.2), leafLit: mix(mix(night, p.green, 0.3), p.yellow, 0.3), roof: mix(night, bg, 0.75), roofEdge: mix(bg, p.magenta, 0.5),
  };
}

// The tower's half width, in parts of its height, from the ground (0) to the tip (1): the
// real one's proportions (333 m; decks at 150 and 250 m).
const PROFILE = [[0, 0.15], [0.07, 0.118], [0.15, 0.09], [0.25, 0.066], [0.35, 0.05], [0.45, 0.038], [0.6, 0.026], [0.75, 0.0165], [0.8, 0.008], [0.9, 0.004], [1, 0.001]];
export function half(f) {
  let i = 1; while (i < PROFILE.length - 1 && PROFILE[i][0] < f) i++;
  const [a, b] = [PROFILE[i - 1], PROFILE[i]];
  return lerp(a[1], b[1], clamp((f - a[0]) / (b[0] - a[0])));
}

// The moon's seas: x, y, radius, in parts of its own.
const SEAS = [[-0.36, -0.34, 0.36], [0.16, -0.44, 0.27], [0.42, -0.12, 0.26], [-0.52, 0.12, 0.3], [-0.12, 0.1, 0.2], [0.24, 0.3, 0.2]];

// One row of buildings: x, width, top and what they carry, the same at every visit.
function row(w, ground, seed, { wide, tall, low, rise }) {
  const all = [];
  for (let x = -2, i = 0; x < w; i++) {
    const bw = Math.round(lerp(wide[0], wide[1], hash(i, 1, seed))), k = hash(i, 2, seed);
    const bh = Math.max(2, Math.round((low + (tall - low) * k * k) * rise(x + bw / 2)));
    all.push({ x, w: bw, top: ground - bh, i, seed, lit: 0.42 + 0.5 * hash(i, 5, seed), warm: hash(i, 6, seed), crown: Math.floor(hash(i, 7, seed) * 5) });
    x += bw + (hash(i, 3, seed) > 0.72 ? 1 : 0);
  }
  return all;
}
// Whole floors are often lit together, and offices keep a colour.
const litAt = (b, x, y) => hash(x, y, b.seed + b.i) < b.lit * (hash(b.i, y, 91) > 0.55 ? 1.5 : 0.6);

export default {
  id: "tokyo-night",
  pose: 212, // a cloud's edge on the moon, the beacons lit, most windows on
  compose({ w, h, clear, p }) {
    // The city stands at the foot of the panel and the tower takes all its height.
    const c = inks(p), ground = h - 3, u = ground - clear.y, sky = clear.h;
    const tall = Math.round(u * 0.95), tx = clear.x + Math.round(clear.w * 0.64), tower = { x: tx, top: ground - tall, h: tall };
    const moon = { x: clear.x + clear.w * 0.235, y: clear.y + sky * 0.34, r: clamp(Math.min(sky * 0.24, clear.w * 0.17), 4, 22) };
    // Lower near the tower, so it stands alone against the sky, and under the moon.
    const valley = (x) => lerp(0.42, 1, smooth(u * 0.12, u * 0.62, Math.abs(x - tx)));
    const far = row(w, ground, 11, { wide: [3, 7], low: u * 0.27, tall: u * 0.56, rise: (x) => lerp(0.5, 1, valley(x)) });
    const mid = row(w, ground, 23, { wide: [5, 9], low: u * 0.24, tall: u * 0.5, rise: valley });
    const near = row(w, ground, 37, { wide: [5, 11], low: u * 0.2, tall: u * 0.36, rise: (x) => lerp(0.6, 1, valley(x)) });
    const rail = ground - Math.round(u * 0.135), deck = Math.round(u * 0.15); // the park's height
    const roofs = new Int16Array(w).fill(h), nearTop = new Int16Array(w).fill(h);
    for (const b of [...far, ...mid, ...near]) for (let x = Math.max(0, b.x); x < Math.min(w, b.x + b.w); x++) roofs[x] = Math.min(roofs[x], b.top);
    for (const b of near) for (let x = Math.max(0, b.x); x < Math.min(w, b.x + b.w); x++) nearTop[x] = b.top;

    // Windows that change now and then: a few, spread over the city in sight.
    const spots = [];
    const lights = (list, seed, limit) => {
      for (const b of list) if (hash(b.i, 40, seed) > 0.35) {
        const x = b.x + 1 + 2 * Math.floor(hash(b.i, 41, seed) * Math.floor((b.w - 1) / 2)), y = b.top + 2 + 2 * Math.floor(hash(b.i, 42, seed) * 4);
        const hidden = list === mid && nearTop[x] <= y + 1;
        if (x > 1 && x < w - 2 && y < rail - 2 && !hidden && Math.abs(x - tx) > 6 && spots.length < limit) spots.push({ x, y, warm: b.warm > 0.3, seed: seed + b.i });
      }
    };
    lights(mid, 23, 9); lights(near, 37, 24);
    const special = new Set(spots.map((s) => `${s.x},${s.y}`));

    function buildings(g, list, look) {
      for (const b of list) {
        for (let y = b.top; y < h; y++) for (let x = b.x; x < b.x + b.w; x++) {
          g.block(x, y, look.wall);
          if (x === b.x && look.edge && y < ground) g.dot(x, y, look.edge, 0); // the side the moon is on
          const ix = x - b.x, iy = y - b.top;
          if (y >= ground || iy < 2 || ix < 1 || ix >= b.w - 1 || iy % look.floor || (ix - 1) % look.bay) continue;
          const on = !special.has(`${x},${y}`) && litAt(b, x, y);
          if (on) g.dot(x, y, look.lit(b, hash(x, y, 8)), look.size); else if (look.dark) g.dot(x, y, look.dark, 0);
        }
        if (look.crowns) {
          const mx = b.x + Math.floor(b.w / 2);
          if (b.crown === 1) g.line([[mx + 0.5, b.top], [mx + 0.5, b.top - 3.5]], look.wall, 0.4);
          if (b.crown === 2) for (let x = b.x + 1; x < b.x + b.w - 2; x++) g.block(x, b.top - 1, look.wall);
          if (b.crown === 3) { g.block(mx, b.top - 1, look.wall); g.block(mx + 1, b.top - 1, look.wall); g.block(mx, b.top - 2, look.wall); }
        }
      }
    }

    // The park and the temple, drawn once in the picture and once over the tower's feet.
    const crownAt = (x) => deck * (0.42 + 0.34 * noise(x * 0.16, 2, 5) + 0.3 * noise(x * 0.45, 7, 6)) * lerp(0.72, 1, smooth(2, u * 0.3, Math.abs(x - tx)));
    const hall = { x: clear.x + Math.round(clear.w * 0.27), w: Math.round(u * 0.3), y: ground - Math.round(deck * 1.02) };
    function park(g, ox, oy) {
      for (let x = 0; x < g.w; x++) {
        const X = x + ox, top = ground - Math.round(crownAt(X)), near = clamp(1 - Math.abs(X - tx) / (u * 0.42));
        for (let y = Math.max(0, top - oy); y < g.h; y++) {
          const d = y + oy - top, rag = d === 0 && hash(X, 1, 77) > 0.6;
          if (rag) { g.dot(x, y, c.park, 3); continue; }
          g.block(x, y, c.park);
          const v = (0.62 - d * 0.1) * fbm(X * 0.4, (y + oy) * 0.55, 9, 2) * 1.35;
          if (v > 0.1) g.tone(x, y, near > hash(X, y + oy, 12) * 0.9 ? c.leafLit : c.leaf, v, 0.45);
        }
      }
      // Two curved roofs, one over the other, and a lit doorway.
      const roof = (x, y, half, height, color, edge) => {
        const side = (s) => [[x + s * half * 0.36, y - height], [x + s * half * 0.52, y - height * 0.55], [x + s * half * 0.78, y - height * 0.16], [x + s * half * 1.08, y - height * 0.12]];
        g.shape([...side(-1).reverse(), ...side(1), [x + half * 0.92, y + 0.5], [x - half * 0.92, y + 0.5]], color);
        g.line([...side(-1).reverse(), ...side(1)], edge, 0.32);
      };
      const x = hall.x - ox, y = hall.y - oy, W = hall.w / 2;
      g.shape([[x - W * 0.62, y], [x + W * 0.62, y], [x + W * 0.62, y + deck], [x - W * 0.62, y + deck]], c.park);
      for (let k = -2; k <= 2; k++) g.line([[x + k * W * 0.24, y + 0.9], [x + k * W * 0.24, y + 2.1]], k ? c.amber : c.lamp, 0.62);
      roof(x, y - deck * 0.36, W * 0.66, deck * 0.4, c.roof, c.roofEdge);
      roof(x, y + 0.3, W, deck * 0.34, c.roof, c.roofEdge);
    }

    const tw = Math.ceil(tall * 0.36) + 6, mid0 = tw / 2;
    function drawTower(g) {
      const y = (f) => tall - f * tall + 1, X = (f, s) => mid0 + s * half(f) * tall;
      const heat = (f) => (f < 0.22 ? c.steelLow : f < 0.5 ? c.steel : f < 0.8 ? mix(c.steel, p.orange, 0.4) : c.steelDim);
      // What shows through the lattice: a warm dusk, thicker toward the middle.
      for (let r = 0; r < tall; r++) {
        const f = 1 - (r - 0.5) / tall, H = half(f) * tall, arch = f < 0.115 ? (0.115 - f) * tall * 0.95 : 0;
        for (let x = Math.ceil(mid0 - H); x < mid0 + H; x++) { const d = Math.abs(x + 0.5 - mid0); if (d < H && d >= arch) { g.block(x, r, mix(c.inside, c.steel, 0.12 + 0.28 * (1 - f) * hash(x, r, 4))); } }
      }
      // Bracing: crosses that get smaller with height, as the panels do.
      let f = 0.115;
      while (f < 0.74) {
        const next = Math.min(0.75, f + Math.max(1.7 / tall, half(f) * 1.35));
        const ink = heat(f);
        g.line([[X(f, -1), y(f)], [X(next, 1), y(next)]], ink, 0.27); g.line([[X(f, 1), y(f)], [X(next, -1), y(next)]], ink, 0.27);
        g.line([[X(next, -1), y(next)], [X(next, 1), y(next)]], ink, 0.3);
        f = next;
      }
      // The arch between the feet.
      const arch = []; for (let k = 0; k <= 10; k++) { const a = Math.PI * (k / 10); arch.push([mid0 - Math.cos(a) * half(0) * tall * 0.66, y(0.115 * Math.sin(a))]); }
      g.line(arch, c.steelLow, 0.4);
      for (const s of [-1, 1]) {
        g.line([[mid0 + s * half(0) * tall * 0.62, y(0)], [X(0.06, s * 0.72), y(0.06)], [X(0.115, s * 0.5), y(0.115)]], c.steelLow, 0.4);
        for (let k = 0; k < 19; k++) { const a = k * 0.0421, b = Math.min(0.8, a + 0.0421); g.line([[X(a, s), y(a)], [X(b, s), y(b)]], a < 0.3 ? c.steelHot : heat(a + 0.05), lerp(0.72, 0.42, a / 0.8)); }
      }
      // The two decks, and the mast in its red and white.
      const deckAt = (at, size, high) => {
        const H = half(at) * tall * size, top = y(at) - high / 2;
        g.shape([[mid0 - H * 0.84, top], [mid0 + H * 0.84, top], [mid0 + H, top + high * 0.35], [mid0 + H * 0.9, top + high], [mid0 - H * 0.9, top + high], [mid0 - H, top + high * 0.35]], mix(c.steelDim, c.sky, 0.3));
        g.line([[mid0 - H * 0.86, top + high * 0.45], [mid0 + H * 0.86, top + high * 0.45]], c.lamp, high * 0.34);
        g.line([[mid0 - H * 0.8, top], [mid0 + H * 0.8, top]], c.steelHot, 0.3);
      };
      deckAt(0.45, 1.75, clamp(tall * 0.062, 2, 5)); deckAt(0.755, 2.1, clamp(tall * 0.036, 1.3, 3));
      for (let k = 0; k < 5; k++) { const a = 0.79 + k * 0.042; g.line([[mid0, y(a)], [mid0, y(a + 0.042)]], k % 2 ? c.star : c.red, lerp(0.62, 0.34, k / 4)); }
    }

    // Clouds: strips that close on themselves, one behind the moon's height and one lower
    // and slower, thinner. Two copies follow each other.
    const cw = w + 8;
    const cloud = (high, seed, n, ink, lit, cover) => ({ w: cw, h: high, draw(g) {
      for (let y = 0; y < high; y++) for (let x = 0; x < cw; x++) {
        const lane = y / high, U = (x / cw) * n, swell = noise(U, 1, seed + 5, n), middle = 0.3 + 0.42 * noise(U * 0.5, 4, seed + 6, n / 2);
        const body = fbm(U, lane * 2.1 + 3, seed, 4, n), band = clamp(1 - Math.abs(lane - middle) / (0.14 + 0.4 * swell)) ** 0.8 * smooth(0.18, 0.55, swell) * smooth(0, 0.12, lane) * smooth(1, 0.88, lane);
        const v = (body - cover + 0.16) * 2.5 * band;
        if (v > 0.06) g.tone(x, y, v > 0.42 && fbm(U, lane * 2.1 + 2.75, seed, 4, n) < body ? lit : ink, clamp(v * 1.15, 0, 0.92), 0.42);
      }
    } });
    const cy1 = Math.round(moon.y - moon.r * 0.05), high1 = Math.round(Math.min(u * 0.26, w * 0.18)), cy2 = clear.y - 1, high2 = Math.round(Math.min(u * 0.22, w * 0.16));
    const drift = (y, sprite, every) => [0, 1].map((k) => ({ sprite, x: k * cw - 2, y, period: cw * 4 * every, dx: (t) => -Math.floor(t / every) / 4 }));

    // Stars that twinkle stay clear of the moon, the tower and the roofs.
    const stars = [];
    for (let i = 0; stars.length < 16 && i < 300; i++) {
      const x = 2 + Math.floor(hash(i, 1, 501) * (w - 5)), y = 1 + Math.floor(hash(i, 2, 501) ** 1.4 * u * 0.62);
      if (Math.hypot(x - moon.x, y - moon.y) < moon.r * 1.7 || Math.abs(x + 1 - tx) < 5 || y > roofs[clamp(x, 0, w - 1)] - 5 || stars.some((s) => Math.hypot(s.x - x, s.y - y) < 7)) continue;
      const big = stars.length % 7 === 0;
      stars.push({ sprite: big ? "glint" : stars.length % 3 ? "star" : "blue", x, y, period: 28 + Math.floor(hash(i, 3, 501) * 60), alpha: (t) => 0.15 + 0.85 * wave(t, 1) });
      const s = stars.at(-1), shift = Math.floor(hash(i, 4, 501) * s.period);
      s.alpha = (t) => 0.18 + 0.82 * wave(t, s.period, shift) ** (big ? 2.2 : 1.3);
    }

    const beacon = (f, sprite, period, shift, s = 0) => ({ sprite, x: tx + s * half(f) * tall - 1.5, y: tower.top + (1 - f) * tall - 1.5, period, alpha: (t) => { const k = (t + shift) % period; return k < 2 ? 0.55 : k < 7 ? 1 : k < 9 ? 0.6 : k < 11 ? 0.25 : 0; } });
    const roofLights = [...far, ...mid].filter((b) => b.x > 2 && b.x + b.w < w - 1 && Math.abs(b.x - tx) > u * 0.22).sort((a, b) => a.top - b.top).slice(0, 2);
    const car = { w: Math.round(u * 0.46), h: 2 }, trip = Math.ceil((w + car.w + 4) / 0.75), slot = trip + 900; // about every two minutes

    return {
      subject: { x: Math.ceil(moon.x - moon.r), y: tower.top, w: Math.ceil(tx + half(0.755) * tall * 2.1 - moon.x + moon.r), h: Math.min(tall, clear.y + sky - tower.top) },
      *paint(g) {
        const top = clear.y / h, line = ground / h;
        g.wash([[0, c.night], [top, c.deep], [lerp(top, line, 0.35), c.sky], [lerp(top, line, 0.68), c.dusk], [lerp(top, line, 0.9), c.haze], [line, c.warm], [1, c.night]]);
        g.glow(tx, ground - u * 0.1, u * 0.95, u * 0.62, p.orange, 0.3);
        g.glow(moon.x, moon.y, moon.r * 4.6, moon.r * 4.2, c.halo, 0.42);
        g.disc(moon.x, moon.y, moon.r, c.moon);
        for (let y = 0; y < ground; y++) {
          for (let x = 0; x < w; x++) {
            const r = Math.hypot(x + 0.5 - moon.x, y + 0.5 - moon.y);
            if (r < moon.r - 0.5) { // seas, and the side in shade
              const sea = fbm((x - moon.x) * 0.2 + 40, (y - moon.y) * 0.22 + 9, 63, 3), dark = smooth(0.5, 1.15, ((x - moon.x) * 0.62 + (y - moon.y) * 0.72) / moon.r + 0.18);
              const mare = SEAS.reduce((m, [sx, sy, sr]) => Math.max(m, smooth(sr, sr * 0.45, Math.hypot((x + 0.5 - moon.x) / moon.r - sx, (y + 0.5 - moon.y) / moon.r - sy) + (sea - 0.5) * 0.5)), 0);
              const v = Math.max(mare * 0.66, dark * 0.75);
              if (v > 0.05) g.tone(x, y, dark * 0.75 > 0.4 ? c.shade : c.sea, v, 0.4);
              continue;
            }
            if (r < moon.r + 1.5) continue;
            const k = clamp((y - clear.y * 0.4) / (ground - clear.y * 0.4)), v = 0.02 + 0.5 * k ** 2.4 + (fbm(x * 0.045, y * 0.13, 21, 3) - 0.5) * 0.5 * k;
            if (v > 0.07) g.tone(x, y, k > 0.72 ? c.grainWarm : c.grain, Math.min(0.5, v), 0.5);
            else if (hash(x, y, 300) > 0.9925) g.dot(x, y, hash(x, y, 301) > 0.7 ? c.blueStar : c.faint, hash(x, y, 302) > 0.8 ? 1 : 0);
          }
          if (y % 3 === 2) yield;
        }
        buildings(g, far, { wall: c.far, edge: c.farEdge, floor: 3, bay: 2, size: 0, lit: () => c.farLit });
        yield;
        buildings(g, mid, { wall: c.mid, edge: c.midEdge, dark: c.midDark, floor: 2, bay: 2, size: 1, crowns: true, lit: (b, k) => (b.warm > 0.3 ? (k > 0.8 ? c.lamp : c.amber) : k > 0.5 ? c.cool : c.teal) });
        yield;
        buildings(g, near, { wall: c.near, edge: c.nearEdge, dark: c.nearDark, floor: 2, bay: 2, size: 2, crowns: true, lit: (b, k) => (b.warm > 0.35 ? (k > 0.7 ? c.lamp : c.amber) : c.cool) });
        yield;
        // The railway on its piers.
        for (let x = 0; x < w; x++) { g.block(x, rail + 1, c.night); if (x % 9 === 4) for (let y = rail + 2; y < ground; y++) g.block(x, y, c.night); }
        g.line([[0, rail + 1.1], [w, rail + 1.1]], c.midEdge, 0.22);
        yield;
        for (let y = ground; y < h; y++) for (let x = 0; x < w; x++) { g.block(x, y, c.park); if (hash(x, y, 71) > 0.985) g.dot(x, y, hash(x, y, 72) > 0.5 ? c.midEdge : c.steelDim, 1); }
        yield;
        park(g, 0, 0);
      },
      sprites: {
        halo: { soft: true, w: Math.ceil(moon.r * 6), h: Math.ceil(moon.r * 6), draw(g) { g.glow(g.w / 2, g.h / 2, g.w / 2, g.h / 2, c.halo, 0.34); } },
        high: cloud(high2, 81, 6, c.mist, c.cloud, 0.5), low: cloud(high1, 57, 6, c.cloud, c.cloudLit, 0.46),
        star: { w: 3, h: 3, draw(g) { g.dot(1, 1, c.star, 2); } }, blue: { w: 3, h: 3, draw(g) { g.dot(1, 1, c.blueStar, 2); } },
        glint: { w: 5, h: 5, draw(g) { g.glyph(2, 2, "+", c.blueStar, 3.4, 0.2); g.dot(2, 2, c.star, 3); } },
        warm: { w: 1, h: 1, draw(g) { g.dot(0, 0, c.lamp, 2); } }, cool: { w: 1, h: 1, draw(g) { g.dot(0, 0, c.cool, 2); } },
        train: { ...car, draw(g) { g.shape([[0.6, 0.1], [g.w - 0.6, 0.1], [g.w, 1.9], [0, 1.9]], c.midEdge); for (let x = 1.4; x < g.w - 1.4; x += 1.6) g.line([[x, 0.85], [x + 0.55, 0.85]], c.lamp, 0.62); g.line([[g.w - 0.5, 1.4], [g.w - 0.3, 1.4]], c.star, 0.5); } },
        aura: { soft: true, w: Math.ceil(tall * 0.66), h: tall, draw(g) { g.glow(g.w / 2, g.h * 0.62, g.w / 2, g.h * 0.38, c.steel, 0.42); } },
        tower: { w: tw, h: tall + 2, draw: drawTower },
        shine: { soft: true, w: tw, h: tall + 2, draw(g) { g.glow(mid0, tall * 0.86, tw * 0.42, tall * 0.2, c.steelHot, 0.55); g.glow(mid0, tall * 0.55, tw * 0.2, tall * 0.07, c.lamp, 0.7); } },
        red: { w: 3, h: 3, draw(g) { g.glow(1.5, 1.5, 1.5, 1.5, c.red, 0.8); g.dot(1, 1, c.redHot, 3); } },
        park: { w: w, h: Math.max(1, h - (ground - Math.ceil(deck * 1.45))), draw(g) { park(g, 0, ground - Math.ceil(deck * 1.45)); } },
      },
      actors: [
        { sprite: "halo", x: moon.x - Math.ceil(moon.r * 6) / 2, y: moon.y - Math.ceil(moon.r * 6) / 2, period: 104, alpha: (t) => 0.25 + 0.7 * wave(t, 104) },
        ...stars,
        ...drift(cy2, "high", 7), ...drift(cy1, "low", 4),
        ...roofLights.map((b, i) => ({ sprite: "red", x: b.x + Math.floor(b.w / 2) - 1, y: b.top - 2, period: 30 + i * 11, alpha: (t) => (t < 2 ? 0.4 : t < 8 ? 0.85 : t < 10 ? 0.35 : 0) })),
        ...spots.map((s) => { const slot = 90 + Math.floor(hash(s.seed, 1, 9) * 200), on = (k) => (hash(k, s.seed, 19) > 0.38 ? 1 : 0); return { sprite: s.warm ? "warm" : "cool", x: s.x, y: s.y, period: slot * 7, alpha: (t) => { const k = Math.floor(t / slot), into = t - k * slot; return lerp(on((k + 6) % 7), on(k), clamp(into / 5)); } }; }),
        { sprite: "train", every: 1, x: -car.w, y: rail - 1, period: slot * 6, alpha: (t) => (now(t, slot, trip, 44, 6) < 0 ? 0 : 1), dx: (t) => Math.max(0, now(t, slot, trip, 44, 6)) * 0.75 },
        { sprite: "aura", x: tx - Math.ceil(tall * 0.66) / 2, y: tower.top, period: 56, alpha: (t) => 0.4 + 0.4 * wave(t, 56) },
        { sprite: "tower", x: tx - mid0, y: tower.top - 1, period: 1 },
        { sprite: "shine", x: tx - mid0, y: tower.top - 1, period: 56, alpha: (t) => 0.1 + 0.6 * wave(t, 56) },
        beacon(0.995, "red", 24, 0), beacon(0.79, "red", 24, 12), beacon(0.47, "red", 40, 6, -1.6), beacon(0.47, "red", 40, 26, 1.6),
        { sprite: "park", x: 0, y: ground - Math.ceil(deck * 1.45), period: 1 },
      ],
    };
  },
};
