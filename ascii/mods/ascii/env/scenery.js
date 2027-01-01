// The scene behind a big panel (the Git environment, Usage, Images), and how much of it shows:
// one value for all of them, set by `v`, by the button at the bottom right, or by the slider
// of the look picker. Every panel shows the very same picture, so the others cost nothing.
import { panes, props, settings, shared, setShared, spaces, theme, window } from "herdr";
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import Stage from "../scene/stage.js";
import { wanted, early, lastSize } from "../scene/store.js";
import { place } from "./layout.js";
import { PANELS, animated, panelMode, panelTab, switchPanelMode } from "../panels.js";
import { skin, tellPicked } from "../skins.js";
import { button, cell, rest } from "./frame.js";
import { inks, visibilityOf, nextVisibility, levelName, veilOf } from "./inks.js";

export const visibility = () => visibilityOf(shared("ascii.scenery"));
export function setVisibility(n) {
  const value = visibilityOf(n);
  if (value !== shared("ascii.scenery")) { setShared("ascii.scenery", value); tellPicked(); }
}
export const turnVisibility = () => setVisibility(nextVisibility(visibility()));

// The overlay on screen hides the tab under it: one scene at a time, they share its clock.
let over = null;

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
    if (this.overlay) over = this;
    this.stage = cx.new(Stage, { feed: (fresh) => this.feed(fresh) });
  }
  close() { if (over === this) over = null; }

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
    if (!this.sized || early() || window()?.visible === false || (over && over !== this) || !this.shown()) return null;
    const at = Date.now(), n = visibility();
    if (fresh || !this.art || at - this.art.at > 500) this.art = { at, ...wanted(this.size) };
    return { ...this.art, size: this.size, rects: place(this.size), skin: skin().id, still: !animated(), veil: n < 100 && veilOf(this.inks().ground, n), hidden: n === 0 };
  }
}

// overlay | tab, the one in use lit.
export function waysToOpen(id, c) {
  const how = (m) => button(`as-${m}`, m, panelMode() === m ? c.accent : c.muted, c, () => switchPanelMode(id, m));
  return h_flex().flex_none().gap(4).child(how("overlay")).child(cell("|", c.muted)).child(how("tab"));
}

// A panel's bottom line, at r: what its keys do, and the button.
export const bottomLine = (r, text, c) => h_flex().absolute().left(r.x).top(r.y).w(r.w).h(r.h).pl(8).gap(8).items_center().bg(c.glass).text_size(11)
  .child(rest(text, c.muted)).child(sceneryButton(c));

// The button at the far right of a panel's bottom line: the key, and how much shows now.
export function sceneryButton(c) {
  return div().id("scenery").flex().flex_none().h(16).px(6).items_center().text_size(11).whitespace_nowrap().rounded(3).border(1).border_color(c.line)
    .bg(c.thick).text_color(c.muted).cursor_pointer().hover((x) => x.text_color(c.accent).border_color(c.focus))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click((_e, cx) => { turnVisibility(); cx.notify(); })
    .child(`v scenery: ${levelName(visibility())}`);
}
