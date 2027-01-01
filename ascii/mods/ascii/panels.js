// Shared bits of the big panels (the Git environment, Usage): colours for scene
// roles, the scene painter, the panel frame, where the active space lives, and
// how a panel opens: a full-window overlay or a tab of its own, as the person
// picks (`ascii.panelMode`: "overlay" | "tab", switched from any panel header).
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, panes, focused, theme, shared, setShared, run, openOverlay, closeOverlay, props } from "herdr";
import * as Skins from "./skins.js";
import { drawScene, sceneFor } from "./scenes.js";

// Animations: the skin picker's toggle sets `ascii.animations`; unset means on.
export const animated = () => shared("ascii.animations") !== false;
// How much of the scene shows behind the Git environment: a name of env/inks.js's SHOWS.
export const sceneShows = () => shared("ascii.scene") ?? "clear";
export const setSceneShows = (name) => setShared("ascii.scene", name);

// The palette in use. The art branch may add a palette helper to skins.js; use
// it when it's there, else `ascii.palette`, else the skin id.
export function paletteId() {
  // A theme that isn't one of our palettes: its name says which scene fits it.
  const shown = shared("ascii.theme.shown");
  if (shown && shown.kind !== "builtin") return shown.slug ?? shown.name;
  const p = Skins.palette?.() ?? Skins.currentPalette?.();
  return (typeof p === "string" ? p : p?.id) ?? shared("ascii.palette") ?? Skins.skin().id;
}

// Theme colour for a semantic role: the palette's own roles (skins.js
// `rolesFor`, PALETTES.md) first, then panel/scene roles mapped to theme names.
export function ink(name, t = theme()) {
  const fromArt = Skins.rolesFor(t)[name];
  if (typeof fromArt === "string" && fromArt.startsWith("#")) return fromArt;
  return t[FALLBACK[name]] ?? t[name] ?? t.foreground;
}
const FALLBACK = {
  // UI roles
  bold: "accent", secondary: "muted", faint: "dim", line: "border", added: "ansi2", removed: "ansi1",
  staged: "done", unstaged: "blocked", untracked: "muted", conflict: "ansi1",
  head: "accent", tag: "ansi3", branch: "ansi4", remote: "ansi6", merge: "ansi5",
  // Scene roles
  wall: "ansi4", wall2: "border", dark: "background", floor: "dim", wood: "ansi3", wax: "muted", moss: "ansi2",
  flame: "blocked", glass1: "ansi5", glass2: "ansi4", glass3: "ansi1", leaf: "ansi2", grass: "ansi10",
  star: "muted", glow: "ansi11", scan: "border", text: "done", sky: "foreground", cloud: "muted",
  dirt: "ansi3", ore: "ansi11", water: "ansi12", lava: "ansi1", loot: "ansi11",
};

// Per scene, roles that should look different (the church's purple flames).
const SCENE_INK = { church: { flame: "ansi13", wax: "foreground", wall: "border" }, crt: { glow: "accent", text: "accent", scan: "border" }, forest: { glow: "ansi11", wall: "border" } };

// The palette's scene as rows of coloured runs; flickering cells animate
// natively (frames, no render) unless animations are off.
// name: whose scene (default: the theme on screen); still: no flicker;
// seed: another drawing of the same scene.
export function scene(cols, rows = 7, t = theme(), { name: of = paletteId(), still = false, seed = 1 } = {}) {
  const name = sceneFor(of);
  const over = SCENE_INK[name] ?? {};
  const color = (role) => (over[role] ? t[over[role]] ?? ink(role, t) : ink(role, t));
  const on = !still && animated();
  return v_flex().id(`scene-${name}`).flex_none().overflow_hidden().whitespace_nowrap().children(
    drawScene(name, cols, rows, seed).map((runs, y) => h_flex().id(`scene-row-${y}`).flex_none().children(runs.map((r, x) => {
      const el = div().id(`sc-${y}-${x}`).flex_none().text_color(color(r.role)).child(r.text);
      if (!r.anim || !on) return el;
      return el.frames(r.anim, 140 + ((x * 37 + y * 53) % 90)).when(r.role === "flame", (e) => e.loop("opacity", { from: 0.55, to: 1, period: 700 + ((x * 13) % 400) }));
    }))));
}

// +-- title -- detail ------------------------- [right] +
export function header(title, detail, right, t = theme()) {
  const s = Skins.skin();
  return h_flex().flex_none().gap(4).items_center().whitespace_nowrap().text_color(t.dim)
    .child(div().flex_none().child(`${s.tl}${s.h}${s.h}`))
    .child(div().flex_none().text_color(ink("bold", t)).child(title))
    .when(Boolean(detail), (el) => el.child(div().flex_none().child(`${s.h}${s.h}`)).child(div().min_w(0).truncate().text_color(t.muted).child(detail)))
    .child(Skins.fill(s.h, t.dim))
    .children(right ?? [])
    .child(div().flex_none().child(s.tr));
}

// == label ===================
export function rule(label, t = theme(), color = t.dim) {
  const s = Skins.skin();
  return h_flex().flex_none().gap(4).text_color(color).whitespace_nowrap().child(`${s.rule}${s.rule} ${label} `).child(Skins.fill(s.rule, t.dim));
}

// [ label ]
export function button(id, label, action, t = theme(), color = t.muted) {
  return div().id(id).flex_none().text_color(color).hover((x) => x.text_color(ink("bold", t)))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(action).child(`[${label}]`);
}

