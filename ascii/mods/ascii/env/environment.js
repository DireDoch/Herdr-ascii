// The Git environment (role "git"): one panel for a space's repository, in two modes,
// Changes and Git tree. Design: docs/design/git-environment.md.
//
// What a person was looking at is kept per space (sessions below), so closing, changing
// mode or going to another space and back finds it as it was. This view only holds
// what belongs to the window: the keyboard, the scroll handles, the timer.
import { View, div } from "gpui-kit";
import { h_flex, VirtualListScrollHandle } from "gpui-base";
import { theme, props, home, settings, window, spaces, openOverlay, checking, shared, setShared } from "herdr";
import { animated, location, tilde, panelMode, switchPanelMode, panelTab, closePanel, forgetOverlay, gitOf, gitMode, setGit } from "../panels.js";
import { Repo } from "../git/repo.js";
import * as K from "./keys.js";
import * as W from "./rows.js";
import { place } from "./layout.js";
import Stage from "../scene/stage.js";
import { wanted, early, lastSize } from "../scene/store.js";
import { skin, tellPicked } from "../skins.js";
import { inks, levelOf, nextLevel } from "./inks.js";
import { ROW, inside, cell, rest, button } from "./frame.js";
import { headView } from "./head.js";
import { treeView } from "./tree.js";
import { changesView } from "./changes.js";
import { commitView, diffView, textCols, diffCols } from "./detail.js";
import { boxView } from "./boxes.js";

// Space id -> { repo, tree, changes }, each mode with its own place:
//   sel, index  the selected row, by key, and where it was
//   focus       "list" | "detail"; expanded: the diff takes all the detail's room
//   file, parent  in a commit: the file selected, the parent it is compared with
//   detail, diff  { key, data }: what is on screen (data null: being read)
//   tops        first row on screen of each list, while no view holds it
const sessions = new Map();
const place0 = () => ({ sel: null, index: 0, focus: "list", expanded: false, file: 0, parent: 0, detail: null, diff: null, tops: {}, before: 0 });
const SCROLLS = ["tree.list", "tree.detail", "tree.diff", "changes.list", "changes.diff"];
const NO_REPO = { status: null, stats: {}, states: [], commits: [], graph: [], stashes: [], refs: { branches: [], remotes: [], tags: [] }, lanes: 1, version: 0, loaded: true, ended: true, all: true, goesOn: () => false, error: "No folder in this space" };

export default class Environment extends View {
  init(_props, cx) {
    this.overlay = Boolean(props()?.overlay);
    // As it was the last time, so the first frame already has its scene.
    this.guess = lastSize();
    this.size = this.guess ?? { width: 1000, height: 640 };
    this.later = {}; // scrolls that wait for their list's first layout
    this.box = null; this.said = null; this.states = false; this.kept = {}; this.turn = 0;
    this.scroll = Object.fromEntries(SCROLLS.map((n) => [n, VirtualListScrollHandle.new()]));
    this.handle = cx.focus_handle();
    this.handle.focus();
    // The window takes these before key_down sees them: Tab moves the keyboard elsewhere,
    // Escape closes the overlay. Bound in our own context, they come here first.
    cx.bind_keys(["tab", "escape"].map((key) => ({ keystroke: key, action: `git::${key}`, context: "GitEnvironment" })));
    cx.timer.after(100, () => this.handle.focus());
    if (checking()) { this.space = "check"; this.s = { repo: NO_REPO, tree: place0(), changes: place0() }; this.demo?.(cx); return; }
    // A tab stays with the space it was opened in; an overlay goes with the active one.
    // Herdr starts the tabs of every space at once: it was told which one is its own.
    this.own = !this.overlay && spaces().some((s) => s.id === props()?.space) ? props().space : null;
    const space = this.own ?? this.active(), asked = props()?.mode; // mode: tabs saved by older versions
    if (space && asked && !gitOf(space).mode) setGit(space, { mode: asked });
    this.stage = cx.new(Stage, { feed: (fresh) => this.scene(fresh) });
    this.enter(space, cx);
    cx.timer.every(250, (cx) => this.pulse(cx));
  }

  close() {
    this.leave();
    forgetOverlay("git");
    for (const h of Object.values(this.scroll)) h.release();
    this.scroll = {};
  }

  // ---- which space, which repository ----

  enter(space, cx) {
    this.leave();
    const alive = new Set(spaces().map((s) => s.id));
    for (const id of sessions.keys()) if (!alive.has(id)) sessions.delete(id);
    this.space = space; this.box = null;
    this.open(cx);
  }

