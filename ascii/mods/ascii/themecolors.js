// Colours only: the text of an Omarchy theme file -> a palette -> a Herdr theme.
// Pure (no herdr imports): tests/themecolors.test.mjs runs it under node.
//
// A palette is a flat map of Omarchy's own colour names (background, accent,
// bright_red...), all "#rrggbb". Custom Herdr themes are stored the same way, so
// copying an Omarchy theme is copying its palette.

// ---- colour maths

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const hex = (parts) => "#" + parts.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
export function luminance(c) {
  const [r, g, b] = rgb(c).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const inkOn = (bg) => (contrast("#ffffff", bg) > contrast("#000000", bg) ? "#ffffff" : "#000000");
// `c`, moved toward black or white only as far as it takes to reach `min` on every bg.
export function readable(c, bgs, min) {
  const ok = (x) => bgs.every((bg) => contrast(x, bg) >= min);
  const ink = inkOn(bgs[0]);
  for (let k = 0; k < 1; k += 0.05) { const x = mix(c, ink, k); if (ok(x)) return x; }
  return ink;
}
// A fill: `bg` moved toward `c` by up to `k`, less when `text` would stop being readable on it.
function fill(bg, c, k, text) {
  for (; k > 0.005; k *= 0.8) { const x = mix(bg, c, k); if (contrast(text, x) >= 4.5) return x; }
  return bg;
}

// "#abc", "#aabbcc", "#aabbccdd", "0xaabbcc", "rgb(1, 2, 3)" -> "#aabbcc"; anything else null.
export function toHex(value) {
  const v = String(value ?? "").trim().toLowerCase();
  let m;
  if ((m = /^(?:#|0x)?([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(v))) return `#${m[1]}`;
  if ((m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v))) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
  if ((m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,[^)]*)?\)$/.exec(v))) return hex(m.slice(1, 4).map(Number));
  return null;
}

// For the picker: hue 0-360, saturation and value 0-1.
export function toHsv(c) {
  const [r, g, b] = rgb(c).map((v) => v / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: v ? d / v : 0, v };
}
export function fromHsv({ h, s, v }) {
  const f = (n) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); };
  return hex([f(5), f(3), f(1)]);
}

// How far apart two colours look (CIE76): under 10 they are easily mistaken for one another.
export function lab(c) {
  const [r, g, b] = rgb(c).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); // of two lab()

// ---- reading a theme file

const ANSI = ["red", "green", "yellow", "blue", "magenta", "cyan"];
// Names older themes use, as omarchy-theme-color accepts them.
const ALIASES = {
  bg: "background", dark_bg: "dark_background", darker_bg: "darker_background", lighter_bg: "lighter_background",
  fg: "foreground", dark_fg: "dark_foreground", light_fg: "light_foreground", bright_fg: "bright_foreground",
  selection_background: "selection", purple: "magenta", bright_purple: "bright_magenta",
  color0: "background", color7: "foreground", color8: "muted", color15: "bright_foreground",
  ...Object.fromEntries(ANSI.flatMap((n, i) => [[`color${i + 1}`, n], [`color${i + 9}`, `bright_${n}`]])),
};

// Every colour in a colors.toml (or an alacritty.toml), under its current name.
// Lines that aren't a colour are skipped: a theme may hold anything else.
export function parseColors(text) {
  const own = {}, old = {};
  let bright = false;
  for (const line of String(text ?? "").split("\n")) {
    const section = /^\s*\[([^\]]+)\]/.exec(line);
    if (section) { bright = /(^|\.)bright$/.test(section[1].trim()); continue; }
    const m = /^\s*["']?([A-Za-z0-9_-]+)["']?\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(line);
    const color = m && toHex(m[2] ?? m[3]);
    if (!color) continue;
    const key = bright ? `bright_${m[1]}` : m[1];
    if (Object.hasOwn(ALIASES, key)) old[ALIASES[key]] ??= color; else own[key] = color;
  }
  return { ...old, ...own };
}

// ---- palette

