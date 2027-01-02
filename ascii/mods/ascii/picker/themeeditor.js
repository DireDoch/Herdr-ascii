// The small colour editor: a theme's name, its main colours, one picker (square, hue
// bar, HEX), the theme it was made from, and a preview drawn with the usual colours.
// Every change is kept as it is made; "undo all" puts back the colours and the origin
// the theme had when the editor opened.
import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { theme, notify } from "herdr";
import { action, fill, fade, btn } from "../ui/draw.js";
import { skin } from "../ui/look.js";
import { actionOf } from "../base/inks.js";
import { completePalette, herdrTheme, toHex, toHsv, fromHsv } from "../base/themecolors.js";
import { updateTheme, library } from "../themes/themes.js";

// Palette colour, what it is for, and where the theme uses it (to say when it was adjusted).
const COLORS = [
  ["background", "Background", (h) => h.background],
  ["dark_background", "Side panels", (h) => h.colors.chrome],
  ["foreground", "Text", (h) => h.foreground],
  ["dark_foreground", "Secondary text", (h) => h.colors.muted],
  ["muted", "Hints", (h) => h.colors.dim],
  ["accent", "Accent", (h) => h.colors.accent],
  ["selection", "Selection", (h) => h.selection],
  ["border", "Borders", (h) => h.colors.border],
  ["green", "Success", (h) => h.ansi[2]],
  ["yellow", "Warning", (h) => h.ansi[3]],
  ["red", "Error", (h) => h.ansi[1]],
  ["blue", "Working, links", (h) => h.ansi[4]],
  ["magenta", "Tags", (h) => h.ansi[5]],
  ["cyan", "Paths", (h) => h.ansi[6]],
];
const SQUARE = { w: 236, h: 120 }, BAR = 14;
const SAVE_AFTER = 250; // ms without a change before the file is written

export class ThemeEditor {
  constructor(x, done) {
    this.id = x.id; this.done = done;
    this.palette = { ...x.palette }; this.first = { ...x.palette };
    this.origin = this.firstOrigin = x.sourceTheme ?? null; this.originChanged = false; this.choosing = false;
    this.scroll = ScrollHandle.new();
    this.at = 0; this.drag = null; this.edits = 0; this.dirty = {};
    this.hsv = toHsv(this.palette[COLORS[0][0]]);
    this.name = InputState.new({ value: x.name, placeholder: "Theme name" });
    this.name.on("change", (_e, cx) => this.save(cx));
    this.hex = InputState.new({ value: this.palette.background });
    this.hex.on("change", (_e, cx) => {
      const c = toHex(this.hex.value());
      if (c && c !== this.palette[this.field()]) { this.hsv = toHsv(c); this.set(c, cx, false); }
    });
  }

  field() { return COLORS[this.at][0]; }
  select(i) {
    this.at = i;
    this.hsv = toHsv(this.palette[this.field()]);
    this.hex.set_value(this.palette[this.field()]);
  }
  set(c, cx, write = true) {
    this.palette = { ...this.palette, [this.field()]: c };
    this.dirty[this.field()] = c;
    if (write) this.hex.set_value(c);
    this.save(cx);
    cx.notify();
  }
  fromHsv(cx) { this.set(fromHsv(this.hsv), cx); }

  // Saved once the hand rests; the last save wins.
  save(cx) {
    const edit = ++this.edits;
    cx.timer.after(SAVE_AFTER, () => { if (edit === this.edits) this.flush(cx); });
  }
  async flush() {
    this.edits++;
    const change = { name: this.name.value(), colors: this.dirty, ...(this.originChanged ? { sourceTheme: this.origin } : {}) };
    this.dirty = {}; this.originChanged = false;
    try { await updateTheme(this.id, change); } catch (e) {
      this.dirty = { ...change.colors, ...this.dirty }; this.originChanged ||= "sourceTheme" in change; // for the next save
      notify({ title: "Theme not saved", body: e.message, level: "error" });
    }
  }
  close(cx) {
    cx.spawn(async (cx) => {
      await this.flush();
      this.name.release(); this.hex.release();
      this.done();
      cx.notify();
    });
  }
  // The themes it can come from: any but one's own.
  sources() { return library().all().filter((x) => x.kind !== "custom"); }
  chooseOrigin(cx) {
    this.choosing = true;
    this.scroll.scroll_to_item(this.sources().findIndex((x) => x.id === this.origin) + 1); // 0 is "none"
    cx.notify();
  }
  setOrigin(id, cx) {
    this.choosing = false;
    if (id !== this.origin) { this.origin = id; this.originChanged = true; this.save(cx); }
    cx.notify();
  }
  // Its name, or what was recorded when that theme is no longer installed.
  originName() { return this.origin ? library().get(this.origin)?.name ?? `${this.origin.split(":")[1]} (not installed)` : "none"; }