  // The space's repository, as it was left unless its folder changed.
  open(cx) {
    const here = location(this.space), cwd = (!this.overlay && gitOf(this.space).cwd) || here.cwd;
    let s = sessions.get(this.space);
    if (!s || s.repo.cwd !== cwd || s.repo.on !== here.on) {
      s = { repo: cwd ? new Repo(cwd, here.on) : NO_REPO, tree: place0(), changes: place0() };
      sessions.set(this.space, s);
    } else if (cwd) s.repo.attach();
    this.s = s;
    for (const name of SCROLLS) { const [mode, part] = name.split("."), top = s[mode].tops[part]; if (top) this.later[name] = top; }
    this.load(cx); cx.notify();
  }

  leave() {
    if (!this.s) return;
    for (const name of SCROLLS) { const [mode, part] = name.split("."); if (this.scroll[name]) this.s[mode].tops[part] = this.top(name); }
    this.s.repo.detach?.();
    this.s = null;
  }

  active() { return spaces().find((s) => s.active)?.id ?? null; }
  mode() { return gitMode(this.space); }
  now() { return this.s[this.mode()]; }
  shown() { return this.overlay || (this.active() === this.space && Boolean(panelTab("git", this.space)?.active)); }

  // What the scene needs to know; null while nobody can see it. Its frames are those of
  // this size with nothing enlarged: reading a diff never moves the picture, nor stops it.
  scene(fresh) {
    if (!this.s || !(this.sized || this.guess) || early() || window()?.visible === false || !this.shown()) return null;
    const at = Date.now(), level = levelOf(shared("ascii.scenery"));
    if (fresh || !this.art || at - this.art.at > 500) this.art = { at, ...wanted(this.size) };
    return { ...this.art, size: this.size, rects: place(this.size), skin: skin().id, still: !animated(), veil: level.veil && this.inks().veils[level.id], hidden: level.veil === 1 };
  }

  // Four looks a second at what costs nothing; git only when something changed.
  pulse(cx) {
    if (window()?.visible === false || !this.shown()) return;
    const active = this.active();
    if (this.overlay && active !== this.space) return this.enter(active, cx);
    const repo = this.s.repo;
    if (repo === NO_REPO) return;
    if (repo.due()) this.load(cx);
    this.settleScrolls();
    if (this.followed !== this.mode()) this.follow(cx);
    if (this.mode() === "tree" && repo.goesOn() && !repo.growing && !repo.loading && !repo.dirty && Date.now() > (this.quiet ?? 0) && this.top("tree.list") + this.seen("tree.list") > repo.commits.length - 60) this.grow(cx);
    if (this.said && Date.now() > this.said.until) { this.said = null; cx.notify(); }
  }

  load(cx) {
    const s = this.s;
    if (s.repo === NO_REPO) return;
    s.repo.load(cx, (cx, changed) => {
      if (this.s !== s) return;
      if (changed) { this.settle(); cx.notify(); }
      this.follow(cx, true);
      if (this.goal) { const hash = this.goal; this.goal = null; this.goto(hash, cx); }
    });
  }

  grow(cx, then) {
    const s = this.s, before = s.repo.version;
    cx.spawn(async (cx) => {
      try { await (then ? then(s.repo, cx) : s.repo.more()); } catch (e) { this.quiet = Date.now() + 15000; this.say(String(e?.message ?? e), cx); }
      if (this.s === s && (then || s.repo.version !== before)) cx.notify();
    });
  }

  say(text, cx) { this.said = { text, until: Date.now() + 2500 }; cx.notify(); }

  // ---- rows and selection ----

  keep(name, deps, make) {
    const k = this.kept[name];
    if (k && k.deps.every((d, i) => d === deps[i])) return k.value;
    const value = make();
    this.kept[name] = { deps, value };
    return value;
  }
  changeRows() { const r = this.s.repo; return this.keep("changes", [r, r.status, r.stats], () => W.changeRows(r.status, r.stats)); }
  // Files not committed: the first row of the tree stands for them.
  work() { return this.changeRows().filter((r) => !r.head).length; }
  before() { return this.work() ? 1 : 0; }
  commit() { return this.mode() === "tree" ? this.s.repo.commits[this.s.tree.index - this.before()] ?? null : null; }
  keyAt(index) { return this.s.repo.commits[index - this.before()]?.hash ?? "work"; }