// Where a space works now (default: the active one): its focused pane's folder, else its
// first pane's, else the space's folder; `on` is its machine (null: this computer).
export function location(id) {
  const space = spaces().find((s) => (id ? s.id === id : s.active)), f = focused();
  const tabs = new Set(space?.tabs.map((x) => x.id));
  const pane = f?.pane ? panes().find((p) => p.pane === f.pane && p.terminal && tabs.has(p.tab)) : null;
  const first = panes().find((p) => tabs.has(p.tab) && p.cwd);
  return { cwd: pane?.cwd || first?.cwd || space?.folder || null, on: space?.machine ?? null, space };
}

// ~/path for display.
export function tilde(path, home) {
  if (!path) return "";
  return path === home ? "~" : path.startsWith(home + "/") ? "~" + path.slice(home.length) : path;
}

// ---- Opening a panel: overlay or tab -------------------------------------

// `names`: the tab's name first, then names older versions gave it.
export const PANELS = {
  git: { names: ["Git", "Changes", "Git tree"], props: { role: "git" } },
  usage: { names: ["Usage"], props: { role: "usage" } },
  viewer: { names: ["Images"], props: { role: "viewer" } },
};
export const panelMode = () => (shared("ascii.panelMode") === "tab" ? "tab" : "overlay");
const overlayKey = (id) => `ascii.overlay.${id}`;

// The tab showing panel `id` in a space (default: the active one): a tab named like the
// panel whose only pane is this mod.
export function panelTab(id, spaceId) {
  const space = spaces().find((s) => (spaceId ? s.id === spaceId : s.active));
  return space?.tabs.find((c) => c.named && PANELS[id].names.includes(c.name) && panes().some((x) => x.tab === c.id && x.mod === "ascii")) ?? null;
}

function panelOpen(id) {
  if (panelMode() === "tab") return Boolean(panelTab(id)?.active);
  return Boolean(shared(overlayKey(id)));
}

function openPanel(id) {
  const { names, props } = PANELS[id];
  if (panelMode() === "tab") {
    const tab = panelTab(id);
    return tab ? run("tab.select", { id: tab.id }) : run("tab.new", { name: names[0], mod: "ascii", props: { ...props, space: activeSpace() } });
  }
  // Only one big overlay at a time.
  for (const other of Object.keys(PANELS)) {
    const o = shared(overlayKey(other));
    if (o) { closeOverlay(o); setShared(overlayKey(other), null); }
  }
  setShared(overlayKey(id), openOverlay({ mod: "ascii", kind: "dialog", frame: "none", width: 1, height: 1, props: { ...props, panel: id } }));
}

// ---- The Git environment: one panel, two modes, each space its own ----
// `ascii.git`: { [space id]: { mode: "changes" | "tree", cwd } }, cwd being where it was opened.

export const gitOf = (space) => shared("ascii.git")?.[space] ?? {};
export const gitMode = (space) => (gitOf(space).mode === "changes" ? "changes" : "tree");
export function setGit(space, value) {
  const now = shared("ascii.git") ?? {}, alive = new Set(spaces().map((s) => s.id));
  setShared("ascii.git", { ...Object.fromEntries(Object.entries(now).filter(([id]) => alive.has(id))), [space]: { ...now[space], ...value } });
}

const activeSpace = () => spaces().find((s) => s.active)?.id;
const isGitMode = (id) => id === "changes" || id === "tree";

// Is that tab-bar toggle on? changes, tree (the Git environment in that mode) or usage.
export function isOpen(id) {
  return isGitMode(id) ? panelOpen("git") && gitMode(activeSpace()) === id : panelOpen(id);
}

// Click on a tab-bar toggle: open it the chosen way, or close it. With the Git
// environment open in its other mode, only the mode changes.
export function togglePanel(id) {
  if (isOpen(id)) return closePanel(isGitMode(id) ? "git" : id);
  if (id === "viewer") setShared("ascii.viewer", null); // the active space's folder
  if (!isGitMode(id)) return openPanel(id);
  const space = activeSpace(), open = panelOpen("git");
  if (space) setGit(space, open ? { mode: id } : { mode: id, cwd: location().cwd });
  if (!open) openPanel("git");
}

// What the Images panel of the active space should show. `at` tells two requests apart.
export const askFor = (path) => setShared("ascii.viewer", { path, at: Date.now(), space: activeSpace() });

// Show a picture in the Images panel, opening it if needed.
export function openImage(path) {
  askFor(path);
  if (!panelOpen("viewer")) openPanel("viewer");
}

// Close it (overlay) or its tab, from inside the panel or from the tab bar.
export function closePanel(id) {
  const o = props()?.overlay ?? (panelMode() === "overlay" ? shared(overlayKey(id)) : null);
  if (o) { closeOverlay(o); if (shared(overlayKey(id)) === o) setShared(overlayKey(id), null); return; }
  const tab = panelTab(id);
  if (tab) run("tab.close", { id: tab.id });
}

// An overlay that closed some other way (Esc, a click beside it) clears its id.
export function forgetOverlay(id) {
  const o = props()?.overlay;
  if (o && shared(overlayKey(id)) === o) setShared(overlayKey(id), null);
}

// Panels open as m ("overlay" | "tab") from now on; the open one moves over.
export function switchPanelMode(id, m) {
  if (panelMode() === m) return;
  closePanel(id);
  setShared("ascii.panelMode", m);
  openPanel(id);
}

// The header switch: [overlay|tab]. leaving: runs just before the panel moves.
export function modeSwitch(id, t = theme(), leaving = null) {
  const mode = panelMode();
  const opt = (m) => div().id(`mode-${id}-${m}`).flex_none().text_color(mode === m ? ink("bold", t) : t.dim).hover((x) => x.text_color(t.foreground))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(() => { if (m !== mode) leaving?.(); switchPanelMode(id, m); }).child(m);
  return h_flex().flex_none().gap(0).text_color(t.dim).child("[").child(opt("overlay")).child("|").child(opt("tab")).child("]");
}
