// Shared bits of the big panels (Changes, Git tree, Usage): colours for scene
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

// Lane colours, as Mermaid's gitGraph gives each branch its own.
const LANES = ["accent", "ansi5", "ansi3", "ansi2", "ansi4", "ansi1", "ansi6", "ansi13", "ansi11", "ansi12"];
export const laneInk = (lane, t = theme()) => (lane < 0 ? t.dim : t[LANES[lane % LANES.length]] ?? t.foreground);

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

// [x] label / [ ] label: a small toggle, bold colour when on, greyed when off.
export function toggle(id, label, on, action, t = theme()) {
  return div().id(id).flex_none().text_color(on ? ink("bold", t) : t.dim).hover((x) => x.text_color(t.foreground))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(action).child(`[${on ? "x" : " "}] ${label}`);
}

// [ label ]
export function button(id, label, action, t = theme(), color = t.muted) {
  return div().id(id).flex_none().text_color(color).hover((x) => x.text_color(ink("bold", t)))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(action).child(`[${label}]`);
}

// Where the active space works now: its focused pane's folder, else its first
// pane's, else the space's folder; `on` is its machine (null: this computer).
export function location() {
  const space = spaces().find((s) => s.active), f = focused();
  const pane = f?.pane ? panes().find((p) => p.pane === f.pane && p.terminal) : null;
  const tabs = new Set(space?.tabs.map((x) => x.id));
  const first = panes().find((p) => tabs.has(p.tab) && p.cwd);
  return { cwd: pane?.cwd || first?.cwd || space?.folder || null, on: space?.machine ?? null, space };
}

// ~/path for display.
export function tilde(path, home) {
  if (!path) return "";
  return path === home ? "~" : path.startsWith(home + "/") ? "~" + path.slice(home.length) : path;
}

// ---- Opening a panel: overlay or tab -------------------------------------

export const PANELS = {
  changes: { title: "Changes", props: { role: "git", mode: "changes" } },
  tree: { title: "Git tree", props: { role: "git", mode: "tree" } },
  usage: { title: "Usage", props: { role: "usage" } },
};
export const panelMode = () => (shared("ascii.panelMode") === "tab" ? "tab" : "overlay");
const overlayKey = (id) => `ascii.overlay.${id}`;

// The tab showing panel `id` in the active space: a tab named like the panel
// whose only pane is this mod.
function panelTab(id) {
  const space = spaces().find((s) => s.active);
  const p = PANELS[id];
  return space?.tabs.find((c) => c.named && c.name === p.title && panes().some((x) => x.tab === c.id && x.mod === "ascii")) ?? null;
}

// Is panel `id` showing? (lights its tab-bar toggle)
export function isOpen(id) {
  if (panelMode() === "tab") return Boolean(panelTab(id)?.active);
  return Boolean(shared(overlayKey(id)));
}

// Click on a tab-bar toggle: open the panel the chosen way, or close it.
export function togglePanel(id) {
  const p = PANELS[id];
  if (panelMode() === "tab") {
    const tab = panelTab(id);
    if (tab?.active) return run("tab.close", { id: tab.id });
    if (tab) return run("tab.select", { id: tab.id });
    return run("tab.new", { name: p.title, mod: "ascii", props: p.props });
  }
  const open = shared(overlayKey(id));
  if (open) { closeOverlay(open); setShared(overlayKey(id), null); return; }
  // Only one big overlay at a time.
  for (const other of Object.keys(PANELS)) {
    const o = shared(overlayKey(other));
    if (o) { closeOverlay(o); setShared(overlayKey(other), null); }
  }
  setShared(overlayKey(id), openOverlay({ mod: "ascii", kind: "dialog", frame: "none", width: 1, height: 1, props: { ...p.props, panel: id } }));
}

// From inside a panel: close it (overlay) or its tab.
export function closePanel(id) {
  const o = props()?.overlay;
  if (o) { closeOverlay(o); if (shared(overlayKey(id)) === o) setShared(overlayKey(id), null); return; }
  const tab = panelTab(id);
  if (tab) run("tab.close", { id: tab.id });
}

// An overlay that closed some other way (Esc, a click beside it) clears its id.
export function forgetOverlay(id) {
  const o = props()?.overlay;
  if (o && shared(overlayKey(id)) === o) setShared(overlayKey(id), null);
}

// The header switch: [overlay|tab]. Switching moves the open panel over.
export function modeSwitch(id, t = theme()) {
  const mode = panelMode();
  const opt = (m) => div().id(`mode-${id}-${m}`).flex_none().text_color(mode === m ? ink("bold", t) : t.dim).hover((x) => x.text_color(t.foreground))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click(() => {
      if (mode === m) return;
      closePanel(id);
      setShared("ascii.panelMode", m);
      togglePanel(id);
    }).child(m);
  return h_flex().flex_none().gap(0).text_color(t.dim).child("[").child(opt("overlay")).child("|").child(opt("tab")).child("]");
}
