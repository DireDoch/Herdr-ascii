// What we ask git, and how its answers read: pure, no herdr imports, node-tested.
// Every command only reads, whatever the person's git settings. Answers are split on
// NUL and \x1f, so any file name, branch or message is safe.

// Reads that write nothing under .git (no index refresh, no lock, no fsmonitor
// cookie): a watch on .git would otherwise see our own reads and loop.
export const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false", "-c", "color.ui=never"];
// Exact file names (no wildcards), and no program of the person's run for a diff.
const EXACT = [...READ, "--literal-pathspecs"];
const PATCH = ["--no-color", "--no-ext-diff", "--no-textconv", "--submodule=short", "-M", "-p", "-U3", "--inter-hunk-context=0"];

const US = "\x1f";
const fields = (text) => text.split("\0").filter(Boolean).map((line) => line.replace(/^\n/, "").split(US));

// ---- history ----

// skip: go on after that many commits. tips: more commits to start from (older stashes,
// which no ref points at).
export function historyArgs({ all = true, limit = 300, skip = 0, tips = [] } = {}) {
  return [...READ, "log", "-z", "--date-order", "--no-show-signature", "--decorate=full", `-n${limit}`, ...(skip ? [`--skip=${skip}`] : []), "--format=%H%x1f%P%x1f%D%x1f%an%x1f%at%x1f%s", ...(all ? ["--all", ...tips] : []), "--"];
}
// -> [{ hash, parents, grafted, refs, author, at, subject }], newest first.
// grafted: a shallow clone stops here; the commit has parents, but not on this disk.
export function parseHistory(text) {
  return fields(text).map(([hash, parents, names, author, at, ...subject]) => {
    const { grafted, refs } = names ? parseNames(names) : PLAIN;
    return { hash, parents: parents ? parents.split(" ") : [], grafted, refs, author, at: Number(at), subject: subject.join(US) };
  });
}
// Most commits have no name: they share this one. On a long history, one set of empty
// lists per commit makes the script engine stop long enough to miss a frame.
const PLAIN = parseNames("");
// The full ref names next to a commit; other: neither branch nor tag (refs/pull/...).
function parseNames(names) {
  let grafted = false;
  const out = { head: false, branch: null, branches: [], remotes: [], tags: [], stash: false, other: [] };
  for (let name of names.split(", ").filter(Boolean)) {
    if (name === "grafted") { grafted = true; continue; }
    if (name === "replaced") continue;
    if (name === "HEAD") { out.head = true; continue; }
    if (name.startsWith("HEAD -> ")) { out.head = true; name = name.slice(8); out.branch = name.replace("refs/heads/", ""); }
    name = name.replace(/^tag: /, "");
    const [, kind, short] = /^refs\/(heads|remotes|tags)\/(.+)$/.exec(name) ?? [];
    if (kind === "heads") out.branches.push(short);
    else if (kind === "tags") out.tags.push(short);
    else if (kind === "remotes") { if (!short.endsWith("/HEAD")) out.remotes.push(short); } // repeats the remote's main branch
    else if (name === "refs/stash") out.stash = true;
    else out.other.push(name);
  }
  return { grafted, refs: out };
}

// ---- work tree ----

export const statusArgs = () => [...READ, "status", "--porcelain=v1", "-z", "--branch", "--untracked-files=all"];
// git status --porcelain=v1 -z --branch -> { branch, upstream, gone, ahead, behind, detached, unborn, staged, unstaged, untracked, conflicts }
export function parseStatus(text) {
  const out = { branch: null, upstream: null, ahead: 0, behind: 0, detached: false, unborn: false, gone: false, staged: [], unstaged: [], untracked: [], conflicts: [] };
  const entries = text.split("\0");
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e) continue;
    if (e.startsWith("## ")) {
      const head = e.slice(3);
      const m = /^(.*?)(?:\.\.\.(\S+))?(?: \[(.*)\])?$/.exec(head);
      const name = m?.[1] ?? head;
      if (name.startsWith("HEAD (no branch)")) out.detached = true;
      else out.branch = name.replace(/^No commits yet on /, "");
      out.unborn = name.startsWith("No commits yet on ");
      out.gone = m?.[3] === "gone";
      out.upstream = m?.[2] ?? null;
      for (const part of (m?.[3] ?? "").split(", ")) {
        const a = /^ahead (\d+)/.exec(part), b = /^behind (\d+)/.exec(part);
        if (a) out.ahead = +a[1];
        if (b) out.behind = +b[1];
      }
      continue;
    }
    const x = e[0], y = e[1], path = e.slice(3);
    // A rename/copy carries its old path as the next entry.
    let from = null;
    if ("RC".includes(x) || "RC".includes(y)) from = entries[++i] ?? null;
    if (x === "?" && y === "?") { out.untracked.push({ path, code: "?" }); continue; }
    if (x === "!" ) continue;
    if (x === "U" || y === "U" || (x === "A" && y === "A") || (x === "D" && y === "D")) { out.conflicts.push({ path, code: "U" }); continue; }
    if (x !== " ") out.staged.push({ path, code: x, from: "RC".includes(x) ? from : null });
    if (y !== " ") out.unstaged.push({ path, code: y, ...("RC".includes(y) ? { from } : {}) });
  }
  return out;
}

