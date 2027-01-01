// Mini-games window (ctrl-shift-g): Reaction Time and Sequence Memory, to play
// while agents work. Records live in <appHome>/data/ascii/games.json (records.js).
// Pauses when an agent starts needing you and says which one.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, closeOverlay, openOverlay, theme, shared, agents, run, appHome, readTextFile, writeTextFile, checking } from "herdr";
import { action, skin, fill, alpha } from "./skins.js";
import { GAMES, emptyStore, parseStore, serializeStore, addScore, recentAverage, mergeStores } from "./records.js";

const ORDER = ["reaction", "sequence"];
const FILE = () => `${appHome()}/data/ascii/games.json`;
const now = () => globalThis.performance?.now?.() ?? Date.now();
const animated = () => shared("ascii.animations") !== false;
const CELEBRATE_MS = 2600;

// Our own trophy, every line the same width so centering keeps its shape.
const TROPHY = [
  "   .-------.   ",
  "  (|  #1   |)  ",
  "   '.     .'   ",
  "     )   (     ",
  "   .'     '.   ",
  "  [_________]  ",
];
const SPARKS = [
  "*   .   +   .   *   .   +",
  ".   +   *   +   .   *   .",
  "+   *   .   *   +   .   *",
  "    .   +   .   *   .    ",
];

export function openGames() {
  openOverlay({ mod: "ascii", kind: "window", key: "ascii-games", frame: "none", width: 460, height: 380, props: { role: "games" } });
}

export default class Games extends View {
  init(_props, cx) {
    this.game = "reaction";
    this.phase = "ready";
    this.task = null;
    this.store = emptyStore();
    this.snapshot = null;
    this.saving = Promise.resolve();
    this.celebrate = null;
    this.last = null;
    this.paused = null;
    this.blockedSeen = new Set(agents().filter((a) => a.status === "blocked").map((a) => a.address));
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
    cx.spawn(async (cx) => {
      const text = await readTextFile(FILE());
      this.snapshot = text;
      this.store = mergeStores(parseStore(text), this.store);
      cx.notify();
    });
  }

  // ---- records ----

  score(cx, value) {
    const r = addScore(this.store, this.game, value);
    this.store = r.store;
    this.last = { game: this.game, value };
    if (r.record) {
      const c = (this.celebrate = { game: this.game, value, previous: r.previous });
      cx.timer.after(CELEBRATE_MS, (cx) => { if (this.celebrate === c) { this.celebrate = null; cx.notify(); } });
    }
    this.saving = this.saving.then(() => this.write()).catch((e) => console.log(`games: save failed: ${e}`));
  }

  // writeTextFile refuses a stale snapshot (another window wrote): merge with disk and retry once.
  async write() {
    if (checking()) return;
    let text = serializeStore(this.store);
    try {
      await writeTextFile(FILE(), text, this.snapshot);
    } catch {
      const disk = await readTextFile(FILE());
      this.store = mergeStores(parseStore(disk), this.store);
      text = serializeStore(this.store);
      await writeTextFile(FILE(), text, disk);
    }
    this.snapshot = text;
  }

  // ---- flow ----

  stop() { this.task?.cancel(); this.task = null; }

  switchTo(game) {
    if (game === this.game) return;
    this.stop();
    this.game = game;
    this.phase = "ready";
    this.paused = null;
  }

  // One action key / click: what it does depends on the phase.
  press(cx, cell) {
    this.handle.focus();
    if (this.celebrate) { this.celebrate = null; return; }
    if (this.phase === "paused") { this.paused = null; this.phase = "ready"; return; }
    if (this.game === "reaction") return this.reactionPress(cx);
    if (cell == null) { if (this.phase !== "input" && this.phase !== "show") this.sequenceStart(cx); return; }
    this.sequencePress(cx, cell);
  }

  reactionPress(cx) {
    if (this.phase === "wait") { this.stop(); this.phase = "early"; return; }
    if (this.phase === "go") {
      this.phase = "result";
      this.score(cx, Math.round(now() - this.t0));
      return;
    }
    this.phase = "wait";
    this.task = cx.timer.after(1500 + Math.random() * 3000, (cx) => {
      this.phase = "go";
      this.t0 = now();
      cx.notify();
    });
  }

  sequenceStart(cx) {
    this.seq = [];
    this.grow(cx);
  }

  grow(cx) {
    this.seq.push(Math.floor(Math.random() * 9));
    this.phase = "show";
    this.lit = null;
    this.stop();
    this.task = cx.spawn(async (cx) => {
      await cx.sleep(600);
      for (const c of this.seq) {
        this.lit = c; cx.notify();
        await cx.sleep(450);
        this.lit = null; cx.notify();
        await cx.sleep(150);
      }
      this.phase = "input";
      this.at = 0;
      cx.notify();
    });
  }

