// Pure git parsing for the Changes and Git tree panels: no herdr imports, so
// tests/ can run it under node. Everything here turns git's text into rows.

// Reads that write nothing under .git (no index refresh, no lock, no fsmonitor
// cookie): a watch on .git would otherwise see our own reads and loop.
export const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false", "-c", "color.ui=never"];

const US = "\x1f";
// One line per graph row; commit rows carry these fields after the graph prefix.
export const LOG_FORMAT = ["", "%H", "%P", "%D", "%an", "%at", "%s"].join("%x1f");

export function logArgs({ all = true, limit = 300 } = {}) {
  return [...READ, "log", "--graph", "--date-order", "--decorate=short", "--color=never", `-n${limit}`, `--format=${LOG_FORMAT}`, ...(all ? ["--all"] : [])];
}

// "HEAD -> main, tag: v1, origin/main" -> { head, branches, remotes, tags }
// Remote-tracking refs look like "<remote>/<branch>"; pass the repo's remotes
// (`git remote`) to tell them from branches with a slash (claude/foo).
export function parseRefs(d, remotes = ["origin", "upstream"]) {
  const out = { head: false, detached: false, branch: null, branches: [], remotes: [], tags: [] };
  if (!d) return out;
  for (const raw of d.split(", ")) {
    const r = raw.trim();
    if (!r) continue;
    if (r === "HEAD") { out.head = true; out.detached = true; }
    else if (r.startsWith("HEAD -> ")) { out.head = true; out.branch = r.slice(8); out.branches.push(r.slice(8)); }
    else if (r.startsWith("tag: ")) out.tags.push(r.slice(5));
    else if (r.endsWith("/HEAD")) continue; // origin/HEAD repeats origin/main
    else if (remotes.some((m) => r.startsWith(m + "/"))) out.remotes.push(r);
    else out.branches.push(r);
  }
  return out;
}
// `git log --graph` output -> rows. A row is { graph, commit? }. graph is the
// lane prefix exactly as git drew it (trailing spaces trimmed), so nothing the
// plain command shows is lost; commit rows add the parsed fields.
export function parseGraph(text, remotes) {
  const rows = [];
  for (const line of text.split("\n")) {
    if (!line) continue;
    const i = line.indexOf(US);
    if (i < 0) { rows.push({ graph: line.replace(/\s+$/, "") }); continue; }
    const [, hash, parents, refs, author, at, ...subject] = line.slice(i).split(US);
    const p = parents ? parents.split(" ") : [];
    rows.push({
      graph: line.slice(0, i).replace(/\s+$/, ""),
      commit: {
        hash, short: hash.slice(0, 7), parents: p, merge: p.length > 1, root: p.length === 0,
        refs: parseRefs(refs, remotes), author, at: Number(at) || 0, subject: subject.join(US),
      },
    });
  }
  return rows;
}

// Lane index for a graph column: git draws one lane every two columns.
export const laneOf = (col) => col >> 1;

// Graph prefix -> runs of { text, lane, kind } where kind is "node" for the
// commit's `*`, "edge" for | / \ _ - ., "space" otherwise. Lanes color the edges.
export function graphRuns(graph) {
  const runs = [];
  for (let c = 0; c < graph.length; c++) {
    const ch = graph[c];
    const kind = ch === "*" ? "node" : ch === " " ? "space" : "edge";
    const lane = kind === "space" ? -1 : laneOf(ch === "/" ? c + 1 : ch === "\\" ? c - 1 : c);
    const last = runs[runs.length - 1];
    if (last && last.kind === kind && last.lane === lane && kind !== "node") last.text += ch;
    else runs.push({ text: ch, lane, kind });
  }
  return runs;
}

// "1234567890" seconds -> "3d", "5h", "2mo"... (relative to now, seconds)
export function age(at, now = Date.now() / 1000) {
  const s = Math.max(0, now - at);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d`;
  if (s < 86400 * 365) return `${Math.floor(s / 86400 / 30)}mo`;
  return `${Math.floor(s / 86400 / 365)}y`;
}

// Terraria-style depth: how deep a commit sits in history, by row position.
// surface (newest) -> dirt -> stone -> cavern -> underworld (the root commit's era).
export const STRATA = ["surface", "dirt", "stone", "cavern", "underworld"];
export function stratum(index, total) {
  if (total <= 1) return STRATA[0];
  return STRATA[Math.min(STRATA.length - 1, Math.floor((index / total) * STRATA.length))];
}

// git status --porcelain=v1 -z --branch -> { branch, upstream, ahead, behind, staged, unstaged, untracked, conflicts }
export function parseStatus(text) {
  const out = { branch: null, upstream: null, ahead: 0, behind: 0, detached: false, staged: [], unstaged: [], untracked: [], conflicts: [] };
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
    if (x === "R" || x === "C") from = entries[++i] ?? null;
    if (x === "?" && y === "?") { out.untracked.push({ path, code: "?" }); continue; }
    if (x === "!" ) continue;
    if (x === "U" || y === "U" || (x === "A" && y === "A") || (x === "D" && y === "D")) { out.conflicts.push({ path, code: "U" }); continue; }
    if (x !== " ") out.staged.push({ path, code: x, from });
    if (y !== " ") out.unstaged.push({ path, code: y });
  }
  return out;
}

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

// One commit's details: `git show` with SHOW_FORMAT then --numstat lines.
export const SHOW_FORMAT = ["%H", "%P", "%an", "%ae", "%at", "%s", "%b"].join("%x1f") + "%x1e";
export function showArgs(hash) {
  return [...READ, "show", "--numstat", "--diff-merges=first-parent", `--format=${SHOW_FORMAT}`, hash, "--"];
}

// -> { hash, parents, author, email, at, subject, body, files: [{ path, add, del, binary }], add, del }
// Merges are measured against their first parent (what the merge brought in).
export function parseShow(text) {
  const cut = text.indexOf("\x1e");
  if (cut < 0) return null;
  const [hash, parents, author, email, at, subject, ...body] = text.slice(0, cut).split(US);
  const files = [];
  for (const line of text.slice(cut + 1).split("\n")) {
    const m = /^(-|\d+)\t(-|\d+)\t(.+)$/.exec(line);
    if (m) files.push({ path: m[3], add: m[1] === "-" ? 0 : +m[1], del: m[2] === "-" ? 0 : +m[2], binary: m[1] === "-" });
  }
  return {
    hash: hash.trim(), parents: parents ? parents.split(" ") : [], author, email, at: Number(at) || 0, subject, body: body.join(US).trim(), files,
    add: files.reduce((n, f) => n + f.add, 0), del: files.reduce((n, f) => n + f.del, 0),
  };
}

// A fixed-width +/- bar like git's: `width` cells split by add/del.
export function statBar(add, del, width = 12, max = add + del) {
  const total = add + del;
  if (!total || !max) return { plus: "", minus: "" };
  const cells = Math.max(1, Math.round((total / Math.max(max, total)) * width));
  const plus = Math.round((add / total) * cells);
  return { plus: "+".repeat(plus), minus: "-".repeat(cells - plus) };
}
