// The Changes and Git tree panels (role "git", props.mode "changes" | "tree").
// Changes: `git status` + numstat, staged / unstaged / untracked / conflicts.
// Git tree: `git log --graph --decorate [--all]` redrawn as a dungeon map
// (lanes coloured per branch, @ = HEAD, + = merge door, > = root stairs,
// $ = tagged loot), with the selected commit's parents and stat beside it.
// Above the list, a Mermaid-style minimap of the whole history (gitmap.js)
// with a mine shaft whose @ miner digs down as you go back in time, and a
// door / chest that open when the selection lands on a merge / a tag.
import { View, div } from "gpui-kit";
import { h_flex, v_flex, Scrollbar, v_virtual_list, VirtualListScrollHandle } from "gpui-base";
import { exec, watchFolder, theme, props, home, settings, window, openOverlay, checking } from "herdr";
import { skin, animations } from "./skins.js";
import * as G from "./gitdata.js";
import * as M from "./gitmap.js";
import * as K from "./gitkeys.js";
import { STRATA_TEXTURE } from "./scenes.js";
import { scene, header, rule, toggle, button, ink, laneInk, location, tilde, modeSwitch, closePanel, forgetOverlay } from "./panels.js";

const ROW = 20, CHAR = 7.8;
const TIMEOUT = { timeout: 10000 };
// Minimap columns, in characters: lane labels, the mine shaft, the event box.
const LABEL = 14, SHAFT = 4, FX = 24, FX_MS = 160;

export default class GitPanel extends View {
  init(_props, cx) {
    this.mode = props()?.mode === "changes" ? "changes" : "tree";
    this.all = true; this.parents = false; this.at = 0; this.cols = 90;
    this.rows = []; this.status = null; this.detail = null; this.error = null; this.loading = false;
    this.last = 0; this.dirty = true;
    // Minimap: zoom "fit" (whole history) | "detail"; history loaded lazily.
    this.limit = 400; this.total = 0; this.zoom = "fit"; this.mapStart = 0; this.view = [0, 0]; this.viewRows = [0, 0];
    this.list = []; this.layout = null; this.marks = { tips: [], pushes: [] }; this.fx = null; this.dig = 0; this.box = null;
    this.scroll = VirtualListScrollHandle.new();
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.timer.after(100, () => this.handle.focus());
    // herdr-app check: no repo, no logs; tests/check-roles.sh plugs fixtures in through demo().
    if (checking()) { this.demo?.(cx); return this.ingest(); }
    // Refresh when the repo changes (watch), at most every 1.5s; poll every 15s as a fallback.
    this.refresh(cx);
    cx.timer.every(1000, (cx) => this.tick(cx));
    // The minimap's viewport box follows the list's scroll position.
    // offset() is only readable from a timer or a handler: a gentle poll that
    // notifies only when the box moves, idle while the window is hidden or unfocused.
    if (this.mode === "tree") cx.timer.every(250, (cx) => this.syncView(cx));
  }

  close() { forgetOverlay(this.mode); this.scroll?.release(); this.scroll = null; }

  // Parsed rows -> what the minimap and the keys need, once per load.
  ingest() {
    this.rows ??= [];
    this.commits = this.rows.map((r, i) => (r.commit ? i : -1)).filter((i) => i >= 0);
    this.list = this.commits.map((ri) => this.rows[ri].commit);
    this.layout = M.layoutLanes(this.list);
    this.marks = M.marks(this.list);
    this.rowCommit = M.rowCommits(this.rows);
    this.total = Math.max(this.total ?? 0, this.list.length);
    this.at = Math.min(this.at, Math.max(0, this.list.length - 1));
    this.grid = null;
  }

  syncView(cx) {
    const w = window();
    if (!this.scroll || !this.rowCommit?.length || w?.visible === false || w?.active === false) return;
    const offset = this.scroll.offset().y, height = this.scroll.viewport_size().height;
    const v = M.visible({ offset, height, rowH: ROW, rowCommit: this.rowCommit });
    const rows = [Math.floor(offset / ROW), Math.ceil((offset + height) / ROW) - 1];
    this.viewRows = rows;
    if (v[0] !== this.view[0] || v[1] !== this.view[1]) { this.view = v; cx.notify(); }
  }

  tick(cx) {
    if (window()?.active === false || this.loading) return;
    const now = Date.now(), key = JSON.stringify(location().cwd);
    if (key !== this.key || (this.dirty && now - this.last >= 1500) || now - this.last >= 15000) this.refresh(cx);
  }

  watch(dir, cx) {
    if (this.watching === dir) return;
    this.pending?.cancel();
    this.watching = dir;
    cx.spawn(async (cx) => {
      try {
        while (this.watching === dir) {
          this.pending = watchFolder(dir);
          const paths = await this.pending;
          if (paths.length) { this.dirty = true; this.tick(cx); }
        }
      } catch { if (this.watching === dir) this.watching = null; }
    });
  }