  sequencePress(cx, cell) {
    if (this.phase !== "input") return;
    this.flash = cell;
    cx.timer.after(160, (cx) => { if (this.flash === cell) { this.flash = null; cx.notify(); } });
    if (cell === this.seq[this.at]) {
      this.at += 1;
      if (this.at === this.seq.length) this.grow(cx);
      return;
    }
    this.phase = "fail";
    this.wrong = cell;
    // Level reached, as Human Benchmark counts it: the length of the sequence you failed on.
    this.score(cx, this.seq.length);
  }

  // An agent just started needing you: stop the clock so it never costs a record.
  watchAgents() {
    const blocked = agents().filter((a) => a.status === "blocked");
    const fresh = blocked.find((a) => !this.blockedSeen.has(a.address));
    this.blockedSeen = new Set(blocked.map((a) => a.address));
    if (fresh && ["wait", "go", "show", "input"].includes(this.phase)) {
      this.stop();
      this.phase = "paused";
      this.paused = fresh.program?.name ?? fresh.title;
    }
    return blocked;
  }

  close() { this.stop(); }

  // ---- drawing ----

  render() {
    const t = theme(), s = skin();
    const blocked = this.watchAgents();
    const meta = GAMES[this.game], rec = this.store.games[this.game];
    const stop = (_e, cx) => { cx.stop_propagation(); this.handle.focus(); };
    const fmt = (g, v) => (v == null ? "--" : g === "reaction" ? `${v} ms` : `lvl ${v}`);

    const tab = (g, i) => div().id(`gm-tab-${g}`).flex_none()
      .text_color(g === this.game ? t.foreground : action(t)).hover((x) => x.text_color(t.foreground))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { this.switchTo(g); cx.notify(); })
      .child(g === this.game ? `[*${GAMES[g].name}]` : `[ ${GAMES[g].name}]`);

    const header = h_flex().flex_none().gap(4).items_center().text_color(t.dim)
      .child(`${s.tl}${s.h}${s.h} games `).child(fill(s.h, t.dim))
      .child(div().id("gm-close").flex_none().text_color(action(t)).hover((x) => x.text_color(t.foreground))
        .on_mouse_down("left", stop).on_click(() => closeOverlay(props().overlay)).child("[x]"))
      .child(s.tr);

    const nav = h_flex().flex_none().gap(8).items_center()
      .children(ORDER.map(tab))
      .child(div().flex_1())
      .child(div().flex_none().text_color(t.dim).child("best "))
      .child(div().flex_none().text_color(t.accent).child(fmt(this.game, rec?.best)));

    const alert = blocked.length > 0 && h_flex().id("gm-alert").flex_none().gap(6).px(4).items_center()
      .bg(alpha(t.blocked, "22")).text_color(t.blocked)
      .on_mouse_down("left", stop)
      .on_click(() => run("pane.focus", { pane: blocked[0].pane }))
      .child(div().flex_none().child(`[${s.blocked}]`).when(animated(), (el) => el.loop("opacity", { from: 0.4, to: 1, period: 1000 })))
      .child(div().flex_1().min_w(0).truncate().child(`${blocked[0].program?.name ?? blocked[0].title} in ${blocked[0].space_name} needs you`
        + (blocked.length > 1 ? ` (+${blocked.length - 1})` : "")))
      .child(div().flex_none().text_color(action(t)).hover((x) => x.text_color(t.foreground)).child("[ go ]"));

    const body = this.celebrate ? this.drawRecord(t) : this.game === "reaction" ? this.drawReaction(t, stop) : this.drawSequence(t, stop);

    const avg = recentAverage(this.store, this.game);
    const hint = this.game === "reaction" ? "space/click: play   tab: next game   esc: close" : "1-9 / click cells   space: start   tab: next game";
    const footer = v_flex().flex_none().gap(2).text_size(11).text_color(t.dim)
      .child(h_flex().gap(10)
        .child(`plays ${rec?.plays ?? 0}`)
        .child(`avg(5) ${fmt(this.game, avg)}`)
        .child(`last ${this.last?.game === this.game ? fmt(this.game, this.last.value) : "--"}`))
      .child(hint);