// Added and removed lines of every changed file, staged or not.
export const changesArgs = ({ staged }) => [...READ, "diff", ...(staged ? ["--cached"] : []), "--no-ext-diff", "--no-textconv", "-M", "--numstat", "-z"];
// git diff --numstat -z -> { path: { add, del, binary } }
// With -z a rename is "a\td\t\0old\0new\0"; plain entries are "a\td\tpath\0".
export function parseNumstat(text) {
  const out = {};
  const parts = text.split("\0");
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p) continue;
    const m = /^(-|\d+)\t(-|\d+)\t(.*)$/s.exec(p);
    if (!m) continue;
    let path = m[3];
    if (path === "") { i += 2; path = parts[i] ?? ""; }
    out[path] = { add: m[1] === "-" ? 0 : +m[1], del: m[2] === "-" ? 0 : +m[2], binary: m[1] === "-" };
  }
  return out;
}

// ---- one commit ----

export const messageArgs = (hash) => [...READ, "show", "-s", "--no-show-signature", "--format=%H%x1f%an%x1f%ae%x1f%at%x1f%cn%x1f%ct%x1f%s%x1f%b", hash, "--"];
export function parseMessage(text) {
  const [hash, author, email, at, committer, committed, subject, ...body] = text.split(US);
  return { hash, author, email, at: Number(at), committer, committed: Number(committed), subject, body: body.join(US).trim() };
}

// A commit against one of its parents; null compares a root commit with nothing. A
// grafted commit has nothing to be compared with: don't ask.
const between = (hash, parent) => (parent ? [parent, hash] : ["--root", "--no-commit-id", hash]);
export const filesArgs = (hash, parent) => [...READ, "diff-tree", "-r", "-M", "--no-ext-diff", "--no-textconv", "--raw", "--numstat", "-z", ...between(hash, parent), "--"];
// -> [{ path, from, code, add, del, binary }], code being git's letter (A M D R C T).
export function parseFiles(text) {
  const parts = text.split("\0"), files = [];
  let i = 0;
  for (; parts[i]?.startsWith(":"); i++) {
    const code = parts[i].split(" ")[4][0];
    const from = "RC".includes(code) ? parts[++i] : null;
    files.push({ path: parts[++i], from, code });
  }
  const counts = parseNumstat(parts.slice(i).join("\0"));
  return files.map((f) => ({ ...f, ...(counts[f.path] ?? { add: 0, del: 0, binary: false }) }));
}

// ---- one file's diff ----

const paths = ({ path, from }) => ["--", ...(from ? [from] : []), path];
export const commitDiffArgs = (hash, parent, file) => [...EXACT, "diff-tree", "-r", ...PATCH, ...between(hash, parent), ...paths(file)];
// kind: staged, unstaged, untracked, or conflict (against our side). git answers 1, not
// 0, for an untracked file: it is compared with nothing.
export function changeDiffArgs(kind, file) {
  if (kind === "untracked") return [...READ, "diff", ...PATCH, "--no-index", "--", "/dev/null", file.path];
  return [...EXACT, "diff", ...PATCH, ...({ staged: ["--cached"], conflict: ["--ours"] }[kind] ?? []), ...paths(file)];
}

