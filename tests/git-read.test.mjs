// What the Git environment reads, against real repositories in a temp folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as R from "../ascii/mods/ascii/git/read.js";
import { repo } from "./git-repo.mjs";

const ask = (r, args, cwd) => r.run(args, { cwd }).stdout;
const history = (r, cwd) => R.parseHistory(ask(r, R.historyArgs(), cwd));
const status = (r) => R.parseStatus(ask(r, R.statusArgs()));
const progress = (r, cwd = r.dir) => {
  const [cmd, args] = R.progressCommand(r.run(["rev-parse", "--absolute-git-dir"], { cwd }).stdout.trim());
  return R.parseProgress(r.run(args, { cmd }).stdout);
};
const kinds = (r) => R.repoStates(status(r), progress(r)).map((s) => s.kind);
function commit(r, message, files) {
  for (const [path, text] of Object.entries(files)) r.write(path, text);
  r.git("add", "-A");
  r.git("commit", "-q", "-m", message);
  return r.git("rev-parse", "HEAD");
}

test("history: names are told apart by git, not by how they look", (t) => {
  const r = repo(t);
  const first = commit(r, "one, \x02 é | two", { a: "1\n" });
  r.git("branch", "origin/lookalike"); // a local branch that looks remote
  r.git("tag", "v1"); r.git("tag", "-a", "-m", "x", "v1-notes");
  r.git("update-ref", "refs/remotes/my/fork/main", first); // a remote with a slash
  r.git("update-ref", "refs/pull/3/head", first);
  const [c] = history(r);
  assert.equal(c.subject, "one, \x02 é | two");
  assert.equal(c.author, "Ada");
  assert.deepEqual([c.parents, c.grafted], [[], false]);
  assert.equal(c.refs.head, true);
  assert.equal(c.refs.branch, "main");
  assert.deepEqual(c.refs.branches.sort(), ["main", "origin/lookalike"]);
  assert.deepEqual(c.refs.remotes, ["my/fork/main"]);
  assert.deepEqual(c.refs.tags.sort(), ["v1", "v1-notes"]);
  r.git("checkout", "-q", "--detach");
  assert.deepEqual([history(r)[0].refs.head, history(r)[0].refs.branch], [true, null]);
});

test("history: an empty repository, and a shallow clone's edge is not a root", (t) => {
  const r = repo(t);
  assert.deepEqual(history(r), []);
  assert.deepEqual([status(r).branch, status(r).unborn], ["main", true]);
  commit(r, "one", { a: "1\n" }); commit(r, "two", { a: "2\n" });
  r.run(["clone", "-q", "--depth", "1", `file://${r.dir}`, "shallow"], { cwd: r.base });
  const [c, ...rest] = history(r, join(r.base, "shallow"));
  assert.deepEqual([c.subject, c.parents, c.grafted, rest.length], ["two", [], true, 0]);
});

test("status: a file staged and changed again is in both lists; renames keep both names", (t) => {
  const r = repo(t);
  commit(r, "one", { "a b.txt": "1\n2\n3\n4\n", "old.txt": "x\ny\nz\n", "gone.txt": "g\n", "moved.txt": "p\nq\nr\n" });
  r.write("a b.txt", "1\n2\n3\nfour\n"); r.git("add", "a b.txt"); r.write("a b.txt", "1\n2\n3\nfour\nfive\n");
  r.git("mv", "old.txt", "new.txt");
  r.run(["-f", join(r.dir, "gone.txt")], { cmd: "rm" });
  r.run([join(r.dir, "moved.txt"), join(r.dir, "elsewhere.txt")], { cmd: "mv" }); r.git("add", "-N", "elsewhere.txt"); // renamed in the work tree only
  r.write("dir/ünï\ttab.txt", "u\n");
  const s = status(r);
  assert.deepEqual(s.staged.map((f) => [f.code, f.path, f.from]).sort(), [["M", "a b.txt", null], ["R", "new.txt", "old.txt"]]);
  assert.deepEqual(s.unstaged.map((f) => [f.code, f.path, f.from ?? null]).sort(), [["D", "gone.txt", null], ["M", "a b.txt", null], ["R", "elsewhere.txt", "moved.txt"]]);
  assert.deepEqual(s.untracked.map((f) => f.path), ["dir/ünï\ttab.txt"]);
  const staged = R.parseNumstat(ask(r, R.changesArgs({ staged: true }))), unstaged = R.parseNumstat(ask(r, R.changesArgs({ staged: false })));
  assert.deepEqual([staged["a b.txt"], unstaged["a b.txt"]], [{ add: 1, del: 1, binary: false }, { add: 1, del: 0, binary: false }]);
});

