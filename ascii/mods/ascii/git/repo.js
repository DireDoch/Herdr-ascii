// One repository, as the Git environment shows it: loads it, watches it, and keeps what
// was read. Only reads (git/read.js). It outlives the views that show it, and several may at
// once (a tab and an overlay): each calls attach(), then detach(), and every method gets the
// caller's cx. Work stops with the view that started it; the repository sees to the rest.
import { exec, watchFolder } from "herdr";
import * as R from "./read.js";
import { createGraph } from "./graph.js";

const TIMEOUT = 15000, FIRST = 300, SLICE = 1000, MOST = 20000;
const NO_REFS = { branches: [], remotes: [], tags: [] };

// A small cache: the oldest entry goes first.
class Kept extends Map {
  constructor(most) { super(); this.most = most; }
  keep(key, value) { this.delete(key); this.set(key, value); if (this.size > this.most) this.delete(this.keys().next().value); return value; }
}

export class Repo {
  constructor(cwd, on) {
    this.cwd = cwd; this.on = on ?? null;
    this.root = null; this.error = null; this.loaded = false; this.all = true;
    this.status = null; this.stats = {}; this.states = []; this.head = null;
    this.commits = []; this.graph = []; this.lanes = 1; this.ended = false;
    this.refs = NO_REFS; this.stashes = [];
    this.version = 0; // goes up when something above changed
    this.details = new Kept(100); this.diffs = new Kept(30);
    this.views = 0; this.turn = 0; // turn: the load under way, an older one's answer is dropped
    this.reset();
  }

  attach() { if (this.views++) this.dirty = true; else this.reset(); }
  // What the view leaving had started (a load, the watches) ends with it: the others start anew.
  detach() { this.views = Math.max(0, this.views - 1); this.reset(); }
  reset() { this.turn++; this.loading = false; this.growing = null; this.dirty = true; this.last = 0; this.unwatch(); }
  unwatch() { this.watches = null; for (const w of this.pending ?? []) w.cancel(); this.pending = new Set(); }

  git(args) { return exec("git", args, { cwd: this.root ?? this.cwd, on: this.on, timeout: TIMEOUT }); }
  async read(args, parse) {
    const r = await this.git(args);
    if (r.code !== 0) throw new Error(r.stderr.trim() || `git answered ${r.code}`);
    return parse(r.stdout);
  }

  // Time to look again? When the folder changed, at most every 1.5 s; else every 15 s.
  due(now = Date.now()) { return !this.loading && now - this.last >= (this.dirty ? 1500 : 15000); }

  // Everything but details and diffs. `done(cx, changed)` runs after each load.
  load(cx, done) {
    if (this.loading) { this.dirty = true; return; }
    this.loading = true; this.dirty = false; this.last = Date.now();
    const turn = ++this.turn, old = () => turn !== this.turn;
    cx.spawn(async (cx) => {
      let changed = false;
      try {
        changed = await this.look(cx, old);
        if (old()) return;
        if (this.error) { this.error = null; changed = true; }
      } catch (e) {
        if (old()) return;
        const error = String(e?.message ?? e);
        changed = error !== this.error; this.error = error;
      }
      this.loading = false; this.loaded = true;
      if (changed) this.version++;
      done(cx, changed);
    });
  }

  // old(): has another load taken over? Then nothing of this one is kept.
  async look(cx, old) {
    const top = await exec("git", [...R.READ, "rev-parse", "--show-toplevel", "--absolute-git-dir", "--git-common-dir"], { cwd: this.cwd, on: this.on, timeout: TIMEOUT });
    if (old()) return false;
    if (top.code !== 0) { this.root = null; this.seen = this.past = null; this.status = null; this.states = []; this.head = null; this.commits = []; this.graph = []; this.measure(); throw new Error(/not a git repo/i.test(top.stderr) ? "Not a git repository" : top.stderr.trim()); }
    const [root, gitDir, common] = top.stdout.trim().split("\n");
    this.root = root;
    // A linked worktree keeps its refs in the main repository's folder.
    if (!this.on) this.watch([root, gitDir, common.startsWith("/") ? common : gitDir], cx);
    const [grep, args] = R.progressCommand(gitDir);
    const answers = await Promise.all([
      this.git(R.statusArgs()), this.git(R.changesArgs({ staged: true })), this.git(R.changesArgs({ staged: false })),
      exec(grep, args, { cwd: root, on: this.on, timeout: TIMEOUT }), this.git(R.refListArgs()), this.git(R.stashArgs()), this.git(R.messageArgs("HEAD")),
    ]);
    if (old()) return false;
    const [status, staged, unstaged, progress, refs, stashes, head] = answers.map((r) => r.stdout);
    for (const r of [answers[0], answers[4]]) if (r.code !== 0) throw new Error(r.stderr.trim());
    const now = answers.map((r) => r.stdout).join("\0\0");
    const past = this.pastKey(refs, stashes, answers[6].code === 0 ? head : "");
    if (now === this.seen && past === this.past) return false;
    if (now !== this.seen) {
      this.status = R.parseStatus(status);
      this.stats = { staged: R.parseNumstat(staged), unstaged: R.parseNumstat(unstaged) };
      this.states = R.repoStates(this.status, R.parseProgress(progress));
      this.refs = R.parseRefList(refs); this.stashes = R.parseStashes(stashes);
      this.head = answers[6].code === 0 ? R.parseMessage(head) : null; // null: no commit yet
    }
    if (past !== this.past) {
      const limit = Math.max(FIRST, this.commits.length);
      const commits = this.head ? await this.read(this.historyArgs({ limit }), R.parseHistory) : [];
      if (old()) return false;
      const graph = createGraph();
      this.graph = graph.append(commits); this.grow = graph;
      this.commits = commits; this.ended = commits.length < limit; this.past = past;
      this.measure();
    }
    this.seen = now;
    return true;
  }

