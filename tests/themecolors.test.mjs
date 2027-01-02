// Omarchy colors.toml -> Herdr theme: ascii/mods/ascii/base/themecolors.js. `node --test tests/`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../ascii/mods/ascii/base/themecolors.js";

const fixture = (name) => readFileSync(new URL(`./fixtures/omarchy/${name}.toml`, import.meta.url), "utf8");

test("a real Omarchy theme keeps its own colours in Herdr's names", () => {
  const { theme, light } = C.readTheme(fixture("tokyo-night"));
  assert.equal(light, false);
  assert.equal(theme.background, "#1a1b26");
  assert.equal(theme.foreground, "#a9b1d6");
  assert.equal(theme.selection, "#292e42");
  assert.equal(theme.colors.accent, "#7aa2f7");
  assert.equal(theme.colors.chrome, "#13141c");
  assert.equal(theme.colors.done, "#9ece6a");
  assert.equal(theme.ansi.length, 16);
  assert.equal(theme.ansi[1], "#f7768e");
  assert.equal(theme.ansi[9], "#ff7a93");
});

test("a theme with two colours is completed, nothing left undefined", () => {
  const { theme, light } = C.readTheme('background = "#ffffff"\nforeground = "#202020"');
  assert.equal(light, true);
  const all = [theme.background, theme.foreground, theme.selection, theme.cursor, ...theme.ansi, ...Object.values(theme.colors)];
  assert.equal(all.length, 40);
  for (const c of all) assert.match(String(c), /^#[0-9a-f]{6}$/);
});

test("older names, other notations and bad values", () => {
  const { theme } = C.readTheme([
    "# comment", "bg = '#101010' # inline", 'fg = "0xeeeeee"', 'color1 = "rgb(255, 0, 0)"', 'green = "nope"',
    'accent = "#0AF"', 'yellow = "#ffee00cc"', "garbage", "= =", 'hyprland_active_border = "accent blue 45deg"',
  ].join("\n"));
  assert.equal(theme.background, "#101010");
  assert.equal(theme.foreground, "#eeeeee");
  assert.equal(theme.ansi[1], "#ff0000");
  assert.equal(theme.colors.accent, "#00aaff");
  assert.equal(theme.ansi[3], "#ffee00");
  assert.match(theme.ansi[2], /^#[0-9a-f]{6}$/);
});

test("a theme that only ships an alacritty.toml", () => {
  const { theme } = C.readTheme('[colors.primary]\nbackground = "#101020"\nforeground = "#e0e0e0"\n[colors.normal]\nred = "#dd4444"\n[colors.bright]\nred = "#ff8888"');
  assert.equal(theme.background, "#101020");
  assert.equal(theme.ansi[1], "#dd4444");
  assert.equal(theme.ansi[9], "#ff8888");
});

test("no usable colours gives null, never a broken theme", () => {
  for (const text of ["", null, "not toml at all", 'accent = "#ff0000"', "[a]\n[b"]) assert.equal(C.readTheme(text), null);
});

// WCAG contrast, written out here so it can disagree with the module.
function contrast(a, b) {
  const l = (c) => { const [r, g, u] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * u; };
  const [x, y] = [l(a), l(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
function readable(theme, name) {
  const c = theme.colors;
  const need = (a, b, min, what) => assert.ok(contrast(a, b) >= min, `${name}: ${what} ${contrast(a, b).toFixed(2)} < ${min}`);
  for (const [k, bg] of Object.entries({ background: theme.background, chrome: c.chrome, surface: c.surface, popover: c.popover, selected: c.selected })) need(theme.foreground, bg, 4.5, `text on ${k}`);
  for (const bg of [theme.background, c.chrome]) { need(c.accent, bg, 4.5, "accent"); need(c.muted, bg, 3, "muted"); }
  need(c.accent_foreground, c.accent, 4.5, "text on accent");
  need(c.border, c.chrome, 1.4, "border");
  need(c.dim, c.chrome, 2, "dim");
  for (const k of ["working", "blocked", "done"]) need(c[k], c.chrome, 3, k);
  for (let i = 1; i < 7; i++) need(theme.ansi[i], theme.background, 3, `ansi${i}`);
}

test("every palette stays readable, even a careless one", () => {
  readable(C.readTheme(fixture("tokyo-night")).theme, "tokyo-night");
  readable(C.readTheme(fixture("white")).theme, "white");
  readable(C.readTheme('background = "#202020"\nforeground = "#303030"\naccent = "#252525"\nred = "#202020"').theme, "low contrast");
  readable(C.readTheme('background = "#808080"\nforeground = "#808080"\naccent = "#808080"').theme, "all grey");
});

test("the picker's hue, saturation and value are the usual ones", () => {
  assert.deepEqual(C.toHsv("#ff0000"), { h: 0, s: 1, v: 1 });
  assert.deepEqual(C.toHsv("#0000ff"), { h: 240, s: 1, v: 1 });
  assert.deepEqual(C.toHsv("#808080"), { h: 0, s: 0, v: 128 / 255 });
  assert.equal(C.fromHsv({ h: 120, s: 1, v: 0.5 }), "#008000");
  assert.equal(C.fromHsv({ h: 30, s: 1, v: 1 }), "#ff8000");
  for (const c of ["#7aa2f7", "#1a1b26", "#ff7a93", "#c0caf5"]) assert.equal(C.fromHsv(C.toHsv(c)), c);
});