test("a commit: whole message, and files measured against the chosen parent", (t) => {
  const r = repo(t);
  const root = commit(r, "root", { "a.txt": "1\n", "long.txt": "1\n2\n3\n4\n5\n" });
  r.git("switch", "-q", "-c", "side"); const side = commit(r, "side", { "side.txt": "s\n" });
  r.git("switch", "-q", "main"); r.git("mv", "long.txt", "héhé.txt"); const main = commit(r, "main", { "bin": "\0\x01" });
  r.git("merge", "-q", "--no-ff", "-m", "Join\n\nWhy it was joined.\n\n- and how", "side");
  const [merge] = history(r);
  assert.deepEqual(merge.parents, [main, side]);
  const m = R.parseMessage(ask(r, R.messageArgs(merge.hash)));
  assert.deepEqual([m.hash, m.subject, m.body, m.email], [merge.hash, "Join", "Why it was joined.\n\n- and how", "ada@example.com"]);
  const files = (hash, parent) => R.parseFiles(ask(r, R.filesArgs(hash, parent)));
  assert.deepEqual(files(merge.hash, main), [{ path: "side.txt", from: null, code: "A", add: 1, del: 0, binary: false }]);
  assert.deepEqual(files(merge.hash, side), [
    { path: "bin", from: null, code: "A", add: 0, del: 0, binary: true },
    { path: "héhé.txt", from: "long.txt", code: "R", add: 0, del: 0, binary: false },
  ]);
  assert.deepEqual(files(root, null).map((f) => [f.code, f.path, f.add]), [["A", "a.txt", 1], ["A", "long.txt", 5]]);
});

test("a diff: line numbers on both sides, staged and unstaged kept apart", (t) => {
  const r = repo(t);
  const lines = Array.from({ length: 20 }, (_, i) => `${i + 1}`);
  const root = commit(r, "root", { "a*.txt": lines.join("\n") + "\n", "ab.txt": "other\n" });
  const second = commit(r, "second", { "a*.txt": lines.with(1, "-- two").with(17, "+++ b/x").join("\n"), "ab.txt": "changed\n" });
  const d = R.parseDiff(ask(r, R.commitDiffArgs(second, root, { path: "a*.txt" })));
  assert.deepEqual(d.lines.filter((l) => l.kind !== "same").map((l) => [l.kind, l.old, l.new, l.text]), [
    ["hunk", null, null, "@@ -1,5 +1,5 @@"], ["del", 2, null, "2"], ["add", null, 2, "-- two"],
    ["hunk", null, null, "@@ -15,6 +15,6 @@"], ["del", 18, null, "18"], ["add", null, 18, "+++ b/x"],
    ["del", 20, null, "20"], ["add", null, 20, "20"], ["note", null, null, "No newline at end of file"],
  ]);
  assert.deepEqual([d.binary, d.tooBig], [false, false]);
  assert.equal(R.parseDiff(ask(r, R.commitDiffArgs(root, null, { path: "ab.txt" }))).lines[1].text, "other");

  r.write("ab.txt", "staged\n"); r.git("add", "."); r.write("ab.txt", "unstaged\n"); r.write("new", "n\n");
  const changed = (kind, path) => R.parseDiff(ask(r, R.changeDiffArgs(kind, { path }))).lines.filter((l) => l.kind !== "hunk").map((l) => [l.kind, l.text]);
  assert.deepEqual(changed("staged", "ab.txt"), [["del", "changed"], ["add", "staged"]]);
  assert.deepEqual(changed("unstaged", "ab.txt"), [["del", "staged"], ["add", "unstaged"]]);
  assert.deepEqual(changed("untracked", "new"), [["add", "n"]]);
});