    return v_flex().id("games").size_full().p(10).gap(6)
      .bg(alpha(t.popover, "f2")).border(1).border_color(t.accent).text_size(13)
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(header)
      .child(nav)
      .when(Boolean(alert), (el) => el.child(alert))
      .child(body)
      .child(footer);
  }

  key(e, cx) {
    const k = e.key;
    if (k === "escape") { closeOverlay(props().overlay); return cx.stop_propagation(); }
    if (k === "tab") {
      const i = ORDER.indexOf(this.game);
      this.switchTo(ORDER[(i + (e.modifiers.shift ? ORDER.length - 1 : 1)) % ORDER.length]);
    } else if (k === "space" || k === "enter") this.press(cx, null);
    else if (this.game === "sequence" && /^[1-9]$/.test(k)) this.press(cx, Number(k) - 1);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  // A big box that is the whole button, like Human Benchmark's.
  drawReaction(t, stop) {
    const look = {
      ready: [t.raised, t.foreground, "[ click or space to start ]", "when the box turns green, hit it"],
      wait: [alpha(t.blocked, "40"), t.blocked, "... wait for green ...", ""],
      go: [t.done, t.background, ">>> NOW! <<<", ""],
      early: [t.raised, t.blocked, "too soon!", "click to try again"],
      result: [t.raised, t.accent, `${this.last?.value ?? "--"} ms`, "click to go again"],
      paused: [t.raised, t.blocked, "paused", `${this.paused} needs you. click to continue`],
    }[this.phase];
    const [bg, fg, big, small] = look;
    return v_flex().id("gm-area").flex_1().min_h(0).items_center().justify_center().gap(6)
      .bg(bg).border(1).border_color(this.phase === "go" ? t.done : t.border).text_color(fg)
      // Mouse down, not click: a click waits for the release and adds ~80 ms.
      .on_mouse_down("left", (e, cx) => { stop(e, cx); this.press(cx, null); cx.notify(); })
      .child(div().text_size(this.phase === "result" ? 30 : 18).font_semibold().child(big))
      .when(Boolean(small), (el) => el.child(div().text_size(12).text_color(this.phase === "go" ? t.background : t.muted).child(small)));
  }

  drawSequence(t, stop) {
    const p = this.phase;
    const cell = (i) => {
      const lit = this.lit === i || this.flash === i;
      const wrong = p === "fail" && this.wrong === i;
      return div().id(`gm-cell-${i}`).w(72).h(42).flex().items_center().justify_center()
        .border(1).border_color(lit ? t.accent : wrong ? t.blocked : t.border)
        .bg(lit ? t.accent : wrong ? alpha(t.blocked, "40") : t.raised)
        .text_color(lit ? t.accent_foreground : t.dim)
        .when(p === "input", (el) => el.hover((x) => x.border_color(t.foreground)))
        .on_mouse_down("left", (e, cx) => { stop(e, cx); this.press(cx, i); cx.notify(); })
        .child(lit ? "[###]" : `[ ${i + 1} ]`);
    };
    const level = this.seq?.length ?? 0;
    const line = {
      ready: "[ space to start ]  repeat the squares in order",
      show: `level ${level}  -- watch --`,
      input: `level ${level}  -- your turn: ${this.at}/${level} --`,
      fail: `wrong square. level ${level}   [ space: again ]`,
      paused: `paused: ${this.paused} needs you. space to continue`,
    }[p];
    return v_flex().id("gm-area").flex_1().min_h(0).items_center().justify_center().gap(6)
      .child(div().text_color(p === "fail" || p === "paused" ? t.blocked : t.muted).child(line))
      .children([0, 1, 2].map((r) => h_flex().gap(6).children([0, 1, 2].map((c) => cell(r * 3 + c)))));
  }

  // NEW RECORD: sparks (frames) over a trophy, the score pulsing. Static when
  // ascii.animations is false.
  drawRecord(t) {
    const c = this.celebrate, on = animated();
    const sparks = (id, list) => div().id(id).whitespace_nowrap().text_color(t.working)
      .when(on, (el) => el.frames(list, 140)).child(list[0]);
    const fmt = (v) => (c.game === "reaction" ? `${v} ms` : `level ${v}`);
    return v_flex().id("gm-record").flex_1().min_h(0).items_center().justify_center().gap(2)
      .child(sparks("gm-spark-top", SPARKS))
      .children(TROPHY.map((l) => div().whitespace_nowrap().text_color(t.accent).child(l)))
      .child(div().id("gm-new").pt(4).text_size(18).font_semibold().text_color(t.done)
        .when(on, (el) => el.frames(["* NEW RECORD *", "  NEW RECORD  ", "* NEW RECORD *", "+ NEW RECORD +"], 200))
        .child("* NEW RECORD *"))
      .child(div().id("gm-score").text_color(t.foreground)
        .when(on, (el) => el.loop("opacity", { from: 0.5, to: 1, period: 700 }))
        .child(`${fmt(c.value)}   (was ${fmt(c.previous)})`))
      .child(sparks("gm-spark-bot", [...SPARKS].reverse()));
  }
}
