// The Images panel: a folder's pictures and PDFs, one shown beside the list, driven like
// yazi. Decoding happens in other programs (decode.js) and drawing in Herdr, animations
// included: this file only says what goes where, and never runs for a frame.
//
// `turn` goes up with every selection; work that comes back for an older one is dropped,
// so holding j skims a folder without waiting for it.
import { div, View, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { checking, exec, home, panes, props, settings, shared, spaces, theme, window } from "herdr";
import { animated, askFor, button, closePanel, forgetOverlay, header, modeSwitch, tilde } from "../panels.js";
import { token } from "../env/keys.js";
import { Scenery, bottomRow, inSight as onScreen, over, turnShown } from "../env/scenery.js";
import { Decoder } from "./decode.js";
import { extOf, TIER } from "./formats.js";
import { listCommand, neighbours, parseListing, scrollTo, spaceFolder } from "./folder.js";
import { clampPan, fit } from "./fit.js";

const ROW = 20, LIST = 280, NARROW = 620; // px: a row, the list, when it goes
const PAD = 10, GAP = 4, HEAD = 20, FOOT = 18, CHROME = 2 * (PAD + GAP) + HEAD + FOOT; // all that is not the picture's height
const SKIM = 40, TICK = 150, POLL = 3000, ZOOMS = [1, 1.5, 2, 3, 4, 6, 8];
const HINTS = "j k move   h l folder   J K page   + - 0 zoom   o open   Esc close";

const bytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const parent = (path) => path.replace(/\/[^/]+\/?$/, "") || "/";
const base = (path) => path.split("/").pop();
const join = (folder, name) => (folder === "/" ? `/${name}` : `${folder}/${name}`);

export default class Viewer extends View {
  init(_props, cx) {
    Object.assign(this, { folder: null, list: [], raw: null, sel: 0, top: 0, turn: 0, page: null, pic: null, warm: [], error: null, note: null, busy: false, zoom: 1, pan: { x: 0, y: 0 } });
    this.scenery = new Scenery(cx, () => onScreen("viewer"));
    this.size = this.scenery.size;
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
    this.decoder = new Decoder();
    this.moving = animated();
    if (this.demo) return this.demo();
    if (checking()) return;
    this.follow(cx);
    // Not in render: Herdr drops the redraw asked for by work that starts there.
    cx.timer.every(TICK, (cx) => this.follow(cx));
    cx.timer.every(POLL, (cx) => { if (this.inSight() && this.folder) this.load(this.folder, null, cx); });
  }

  close() { this.turn++; this.decoder.stop(); this.scenery.close(); forgetOverlay("viewer"); }

  // For the folder's refresh: a tab the person renamed counts too.
  inSight() {
    if (window()?.visible === false) return false;
    if (props()?.overlay) return true;
    const open = new Set(spaces().filter((s) => s.active).flatMap((s) => s.tabs.filter((c) => c.active).map((c) => c.id)));
    return panes().some((p) => p.mod === "ascii" && open.has(p.tab));
  }

  // The two things that change from outside: the animations switch, and what to show.
  // What was asked for: a file (a link, openImage), else the folder its space is named after.
  follow(cx) {
    if (this.moving !== animated()) { this.moving = animated(); this.show(cx); }
    let want = shared("ascii.viewer");
    const mine = props()?.space;
    if (mine && want?.space && want.space !== mine) want = null; // asked of another space's tab
    const at = want?.at ?? (this.asked || 0);
    if (this.asked === at) return;
    const first = this.asked === undefined;
    this.asked = at;
    if (want?.path) return this.load(parent(want.path), base(want.path), cx);
    if (!first) return;
    const space = spaces().find((s) => (mine ? s.id === mine : s.active)), cwd = spaceFolder(space, panes()) ?? home();
    if (space?.machine) { this.note = `pictures on ${space.machine} can't be shown: only this computer's`; return; }
    const turn = this.turn;
    cx.spawn(async (cx) => {
      // Inside a repository the space has the repository's name, so its root.
      const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd }).catch(() => null);
      if (turn === this.turn) this.load((top?.code === 0 && top.stdout.trim()) || cwd, null, cx);
    });
  }

  // Lists a folder. `name`: what to select there; null keeps the selection (a refresh).
  load(folder, name, cx) {
    const moved = folder !== this.folder || name !== null, turn = moved ? ++this.turn : this.turn;
    if (moved) this.busy = true;
    cx.spawn(async (cx) => {
      let raw = "", failed = null;
      try {
        const r = await exec(...listCommand(folder));
        raw = r.stdout;
        if (r.code !== 0 && !raw) failed = r.stderr.trim().split("\n")[0] || "can't read this folder";
      } catch (e) { failed = String(e?.message ?? e); }
      if (turn !== this.turn || (!moved && raw === this.raw)) return;
      const before = this.list[this.sel];
      this.folder = folder; this.raw = raw;
      if (moved) this.hidden = name;
      this.list = parseListing(raw, this.hidden); this.note = failed;
      const keep = name ?? (moved ? null : before?.name), at = this.list.findIndex((e) => e.name === keep);
      const next = at >= 0 ? at : moved ? Math.max(0, this.list.findIndex((e) => !e.dir)) : Math.min(this.sel, Math.max(0, this.list.length - 1));
      const now = this.list[next];
      // A refresh leaves the picture alone unless its file changed.
      if (!moved && before && now?.name === before.name && now.time === before.time && now.size === before.size) { this.sel = next; this.scroll(); cx.notify(); return; }
      this.select(next, cx);
    });
  }

  // The panel is about to move between overlay and tab: a new copy takes over from here.
  keep() { const e = this.list[this.sel]; if (e) askFor(join(this.folder, e.name)); }

  file(e = this.list[this.sel]) { return e && !e.dir ? { path: join(this.folder, e.name), size: e.size, time: e.time } : null; }
  rows() { return Math.max(1, Math.floor((this.size.height - CHROME - 2) / ROW)); }
  scroll() { this.top = scrollTo(this.top, this.sel, this.rows(), this.list.length); }
  want(over) { return { page: this.page, tier: this.zoom > 1.5 ? TIER * 2 : TIER, still: !this.moving, ...over }; }

  select(i, cx) {
    this.sel = Math.max(0, Math.min(this.list.length - 1, i));
    this.page = null; this.zoom = 1; this.pan = { x: 0, y: 0 }; this.pic = null;
    this.scroll();
    this.show(cx);
  }

  // Puts the selection on screen, then its moving version, then gets the next ones ready.
  show(cx) {
    const turn = ++this.turn, file = this.file(), want = this.want(), old = () => turn !== this.turn;
    this.error = null; this.busy = false;
    this.decoder.stop();
    if (!file) { this.pic = null; cx.notify(); return; }
    const ready = this.decoder.peek(file, want);
    if (ready) this.pic = ready; else this.busy = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        if (!ready) await cx.sleep(SKIM);
        if (old()) return;
        const pic = await this.decoder.open(file, want);
        if (old()) return;
        this.pic = pic; this.busy = false; cx.notify();
        const around = this.prepare(pic, file, want, old, cx);
        if (this.moving) {
          // A still picture stays if the moving one can't be made; the reason goes beside it.
          const film = await this.decoder.play(pic).catch((e) => { if (!old()) this.error = `not moving: ${e.message}`; return null; });
          if (old()) return;
          if (film) this.pic = film;
          cx.notify();
        }
        await around;
      } catch (e) {
        if (old()) return;
        this.busy = false; this.error = String(e?.message ?? e); cx.notify();
      }
    });
  }

  // The pages and files around, one at a time, dropped as soon as the selection moves.
  async prepare(pic, file, want, old, cx) {
    const near = [];
    if (pic.page < pic.pages) near.push([file, { ...want, page: pic.page + 1 }]);
    for (const e of neighbours(this.list, this.sel)) near.push([this.file(e), this.want({ page: null, tier: TIER })]);
    const warm = [];
    for (const [f, w] of near) {
      const p = await this.decoder.open(f, w).catch(() => null);
      if (old()) return;
      if (p && !p.playing) warm.push(p.image);
    }
    this.warm = warm; cx.notify();
  }

  turnPage(by, cx) {
    const pages = this.pic?.pages, page = this.page ?? this.pic?.page; // the one asked for, maybe not drawn yet
    if (!pages) return;
    const next = Math.max(1, Math.min(pages, page + by));
    if (next === page) return;
    this.page = next; this.pan = { x: 0, y: 0 };
    this.show(cx);
  }

  setZoom(z, cx) {
    if (!this.pic || z === this.zoom) return;
    const sharper = z > 1.5 !== this.zoom > 1.5 && !this.pic.native && !this.pic.playing;
    this.pan = z === 1 ? { x: 0, y: 0 } : { x: (this.pan.x * z) / this.zoom, y: (this.pan.y * z) / this.zoom };
    this.zoom = z;
    if (sharper) this.show(cx); else cx.notify();
  }
  zoomBy(d, cx) { this.setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(this.zoom) + d))], cx); }

  enter(cx) {
    const e = this.list[this.sel];
    if (e?.dir) this.load(join(this.folder, e.name), "", cx);
  }
  leave(cx) { if (this.folder && this.folder !== "/") this.load(parent(this.folder), base(this.folder), cx); }

  key(e, cx) {
    const k = token(e) ?? (e.key === "space" ? "space" : null), n = this.list.length, page = this.rows() - 1;
    const step = (by) => { if (n) this.select(this.sel + by, cx); };
    const act = {
      j: () => step(1), down: () => step(1), k: () => step(-1), up: () => step(-1),
      g: () => step(-n), home: () => step(-n), G: () => step(n), end: () => step(n), pagedown: () => step(page), pageup: () => step(-page),
      h: () => this.leave(cx), left: () => this.leave(cx), backspace: () => this.leave(cx),
      l: () => this.enter(cx), right: () => this.enter(cx), enter: () => this.enter(cx),
      J: () => this.turnPage(1, cx), space: () => this.turnPage(1, cx), "]": () => this.turnPage(1, cx), K: () => this.turnPage(-1, cx), "[": () => this.turnPage(-1, cx),
      "+": () => this.zoomBy(1, cx), "=": () => this.zoomBy(1, cx), "-": () => this.zoomBy(-1, cx), "0": () => this.setZoom(1, cx),
      o: () => { const f = this.file(); if (f) exec("setsid", ["-f", "xdg-open", f.path]).catch(() => {}); },
      c: () => { turnShown(k); cx.notify(); }, v: () => { turnShown(k); cx.notify(); }, V: () => { turnShown(k); cx.notify(); },
      q: () => closePanel("viewer"), escape: () => closePanel("viewer"),
    }[k];
    if (!act) return;
    act();
    cx.stop_propagation();
  }

  row(e, i, c) {
    const on = i === this.sel, tone = on ? c.accent : e.dir ? c.branch : c.text;
    return h_flex().id(`row-${i}`).h(ROW).flex_none().px(6).gap(6).items_center().text_color(tone).when(on, (el) => el.bg(c.selected)).hover((x) => x.bg(c.hover))
      .on_click((ev, cx) => { this.handle.focus(); if (e.dir && (on || ev.click_count === 2)) { this.sel = i; this.enter(cx); } else this.select(i, cx); })
      .child(div().flex_none().text_color(c.muted).child(on ? ">" : " "))
      .child(div().flex_1().min_w(0).truncate().child(e.dir ? `${e.name}/` : e.name))
      .when(!e.dir, (el) => el.child(div().flex_none().text_color(c.muted).child(extOf(e.name))));
  }

  picture(box, c) {
    const middle = (text, color = c.muted) => v_flex().size_full().items_center().justify_center()
      .child(div().max_w_full().px(10).py(6).whitespace_normal().bg(c.thick).border(1).border_color(c.line).text_color(color).child(text));
    const p = this.pic, e = this.list[this.sel];
    if (!p) {
      if (this.error) return middle(`can't show ${e?.name ?? "this"}: ${this.error}`, c.bad);
      return middle(this.busy ? "..." : e?.dir ? `${e.name}/   (enter: open)` : this.note ?? "no pictures or PDFs here");
    }
    const size = fit(p, box, this.zoom);
    this.pan = clampPan(this.pan, size, box);
    // The id carries the name: an animation keeps its place in it, a new picture starts over.
    // On a plate: what is transparent in it would show the scene.
    return div().absolute().w(size.width).h(size.height).bg(c.frame)
      .left(Math.round((box.width - size.width) / 2 + this.pan.x)).top(Math.round((box.height - size.height) / 2 + this.pan.y))
      .child(image(p.image).id(`pic-${p.image}`).w(size.width).h(size.height));
  }

  render() {
    const c = this.scenery.inks(), t = { ...theme(), foreground: c.text, muted: c.muted, dim: c.muted, accent: c.accent, action: c.action }; // t: for what panels.js draws
    const scale = settings().zoom ?? 1, p = this.pic, e = this.list[this.sel];
    const wide = this.size.width >= NARROW, box = { width: Math.max(40, this.size.width - 2 * PAD - (wide ? LIST + 2 * GAP : 0)), height: Math.max(40, this.size.height - CHROME) };
    const facts = p ? [extOf(e?.name ?? "") || null, p.vector ? null : `${p.w}x${p.h}`, e ? bytes(e.size) : null, p.pages > 1 ? `page ${this.page ?? p.page}/${p.pages}` : null, this.zoom !== 1 ? `x${this.zoom}` : null].filter(Boolean).join(" · ") : "";
    const paged = p?.pages > 1;
    return v_flex().id("viewer").relative().size_full().overflow_hidden().p(PAD).gap(GAP).bg(c.ground).text_color(c.text).text_size(13).whitespace_nowrap()
      .font_family(settings().ui_font ?? settings().font_family ?? "JetBrains Mono")
      .on_size_change((s, cx) => { this.size = this.scenery.resize(s); this.scroll(); cx.notify(); })
      .track_focus(this.handle).on_key_down((ev, cx) => this.key(ev, cx))
      .child(this.scenery.stage)
      .child(v_flex().flex_1().min_h(0).w_full().children(over(v_flex().size_full().gap(GAP)
        .child(header("images", [facts, tilde(this.folder, home())].filter(Boolean).join("   "), [
          ...(paged ? [button("page-prev", "<", (_e, cx) => this.turnPage(-1, cx), t), button("page-next", ">", (_e, cx) => this.turnPage(1, cx), t)] : []),
          button("zoom-out", "-", (_e, cx) => this.zoomBy(-1, cx), t), button("zoom-in", "+", (_e, cx) => this.zoomBy(1, cx), t),
          modeSwitch("viewer", t, () => this.keep()), button("close", "x", () => closePanel("viewer"), t)], t).h(HEAD).px(8).bg(c.glass))
        .child(h_flex().flex_1().min_h(0).gap(2 * GAP).items_start()
          .when(wide, (el) => el.child(v_flex().id("viewer-list").w(LIST).h(box.height).flex_none().overflow_hidden().bg(c.glass).border(1).border_color(c.line)
            .on_scroll_wheel((ev, cx) => {
              this.wheel = (this.wheel ?? 0) - ev.delta.y / scale / ROW;
              const by = Math.trunc(this.wheel); this.wheel -= by;
              const top = Math.max(0, Math.min(this.list.length - this.rows(), this.top + by));
              if (by && top !== this.top) { this.top = top; cx.notify(); }
            })
            .children(this.list.slice(this.top, this.top + this.rows()).map((x, i) => this.row(x, this.top + i, c)))))
          .child(div().id("viewer-picture").relative().w(box.width).h(box.height).flex_none().overflow_hidden()
            .on_mouse_down("left", (ev, cx) => { cx.stop_propagation(); this.handle.focus(); this.drag = { x: ev.position.x, y: ev.position.y, pan: this.pan }; })
            .on_window_mouse_move((ev, cx) => {
              if (!this.drag) return;
              if (ev.pressed_button !== "left") { this.drag = null; return; }
              if (this.zoom === 1) return;
              this.pan = { x: this.drag.pan.x + (ev.position.x - this.drag.x) / scale, y: this.drag.pan.y + (ev.position.y - this.drag.y) / scale };
              cx.notify();
            })
            .on_window_mouse_up("left", () => { this.drag = null; })
            .on_scroll_wheel((ev, cx) => {
              // ctrl: zoom. Zoomed: move around. A document: its pages.
              this.spin = (this.spin ?? 0) + ev.delta.y / scale;
              if (!ev.modifiers.control && this.zoom > 1) { this.pan = { x: this.pan.x + ev.delta.x / scale, y: this.pan.y + ev.delta.y / scale }; this.spin = 0; cx.notify(); return; }
              if (Math.abs(this.spin) < 30) return;
              const up = this.spin > 0; this.spin = 0;
              if (ev.modifiers.control) this.zoomBy(up ? 1 : -1, cx); else if (paged) this.turnPage(up ? -1 : 1, cx);
            })
            .child(this.picture(box, c))
            // Decoded before they are asked for: Herdr loads what it lays out.
            .children(this.warm.filter((src) => src !== p?.image).map((src) => image(src).id(`warm-${src}`).absolute().left(-9).top(-9).size(1))))))))
      .child(bottomRow(`${this.list.length ? this.sel + 1 : 0}/${this.list.length}   ${this.error && p ? this.error : HINTS}`, c, this.error && p ? c.bad : c.muted).h(FOOT).flex_none());
  }
}