  undo(cx) {
    this.originChanged ||= this.origin !== this.firstOrigin;
    this.origin = this.firstOrigin;
    this.palette = { ...this.first };
    this.dirty = { ...this.first };
    this.select(this.at);
    this.save(cx);
    cx.notify();
  }

  key(e, cx) {
    if (e.key === "escape" && this.choosing) this.choosing = false;
    else if (e.key === "escape") this.close(cx);
    else if (e.key === "down" || e.key === "up") this.select((this.at + (e.key === "down" ? 1 : COLORS.length - 1)) % COLORS.length);
    else return false;
    return true;
  }

  render() {
    const t = theme(), s = skin(), shown = herdrTheme(completePalette(this.palette)), color = this.palette[this.field()];
    const link = (id, label, tip, run) => div().id(id).flex_none().text_color(action(t)).cursor_pointer().tooltip(tip)
      .hover((h) => h.text_color(t.foreground)).on_click(run).child(btn(label, true, s));
    const box = (state, w) => Input.new(state).w(w).h(24).px(6).border(1).border_color(t.input).bg(t.background).text_size(13).text_color(t.foreground);

    const row = ([k, label], i) => h_flex().id(`ed-${k}`).flex_none().h(22).px(4).gap(8).items_center().cursor_pointer().whitespace_nowrap()
      .when(i === this.at, (el) => el.bg(t.selected)).hover((h) => h.bg(t.hover))
      .on_click((_e, cx) => { this.select(i); cx.notify(); })
      .child(div().w(8).flex_none().text_color(t.accent).child(i === this.at ? ">" : " "))
      .child(div().w(16).h(14).flex_none().bg(this.palette[k]).border(1).border_color(t.input))
      .child(div().flex_1().min_w(0).truncate().text_color(i === this.at ? t.foreground : t.muted).child(label))
      .child(div().flex_none().text_color(t.dim).child(this.palette[k]));

    // A press picks at once; a drag keeps picking after the pointer leaves the area.
    const area = (id, w, h, pick) => {
      const at = (e, cx) => {
        if (!e.local_position || !e.bounds) return;
        const f = (v, size) => Math.max(0, Math.min(1, v / size));
        pick(f(e.local_position.x, e.bounds.width), f(e.local_position.y, e.bounds.height));
        this.fromHsv(cx);
      };
      return div().id(id).relative().flex_none().w(w).h(h).overflow_hidden().border(1).border_color(t.input).cursor_pointer()
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.drag = id; at(e, cx); })
        .on_window_mouse_move((e, cx) => {
          if (this.drag !== id) return;
          if (e.pressed_button !== "left") { this.drag = null; return; }
          at(e, cx);
        })
        .on_window_mouse_up("left", () => { if (this.drag === id) this.drag = null; });
    };
    const { h, s: sat, v } = this.hsv;
    const square = area("ed-square", SQUARE.w, SQUARE.h, (x, y) => { this.hsv = { h, s: x, v: 1 - y }; })
      .bg(fromHsv({ h, s: 1, v: 1 }))
      .child(fade(90, "#ffffffff", "#ffffff00"))
      .child(fade(180, "#00000000", "#000000ff"))
      .child(div().absolute().left(sat * (SQUARE.w - 10)).top((1 - v) * (SQUARE.h - 10)).w(8).h(8).border(1).border_color(v > 0.6 && sat < 0.5 ? "#000000" : "#ffffff"));
    const bar = area("ed-hue", SQUARE.w, BAR, (x) => { this.hsv = { h: Math.min(359.9, x * 360), s: sat, v }; })
      .child(h_flex().absolute().inset_0().children([0, 60, 120, 180, 240, 300].map((a) =>
        div().relative().flex_1().h_full().child(fade(90, fromHsv({ h: a, s: 1, v: 1 }), fromHsv({ h: (a + 60) % 360, s: 1, v: 1 }))))))
      .child(div().absolute().top(0).left((h / 360) * (SQUARE.w - 6)).w(4).h_full().border(1).border_color("#000000").bg("#ffffff"));

    const used = COLORS[this.at][2](shown);
    return v_flex().flex_1().min_h(0).gap(8)
      .child(h_flex().flex_none().gap(8).items_center()
        .child(link("ed-back", "< themes", "Back to the themes (Esc)", (_e, cx) => this.close(cx)))
        .child(box(this.name, 260)).child(div().flex_1())
        .child(link("ed-undo", "undo all", "Put back the colours and origin from when you opened it", (_e, cx) => this.undo(cx))))
      .child(h_flex().flex_none().gap(14).items_start()
        .child(v_flex().flex_1().min_w(0).children(COLORS.map(row)))
        .child(this.choosing ? this.origins(t, s) : v_flex().w(SQUARE.w).flex_none().gap(8)
          .child(square).child(bar)
          .child(h_flex().gap(8).items_center().child(div().w(24).h(24).flex_none().bg(color).border(1).border_color(t.input)).child(box(this.hex, 110))
            .child(link("ed-copy", "copy", "Copy the HEX value", (_e, cx) => { cx.write_to_clipboard(color); notify({ title: `Copied ${color}`, timeout: 1500 }); })))
          .child(div().h(32).whitespace_normal().text_size(11).text_color(t.dim)
            .child(used === color ? "" : `Shown as ${used}, so it can be read on this background.`))
          .child(h_flex().id("ed-origin").h(22).px(4).gap(6).items_center().whitespace_nowrap().cursor_pointer().border(1).border_color(t.input)
            .hover((el) => el.border_color(t.accent)).tooltip("The theme this one was made from")
            .on_click((_e, cx) => this.chooseOrigin(cx))
            .child(div().flex_none().text_color(t.dim).child("Made from"))
            .child(div().flex_1().min_w(0).truncate().text_color(this.origin ? t.foreground : t.muted).child(this.originName())))))
      .child(this.preview(shown, s))
      .child(div().flex_1())
      .child(div().flex_none().text_size(11).text_color(t.dim).child("saved as you go  ·  ↑↓ colour  Esc back"));
  }

  // The list of origins, in the pickers' place.
  origins(t, s) {
    const row = (id, label) => h_flex().id(`from-${id}`).flex_none().h(20).px(4).gap(6).items_center().whitespace_nowrap().cursor_pointer()
      .when(id === this.origin, (el) => el.bg(t.selected)).hover((el) => el.bg(t.hover))
      .on_click((_e, cx) => this.setOrigin(id, cx))
      .child(div().flex_none().text_color(id === this.origin ? t.accent : t.dim).child(s.radio[id === this.origin ? 0 : 1]))
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(label));
    return v_flex().w(SQUARE.w).h(COLORS.length * 22).flex_none().gap(4)
      .child(div().flex_none().text_color(t.accent).child("Made from..."))
      .child(v_flex().id("ed-origins").flex_1().min_h(0).pr(10).overflow_y_scrollbar().track_scroll(this.scroll)
        .child(row(null, "none"))
        .children(this.sources().map((x) => row(x.id, x.name))));
  }

  // A little Herdr: sidebar with a selected space, a pane with program output, buttons.
  preview(h, s) {
    const c = h.colors, a = h.ansi, press = actionOf({ ...Object.fromEntries(a.map((x, i) => [`ansi${i}`, x])), background: h.background, foreground: h.foreground, ...c });
    const text = (label, ink) => div().flex_none().text_color(ink).child(label);
    const mark = (ch, ink) => text(`${s.ml}${ch}${s.mr}`, ink);
    const line = (...kids) => h_flex().gap(6).px(6).h(18).items_center().children(kids);
    return h_flex().flex_none().h(150).w_full().overflow_hidden().border(1).border_color(c.border).bg(h.background).text_size(12).whitespace_nowrap()
      .child(v_flex().w(176).h_full().flex_none().py(6).bg(c.chrome).border_r(1).border_color(c.border)
        .child(line(text(`${s.rule}${s.rule} spaces`, c.dim)))
        .child(line(text(s.check[0], c.accent), text("herdr", h.foreground), div().flex_1(), mark(s.spin[0], c.working)).bg(c.selected))
        .child(line(text(s.check[1], c.dim), text("website", c.muted), div().flex_1(), mark(s.blocked, c.blocked)))
        .child(line(text(s.check[1], c.dim), text("notes", c.muted), div().flex_1(), mark(s.done, c.done)))
        .child(line(text(btn("Settings", false, s), press))))
      .child(v_flex().flex_1().min_w(0).h_full().p(6).gap(2)
        .child(h_flex().gap(4).text_color(c.accent).child(`${s.tl}${s.h}${s.h} zsh`).child(text("~/herdr", c.dim)).child(fill(s.h, c.accent)).child(s.tr))
        .child(line(text("$ git status", h.foreground)))
        .child(line(text("+ added", a[2]), text("~ changed", a[3]), text("- removed", a[1])))
        .child(line(text("main", a[4]), text("v1.2", a[5]), text("src/app.js", a[6])))
        .child(line(div().px(4).bg(h.selection).text_color(h.foreground).child("selected text")))
        .child(line(div().px(8).bg(press).text_color(h.background).child("Save"), div().px(8).border(1).border_color(press).text_color(press).child("Cancel"))));
  }
}