test("a diff that is binary or too big says so instead of showing part of it", (t) => {
  const r = repo(t);
  r.write("bin", "\0\x01"); r.write("many", "x\n".repeat(R.DIFF_LIMIT.lines + 1)); r.write("wide", "x".repeat(R.DIFF_LIMIT.chars)); r.write("fits", "x\n".repeat(R.DIFF_LIMIT.lines - 1));
  const d = (path) => { const x = R.parseDiff(ask(r, R.changeDiffArgs("untracked", { path }))); return [x.binary, x.tooBig, x.lines.length]; };
  assert.deepEqual(d("bin"), [true, false, 0]);
  assert.deepEqual(d("many"), [false, true, 0]);
  assert.deepEqual(d("wide"), [false, true, 0]);
  assert.deepEqual(d("fits"), [false, false, R.DIFF_LIMIT.lines]);
});

test("branches, tags and stashes, with the commit each one leads to", (t) => {
  const r = repo(t);
  const one = commit(r, "one", { a: "1\n" });
  r.git("tag", "-a", "-m", "notes", "v1"); r.git("tag", "light");
  r.run(["clone", "-q", "--bare", r.dir, "server.git"], { cwd: r.base });
  r.git("remote", "add", "origin", join(r.base, "server.git")); r.git("fetch", "-q"); r.git("remote", "set-head", "origin", "main");
  r.git("branch", "-q", "--set-upstream-to", "origin/main");
  const two = commit(r, "two", { a: "2\n" });
  r.git("branch", "lost"); r.git("config", "branch.lost.remote", "origin"); r.git("config", "branch.lost.merge", "refs/heads/deleted");
  const refs = R.parseRefList(ask(r, R.refListArgs()));
  assert.deepEqual(refs.branches.find((b) => b.name === "main"), { name: "main", hash: two, at: refs.branches[0].at, current: true, upstream: "origin/main", ahead: 1, behind: 0, gone: false });
  assert.equal(refs.branches.find((b) => b.name === "lost").gone, true);
  assert.deepEqual(refs.remotes.map((b) => [b.name, b.hash]), [["origin/main", one]]); // origin/HEAD only repeats it
  assert.deepEqual(refs.tags.map((x) => [x.name, x.hash]).sort(), [["light", one], ["v1", one]]);

  assert.deepEqual(R.parseStashes(ask(r, R.stashArgs())), []);
  r.write("a", "3\n"); r.git("stash", "push", "-q", "-m", "first: try"); r.write("a", "4\n"); r.git("stash", "-q");
  const stashes = R.parseStashes(ask(r, R.stashArgs()));
  assert.deepEqual(stashes.map((s) => [s.name, s.text]), [["stash@{0}", `WIP on main: ${two.slice(0, 7)} two`], ["stash@{1}", "On main: first: try"]]);
  assert.equal(stashes[0].hash, r.git("rev-parse", "stash@{0}"));
});

test("what is in progress: conflicts first, then the operation and how far it is", (t) => {
  const r = repo(t);
  commit(r, "one", { a: "1\n" });
  r.git("switch", "-q", "-c", "side"); commit(r, "side 1", { a: "side\n" }); commit(r, "side 2", { b: "b\n" });
  r.git("switch", "-q", "main"); const main = commit(r, "main", { a: "main\n" });
  assert.deepEqual(kinds(r), []);

  r.run(["merge", "side"]);
  assert.deepEqual(kinds(r), ["conflicts", "merge"]);
  assert.equal(status(r).conflicts[0].path, "a");
  assert.ok(R.parseDiff(ask(r, R.changeDiffArgs("conflict", { path: "a" }))).lines.some((l) => l.kind === "add" && l.text === "side"));
  r.git("merge", "--abort");

  r.run(["cherry-pick", "side~1"]);
  assert.deepEqual(kinds(r), ["conflicts", "cherry-pick"]);
  r.git("cherry-pick", "--abort");

  r.git("switch", "-q", "side"); r.run(["rebase", "main"]);
  assert.deepEqual(R.repoStates(status(r), progress(r)), [{ kind: "conflicts", count: 1 }, { kind: "rebase", step: 1, total: 2, branch: "side" }, { kind: "detached" }]);
  r.git("rebase", "--abort");
  r.run(["rebase", "--apply", "main"]);
  assert.deepEqual(progress(r), [{ kind: "rebase", step: 1, total: 2, branch: "side" }]);
  r.git("rebase", "--abort");

  r.git("switch", "-q", "main"); commit(r, "main 2", { a: "again\n" }); r.run(["revert", "--no-edit", main]);
  assert.deepEqual(kinds(r), ["conflicts", "revert"]);
  r.git("revert", "--abort");
  r.git("bisect", "start");
  assert.deepEqual(kinds(r), ["bisect"]);
  r.git("bisect", "reset");
  r.git("checkout", "-q", "--detach");
  assert.deepEqual(kinds(r), ["detached"]);
});