  refresh(cx) {
    const { cwd, on } = location();
    this.key = JSON.stringify(cwd); this.last = Date.now(); this.dirty = false;
    if (!cwd) { this.error = "No folder in this space"; cx.notify(); return; }
    this.loading = true;
    cx.spawn(async (cx) => {
      const git = (args, root = cwd) => exec("git", args, { cwd: root, on, ...TIMEOUT });
      try {
        const top = await git(["rev-parse", "--show-toplevel", "--absolute-git-dir"]);
        if (top.code !== 0) { this.root = null; this.rows = []; this.status = null; this.error = "Not a git repository"; return; }
        const [root, gitDir] = top.stdout.trim().split("\n");
        this.root = root;
        if (!on) this.watch(this.mode === "changes" ? root : gitDir, cx);
        const [st, staged, unstaged] = await Promise.all([
          git([...G.READ, "status", "--porcelain=v1", "-z", "--branch", "--untracked-files=all"], root),
          this.mode === "changes" ? git([...G.READ, "diff", "--cached", "--numstat", "-z"], root) : null,
          this.mode === "changes" ? git([...G.READ, "diff", "--numstat", "-z"], root) : null,
        ]);
        if (st.code !== 0) throw new Error(st.stderr.trim());
        this.status = G.parseStatus(st.stdout);
        if (this.mode === "changes") {
          this.stats = { staged: G.parseNumstat(staged?.stdout ?? ""), unstaged: G.parseNumstat(unstaged?.stdout ?? "") };
        } else {
          const remotes = (await git(["remote"], root)).stdout.split("\n").filter(Boolean);
          const log = await git(G.logArgs({ all: this.all, limit: this.limit }), root);
          // An empty repo has no log yet: not an error.
          this.rows = log.code === 0 ? G.parseGraph(log.stdout, remotes) : [];
          // The whole history's size, for the overview: counted again only
          // when the newest commit, the branch set or a minute changed.
          const newest = this.rows.find((r) => r.commit)?.commit.hash ?? "";
          const countKey = `${this.all}:${newest}`;
          // In a task of its own: a huge history's count never holds the list back.
          if (countKey !== this.countKey || Date.now() - (this.countAt ?? 0) > 60000) {
            this.countKey = countKey; this.countAt = Date.now();
            const all = this.all;
            cx.spawn(async (cx) => {
              try {
                const count = await git([...G.READ, "rev-list", "--count", ...(all ? ["--all"] : ["HEAD"])], root);
                if (count.code !== 0 || all !== this.all) return;
                this.total = Math.max(Number(count.stdout.trim()) || 0, this.list.length);
                cx.notify();
              } catch { /* timeout: the overview counts what is loaded */ }
            });
          }
          if (this.all !== this.countAll) { this.total = 0; this.countAll = this.all; }
          this.ingest();
          if (this.want != null) { const w = this.want; this.want = null; this.goto(Math.min(w, this.list.length - 1), cx); }
          if (this.detail) this.loadDetail(cx, this.detail.hash);
        }
        this.error = null;
      } catch (e) { this.error = String(e?.message ?? e); }
      finally { this.loading = false; cx.notify(); }
    });
  }

