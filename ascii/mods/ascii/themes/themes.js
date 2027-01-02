// Themes, the herdr side: what the person chose, how a theme gets on screen, and the
// one library and sync every copy of the mod shares. The logic is in themelib.js and
// themesync.js (tested under node); drawing is in themepanel.js and themeeditor.js.
//
// The mode is the layout option `theme_mode`, so Settings > Look shows it too.
// Shared keys (persisted by Herdr):
//   ascii.theme         { manual: id, custom: id }   each mode's own pick
//   ascii.theme.shown   { id, kind, slug, name }     what is on screen now
//   ascii.theme.rev     goes up when the library changed, so open lists redraw
import { exec, readTextFile, writeTextFile, watchFolder, home, appHome, shared, setShared, layoutOptions, themes, settings, run, checking, notify } from "herdr";
import { PALETTES, SKINS } from "../base/art.js";
import { applyPalette, applySkin, setMode, setAnimations, mode, isLight, tellPicked } from "../ui/look.js";
import { editSettings, setAppearance } from "../ui/settings.js";
import { paletteFromHerdr, herdrTheme } from "../base/themecolors.js";
import { createLibrary } from "./themelib.js";
import { createSync } from "./themesync.js";

export const MODES = [
  { id: "follow", label: "Follow Omarchy" },
  { id: "manual", label: "Manual" },
  { id: "custom", label: "Custom Herdr" },
];

// ---- the choice

export const themeMode = () => layoutOptions()?.theme_mode ?? "follow";
export function choice() {
  const picks = shared("ascii.theme") ?? {};
  return { mode: themeMode(), manual: picks.manual ?? `builtin:${shared("ascii.palette") ?? "ascii"}`, custom: picks.custom ?? null };
}
export const chooseMode = (id) => editSettings((s) => {
  const name = shared("layout"), layouts = s.layouts ?? {};
  s.layouts = { ...layouts, [name]: { ...layouts[name], theme_mode: id } };
});
// Picking a theme puts Herdr in the mode that shows it.
export function pickTheme(theme) {
  const m = theme.kind === "custom" ? "custom" : "manual";
  setShared("ascii.theme", { ...shared("ascii.theme"), [m]: theme.id });
  tellPicked();
  return themeMode() === m ? null : chooseMode(m);
}
// The library entry the current mode points at, or null.
export function chosen(lib = library()) {
  const c = choice();
  if (c.mode !== "follow") return lib.get(c[c.mode]);
  const slug = lib.active()?.slug;
  return slug ? lib.get(`user:${slug}`) ?? lib.get(`official:${slug}`) : null;
}

// ---- the library

const made = new Map(); // a palette's id -> its entry and the colours it was made from: every render asks for them
// Herdr ASCII's own palettes, in the half (dark or light) that would show now.
function builtin() {
  const have = new Map(themes().map((x) => [x.name, x])), light = isLight();
  return PALETTES.flatMap((p) => {
    const colors = have.get(light ? p.light : p.dark)?.colors;
    if (!colors) return [];
    const key = `${mode()} ${light} ${Object.values(colors).join()}`, had = made.get(p.id);
    if (had?.key === key) return [had.entry];
    const palette = paletteFromHerdr(colors);
    if (!palette) return [];
    const entry = { id: `builtin:${p.id}`, kind: "builtin", slug: p.id, name: p.name, palette, theme: herdrTheme(palette), light, mode: mode() };
    made.set(p.id, { key, entry });
    return [entry];
  });
}

let lib = null, sync = null;
const io = { exec, readTextFile, writeTextFile, watchFolder, home, appHome };
export const library = () => (lib ??= createLibrary(io, { builtin }));
const changed = () => setShared("ascii.theme.rev", (shared("ascii.theme.rev") ?? 0) + 1);

export async function createTheme(options) { const theme = await library().create(options); changed(); return theme; }
export async function updateTheme(id, change) { const theme = await library().update(id, change); changed(); await apply(); return theme; }
// Saved is one thing, shown another: each says its own trouble.
const apply = () => sync?.update().catch((e) => notify({ title: "Theme not shown", body: e.message, level: "error" }));
// Deleting the theme on screen goes back to following Omarchy.
export async function removeTheme(id) {
  const shown = choice().mode === "custom" && choice().custom === id;
  await library().remove(id);
  changed();
  if (shown) await chooseMode("follow");
}

// ---- on screen

// One file per lightness, rewritten in place: Herdr reloads the colours alone, and
// the rest of the window stays as it is.
async function show(x, wait) {
  // Said once it is true.
  const say = () => setShared("ascii.theme.shown", { id: x.id, kind: x.kind, slug: x.slug ?? null, name: x.name });
  if (x.kind === "builtin") {
    applyPalette(PALETTES.find((p) => p.id === x.slug));
    await setAppearance(x.mode);
    return say();
  }
  const half = x.light ? "light" : "dark", name = `ascii-live-${half}`, path = `${appHome()}/themes/${name}.json`;
  const text = JSON.stringify(x.theme, null, 2) + "\n", had = await readTextFile(path);
  if (had !== text) await writeTextFile(path, text, had);
  if (settings()[`theme_${half}`] !== name) {
    // A new file takes Herdr a moment to list.
    for (let i = 0; i < 40 && !themes().some((t) => t.name === name); i++) await wait(50);
    run("app.theme", { name });
  }
  await setAppearance(half);
  say();
}

// The tab bar calls this from init: it is always on screen and there is one of it. -> what
// stops it: a new tab bar may start before the old one closes, and only stops its own.
export function startThemes(cx) {
  if (checking()) return () => {};
  const wait = (ms) => cx.sleep(ms);
  sync?.stop();
  sync = createSync({ io, library: library(), choice, wait, changed, show: (x) => show(x, wait) });
  const mine = sync;
  cx.spawn(() => mine.start());
  return () => { mine.stop(); if (sync === mine) sync = null; };
}

// The tab bar calls this from render, which runs whenever a choice changes, here or in Settings.
let seen = null;
export function followChoice(cx) {
  const now = JSON.stringify([choice(), mode()]);
  if (!sync || now === seen) return;
  seen = now;
  cx.spawn(apply);
}

// "tui.gothic.light.off": skin, palette (a manual pick), mode, animations; any part may be "" or
// left out. Delivered by `herdr-app do ascii.look.<spec>` (tests/shots.py uses it).
export async function applyLook(spec) {
  const [sid, pid, m, anim] = String(spec).split("."), s = SKINS.find((x) => x.id === sid);
  if (s) applySkin(s);
  if (m === "dark" || m === "light" || m === "auto") setMode(m);
  if (anim === "on" || anim === "off") setAnimations(anim === "on");
  if (PALETTES.some((p) => p.id === pid)) await applyTheme(`builtin:${pid}`);
}
// A theme by its id ("official:nord"), or a mode by its own ("follow"): `herdr-app do ascii.theme.<id>`.
export async function applyTheme(id) {
  try { await (MODES.some((m) => m.id === id) ? chooseMode(id) : library().get(id) ? pickTheme(library().get(id)) : null); } catch (e) { notify({ title: "Theme not saved", body: e.message, level: "error" }); }
}