test("reading changes nothing under .git, even with a stale index", (t) => {
  const r = repo(t);
  const h = commit(r, "one", { a: "1\n" }); r.write("a", "1\n"); r.write("b", "2\n");
  const snap = (d = join(r.dir, ".git")) => readdirSync(d, { recursive: true }).map((f) => { const s = statSync(join(d, f)); return `${f} ${s.mtimeMs} ${s.isFile() ? readFileSync(join(d, f), "hex") : ""}`; }).sort();
  const before = snap();
  for (const args of [R.historyArgs(), R.statusArgs(), R.changesArgs({ staged: true }), R.changesArgs({ staged: false }), R.messageArgs(h), R.filesArgs(h, null), R.commitDiffArgs(h, null, { path: "a" }),
    R.changeDiffArgs("staged", { path: "a" }), R.changeDiffArgs("unstaged", { path: "a" }), R.refListArgs(), R.stashArgs()]) assert.equal(r.run(args).code, 0, args.join(" "));
  progress(r);
  assert.deepEqual(snap(), before);
});

test("the person's own git settings don't change what is read", (t) => {
  const r = repo(t);
  const root = commit(r, "one", { "é.txt": "1\n" }), two = commit(r, "two", { "é.txt": "2\n" });
  r.write("é.txt", "3\n"); r.write("new", "x\n");
  const read = () => [history(r), status(r), R.parseFiles(ask(r, R.filesArgs(two, root))), R.parseDiff(ask(r, R.commitDiffArgs(two, root, { path: "é.txt" }))),
    R.parseDiff(ask(r, R.changeDiffArgs("unstaged", { path: "é.txt" }))), R.parseNumstat(ask(r, R.changesArgs({ staged: false })))];
  const before = read();
  for (const [k, v] of Object.entries({ "color.ui": "always", "log.showSignature": "true", "log.decorate": "no", "diff.external": "false", "diff.noprefix": "true", "diff.context": "0", "status.showUntrackedFiles": "no",
    "status.relativePaths": "true", "core.quotePath": "false", "diff.wordRegex": ".", "log.date": "relative", "diff.interHunkContext": "9", "core.pager": "false" })) r.git("config", k, v);
  assert.deepEqual(read(), before);
});

test("a signed commit reads like any other when git is set to show signatures", (t) => {
  const r = repo(t);
  commit(r, "one", { a: "1\n" });
  const raw = r.run(["cat-file", "commit", "HEAD"]).stdout;
  const signed = raw.replace("\n\n", "\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n AAAA\n -----END PGP SIGNATURE-----\n\n");
  const hash = r.run(["hash-object", "-t", "commit", "-w", "--stdin"], { input: signed }).stdout.trim();
  r.git("update-ref", "refs/heads/main", hash);
  r.write("../gpg", "#!/bin/sh\necho 'gpg: Good signature' >&2\nexit 1\n"); r.run(["+x", join(r.base, "gpg")], { cmd: "chmod" });
  r.git("config", "gpg.program", join(r.base, "gpg")); r.git("config", "log.showSignature", "true");
  assert.match(r.git("log", "-1"), /Good signature/);
  assert.deepEqual(history(r).map((c) => [c.hash, c.subject]), [[hash, "one"]]);
  assert.equal(R.parseMessage(ask(r, R.messageArgs(hash))).hash, hash);
});

test("a commit picked by a rebase is part of the rebase, not a second operation", () => {
  const text = ["rebase-merge/msgnum:2", "rebase-merge/end:5", "rebase-merge/head-name:refs/heads/feat/a", "CHERRY_PICK_HEAD:abc"].map((l) => `/r/.git/${l}\n`).join("");
  assert.deepEqual(R.parseProgress(text), [{ kind: "rebase", step: 2, total: 5, branch: "feat/a" }]);
});