  loadDetail(cx, hash) {
    if (!this.root || !hash) return;
    const { on } = location(), root = this.root;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("git", G.showArgs(hash), { cwd: root, on, ...TIMEOUT });
        this.detail = r.code === 0 ? G.parseShow(r.stdout) : { hash, error: r.stderr.trim() };
      } catch (e) { this.detail = { hash, error: String(e) }; }
      cx.notify();
    });
  }

  select(i, cx, open = true) {
    if (!this.commits?.length) return;
    const prev = this.list[this.at]?.hash;
    this.at = Math.max(0, Math.min(this.commits.length - 1, i));
    const c = this.rows[this.commits[this.at]].commit;
    if (open) this.loadDetail(cx, c.hash);
    const N = Math.max(this.total, this.list.length);
    if (this.zoom === "detail" && this.slotsNow) this.mapStart = M.follow(this.mapStart, N - 1 - this.at, this.slotsNow.count, N);
    // Animations: the miner swings his pick a moment; a merge's door / a tag's
    // chest plays its frames natively for one cycle, then one timer swaps in the open sprite.
    if (animations() && c.hash !== prev) {
      this.dig = Date.now() + 700;
      cx.timer.after(720, (cx) => cx.notify());
      const kinds = M.arrivals(prev, c);
      if (kinds.length) this.playFx(c.hash, cx);
    }
    cx.notify();
  }

  playFx(hash, cx) {
    const ms = M.SPRITES.door.length * FX_MS;
    const fx = (this.fx = { hash, until: Date.now() + ms });
    cx.timer.after(ms, (cx) => { if (this.fx === fx) { this.fx = null; cx.notify(); } });
  }

  // Jump to commit i (may be past the loaded ones: load that far first) and
  // bring its row to the middle of the list.
  goto(i, cx, center = true) {
    if (!this.list.length) return;
    if (i >= this.list.length) {
      const limit = M.limitFor(this.limit, i, this.total);
      if (limit > this.limit) { this.limit = limit; this.want = i; this.refresh(cx); return; }
      i = this.list.length - 1;
    }
    this.select(Math.max(0, i), cx, Boolean(this.detail));
    const row = this.commits[this.at];
    if (center || row < this.viewRows[0] + 1 || row > this.viewRows[1] - 1) this.scroll?.scroll_to_item(row, "center");
  }

  render(cx) {
    const t = theme(), s = skin(), st = this.status;
    const branch = st ? (st.detached ? "detached HEAD" : st.branch ?? "") + (st.upstream ? ` ${st.ahead ? "^" + st.ahead : ""}${st.behind ? " v" + st.behind : ""}` : "") : "";
    const where = [tilde(this.root ?? location().cwd, home()), branch && `(${branch.trim()})`].filter(Boolean).join(" ");
    const right = [
      ...(this.mode === "tree" ? [
        toggle("all", "all branches", this.all, (_e, cx) => { this.all = !this.all; this.refresh(cx); }, t),
        toggle("parents", "parents", this.parents, (_e, cx) => { this.parents = !this.parents; cx.notify(); }, t),
      ] : [button("herdr-changes", "diff & commit", () => openOverlay({ mod: "changes", kind: "dialog", width: 0.8, height: 0.85 }), t)]),
      button("refresh", this.loading ? "..." : "r", (_e, cx) => this.refresh(cx), t),
      modeSwitch(this.mode, t),
      button("close", "x", () => closePanel(this.mode), t),
    ];
    const zoom = settings().zoom ?? 1;
    return v_flex().id("git-panel").size_full().p(10).gap(6).bg(t.background).text_color(t.foreground).text_size(13)
      .font_family(settings().ui_font ?? settings().font_family ?? "JetBrains Mono").whitespace_nowrap()
      .border(1).border_color(t.border)
      .on_size_change((size, cx) => { const c = Math.max(20, Math.floor(size.width / zoom / CHAR) - 3); if (c !== this.cols) { this.cols = c; cx.notify(); } })
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.key_down(e, cx))
      .child(scene(this.cols, 7, t))
      .child(header(this.mode === "tree" ? "git tree" : "changes", where, right, t))
      .when(Boolean(this.error), (el) => el.child(div().text_color(ink("conflict", t)).child(`  ${this.error}`)))
      .child(this.mode === "tree" ? this.tree(t, s) : this.changes(t, s));
  }

  // Keys (gitkeys.js: one table for the keys and the `?` help). Only while the
  // panel has focus; anything with ctrl/alt/cmd held goes on to Herdr.
  key_down(e, cx) {
    const tok = K.token(e);
    if (tok == null) return;
    if (this.box) {
      const r = K.boxKey(this.box, tok, this.list);
      this.box = r.box;
      if (r.go != null) this.goto(r.go, cx);
      cx.stop_propagation();
      return cx.notify();
    }
    const id = K.resolve(tok, this.mode === "tree" ? K.TREE_KEYS : K.CHANGES_KEYS);
    if (!id) return;
    this.act(id, cx);
    cx.stop_propagation();
  }

  act(id, cx) {
    const n = this.list.length, N = Math.max(this.total, n), onScreen = Math.max(1, this.view[1] - this.view[0] + 1);
    const tips = this.marks.tips.map((m) => m.i), pushes = this.marks.pushes.map((m) => m.i);
    const slot = () => { const s = this.slotsNow; return s ? Math.max(1, Math.round(N / Math.max(1, s.count))) : 1; };
    const box = (kind) => { this.box = K.openBox(kind); cx.notify(); };
    switch (id) {
      case "close": return closePanel(this.mode);
      case "refresh": return this.refresh(cx);
      case "down": return this.goto(this.at + 1, cx, false);
      case "up": return this.goto(this.at - 1, cx, false);
      case "pageDown": return this.goto(M.page(this.at, onScreen, 1, n), cx);
      case "pageUp": return this.goto(M.page(this.at, onScreen, -1, n), cx);
      case "latest": return this.goto(0, cx);
      case "oldest": return this.goto(N - 1, cx);
      case "head": return this.goto(Math.max(0, this.list.findIndex((c) => c.refs.head)), cx);
      case "tipNext": return this.goto(M.step(tips, this.at, 1), cx);
      case "tipPrev": return this.goto(M.step(tips, this.at, -1), cx);
      case "pushNext": return this.goto(M.step(pushes, this.at, 1), cx);
      case "pushPrev": return this.goto(M.step(pushes, this.at, -1), cx);
      case "parent": return this.goto(K.parentIndex(this.list, this.at), cx);
      case "child": return this.goto(K.childIndex(this.list, this.at), cx);
      case "mapOlder": return this.goto(this.at + slot(), cx); // the map runs oldest -> newest
      case "mapNewer": return this.goto(this.at - slot(), cx);
      case "overview": this.zoom = "fit"; return cx.notify();
      case "zoom": this.zoom = this.zoom === "fit" ? "detail" : "fit"; this.followMap(); return cx.notify();
      case "center": return this.center(cx);
      case "more": return this.more(cx);
      case "open": return this.select(this.at, cx);
      case "details": if (this.detail) { this.detail = null; return cx.notify(); } return this.select(this.at, cx);
      case "branches": case "tags": case "merges": case "search": case "help": return box(id);
      case "allBranches": this.all = !this.all; return this.refresh(cx);
      case "parents": this.parents = !this.parents; return cx.notify();
    }
  }

  // `c`: the selection in the middle of the zoomed map and of the list.
  center(cx) {
    const N = Math.max(this.total, this.list.length), count = this.slotsNow?.count ?? N;
    if (this.zoom === "detail") this.mapStart = Math.max(0, Math.min(N - count, N - 1 - this.at - Math.floor(count / 2)));
    const row = this.commits?.[this.at];
    if (row != null) this.scroll?.scroll_to_item(row, "center");
    cx.notify();
  }

  followMap() {
    const N = Math.max(this.total, this.list.length);
    const s = M.slots({ n: N, width: this.mapWidth(), zoom: "detail", start: this.mapStart });
    this.mapStart = M.follow(this.mapStart, N - 1 - this.at, s.count, N);
  }

  more(cx) {
    const limit = M.limitFor(this.limit, this.limit, this.total);
    if (limit > this.limit) { this.limit = limit; this.refresh(cx); }
  }

  // ---- Git tree --------------------------------------------------------

  glyph(c) {
    if (c.refs.head) return "@";
    if (c.merge) return "+";
    if (c.root) return ">";
    if (c.refs.tags.length) return "$";
    return "o";
  }

  refBadges(refs, t) {
    const out = [];
    if (refs.head && refs.branch) out.push([`@${refs.branch}`, ink("head", t)]);
    else if (refs.detached) out.push(["@HEAD", ink("head", t)]);
    for (const b of refs.branches) if (b !== refs.branch) out.push([`[${b}]`, ink("branch", t)]);
    for (const r of refs.remotes) out.push([`{${r}}`, ink("remote", t)]);
    for (const g of refs.tags) out.push([`<${g}>`, ink("tag", t)]);
    const shown = out.slice(0, 3);
    if (out.length > 3) shown.push([`+${out.length - 3}`, t.dim]);
    return shown.map(([text, color], i) => div().flex_none().text_color(color).child(text));
  }

  treeRow(row, index, t) {
    // Depth by commit, out of the whole history (as the miner's shaft).
    const depth = STRATA_TEXTURE[G.stratum(this.rowCommit?.[index] ?? index, Math.max(this.total, this.list.length))];
    const c = row.commit, selected = c && this.commits[this.at] === index;
    const graph = h_flex().flex_none().children(G.graphRuns(row.graph).map((r) => {
      if (r.kind !== "node") return div().flex_none().text_color(laneInk(r.lane, t)).child(r.text);
      const g = this.glyph(c);
      return div().flex_none().text_color(c.refs.head ? ink("head", t) : c.merge ? ink("merge", t) : laneInk(r.lane, t)).child(g);
    }));
    const el = h_flex().id(`row-${index}`).h(ROW).flex_none().gap(6).px(2).items_center()
      .child(div().flex_none().w(16).text_color(ink(depth.role, t)).child(depth.ch.repeat(2)))
      .child(graph);
    if (!c) return el;
    return el.when(selected, (e) => e.bg(t.selected)).hover((x) => x.bg(t.hover))
      .on_click((_e, cx) => this.select(this.commits.indexOf(index), cx))
      .child(div().flex_none().text_color(t.dim).child(c.short))
      .when(c.merge || this.parents, (e) => e.child(div().flex_none().text_color(ink("merge", t)).child(`<- ${c.parents.map((p) => p.slice(0, 7)).join(" ") || "root"}`)))
      .children(this.refBadges(c.refs, t))
      .child(div().flex_1().min_w(0).truncate().text_color(c.refs.head ? t.foreground : t.muted).child(c.subject))
      .child(div().flex_none().text_color(t.dim).child(c.author.split(" ")[0]))
      .child(div().flex_none().w(28).text_color(t.dim).child(G.age(c.at)));
  }

  tree(t, s) {
    const list = div().flex_1().min_w(0).h_full().relative()
      .child(v_virtual_list("git-rows", this.rows.length, ROW, (i) => this.rows[i].commit?.hash ?? `g${i}`,
        (range) => this.rows.slice(range.start, range.end).map((row, k) => this.treeRow(row, range.start + k, t)))
        .when(Boolean(this.scroll), (l) => l.track_scroll(this.scroll)).size_full())
      .child(Scrollbar.vertical("git-rows").absolute().inset_0());
    const legend = h_flex().flex_none().gap(12).text_size(11).text_color(t.dim)
      .child(div().text_color(ink("head", t)).child("@ you (HEAD)"))
      .child("o commit")
      .child(div().text_color(ink("merge", t)).child("+ merge door <- parents"))
      .child(div().text_color(ink("tag", t)).child("$ tag loot"))
      .child("> root stairs")
      .child(div().text_color(ink("grass", t)).child("\"\" surface"))
      .child(div().text_color(ink("lava", t)).child("~~ oldest"))
      .child("^ pushed")
      .child(div().flex_1())
      .child(`${this.list.length}${this.total > this.list.length ? ` of ${this.total}` : ""} commits`);
    const keys = div().flex_none().text_size(11).text_color(t.dim).truncate()
      .child(this.box ? "type to filter  ↑↓ choose  ⏎ go  Esc close the box"
        : "j/k move  n/N branch  u/U push  </> parent/child  g latest  h HEAD  o overview  z zoom  c centre  b t + lists  / search  ⏎ d details  ? all keys  Esc close");
    return v_flex().flex_1().min_h(0).gap(6)
      .when(Boolean(this.box), (el) => el.child(this.boxView(t)))
      .when(this.list.length > 0, (el) => el.child(this.minimap(t)))
      .child(h_flex().flex_1().min_h(0).gap(10)
        .child(this.rows.length ? list : div().flex_1().text_color(t.dim).child(this.loading ? "  digging..." : this.root ? "  no commits yet" : ""))
        .when(Boolean(this.detail), (el) => el.child(this.detailView(t, s))))
      .child(legend)
      .child(keys);
  }

  // The b / t / + list, the / search or the ? help, above the map.
  boxView(t) {
    const b = this.box;
    const frame = v_flex().id("git-box").flex_none().gap(2).p(6).border(1).border_color(ink("bold", t)).bg(t.popover);
    const title = h_flex().gap(8).child(div().flex_none().text_color(ink("bold", t)).child(b.title)).child(div().flex_1())
      .child(div().flex_none().text_size(11).text_color(t.dim).child(b.kind === "help" ? "? or Esc to close" : "⏎ go   Esc close"));
    if (b.kind === "help") {
      const cols = K.helpSections(K.TREE_KEYS).map((sec) => v_flex().flex_none().w(250).gap(1)
        .child(div().text_color(t.muted).child(`== ${sec.title}`))
        .children(sec.lines.map((l) => h_flex().gap(6)
          .child(div().flex_none().w(78).text_color(ink("bold", t)).child(l.keys))
          .child(div().flex_1().min_w(0).truncate().child(l.label)))));
      return frame.child(title).child(h_flex().gap(16).items_start().children(cols))
        .child(div().text_size(11).text_color(t.dim).child("click / drag / wheel on the map also moves. These keys only work while this panel has focus."));
    }
    const items = K.boxItems(b, this.list), MAX = 10;
    const from = Math.max(0, Math.min(b.sel - Math.floor(MAX / 2), items.length - MAX));
    const color = { branch: ink("branch", t), remote: ink("remote", t), tag: ink("tag", t), merge: ink("merge", t), commit: t.foreground };
    const rows = items.slice(from, from + MAX).map((e, k) => {
      const on = from + k === b.sel;
      return h_flex().id(`box-${from + k}`).gap(8).px(4).when(on, (x) => x.bg(t.selected)).hover((x) => x.bg(t.hover))
        .on_click((_e, cx) => { this.box = null; this.goto(e.i, cx); })
        .child(div().flex_none().text_color(on ? ink("bold", t) : t.dim).child(on ? ">" : " "))
        .child(div().flex_1().min_w(0).truncate().text_color(color[e.kind] ?? t.foreground).child(e.label))
        .child(div().flex_none().text_color(t.dim).child(`#${e.i + 1}`));
    });
    return frame.child(title)
      .child(h_flex().gap(4).child(div().flex_none().text_color(t.dim).child(b.kind === "search" ? "/" : "filter:")).child(div().flex_1().child(`${b.query}_`)))
      .children(rows.length ? rows : [div().text_color(t.dim).child(b.query ? "  nothing matches (only loaded commits are searched)" : b.kind === "search" ? "  type a hash, words or an author" : "  none")])
      .when(items.length > MAX, (el) => el.child(div().text_size(11).text_color(t.dim).child(`${b.sel + 1}/${items.length}`)));
  }

  // ---- Minimap -----------------------------------------------------------

  mapWidth() { return Math.max(10, this.cols - LABEL - SHAFT - FX - 4); }

  // The minimap block: a nav line, then [shaft | lane labels | map | event box].
  minimap(t) {
    const n = this.list.length, N = Math.max(this.total, n), L = this.layout;
    const s = M.slots({ n: N, width: this.mapWidth(), zoom: this.zoom, start: this.mapStart });
    this.slotsNow = s;
    const key = `${n}:${N}:${s.zoom}:${s.start}:${s.count}:${this.at}:${this.view}`;
    if (this.grid?.key !== key) this.grid = { key, ...M.mapGrid(this.list, L, s, { sel: this.at, view: this.view, total: N }) };
    const g = this.grid, H = Math.max(5, L.lanes + 1);
    const chars = s.count * s.scale;
    // Rows of text drawn as runs of one role (and in / out of the viewport box).
    const runs = (text, roleAt, lane, y) => {
      const out = [];
      for (let x = 0; x < text.length; x++) {
        const role = roleAt(x), on = g.inView[x], last = out[out.length - 1];
        if (last && last.role === role && last.on === on) last.text += text[x];
        else out.push({ role, on, text: text[x] });
      }
      return h_flex().id(`map-row-${y}`).flex_none().children(out.map((r, i) => div().flex_none()
        .text_color(r.role === "lane" ? laneInk(lane, t) : r.role === "unexplored" ? t.dim : r.role === "ruler" ? t.dim : r.role === "view" ? ink("bold", t) : r.role === "sel" ? ink("head", t) : r.role ? ink(r.role, t) : t.dim)
        .when(r.on, (e) => e.bg(t.selected)).child(r.text)));
    };
    const mapRows = [];
    for (let y = 0; y < H; y++) {
      if (y < L.lanes) mapRows.push(runs(g.rows[y].text, (x) => g.rows[y].roles[x], y, y));
      else if (y === L.lanes) mapRows.push(runs(g.ruler, (x) => (g.ruler[x] === "*" ? "sel" : g.ruler[x] === "=" ? "view" : "ruler"), 0, y));
      else mapRows.push(div().flex_none().child(" "));
    }
    // Pointer: click jumps, drag scrubs, wheel steps one slot a notch.
    const at = (e) => {
      const p = e.local_position, b = e.bounds;
      if (!p || !b?.width || !b?.height) return null;
      const y = Math.floor((p.y / b.height) * H);
      return M.pick(s, L, { char: Math.floor((p.x / b.width) * chars), lane: y < L.lanes ? y : -1, total: N });
    };
    const map = v_flex().id("minimap").flex_none().children(mapRows)
      .on_mouse_down("left", (e, cx) => { const i = at(e); this.drag = true; if (i != null) this.goto(i, cx); cx.stop_propagation(); })
      .on_mouse_up("left", () => { this.drag = false; })
      .on_window_mouse_move((e, cx) => {
        if (!this.drag) return;
        if (e.pressed_button !== "left") { this.drag = false; return; }
        const i = at(e);
        if (i != null && i !== this.at && i < n) this.goto(i, cx);
      })
      .on_scroll_wheel((e, cx) => {
        const d = (e.delta_lines?.y || e.delta_lines?.x) ? -(e.delta_lines.y || e.delta_lines.x) : -(e.delta.y || e.delta.x) / ROW;
        this.wheel = (this.wheel ?? 0) + d;
        const steps = Math.trunc(this.wheel);
        if (!steps) return;
        this.wheel -= steps;
        const per = Math.max(1, Math.round(N / Math.max(1, s.count)));
        this.goto(this.at + steps * per, cx); // wheel down: older
      });
    // Lane labels: click jumps to the lane's newest branch tip.
    const labels = v_flex().flex_none().w(LABEL * CHAR).children(Array.from({ length: H }, (_, y) => {
      if (y === L.lanes) return div().flex_none().text_color(t.dim).child(s.zoom === "fit" ? (s.scale === 1 ? `1:${Math.round(N / s.count)}` : "all") : "detail");
      if (y > L.lanes) return div().flex_none().child(" ");
      const tip = Math.min(this.list.length - 1, ...L.chains.filter((c) => c.lane === y).map((c) => c.tip));
      return div().id(`lane-${y}`).flex_none().truncate().text_color(laneInk(y, t)).hover((x) => x.text_color(t.foreground))
        .on_click((_e, cx) => this.goto(tip, cx)).child(L.labels[y] || "~");
    }));
    return v_flex().id("minimap-block").flex_none().gap(2)
      .child(this.navLine(t, n, N))
      .child(h_flex().flex_none().gap(8).items_start()
        .child(this.shaftView(t, H, N))
        .child(labels)
        .child(map)
        .child(div().flex_1())
        .child(this.fxView(t, H)));
  }

  // [overview o] [zoom z] [latest g] [HEAD h]  tips: [main] [..]  pushes: {origin/main}  [more m]
  navLine(t, n, N) {
    const chip = (id, label, color, i) => div().id(id).flex_none().text_color(color).hover((x) => x.text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => this.goto(i, cx)).child(label);
    const tips = this.marks.tips, pushes = this.marks.pushes;
    return h_flex().id("map-nav").flex_none().gap(6).items_center().text_size(12).text_color(t.dim).overflow_hidden()
      .child(button("map-fit", `${this.zoom === "fit" ? "*" : ""}overview o`, (_e, cx) => { this.zoom = "fit"; cx.notify(); }, t, this.zoom === "fit" ? ink("bold", t) : t.muted))
      .child(button("map-zoom", `${this.zoom === "detail" ? "*" : ""}zoom z`, (_e, cx) => { this.zoom = "detail"; this.followMap(); cx.notify(); }, t, this.zoom === "detail" ? ink("bold", t) : t.muted))
      .child(button("map-latest", "latest g", (_e, cx) => this.goto(0, cx), t))
      .child(button("map-head", "HEAD h", (_e, cx) => this.goto(Math.max(0, this.list.findIndex((c) => c.refs.head)), cx), t))
      .child(div().flex_none().child("tips n/N:"))
      .children(tips.slice(0, 6).map((m, k) => chip(`tip-${k}`, `[${m.name}]`, this.at === m.i ? ink("head", t) : laneInk(this.layout.lane[m.i], t), m.i)))
      .when(tips.length > 6, (el) => el.child(div().flex_none().child(`+${tips.length - 6}`)))
      .child(div().flex_none().child("pushes u/U:"))
      .when(!pushes.length, (el) => el.child(div().flex_none().child("none")))
      .children(pushes.slice(0, 4).map((m, k) => chip(`push-${k}`, `{${m.name}}`, this.at === m.i ? ink("head", t) : ink("remote", t), m.i)))
      .when(pushes.length > 4, (el) => el.child(div().flex_none().child(`+${pushes.length - 4}`)))
      .child(div().flex_1())
      .when(N > n, (el) => el.child(button("map-more", `${n}/${N} more m`, (_e, cx) => this.more(cx), t)));
  }

  // The mine shaft: Terraria strata top to bottom, the miner at the
  // selection's depth (swinging his pick for a moment after a move).
  shaftView(t, H, N) {
    const m = M.miner(this.at, N, H), dig = animations() && Date.now() < this.dig;
    return v_flex().id("shaft").flex_none().w(SHAFT * CHAR).children(M.shaft(H).map((band, y) => {
      const tex = STRATA_TEXTURE[band], row = h_flex().id(`shaft-${y}`).flex_none();
      if (y !== m.row) return row.child(div().flex_none().text_color(ink(tex.role, t)).child(tex.ch.repeat(SHAFT)));
      const pick = M.sprite("miner", dig)[0];
      const guy = div().id("miner").flex_none().text_color(ink("head", t)).child(pick.frames ? pick.frames[0] : pick.still);
      return row.child(div().flex_none().text_color(ink(tex.role, t)).child(tex.ch))
        .child(pick.frames ? guy.frames(pick.frames, 120) : guy)
        .child(div().flex_none().text_color(ink(tex.role, t)).child(tex.ch));
    }));
  }

  // What the selection holds: a door (merge) and/or a chest (tag), opening
  // once on arrival, plus a caption with its depth.
  fxView(t, H) {
    const c = this.list[this.at];
    const kinds = M.events(c), N = Math.max(this.total, this.list.length);
    const playing = animations() && this.fx?.hash === c?.hash && Date.now() < this.fx.until;
    const art = h_flex().flex_none().gap(1).children(kinds.map((kind) => v_flex().flex_none()
      .text_color(kind === "door" ? ink("merge", t) : ink("loot", t))
      .children(M.sprite(kind, playing).map((r, y) => r.frames
        ? div().id(`fx-${kind}-${y}`).flex_none().frames(r.frames, FX_MS).child(r.frames[0])
        : div().flex_none().child(r.still)))));
    const caption = [
      ...(c?.merge ? [[`door: merge of ${c.parents.length}`, ink("merge", t)]] : []),
      ...(c?.refs.tags.length ? [[`chest: <${c.refs.tags[0]}>`, ink("tag", t)]] : []),
      [`depth: ${M.miner(this.at, N, 5).stratum} ${this.at + 1}/${N}`, t.dim],
    ];
    return v_flex().id("fx").flex_none().w(FX * CHAR).overflow_hidden()
      .when(kinds.length > 0, (el) => el.child(art))
      .children(caption.map(([text, color]) => div().flex_none().truncate().text_size(11).text_color(color).child(text)));
  }

  detailView(t, s) {
    const d = this.detail;
    const box = v_flex().id("detail").w(420).flex_none().h_full().gap(4).p(8).border(1).border_color(t.border).overflow_y_scrollbar();
    if (d.error) return box.child(div().text_color(ink("conflict", t)).child(d.error));
    const jump = (hash) => {
      const i = this.commits.findIndex((ri) => this.rows[ri].commit.hash === hash);
      return div().id(`parent-${hash}`).flex_none().text_color(ink("merge", t)).hover((x) => x.text_color(t.foreground))
        .on_click((_e, cx) => { if (i >= 0) this.select(i, cx); }).child(hash.slice(0, 7));
    };
    const max = Math.max(1, ...d.files.map((f) => f.add + f.del));
    return box
      .child(h_flex().gap(6).child(div().text_color(ink("bold", t)).child(d.hash.slice(0, 10))).child(div().flex_1()).child(button("detail-close", "x", (_e, cx) => { this.detail = null; cx.notify(); }, t)))
      .child(div().whitespace_normal().text_color(t.foreground).child(d.subject))
      .when(Boolean(d.body), (el) => el.child(div().whitespace_normal().text_size(12).text_color(t.muted).child(d.body.slice(0, 600))))
      .child(div().text_color(t.dim).child(`${d.author} · ${new Date(d.at * 1000).toLocaleString()}`))
      .child(h_flex().gap(6).text_color(t.dim).child(d.parents.length > 1 ? "merge of" : d.parents.length ? "parent" : "root commit").children(d.parents.map(jump)))
      .child(rule(`${d.files.length} files  +${d.add} -${d.del}${d.parents.length > 1 ? "  (vs first parent)" : ""}`, t))
      .children(d.files.slice(0, 200).map((f, i) => {
        const bar = G.statBar(f.add, f.del, 14, max);
        return h_flex().id(`stat-${i}`).gap(6).text_size(12)
          .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(f.path))
          .child(div().flex_none().text_color(t.dim).child(f.binary ? "bin" : String(f.add + f.del).padStart(4)))
          .child(div().flex_none().w(110).child(h_flex().child(div().text_color(ink("added", t)).child(bar.plus)).child(div().text_color(ink("removed", t)).child(bar.minus))));
      }));
  }

  // ---- Changes ---------------------------------------------------------

  changes(t, s) {
    const st = this.status;
    if (!st) return div().flex_1().text_color(t.dim).child(this.loading ? "  looking..." : "");
    const groups = [
      ["staged", st.staged, this.stats?.staged, ink("staged", t)],
      ["unstaged", st.unstaged, this.stats?.unstaged, ink("unstaged", t)],
      ["untracked", st.untracked, null, ink("untracked", t)],
      ["conflicts", st.conflicts, null, ink("conflict", t)],
    ].filter(([, list]) => list.length);
    const all = groups.flatMap(([, list, stats]) => list.map((f) => stats?.[f.path] ?? { add: 0, del: 0 }));
    const max = Math.max(1, ...all.map((x) => x.add + x.del));
    const add = all.reduce((n, x) => n + x.add, 0), del = all.reduce((n, x) => n + x.del, 0);
    const files = groups.reduce((n, [, list]) => n + list.length, 0);
    const line = (f, stats, color, key) => {
      const n = stats?.[f.path], bar = n ? G.statBar(n.add, n.del, 20, max) : null;
      const parts = f.path.split("/"), name = parts.pop();
      return h_flex().id(`f-${key}-${f.path}`).h(ROW).flex_none().gap(8).px(4).items_center().hover((x) => x.bg(t.hover))
        .child(div().w(16).flex_none().text_color(color).child(f.code))
        .child(h_flex().flex_1().min_w(0).child(div().min_w(0).truncate().text_color(t.dim).child(parts.length ? parts.join("/") + "/" : "")).child(div().flex_none().text_color(t.foreground).child(name)))
        .when(Boolean(f.from), (e) => e.child(div().flex_none().text_color(t.dim).child(`<- ${f.from}`)))
        .child(div().w(48).flex_none().text_color(ink("added", t)).child(n?.binary ? "bin" : n ? `+${n.add}` : ""))
        .child(div().w(48).flex_none().text_color(ink("removed", t)).child(n && !n.binary ? `-${n.del}` : ""))
        .child(h_flex().w(160).flex_none().child(div().text_color(ink("added", t)).child(bar?.plus ?? "")).child(div().text_color(ink("removed", t)).child(bar?.minus ?? "")));
    };
    return v_flex().flex_1().min_h(0).gap(6)
      .child(v_flex().id("changes-list").flex_1().min_h(0).gap(2).overflow_y_scrollbar()
        .when(!files, (el) => el.child(div().text_color(t.dim).child("  nothing to commit, working tree clean")))
        .children(groups.flatMap(([label, list, stats, color]) => [
          rule(`${label} (${list.length})`, t, color),
          ...list.map((f) => line(f, stats, color, label)),
        ])))
      .child(h_flex().flex_none().gap(8).text_color(t.dim)
        .child(`${s.h}${s.h} ${files} file${files === 1 ? "" : "s"}`)
        .child(div().text_color(ink("added", t)).child(`+${add}`))
        .child(div().text_color(ink("removed", t)).child(`-${del}`))
        .when(Boolean(st.upstream), (el) => el.child(`${s.v} ${st.upstream} ahead ${st.ahead} behind ${st.behind}`))
        .child(div().flex_1())
        .child("r refresh  Esc close"));
  }
}
