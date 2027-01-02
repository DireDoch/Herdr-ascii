// The scene behind a big panel (the Git environment, Usage, Images), and how much of it shows:
// one value for all of them, set by `v`, by the button at the bottom right, or by the slider
// of the look picker. The same, with `V`, for what lies over it. Beside them, which of the
// theme's scenes it is: `c`, or its number. Every panel shows the very same picture, so the others cost nothing.
import { panes, props, settings, shared, setShared, spaces, theme, window } from "herdr";
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import Stage from "../scene/stage.js";
import { wanted, early, lastSize, scenesNow, pickScene } from "../scene/store.js";
import { PANELS, animated, panelMode, panelTab, switchPanelMode } from "../panels.js";
import { skin, tellPicked } from "../skins.js";
import { button, cell, rest } from "./frame.js";
import { inks, visibilityOf, nextVisibility, levelName, veilOf } from "./inks.js";

// The two settings of every panel's look: what is saved where, and the key that turns it.
const SHOWN = { scenery: { saved: "ascii.scenery", key: "v" }, panels: { saved: "ascii.panels", key: "V" } };
export const shown = (id) => visibilityOf(shared(SHOWN[id].saved));
export function setShown(id, n) {
  const value = visibilityOf(n), { saved } = SHOWN[id];
  if (value !== shared(saved)) { setShared(saved, value); tellPicked(); }
}
// Which scene, for a theme that has several: `at` is its place in the list, else the next one.
const SCENE = "c";
export function turnScene(at) {
  const { id, list, at: now } = scenesNow(), next = at ?? (now + 1) % list.length;
  if (next !== now) { pickScene(id, list[next].name); tellPicked(); }
}
// id: one of these settings, or its key. Is it one?
export function turnShown(id) {
  if (id === "scene" || id === SCENE) { turnScene(); return true; }
  const name = SHOWN[id] ? id : Object.keys(SHOWN).find((k) => SHOWN[k].key === id);
  if (name) setShown(name, nextVisibility(shown(name)));
  return Boolean(name);
}

// The overlay on screen hides the tab under it: one scene at a time, they share its clock.
let front = null;

// Is that panel, in a tab or an overlay, what the person sees?
export function inSight(id, space = props()?.space) {
  if (props()?.overlay) return true;
  const all = spaces(), here = all.find((s) => s.active), mine = all.some((s) => s.id === space);
  if (!here || (mine && here.id !== space)) return false;
  const named = panelTab(id, here.id);
  if (named) return named.active;
  // The person renamed it: a tab of ours that bears no panel's name.
  const tab = here.tabs.find((x) => x.active);
  return Boolean(tab) && !Object.values(PANELS).some((p) => p.names.includes(tab.name)) && panes().some((p) => p.tab === tab.id && p.mod === "ascii");
}

// One per panel, made in its init. shown: () => is the panel in sight. Put `stage` first among
// the children of a relative root, and call resize from its on_size_change.
export class Scenery {
  constructor(cx, shown) {
    this.shown = shown; this.overlay = Boolean(props()?.overlay);
    // As it was the last time, so the first frame already has its scene.
    const guess = lastSize();
    this.size = guess ?? { width: 1000, height: 640 }; this.sized = Boolean(guess);
    if (this.overlay) front = this;
    this.stage = cx.new(Stage, { feed: (fresh) => this.feed(fresh) });
  }
  close() { if (front === this) front = null; }

  // s: what on_size_change gives. The size in the px a mod writes.
  resize(s) {
    const zoom = settings().zoom ?? 1;
    this.sized = true;
    return (this.size = { width: s.width / zoom, height: s.height / zoom });
  }

  // The colours to write with over it: read on its frames, whatever the theme.
  inks() {
    const key = JSON.stringify(theme());
    if (key !== this.key) { this.key = key; this.colors = inks(theme()); }
    return this.colors;
  }

  // What the scene needs to know; null while nobody can see it. Its frames are those of this
  // size with nothing enlarged: what a panel opens never moves the picture, nor stops it.
  feed(fresh) {
    if (!this.sized || early() || window()?.visible === false || (front && front !== this) || !this.shown()) return null;
    const at = Date.now(), n = shown("scenery");
    if (fresh || !this.art || at - this.art.at > 500 || this.art.size !== this.size) this.art = { at, ...wanted(this.size) };
    return { ...this.art, skin: skin().id, still: !animated(), veil: n < 100 && veilOf(this.inks().ground, n), hidden: n === 0 };
  }
}

// overlay | tab.
export function waysToOpen(id, c) {
  const how = (m) => button(`as-${m}`, m, c, () => switchPanelMode(id, m), panelMode() === m);
  return h_flex().flex_none().gap(4).child(how("overlay")).child(cell("|", c.muted)).child(how("tab"));
}

// What a panel shows over the scene, as much as the person wants of it. At 0 it isn't there, so
// nothing unseen can be pressed.
export function over(el) {
  const n = shown("panels");
  return n ? [el.opacity(n / 100)] : [];
}

// A panel's bottom line: what its keys do, then the theme's buttons, always there to come back.
export const bottomRow = (text, c, ink = c.muted) => h_flex().gap(6).items_center().text_size(11)
  .child(h_flex().flex_1().min_w(0).h_full().pl(8).items_center().bg(c.glass).opacity(shown("panels") / 100).child(rest(text, ink)))
  .children(sceneButton(c))
  .children(Object.keys(SHOWN).map((id) => shownButton(id, c)));
export const bottomLine = (r, text, c) => bottomRow(text, c).absolute().left(r.x).top(r.y).w(r.w).h(r.h);

// Its key on a solid chip, unlike the keys that do something in the panel; then what it is at.
const themeButton = (id, key, c) => h_flex().id(id).flex_none().h(18).gap(6).items_center().whitespace_nowrap().border(1).border_color(c.action).bg(c.frame).text_color(c.action)
  .cursor_pointer().hover((x) => x.text_color(c.text).border_color(c.text))
  .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
  .on_click((_e, cx) => { turnShown(id); cx.notify(); })
  .child(h_flex().h_full().px(5).items_center().bg(c.action).text_color(c.frame).child(key));
const shownButton = (id, c) => themeButton(id, SHOWN[id].key, c).pr(6).child(`${id} ${levelName(shown(id))}`);
// Every scene by its number, the one on screen filled: a press on a number goes straight to it,
// anywhere else to the next. Nothing where there is no choice.
function sceneButton(c) {
  const { list, at } = scenesNow();
  if (list.length < 2) return [];
  const number = ({ name }, i) => h_flex().id(`scene-${i + 1}`).h_full().px(6).items_center().cursor_pointer().tooltip(name)
    .when(i === at, (x) => x.bg(c.action).text_color(c.frame)).when(i !== at, (x) => x.hover((h) => h.bg(c.hover).text_color(c.text)))
    .on_click((_e, cx) => { cx.stop_propagation(); turnScene(i); cx.notify(); }).child(String(i + 1));
  return [themeButton("scene", SCENE, c).child("scene").child(h_flex().h_full().children(list.map(number)))];
}