  // After a load: the same rows stay selected, wherever they are now.
  settle() {
    const { repo, tree, changes } = this.s, rows = this.changeRows(), before = this.before();
    changes.index = W.find(rows, changes.sel, changes.index);
    changes.sel = rows[changes.index]?.key ?? null;
    if (!rows.length) { changes.focus = "list"; changes.expanded = false; }
    const count = repo.commits.length + before, at = tree.sel === "work" && before ? 0 : repo.indexOf(tree.sel ?? repo.head?.hash);
    const index = tree.sel === "work" && before ? 0 : at >= 0 ? at + before : Math.max(0, Math.min(tree.index, count - 1));
    if (tree.sel !== null && this.keyAt(index) !== tree.sel) this.forget(tree);
    const moved = tree.sel === null;
    tree.index = index; tree.sel = count ? this.keyAt(index) : null;
    if (moved && index > 5) this.reveal("tree.list", index);
  }
  forget(at) { at.file = 0; at.parent = 0; at.expanded = false; if (at.focus === "detail") at.focus = "list"; }

  select(index, cx) {
    const at = this.now(), tree = this.mode() === "tree";
    if (tree) { const count = this.s.repo.commits.length + this.before(); if (!count) return; index = Math.max(0, Math.min(count - 1, index)); }
    const key = tree ? this.keyAt(index) : this.changeRows()[index]?.key ?? null;
    if (key !== at.sel) { at.file = 0; at.parent = 0; }
    at.index = index; at.sel = key;
    this.reveal(`${this.mode()}.list`, index);
    this.follow(cx); cx.notify();
  }

  // Selects a commit of the history, loading as far as it takes.
  goto(hash, cx) {
    const { repo, tree } = this.s;
    this.setMode("tree", cx);
    tree.focus = "list"; tree.expanded = false;
    const there = () => { const i = repo.indexOf(hash); if (i >= 0) this.select(i + this.before(), cx); return i >= 0; };
    if (there()) return;
    this.grow(cx, async (_repo, cx) => {
      this.say("looking further back...", cx);
      if ((await repo.reach(hash)) >= 0) { if (this.s?.repo === repo) there(); this.said = null; }
      else if (!repo.all) { repo.all = true; this.goal = hash; this.load(cx); }
      else this.say(`${hash.slice(0, 7)} is not in the history that could be loaded`, cx);
    });
  }

  setMode(mode, cx) { if (mode !== this.mode()) setGit(this.space, { mode }); this.follow(cx); cx.notify(); }

  // ---- what the detail frame needs ----

  // Reads what is selected, a moment after the last move; an answer that comes after
  // another move is dropped. again: a file being edited may have changed.
  follow(cx, again = false) {
    const mode = this.mode(), at = this.s[mode], repo = this.s.repo;
    this.followed = mode;
    const want = (part, w, read) => {
      if (!w) { at[part] = null; return; }
      const same = at[part]?.key === w.key;
      if (!same) { at[part] = { key: w.key, data: (part === "detail" ? repo.details : repo.diffs)?.get(w.key) ?? null }; this.reveal(`${mode}.${part}`, 0); }
      if (at[part].data && !(again && (w.kind || at[part].data.error))) return;
      const turn = (at[`${part}Turn`] = ++this.turn), still = () => at[`${part}Turn`] === turn && at[part]?.key === w.key;
      cx.timer.after(same ? 0 : 80, (cx) => {
        if (still()) cx.spawn(async (cx) => {
          const data = await read(w), old = at[part]?.data;
          if (!still() || (old && old.text !== undefined && old.text === data.text && old.tooBig === data.tooBig)) return;
          at[part] = { key: w.key, data };
          if (part === "detail" && at.expanded) this.follow(cx);
          cx.notify();
        });
      });
    };
    if (mode === "changes") {
      const r = this.changeRows()[at.index];
      return want("diff", r && !r.head ? { key: r.key, kind: r.kind, file: r } : null, (w) => repo.diff(w));
    }
    const commit = this.commit();
    want("detail", commit && { key: repo.detailKey(commit, at.parent), commit, parent: at.parent }, (w) => repo.detail(w.commit, w.parent));
    if (!at.expanded) return;
    const file = at.detail?.data?.files?.[at.file];
    want("diff", file ? { key: `${at.detail.key}:${file.path}`, commit, parent: at.parent, file } : null, (w) => repo.diff(w));
  }

  // ---- scrolling: rows, not pixels ----

