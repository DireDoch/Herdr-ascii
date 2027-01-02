// The Theme page of the look picker: the mode, then one card per theme, by kind, then
// "+ Add Custom Theme". Each card is painted in its own theme's colours over that
// theme's scene, the one its panels show (scene/store.js), which fades into the theme's
// background where the text is. Editing happens in themeeditor.js, in the same place.
import { div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { theme, notify, checking } from "herdr";
import { action, alpha, fill, fade } from "../ui/draw.js";
import { skin, isLight } from "../ui/look.js";
import { glyph } from "../ui/icons.js";
import { cards, cardPicture, choice, CARD_PICTURE as PICTURE } from "../scene/store.js";
import { readable } from "../base/themecolors.js";
import { MODES, themeMode, chooseMode, pickTheme, chosen, library, createTheme, removeTheme } from "../themes/themes.js";
import { ThemeEditor } from "./themeeditor.js";

const GROUPS = [
  { kind: "official", title: "omarchy", tag: "Omarchy" },
  { kind: "user", title: "omarchy, yours", tag: "Omarchy custom" },
  { kind: "builtin", title: "herdr ascii", tag: "Herdr ASCII" },
  { kind: "custom", title: "herdr, yours", tag: "Herdr custom" },
];
const TAG = Object.fromEntries(GROUPS.map((g) => [g.kind, g.tag]));
const SWATCHES = ["background", "foreground", "accent", "selection", "red", "green", "yellow", "blue", "magenta", "cyan"];
const CARD = 50, FADE = 190;
const HEAD = 20, WIDE = 34, GAP = 4; // heights in the list, with CARD

// Herdr drops a render that takes 50 ms, and thirty cards with their scenes come close: only
// those on screen are drawn, with a few around them and the one the keys are on. Where the
// list is isn't known the first time: FIRST cards each way from that one.
const AROUND = 2, FIRST = 6;
// tops: where each card starts -> the first and the last on screen, or null before the first layout.
export function onScreen(tops, top, height) {
  if (!height) return null;
  const seen = tops.flatMap((y, i) => (y + CARD > top && y < top + height ? [i] : []));
  return seen.length ? [seen[0], seen.at(-1)] : null;
}

// A theme file's colours under the names theme() uses, so the usual drawing code can paint with it.
export function inks(x) {
  const { ansi, colors, ...rest } = x.theme;
  return { ...rest, ...colors, ...Object.fromEntries(ansi.map((c, i) => [`ansi${i}`, c])) };
}

export class ThemePanel {
  constructor(cx) {
    this.scroll = ScrollHandle.new();
    this.at = 0;            // the card the keys are on
    this.confirming = null; // the theme whose deletion waits for a yes
    this.choosing = false;  // picking what a new theme starts from
    this.editor = null;
    this.cx = cx;
    this.tops = [];         // where each card starts in the list, as last drawn
    this.seen = null;       // the cards that were on screen then
    this.toChosen();
    // The cards' pictures: drawn when it opens, then when a theme, the skin, or the
    // scene or cat picked changed.
    this.drawn = null; this.asked = null;
    if (!checking()) cx.timer.every(150, (cx) => this.draw(cx));
  }
  close() { this.gone = true; }
  draw(cx) {
    const now = `${library().rev()} ${skin().id} ${isLight()} ${JSON.stringify(choice())}`;
    if (this.news) { this.news = false; cx.notify(); } // a task can't ask for it (scene/stage.js)
    if (now === this.asked || this.editor) return;
    this.asked = now;
    const list = this.list(), s = skin().id, go = () => !this.gone && this.asked === now;
    cx.spawn(async (cx) => {
      try { await cards(cx, list, s, go); } catch (e) { console.warn(`theme cards: ${e?.message ?? e}`); }
      if (go()) { this.drawn = new Map(list.map((x) => [x.id, cardPicture(x, s)])); this.news = true; }
    });
  }

  onScreen() { return onScreen(this.tops, this.scroll.offset().y, this.scroll.viewport_size().height); }
  // Scrolled since the last render, by the wheel, the bar or the keys?
  scrolled() { return !this.editor && String(this.onScreen()) !== String(this.seen); }

  list() { return library().all(); }
  toChosen() {
    const id = this.shown = chosen()?.id;
    this.at = Math.max(0, this.list().findIndex((x) => x.id === id));
    this.reveal();
  }
  // Children of the scroll area: a heading before each kind, then its cards.
  reveal() {
    const list = this.list(), x = list[this.at];
    // Choosing puts the blank palette first; else the last card brings the add button with it.
    const extra = this.choosing || this.at === list.length - 1 ? 1 : 0;
    if (x) this.scroll.scroll_to_item(this.at + new Set(list.slice(0, this.at + 1).map((y) => y.kind)).size + extra);
  }

  // Runs something that may fail (a file, a theme gone meanwhile) and says so.
  attempt(cx, work) {
    cx.spawn(async (cx) => {
      try { await work(); } catch (e) { notify({ title: "Theme not saved", body: e.message, level: "error" }); }
      cx.notify();
    });
  }
  create(cx, options) {
    this.choosing = false;
    this.attempt(cx, async () => { this.editor = new ThemeEditor(await createTheme(options), () => { this.editor = null; }); });
  }
  copy(cx, x) { this.create(cx, { from: x.id }); }
  remove(cx, x) { this.confirming = null; this.attempt(cx, () => removeTheme(x.id)); }
  pick(cx, x) {
    if (this.choosing) return this.copy(cx, x);
    this.confirming = null;
    this.attempt(cx, () => pickTheme(x));
  }
  mode(cx, id) {
    // Nothing of one's own yet: the custom mode starts by making one.
    if (id === "custom" && !this.list().some((x) => x.kind === "custom")) this.choosing = true;
    else this.attempt(cx, () => chooseMode(id));
  }

  // Is there something Esc should leave before the popup itself?
  nested() { return Boolean(this.editor || this.confirming || this.choosing); }

  // -> did the page use the key?
  key(e, cx) {
    if (this.editor) return this.editor.key(e, cx);
    const list = this.list(), x = list[this.at];
    if (e.key === "escape" && (this.confirming || this.choosing)) { this.confirming = null; this.choosing = false; }
    else if (e.key === "down" || e.key === "up") {
      this.at = (this.at + (e.key === "down" ? 1 : list.length - 1)) % Math.max(1, list.length);
      this.confirming = null;
      this.reveal();
    } else if (!x) return false;
    else if (e.key === "enter" && this.confirming === x.id) this.remove(cx, x);
    else if (e.key === "enter" || e.key === "space") this.pick(cx, x);
    else if (e.key === "c") this.copy(cx, x);
    else if (e.key === "n") this.choosing = true;
    else if (x.kind === "custom" && e.key === "e") this.edit(x);
    else if (x.kind === "custom" && e.key === "delete") this.confirming = x.id;
    else return false;
    return true;
  }
  edit(x) { this.editor = new ThemeEditor(x, () => { this.editor = null; }); }

  render() {
    if (this.editor) return this.editor.render();
    // Another theme came up (Omarchy changed, one was deleted): bring its card into view.
    const on = chosen()?.id;
    if (!this.choosing && !this.confirming && on !== this.shown) this.toChosen();
    const t = theme(), s = skin(), list = this.list(), mode = themeMode();
    const kids = [], tops = [];
    let kind = null, y = this.choosing ? WIDE + GAP : 0;
    this.seen = this.onScreen();
    const near = (i) => Math.abs(i - this.at) <= (this.seen ? 1 : FIRST) || (this.seen && i >= this.seen[0] - AROUND && i <= this.seen[1] + AROUND);
    list.forEach((x, i) => {
      if (x.kind !== kind) {
        kind = x.kind;
        const n = list.filter((y) => y.kind === kind).length;
        kids.push(h_flex().flex_none().h(HEAD).text_color(t.dim).whitespace_nowrap()
          .child(`${s.rule}${s.rule} ${GROUPS.find((g) => g.kind === kind).title} (${n}) `).child(fill(s.rule, t.dim)));
        y += HEAD + GAP;
      }
      kids.push(near(i) ? this.card(x, i, x.id === on) : div().flex_none().w_full().h(CARD));
      tops.push(y);
      y += CARD + GAP;
    });
    this.tops = tops;
    const wide = (id, label, run) => h_flex().id(id).flex_none().w_full().h(WIDE).items_center().justify_center()
      .border(1).border_color(t.border).bg(t.surface).text_color(action(t)).cursor_pointer()
      .hover((h) => h.border_color(t.accent).bg(t.hover)).on_click(run).child(label);
    const error = library().error();
    return v_flex().flex_1().min_h(0).gap(6)
      .child(this.choosing
        ? h_flex().flex_none().h(24).gap(8).items_center().text_color(t.accent).child("New theme: start from...").child(fill(" ", t.dim))
          .child(div().id("choose-cancel").flex_none().text_color(action(t)).hover((h) => h.text_color(t.foreground)).on_click((_e, cx) => { this.choosing = false; cx.notify(); }).child(`${s.l}cancel${s.r}`))
        : h_flex().flex_none().h(24).gap(4).items_center().children(MODES.map((m) => {
          const active = m.id === mode;
          return h_flex().id(`tm-${m.id}`).flex_1().h(22).items_center().justify_center().border(1).cursor_pointer()
            .border_color(active ? action(t) : t.border).bg(active ? action(t) : t.surface).text_color(active ? t.background : action(t))
            .hover((h) => h.text_color(active ? t.background : t.foreground))
            .on_click((_e, cx) => { this.mode(cx, m.id); cx.notify(); }).child(m.label);
        })))
      .when(Boolean(error), (el) => el.child(div().flex_none().whitespace_normal().text_size(11).text_color(t.ansi1).child(error)))
      .child(v_flex().id("themes").flex_1().min_h(0).pr(10).gap(GAP).overflow_y_scrollbar().track_scroll(this.scroll)
        .children(this.choosing ? [wide("blank", "Blank palette", (_e, cx) => this.create(cx, {})), ...kids] : kids)
        .when(list.length === 0, (el) => el.child(div().text_color(t.dim).child("  no themes found")))
        .when(!this.choosing, (el) => el.child(wide("add", "+ Add Custom Theme", (_e, cx) => { this.choosing = true; this.scroll.scroll_to_item(0); cx.notify(); }))));
  }

  card(x, i, on) {
    const t = theme(), c = inks(x), s = skin(), here = i === this.at, bg = c.background, picture = this.drawn?.get(x.id);
    // The colour of buttons on screen, not the card's own: finding one for every card takes too long.
    const ink = readable(action(t), [bg], 4.5);
    const stop = (_e, cx) => cx.stop_propagation();
    const press = (id, label, tip, run) => div().id(`${id}-${x.id}`).flex_none().px(3).bg(bg).text_color(ink).cursor_pointer().tooltip(tip)
      .hover((h) => h.text_color(c.foreground)).on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.at = i; run(cx); cx.notify(); }).child(`${s.l}${label}${s.r}`);
    const actions = this.confirming === x.id
      ? [div().flex_none().px(3).bg(bg).text_color(c.ansi1).child("Delete?"),
        press("yes", "yes", "Delete this theme for good", (cx) => this.remove(cx, x)),
        press("no", "no", "Keep it", () => { this.confirming = null; })]
      : this.choosing ? []
        : [press("copy", "+", "Create from this theme", (cx) => this.copy(cx, x)),
          ...(x.kind === "custom" ? [
            press("edit", "e", "Edit", () => this.edit(x)),
            press("del", "x", "Delete", () => { this.confirming = x.id; })] : [])];
    // Its look at a glance: an agent in each state, as the sidebar draws them.
    const sample = [["working", s.spin[0]], ["blocked", s.blocked], ["done", s.done]]
      .map(([k, ch]) => div().flex_none().text_color(c[k]).child(`${s.ml}${ch}${s.mr}`));
    return div().id(`card-${x.id}`).relative().flex_none().w_full().h(CARD).overflow_hidden().bg(bg)
      .border(1).border_color(on ? t.accent : here ? t.foreground : t.border).cursor_pointer()
      .hover((h) => h.border_color(on ? t.accent : t.muted))
      .on_click((_e, cx) => { this.at = i; this.pick(cx, x); cx.notify(); })
      .children(picture ? [div().absolute().top(0).right(0).w(PICTURE.w).h_full().overflow_hidden()
        .child(image(picture).absolute().left(0).top(-PICTURE.top).w(PICTURE.w).h(PICTURE.h))
        // Solid where the text may reach it, then all its light.
        .child(div().absolute().left(0).top(0).w(FADE).h_full().child(fade(90, alpha(bg, "ff"), alpha(bg, "00"), 0.15)))] : [])
      .child(v_flex().absolute().inset_0().px(8).justify_center().gap(4)
        .child(h_flex().gap(8).items_center().whitespace_nowrap()
          .child(div().flex_none().text_color(on ? c.accent : c.dim).child(s.radio[on ? 0 : 1]))
          .child(div().min_w(0).max_w(190).truncate().text_color(c.foreground).child(x.name))
          .child(div().flex_none().text_size(11).text_color(c.muted).child(TAG[x.kind] + (x.fallback ? " (known palette)" : "")))
          .child(div().flex_1())
          .children(actions))
        .child(h_flex().pl(32).gap(8).items_center().whitespace_nowrap().text_size(11)
          .child(h_flex().flex_none().gap(2).children(SWATCHES.map((k) => div().w(12).h(12).bg(x.palette[k]).border(1).border_color(c.border))))
          .child(div().flex_none().text_color(c.accent).child(glyph({ key: "claude", agent: true }, s.glyphs)))
          .children(sample)));
  }
}
