// The look in use: skin (characters), palette (colours), mode (dark/light/auto) and the
// animations switch, all shared values. The tables live in art.js; ascii/PALETTES.md.
import { shared, setShared, run, settings } from "herdr";
import { SKINS, PALETTES } from "../base/art.js";

export function skin() {
  return SKINS.find((s) => s.id === shared("ascii.skin") && s.ready) ?? SKINS[0];
}

export function palette() {
  return PALETTES.find((p) => p.id === shared("ascii.palette")) ?? PALETTES[0];
}

// "dark" | "light" | "auto" (auto: the system's appearance).
export const mode = () => shared("ascii.mode") ?? "auto";

// Is the window showing a light theme right now?
export const isLight = () => settings()?.dark === false;

// false only when switched off in the picker; other mods (panels, games) read the same key.
export const animations = () => shared("ascii.animations") !== false;
export const setAnimations = (on) => setShared("ascii.animations", Boolean(on));

// How many times a skin or a theme was picked: cheap to watch, for who can't wait for its
// next beat.
export let picks = 0;
export function tellPicked() { picks++; }

export function applySkin(s) {
  if (!s.ready) return;
  setShared("ascii.skin", s.id);
  tellPicked();
}

// Both halves of the layout's theme get this palette; the mode picks which one shows.
export function applyPalette(p) {
  setShared("ascii.palette", p.id);
  run("app.theme", { name: p.dark });
  run("app.theme", { name: p.light });
}

// The mode for Herdr ASCII's own palettes; other themes are dark or light by themselves.
// Only says so: themes.js puts it on screen with the palette.
export const setMode = (m) => setShared("ascii.mode", m);