  top(name) { return Math.round((this.scroll[name]?.offset().y ?? 0) / ROW); }
  // Rows on screen in the frame as it is now, or is about to be drawn.
  seen(name) { const { list, detail } = this.rects(), r = name.endsWith("list") ? list : detail; return r ? Math.max(1, inside(r).h / ROW) : 1; }
  total(name) {
    const rect = this.rects().detail;
    if (name === "tree.list") return this.s.repo.commits.length + this.before();
    if (name === "changes.list") return this.changeRows().length;
    return !rect ? 0 : (name === "tree.detail" ? this.detailRows(rect) : this.diffRows(rect)).length;
  }
  // Moves the least it takes for that row to be on screen: what "top" means to Herdr.
  reveal(name, row) { this.scroll[name]?.scroll_to_item(row, "top"); }
  // That row first on screen: going down, so that the last one on screen shows up.
  scrollTo(name, row) {
    if (!this.scroll[name]?.viewport_size().height) { this.later[name] = row; return; }
    this.reveal(name, Math.max(0, row <= this.top(name) ? row : Math.min(this.total(name) - 1, row + this.seen(name) - 1)));
  }
  settleScrolls() {
    for (const [name, row] of Object.entries(this.later)) if (this.scroll[name]?.viewport_size().height && this.total(name)) { delete this.later[name]; this.scrollTo(name, row); }
  }

  rects() { const at = this.now(); return place({ ...this.size, detail: at.focus === "detail", expanded: at.expanded }); }
  detailRows(rect) {
    const { tree, repo } = this.s, commit = this.commit();
    if (!commit) return this.changeRows().filter((r) => r.head).map((r) => ({ key: r.key, text: `${r.label} (${r.files})`, ink: r.kind }));
    const cols = textCols(rect), data = tree.detail?.key === repo.detailKey(commit, tree.parent) ? tree.detail.data : null;
    return this.keep("detail", [commit, data, tree.parent, cols], () => W.commitRows(commit, data, tree.parent, cols));
  }
  diffRows(rect) { const data = this.now().diff?.data, cols = diffCols(rect); return this.keep("diff", [data, cols], () => W.diffRows(data, cols)); }

  // ---- keys ----

  where() { const at = this.now(); return at.expanded ? "diff" : at.focus; }

  key_down(e, cx) {
    const tok = K.token(e);
    if (tok == null) return;
    if (this.box) {
      const { box, go } = K.boxKey(this.box, tok, this.s.repo);
      this.box = box;
      if (go) this.goto(go, cx);
      cx.stop_propagation();
      return cx.notify();
    }
    const id = K.resolve(tok, this.where(), this.mode());
    if (!id) return;
    cx.stop_propagation();
    this.act(id, cx);
  }

  act(id, cx) {
    const { repo } = this.s, at = this.now(), mode = this.mode(), commits = repo.commits, i = at.index - this.before();
    const history = (by, like) => { const j = W.seek(commits, i, by, like); if (j !== i) this.select(j + this.before(), cx); };
    switch (id) {
      case "down": case "up": case "pageDown": case "pageUp": case "first": case "last": return this.move(id, cx);
      case "head": return repo.head && this.goto(repo.head.hash, cx);
      case "tipNext": return history(1, W.isTip);
      case "tipPrev": return history(-1, W.isTip);
      case "pushNext": return history(1, W.isPush);
      case "pushPrev": return history(-1, W.isPush);
      case "toParent": { const c = commits[i]; return c?.parents.length && !c.grafted ? this.goto(c.parents[0], cx) : undefined; }
      case "toChild": return history(-1, (c) => commits[i] && c.parents.includes(commits[i].hash));
      case "compare": { const n = commits[i]?.parents.length ?? 0; return n > 1 ? this.compare((at.parent + 1) % n, cx) : undefined; }
      case "all": repo.all = !repo.all; return this.load(cx);
      case "changes": case "tree": return this.setMode(id, cx);
      case "open": return this.deeper(cx);
      case "switch": if (at.focus === "detail") at.focus = "list"; else if (at.sel) at.focus = "detail"; return cx.notify();
      case "branches": case "tags": case "stashes": case "merges": case "search": case "help": this.box = K.openBox(id); return cx.notify();
      case "copy": {
        const text = mode === "tree" ? commits[i]?.hash : this.changeRows()[at.index]?.path;
        if (text) { cx.write_to_clipboard(text); this.say(`copied ${text}`, cx); }
        return;
      }
      case "scenery": { const { id: level } = nextLevel(shared("ascii.scenery")); setShared("ascii.scenery", level); tellPicked(); return this.say(`scenery: ${level}`, cx); }
      case "refresh": this.box = null; if (!this.overlay) setGit(this.space, { cwd: null }); return this.again(cx);
      case "back": return this.back(cx);
    }
  }