  pastKey(refs, stashes, head) { return [this.all, refs, stashes, head].join("\0\0"); }
  historyArgs(more) { return R.historyArgs({ all: this.all, tips: this.stashes.map((s) => s.hash), ...more }); }
  measure() {
    this.lanes = this.graph.reduce((n, r) => Math.max(n, r.width), 1);
    this.at = new Map(this.commits.map((c, i) => [c.hash, i]));
  }
  indexOf(hash) { return this.at?.get(hash) ?? -1; }

  // Is there more history to load?
  goesOn() { return !this.ended && Boolean(this.grow) && this.commits.length < MOST; }
  // The next slice of history; asked twice, read once.
  more() {
    if (!this.goesOn()) return Promise.resolve();
    return (this.growing ??= this.slice().finally(() => { this.growing = null; }));
  }
  async slice() {
    const from = this.commits, past = this.past;
    const next = await this.read(this.historyArgs({ limit: SLICE, skip: from.length }), R.parseHistory);
    // If the history moved meanwhile, this slice doesn't continue ours: read it all again.
    const refs = await Promise.all([this.git(R.refListArgs()), this.git(R.stashArgs()), this.git(R.messageArgs("HEAD"))]);
    if (from !== this.commits || past !== this.past) return;
    if (this.pastKey(...refs.map((r) => r.stdout)) !== past) { this.dirty = true; return; }
    this.graph = [...this.graph, ...this.grow.append(next)];
    this.commits = [...from, ...next]; this.ended = next.length < SLICE;
    this.measure(); this.version++;
  }

  // Loads until that commit is there (null: until the end). -> its index, or -1.
  async reach(hash) {
    while (hash === null || this.indexOf(hash) < 0) {
      const before = this.commits;
      await this.more();
      if (this.commits === before) break;
    }
    return hash === null ? this.commits.length - 1 : this.indexOf(hash);
  }

  // A commit's message, and its files against one of its parents (by position).
  detailKey(commit, parent) { return `${commit.hash}:${commit.parents[parent] ?? ""}`; }
  async detail(commit, parent) {
    const key = this.detailKey(commit, parent);
    if (this.details.has(key)) return this.details.get(key);
    try {
      const [message, files] = await Promise.all([
        this.read(R.messageArgs(commit.hash), R.parseMessage),
        commit.grafted ? null : this.read(R.filesArgs(commit.hash, commit.parents[parent] ?? null), R.parseFiles),
      ]);
      return this.details.keep(key, { message, files });
    } catch (e) { return { error: String(e?.message ?? e) }; }
  }

  // One file's diff. want: { key, commit, parent, file } or { key, kind, file }.
  async diff(want) {
    if (want.commit && this.diffs.has(want.key)) return this.diffs.get(want.key);
    try {
      const r = await this.git(want.commit ? R.commitDiffArgs(want.commit.hash, want.commit.parents[want.parent] ?? null, want.file) : R.changeDiffArgs(want.kind, want.file));
      // 1 only says there are differences (an untracked file, against nothing).
      if (r.code !== 0 && !(want.kind === "untracked" && r.code === 1 && r.stdout)) throw new Error(r.stderr.trim() || `git answered ${r.code}`);
      const diff = R.parseDiff(r.stdout);
      // text: tells whether a file still being edited changed since the last look.
      return want.commit ? this.diffs.keep(want.key, diff) : { ...diff, text: diff.tooBig ? "" : r.stdout };
    } catch (e) { return { error: String(e?.message ?? e) }; }
  }

  watch(folders, cx) {
    const list = [...new Set(folders)].filter((f, _i, all) => !all.some((o) => o !== f && f.startsWith(`${o}/`)));
    if (this.watches?.join("\n") === list.join("\n")) return;
    this.unwatch();
    const mine = (this.watches = list);
    for (const folder of list) cx.spawn(async () => {
      try {
        while (this.watches === mine) {
          const wait = watchFolder(folder);
          this.pending.add(wait);
          const paths = await wait;
          this.pending.delete(wait);
          if (paths.length) this.dirty = true;
        }
      } catch { /* too many folders to watch: the 15 s look is enough */ }
    });
  }
}