// The same palette with every colour a Herdr theme needs: missing ones derived
// from the ones it has. null without a background: there is nothing to derive from.
export function completePalette(colors) {
  const p = {};
  for (const [k, v] of Object.entries(colors ?? {})) { const c = toHex(v); if (c) p[k] = c; }
  if (!p.background) return null;
  const bg = p.background, light = isLight(p);
  p.foreground ??= inkOn(bg);
  const fg = p.foreground;
  p.dark_background ??= mix(bg, "#000000", light ? 0.04 : 0.25);
  p.darker_background ??= mix(bg, "#000000", light ? 0.09 : 0.5);
  p.dark_foreground ??= mix(fg, bg, 0.3);
  p.muted ??= mix(fg, bg, 0.55);
  p.bright_foreground ??= mix(fg, inkOn(bg), 0.4);
  // Hues a theme leaves out: plain ones, tinted by its text so they sit with the rest.
  const HUES = light
    ? { red: "#b3261e", green: "#2e6b2e", yellow: "#8a5a00", blue: "#1f5fae", magenta: "#7b3fa0", cyan: "#0b6b75" }
    : { red: "#e06c75", green: "#98c379", yellow: "#e5c07b", blue: "#61afef", magenta: "#c678dd", cyan: "#56b6c2" };
  for (const n of ANSI) {
    p[n] ??= mix(HUES[n], fg, 0.15);
    p[`bright_${n}`] ??= mix(p[n], inkOn(bg), 0.2);
  }
  p.orange ??= mix(p.yellow, p.red, 0.4);
  p.accent ??= p.blue;
  p.selection ??= mix(bg, p.accent, 0.3);
  p.border ??= mix(bg, fg, 0.28);
  return p;
}

export const isLight = (palette) => luminance(palette.background) > 0.4;

// A palette from a theme Herdr already has (`themes()[i].colors`): the built-in ones.
export function paletteFromHerdr(c) {
  return completePalette({
    background: c.background, foreground: c.terminal_foreground ?? c.foreground, dark_background: c.chrome, darker_background: c.canvas,
    dark_foreground: c.muted, muted: c.dim, accent: c.accent, selection: c.selection, border: c.border, orange: c.blocked,
    bright_foreground: c.ansi15, ...Object.fromEntries(ANSI.flatMap((n, i) => [[n, c[`ansi${i + 1}`]], [`bright_${n}`, c[`ansi${i + 9}`]]])),
  });
}

// ---- palette -> themes/<name>.json

// Colours that carry text or a marker are nudged until they can be read; the rest
// are the palette's own.
export function herdrTheme(palette) {
  const p = completePalette(palette);
  if (!p) return null;
  const bg = p.background, fg = readable(p.foreground, [bg], 4.5);
  const near = (c) => { for (let k = 0; k < 1; k += 0.1) { const x = mix(c, bg, k); if (contrast(fg, x) >= 4.5) return x; } return bg; };
  const chrome = near(p.dark_background), base = [bg, chrome];
  const accent = readable(p.accent, base, 4.5), onAccent = readable(bg, [accent], 4.5);
  const dim = readable(p.muted, base, 2.2), status = (c) => readable(c, base, 3);
  const ansi = ANSI.map((n) => readable(p[n], [bg], 3)), bright = ANSI.map((n) => readable(p[`bright_${n}`], [bg], 3));
  return {
    background: bg, foreground: fg, selection: near(p.selection), cursor: p.bright_foreground,
    ansi: [bg, ...ansi, fg, dim, ...bright, readable(p.bright_foreground, [bg], 4.5)],
    colors: {
      chrome, canvas: near(p.darker_background),
      surface: fill(bg, fg, 0.04, fg), popover: fill(bg, fg, 0.05, fg), raised: fill(bg, fg, 0.09, fg), hover: fill(bg, fg, 0.12, fg),
      selected: fill(bg, accent, 0.22, fg),
      border: readable(p.border, base, 1.5), input: readable(mix(p.border, fg, 0.25), base, 1.8),
      muted: readable(p.dark_foreground, base, 4.5), dim,
      accent, accent_foreground: onAccent, solid: accent, solid_foreground: onAccent,
      working: status(p.blue), blocked: status(p.orange), done: status(p.green), idle: dim, unknown: dim,
    },
  };
}

// Text of a theme file -> { palette, theme, light }, or null when it holds no usable palette.
export function readTheme(text) {
  const palette = completePalette(parseColors(text));
  return palette && { palette, theme: herdrTheme(palette), light: isLight(palette) };
}