  // `r`: from where the space works now.
  again(cx) { this.leave(); this.open(cx); this.say("refreshed", cx); }

  compare(parent, cx) { const { tree } = this.s; tree.parent = parent; tree.file = 0; this.follow(cx); cx.notify(); }

  move(id, cx) {
    const mode = this.mode(), at = this.now(), where = this.where();
    const by = (page) => ({ down: 1, up: -1, pageDown: page, pageUp: -page, first: -Infinity, last: Infinity })[id];
    const files = where === "detail" && mode === "tree" ? at.detail?.data?.files ?? [] : [];
    if (where === "list") {
      const page = Math.max(1, this.seen(`${mode}.list`) - 1);
      if (mode === "changes") { const rows = this.changeRows(); return rows.length ? this.select(W.step(rows, at.index, by(page)), cx) : undefined; }
      if (id === "last" && !this.s.repo.ended) return this.grow(cx, async (repo, cx) => { this.say("loading the history...", cx); await repo.reach(null); this.said = null; if (this.s?.repo === repo) this.select(Infinity, cx); });
      return this.select(at.index + by(page), cx);
    }
    if (files.length) {
      const name = "tree.detail", rows = this.detailRows(this.rects().detail);
      at.file = Math.max(0, Math.min(files.length - 1, at.file + by(Math.max(1, this.seen(name) - 1))));
      if (id === "first" || (id === "up" && at.file === 0)) this.scrollTo(name, 0); // back up to the message
      else this.reveal(name, rows.findIndex((r) => r.file === at.file));
      return cx.notify();
    }
    const name = where === "detail" && mode === "tree" ? "tree.detail" : `${mode}.diff`, seen = this.seen(name);
    this.scrollTo(name, Math.max(0, Math.min(this.total(name) - seen, this.top(name) + by(seen - 1))));
  }

  // Enter: list -> detail -> the diff in all the room there is.
  deeper(cx) {
    const at = this.now(), tree = this.mode() === "tree";
    if (tree && at.sel === "work") return this.setMode("changes", cx);
    if (!at.sel) return;
    if (at.focus === "list") { at.focus = "detail"; return cx.notify(); }
    if (tree) { if (!at.detail?.data?.files?.length) return; at.expanded = true; this.follow(cx); return cx.notify(); }
    this.resize(at, true); cx.notify();
  }
  back(cx) {
    const at = this.now();
    if (at.expanded) { if (this.mode() === "tree") at.expanded = false; else this.resize(at, false); }
    else if (at.focus === "detail") at.focus = "list";
    else return closePanel("git");
    cx.notify();
  }
  // Lines are cut elsewhere at another width: the same line stays on top, and going back
  // finds the exact place left.
  resize(at, expanded) {
    const top = this.top("changes.diff"), line = this.diffRows(this.rects().detail)[top]?.line ?? 0;
    at.expanded = expanded;
    if (expanded) { at.before = top; this.scrollTo("changes.diff", W.rowOfLine(this.diffRows(this.rects().detail), line)); }
    else this.scrollTo("changes.diff", at.before);
  }

  // ---- clicks ----

  pickRow(key, cx) {
    const at = this.now(), index = this.mode() === "tree" ? (key === "work" ? 0 : this.s.repo.indexOf(key) + this.before()) : this.changeRows().findIndex((r) => r.key === key);
    if (this.mode() === "changes" && (index < 0 || this.changeRows()[index].head)) return;
    if (key === at.sel && at.focus === "list") return this.deeper(cx);
    at.focus = "list"; at.expanded = false;
    this.select(index, cx);
  }
  pickDetail(key, cx) {
    const at = this.s.tree, commit = this.commit(), [name] = key.split(":", 1), value = key.slice(name.length + 1);
    if (!commit) return this.setMode("changes", cx);
    if (name === "file") {
      const file = at.detail.data.files.findIndex((f) => f.path === value), again = at.focus === "detail" && at.file === file;
      at.focus = "detail"; at.file = file;
      return again ? this.deeper(cx) : cx.notify();
    }
    if (name === "parent") return commit.parents.length > 1 && Number(value) !== at.parent ? this.compare(Number(value), cx) : this.goto(commit.parents[Number(value)], cx);
    if (name === "hash") return this.act("copy", cx);
    at.focus = "detail"; cx.notify();
  }

  // ---- drawing ----

