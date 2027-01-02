// The scene of every theme that has none of its own yet: ridges fading one behind the other
// into mist, a large sun or moon, a few birds. Only light and dark matter here, so it holds
// in one colour, and on paper as well as at night.
import { mix, clamp, lerp, smooth, hash, fbm, noise, wave, now } from "../kit.js";
import { luminance } from "../../base/themecolors.js";

export default {
  id: "ridges",
  pose: 300,
  compose({ w, h, clear, p }) {
    const bg = p.background, day = luminance(bg) > 0.4, base = h - 3, u = base - clear.y, sky = clear.h;
    const ink = day ? p.foreground : p.darker_background, light = day ? mix(bg, "#ffffff", 0.6) : p.foreground, tint = mix(p.accent, p.foreground, 0.25);
    const orb = { x: clear.x + clear.w * 0.66, y: clear.y + sky * 0.36, r: clamp(Math.min(sky * 0.25, clear.w * 0.2), 4, 22) };
    // Far to near: where its line runs, how high it goes, how much of the ink it has.
    const RIDGES = [[0.62, 0.3, 0.018, 0.16], [0.74, 0.26, 0.026, 0.32], [0.86, 0.22, 0.04, 0.52], [1.0, 0.17, 0.065, 0.8]].map(([y, high, f, k], i) => {
      const color = day ? mix(bg, mix(ink, p.accent, 0.35 * (1 - k)), k * 0.8) : mix(mix(bg, tint, 0.3), ink, k), line = [];
      for (let x = 0; x < w; x++) {
        const n = fbm(x * f, i * 9, 140 + i, 4), peak = i === 1 ? 0.55 * Math.max(0, 1 - Math.abs(x - (clear.x + clear.w * 0.27)) / (clear.w * 0.24)) : 0;
        line.push(Math.round(clear.y + u * (y - (n - 0.42 + peak * 0.62) * high * 1.7)));
      }
      return { color, line, edge: mix(color, day ? ink : light, day ? 0.35 : 0.24), grain: mix(color, day ? ink : tint, 0.22) };
    });
    const cw = w + 8;
    const mist = (high, seed, n) => ({ w: cw, h: high, draw(g) {
      for (let y = 0; y < high; y++) for (let x = 0; x < cw; x++) {
        const U = (x / cw) * n, lane = Math.sin(Math.PI * (y + 0.5) / high), v = (fbm(U, y / high * 1.6, seed, 3, n) - 0.4) * 2.1 * lane;
        if (v > 0.05) g.tone(x, y, mix(bg, light, day ? 0.75 : 0.34), clamp(v, 0, 0.9), 0.45);
      }
    } });
    const strip = (sprite, y, every) => [0, 1].map((k) => ({ sprite, x: k * cw - 2, y: Math.round(y), period: cw * 4 * every, dx: (t) => -Math.floor(t / every) / 4 }));
    const trip = Math.ceil((w + 14) / 0.5), slot = trip * 2 + 300;
    const birds = [[0, 0, 0], [5, 2.2, 3], [-4.5, 2.8, 5], [9.5, 4.6, 2]].map(([dx, dy, beat]) => ({
      sprite: "bird", every: 1, x: -12 + dx, y: clear.y + u * 0.2 + dy, period: slot * 6, step: (t) => [0, 1, 2, 1][Math.floor((t + beat) / 2) % 4],
      alpha: (t) => (now(t, slot, trip, 12, 6) < 0 ? 0 : 1), dx: (t) => Math.max(0, now(t, slot, trip, 12, 6)) * 0.5, dy: (t) => Math.round(Math.sin(Math.max(0, now(t, slot, trip, 12, 6)) * 0.06) * 12) / 4,
    }));
    const size = Math.ceil(orb.r * 6), stars = [];
    for (let i = 0; !day && stars.length < 9 && i < 150; i++) {
      const x = 2 + Math.floor(hash(i, 1, 601) * (w - 5)), y = 1 + Math.floor(hash(i, 2, 601) * u * 0.42), period = 36 + Math.floor(hash(i, 3, 601) * 60);
      if (Math.hypot(x - orb.x, y - orb.y) > orb.r * 1.7 && RIDGES[0].line[clamp(x, 0, w - 1)] > y + 5) stars.push({ sprite: "star", x, y, period, alpha: (t) => 0.2 + 0.8 * wave(t, period, i * 7) });
    }
    return {
      subject: { x: Math.ceil(orb.x - orb.r), y: Math.ceil(orb.y - orb.r), w: Math.floor(orb.r * 2) - 1, h: Math.floor(orb.r * 2) - 1 },
      *paint(g) {
        const low = mix(bg, day ? p.accent : tint, day ? 0.16 : 0.34);
        g.wash([[0, day ? bg : p.darker_background], [clear.y / h, bg], [base / h, low], [1, day ? low : ink]]);
        g.glow(orb.x, orb.y, orb.r * 4.4, orb.r * 4, day ? p.accent : light, 0.24);
        g.disc(orb.x, orb.y, orb.r, day ? mix(p.accent, bg, 0.25) : mix(p.foreground, p.accent, 0.12));
        for (let y = 0; y < base; y++) {
          for (let x = 0; x < w; x++) {
            const r = Math.hypot(x + 0.5 - orb.x, y + 0.5 - orb.y);
            if (r < orb.r - 0.4) { const v = smooth(0.1, 1.1, (y + 0.5 - orb.y) / orb.r) * 0.75; if (v > 0.05) g.tone(x, y, mix(bg, p.accent, day ? 0.35 : 0.3), v, 0.45); continue; }
            const k = clamp((y - clear.y) / u), v = 0.42 * k ** 1.6 + (fbm(x * 0.04, y * 0.14, 31, 3) - 0.5) * 0.4 * k;
            if (v > 0.08 && r > orb.r + 1) g.tone(x, y, mix(bg, day ? p.accent : tint, 0.36), Math.min(v, 0.45), 0.5);
            else if (!day && r > orb.r + 1 && hash(x, y, 320) > 0.994) g.dot(x, y, mix(bg, p.foreground, 0.5), 0);
          }
          if (y % 3 === 2) yield;
        }
        for (const [i, ridge] of RIDGES.entries()) {
          for (let x = 0; x < w; x++) for (let y = Math.max(0, ridge.line[x]); y < h; y++) {
            const d = y - ridge.line[x];
            g.block(x, y, ridge.color);
            if (d === 0) g.dot(x, y, ridge.edge, 1);
            else { const v = 0.42 * Math.exp(-d / (u * 0.1)) + (noise(x * 0.3, y * 0.5, 50 + i) - 0.62) * 0.7; if (v > 0.08) g.tone(x, y, ridge.grain, v, 0.45); }
          }
          yield;
        }
        // Pines on the nearest ridge.
        const { color, line } = RIDGES[3], pine = mix(color, day ? ink : "#000000", 0.35);
        for (let x = 3, i = 0; x < w - 3; i++) {
          const high = Math.round(u * (0.07 + 0.1 * hash(i, 1, 90) ** 2)), y = line[x] + 2;
          for (let k = 0; k < 3; k++) { const top = y - high + k * high * 0.26, half = high * (0.13 + 0.075 * k); g.shape([[x + 0.5, top], [x + 0.5 + half, top + high * 0.45], [x + 0.5 - half, top + high * 0.45]], pine); }
          x += Math.round(2 + 9 * hash(i, 2, 90) ** 2 + (noise(x * 0.07, 3, 91) > 0.55 ? 9 : 0));
        }
      },
      sprites: {
        halo: { soft: true, w: size, h: size, draw(g) { g.glow(size / 2, size / 2, size / 2, size / 2, day ? p.accent : light, 0.3); } },
        high: mist(Math.round(u * 0.2), 160, 5), low: mist(Math.round(u * 0.17), 170, 4),
        bird: { w: 4, h: 3, steps: 3, draw(g, s) { const y = [0.4, 1.3, 2.1][s]; g.line([[0.4, y], [1.4, 1.1 + (s - 1) * 0.1], [2, 1.5], [2.6, 1.1 + (s - 1) * 0.1], [3.6, y]], day ? ink : mix(bg, "#000000", 0.45), 0.36); } },
        star: { w: 3, h: 3, draw(g) { g.dot(1, 1, p.bright_foreground, 1); } },
      },
      actors: [
        { sprite: "halo", x: orb.x - size / 2, y: orb.y - size / 2, period: 120, alpha: (t) => 0.2 + 0.7 * wave(t, 120) },
        ...stars, ...strip("high", clear.y + u * 0.46, 8), ...birds, ...strip("low", clear.y + u * 0.7, 5),
      ],
    };
  },
};
