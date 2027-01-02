// Gets the scene ready before the Git environment opens, so it is in its first frame. Lives in
// the tab bar, always on screen and alone. What would show now is drawn and, out of sight,
// read by Herdr; once the look holds still, the other skins and themes are drawn on disk.
import { View, div } from "gpui-kit";
import { checking, window } from "herdr";
import { isLight, picks } from "../ui/look.js";
import { library } from "../themes/themes.js";
import { early, wanted, keyOf, lastSize, ready, makeOthers, everyPicture } from "./store.js";

const QUICK = 250, LOOK = 2000, HOLD = 2000; // ms: to notice a pick, between two looks, before drawing the rest

export default class Ahead extends View {
  init(_props, cx) {
    if (checking()) return;
    this.key = null; this.entry = this.shown = null; this.since = 0; this.rest = null;
    let at = 0, seen = picks;
    cx.timer.every(QUICK, (cx) => {
      if (this.shown !== this.entry) { this.shown = this.entry; cx.notify(); } // a task can't ask for it (stage.js)
      if (seen === picks && Date.now() - at < LOOK) return;
      seen = picks; at = Date.now(); this.look(cx);
    });
  }
  close() { this.gone = true; }

  look(cx) {
    const size = lastSize();
    if (!size || early() || window()?.visible === false) return; // no size: never opened yet
    const f = wanted(size), key = keyOf(f);
    if (key !== this.key) { this.key = key; this.since = Date.now(); this.get(cx, f, key); return; }
    const rest = `${key} ${library().rev()} ${isLight()}`;
    if (rest === this.rest || Date.now() - this.since < HOLD) return;
    this.rest = rest;
    cx.spawn(() => makeOthers(f));
  }

  get(cx, f, key) {
    const go = () => !this.gone && this.key === key;
    cx.spawn(async (cx) => {
      try {
        await ready(cx, f, go, (entry) => { this.entry = entry; });
      } catch (e) { console.warn(`scene ahead: ${e?.message ?? e}`); }
    });
  }

  render() {
    return div().absolute().left(0).top(0).w(1).h(1).overflow_hidden().opacity(0.01)
      .children(this.entry ? everyPicture(this.entry).map((x) => x.absolute().left(0).top(0).w(1).h(1)) : []);
  }
}