  inks() { return this.keep("inks", [JSON.stringify(theme())], () => inks(theme())); }

  render(cx) {
    const c = this.inks(), { repo } = this.s, mode = this.mode(), at = this.now(), r = this.rects();
    const zoom = settings().zoom ?? 1, where = this.where();
    const how = (m) => button(`as-${m}`, m, panelMode() === m ? c.accent : c.muted, c, () => switchPanelMode("git", m));
    const right = [button("refresh", "refresh", c.muted, c, (_e, cx) => this.act("refresh", cx)), h_flex().flex_none().gap(4).child(how("overlay")).child(cell("|", c.muted)).child(how("tab")), button("close", "close", c.muted, c, () => closePanel("git"))];
    const list = { repo, sel: at.index, on: where === "list" && !this.box, thick: !place(this.size).clear, scroll: this.scroll[`${mode}.list`], pick: (key, cx) => this.pickRow(key, cx) };
    return div().id("git-environment").relative().size_full().overflow_hidden().bg(c.ground).text_color(c.text).text_size(12).whitespace_nowrap()
      .font_family(settings().font_family ?? "JetBrains Mono") // a fixed-width one: lines are cut by counting letters
      .on_size_change((s, cx) => {
        // A tab saved before it was told: the first time it shows, its space is the active one.
        if (!this.sized && !this.overlay && !this.own && this.active() !== this.space) this.enter(this.active(), cx);
        this.sized = true; this.size = { width: s.width / zoom, height: s.height / zoom }; cx.notify(); })
      .track_focus(this.handle).key_context("GitEnvironment").on_key_down((e, cx) => this.key_down(e, cx))
      .on_action("git::tab", (_e, cx) => this.key_down({ key: "tab" }, cx)).on_action("git::escape", (_e, cx) => this.key_down({ key: "escape" }, cx))
      .children(this.stage ? [this.stage] : [])
      .child(headView(r.head, {
        repo, mode, right, path: `${repo.on ? `${repo.on}:` : ""}${tilde(repo.root ?? repo.cwd ?? "", home())}`, showStates: this.states,
        onMode: (m, cx) => this.setMode(m, cx), onStates: (_e, cx) => { this.states = !this.states; cx.notify(); },
      }, c))
      .child(mode === "tree" ? treeView(r.list, { ...list, work: this.work(), toggleAll: (_e, cx) => this.act("all", cx) }, c)
        : changesView(r.list, { ...list, rows: this.changeRows(), commitTool: () => openOverlay({ mod: "changes", kind: "dialog", width: 0.8, height: 0.85 }) }, c))
      .children(r.detail ? [this.detailView(r.detail, where !== "list" && !this.box, c)] : [])
      .child(h_flex().absolute().left(r.keys.x).top(r.keys.y).w(r.keys.w).h(r.keys.h).px(8).bg(c.glass).text_size(11)
        .child(rest(this.said?.text ?? (this.box ? "" : K.hints(where, mode)), c.muted)))
      .children(this.box ? [boxView({ x: r.list.x, y: r.list.y, w: r.head.w, h: r.keys.y - r.list.y }, { box: this.box, data: repo, loaded: repo.commits.length, pick: (hash, cx) => { this.box = null; this.goto(hash, cx); } }, c)] : []);
  }

  detailView(rect, on, c) {
    const at = this.now(), tree = this.mode() === "tree", commit = this.commit();
    if (tree && !at.expanded) return commitView(rect, { title: commit ? `Commit ${commit.hash.slice(0, 7)}` : this.work() ? "Uncommitted changes" : "Detail", rows: this.detailRows(rect), file: at.file, on, scroll: this.scroll["tree.detail"], pick: (key, cx) => this.pickDetail(key, cx) }, c);
    const file = tree ? at.detail?.data?.files?.[at.file] : this.changeRows()[at.index];
    const title = !file || file.head ? "Diff" : tree ? `${file.path}   ${W.count(file)}${commit?.parents.length > 1 ? `   against parent ${at.parent + 1}` : ""}` : `${file.path}   ${file.kind}`;
    return diffView(rect, {
      id: tree ? "tree-diff" : "changes-diff", title, on, rows: this.diffRows(rect), scroll: this.scroll[`${this.mode()}.diff`], wait: at.diff ? "Reading the diff..." : "Nothing selected.",
      right: [button("enlarge", at.expanded ? "reduce" : "enlarge", c.muted, c, (_e, cx) => { if (at.expanded) return this.back(cx); at.focus = "detail"; this.deeper(cx); })],
    }, c);
  }
}