export const DIFF_LIMIT = { chars: 1 << 20, lines: 5000 };
// -> { binary, tooBig, lines: [{ kind, old, new, text }] }, kind being hunk, same, add,
// del or note; old and new are line numbers. Past the limit there are no lines at all.
export function parseDiff(text) {
  const out = { binary: false, tooBig: text.length > DIFF_LIMIT.chars, lines: [] };
  if (out.tooBig) return out;
  let a = 0, b = 0, oldLeft = 0, newLeft = 0;
  for (const line of text.split("\n")) {
    const mark = line[0], rest = line.slice(1);
    // Inside a hunk its counts say what a line is, so "--- x" can be a removed line.
    if (oldLeft > 0 || newLeft > 0) {
      if (mark === "+") { out.lines.push({ kind: "add", old: null, new: b++, text: rest }); newLeft--; }
      else if (mark === "-") { out.lines.push({ kind: "del", old: a++, new: null, text: rest }); oldLeft--; }
      else if (mark === "\\") out.lines.push({ kind: "note", old: null, new: null, text: rest.trim() });
      else { out.lines.push({ kind: "same", old: a++, new: b++, text: rest }); oldLeft--; newLeft--; }
    } else if (mark === "\\") out.lines.push({ kind: "note", old: null, new: null, text: rest.trim() });
    else {
      const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (hunk) {
        a = +hunk[1]; oldLeft = +(hunk[2] ?? 1); b = +hunk[3]; newLeft = +(hunk[4] ?? 1);
        out.lines.push({ kind: "hunk", old: null, new: null, text: line });
      } else if (/^Binary files .* differ$/.test(line)) out.binary = true;
    }
    if (out.lines.length > DIFF_LIMIT.lines) return { ...out, tooBig: true, lines: [] };
  }
  return out;
}

// ---- branches, tags, stashes ----

export const refListArgs = () => [...READ, "for-each-ref", "--sort=-creatordate",
  "--format=%(refname)%1f%(objectname)%1f%(*objectname)%1f%(creatordate:unix)%1f%(HEAD)%1f%(upstream)%1f%(upstream:track,nobracket)%1f%(symref)%00", "refs/heads", "refs/remotes", "refs/tags"];
// -> { branches, remotes, tags }, newest first; hash is the commit, also for annotated tags.
export function parseRefList(text) {
  const out = { branches: [], remotes: [], tags: [] };
  for (const [name, object, target, at, head, upstream, track, symref] of fields(text)) {
    const [, kind, short] = /^refs\/(heads|remotes|tags)\/(.+)$/.exec(name) ?? [];
    const ref = { name: short, hash: target || object, at: Number(at) };
    if (kind === "tags") out.tags.push(ref);
    else if (kind === "remotes" && !symref) out.remotes.push(ref); // origin/HEAD points at another one
    else if (kind === "heads") out.branches.push({
      ...ref, current: head === "*", upstream: upstream ? upstream.replace(/^refs\/(heads|remotes)\//, "") : null,
      ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0), behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0), gone: track === "gone",
    });
  }
  return out;
}

export const stashArgs = () => [...READ, "stash", "list", "-z", "--no-show-signature", "--format=%H%x1f%gd%x1f%ct%x1f%gs"];
export const parseStashes = (text) => fields(text).map(([hash, , at, ...message], i) => ({ name: `stash@{${i}}`, hash, at: Number(at), text: message.join(US) }));

// ---- what is in progress ----

const MARKS = ["rebase-merge/msgnum", "rebase-merge/end", "rebase-merge/head-name", "rebase-apply/next", "rebase-apply/last", "rebase-apply/head-name",
  "MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "sequencer/todo", "BISECT_LOG"];
// First line of each file git leaves in its folder during an operation. grep rather
// than reading files, so it also works for a space on another machine.
export const progressCommand = (gitDir) => ["grep", ["-sHm1", "", ...MARKS.map((m) => `${gitDir}/${m}`)]];
export function parseProgress(text) {
  const at = {};
  for (const line of text.split("\n")) {
    const mark = MARKS.find((m) => line.includes(`/${m}:`));
    if (mark) at[mark] = line.slice(line.indexOf(`/${mark}:`) + mark.length + 2);
  }
  const out = [];
  for (const [dir, step, total] of [["rebase-merge", "msgnum", "end"], ["rebase-apply", "next", "last"]]) {
    const branch = at[`${dir}/head-name`];
    if (branch) out.push({ kind: "rebase", step: Number(at[`${dir}/${step}`] ?? 0), total: Number(at[`${dir}/${total}`] ?? 0), branch: branch.startsWith("refs/heads/") ? branch.slice(11) : null });
  }
  if (at.MERGE_HEAD) out.push({ kind: "merge" });
  // A rebase picks commits too: only one asked for on its own counts.
  const todo = at["sequencer/todo"] ?? "";
  if (!out.length && (at.CHERRY_PICK_HEAD || todo.startsWith("pick"))) out.push({ kind: "cherry-pick" });
  if (!out.length && (at.REVERT_HEAD || todo.startsWith("revert"))) out.push({ kind: "revert" });
  if (at.BISECT_LOG) out.push({ kind: "bisect" });
  return out;
}
// Everything worth a warning, most urgent first.
export function repoStates(status, progress) {
  return [...(status.conflicts.length ? [{ kind: "conflicts", count: status.conflicts.length }] : []), ...progress, ...(status.detached ? [{ kind: "detached" }] : [])];
}
