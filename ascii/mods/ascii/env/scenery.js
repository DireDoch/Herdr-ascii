// The scene behind a big panel (the Git environment, Usage, Images), and how much of it shows:
// one value for all of them, set by `v`, by the button at the bottom right, or by the slider
// of the look picker. Every panel shows the very same picture, so the others cost nothing.
import { props, settings, shared, setShared, spaces, theme, window } from "herdr";
import { div } from "gpui-kit";
import Stage from "../scene/stage.js";
import { wanted, early, lastSize } from "../scene/store.js";
import { place } from "./layout.js";
import { animated, panelTab } from "../panels.js";
import { skin, tellPicked } from "../skins.js";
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
  const active = spaces().find((s) => s.active)?.id ?? null;
  return (!space || active === space) && Boolean(panelTab(id, active)?.active);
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

// The button at the far right of a panel's bottom line: the key, and how much shows now.
export function sceneryButton(c) {
  return div().id("scenery").flex().flex_none().h(16).px(6).items_center().text_size(11).whitespace_nowrap().rounded(3).border(1).border_color(c.line)
    .bg(c.thick).text_color(c.muted).cursor_pointer().hover((x) => x.text_color(c.accent).border_color(c.focus))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click((_e, cx) => { turnVisibility(); cx.notify(); })
    .child(`v scenery: ${levelName(visibility())}`);
}
