// What the Git environment's frames list, line by line: git data in, rows of one height
// out. Pure, node-tested. Every row has a `key`, the same after a refresh.
import { DIFF_LIMIT } from "../git/read.js";

// ---- words ----

// Seconds since the epoch -> "3 d", "5 h", "2 mo".
export function age(at, now = Date.now() / 1000) {
  const s = Math.max(0, now - at);
  for (const [unit, size] of [["y", 31536000], ["mo", 2592000], ["d", 86400], ["h", 3600], ["min", 60]]) if (s >= size) return `${Math.floor(s / size)} ${unit}`;
  return "now";
}
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const count = (f) => (f.binary ? "binary" : `+${f.add} -${f.del}`);

// Lines of at most `cols` characters, cut at spaces when there are any.
export function wrap(text, cols) {
  const out = [];
  for (let line of text.split("\n")) {
    while (line.length > cols) {
      const space = line.lastIndexOf(" ", cols), at = space > 0 ? space : cut(line, cols);
      out.push(line.slice(0, at));
      line = line.slice(space > 0 ? at + 1 : at);
    }
    out.push(line);
  }
  return out;
}
// Never between the two halves of an emoji.
const cut = (line, at) => (/[\uD800-\uDBFF]/.test(line[at - 1]) && at > 1 ? at - 1 : at);

// ---- lists ----

// Staged, unstaged and the rest, conflicts first. A file staged then edited again has
// two rows, each with its own state. `head` rows are titles.
export function changeRows(status, stats) {
  if (!status) return [];
  const groups = [["conflict", "conflicts", status.conflicts], ["staged", "staged", status.staged], ["unstaged", "unstaged", status.unstaged], ["untracked", "untracked", status.untracked]];
  return groups.filter(([, , files]) => files.length).flatMap(([kind, label, files]) => [
    { key: `head:${kind}`, head: true, kind, label, files: files.length },
    ...files.map((f) => ({ key: `${kind}:${f.path}`, kind, path: f.path, from: f.from ?? null, code: f.code, ...(stats?.[kind]?.[f.path] ?? {}) })),
  ]);
}

// The next row that can be selected, `by` rows away; stops at the ends.
export function step(rows, from, by) {
  const can = rows.flatMap((r, i) => (r.head ? [] : [i]));
  if (!can.length) return 0;
  let at = can.findIndex((i) => i >= from);
  if (at < 0) at = can.length - 1;
  return can[Math.max(0, Math.min(can.length - 1, at + by))];
}

// Where a selection is after a refresh: the same row, else what took its place.
export function find(rows, key, index) {
  const at = rows.findIndex((r) => r.key === key);
  return at >= 0 ? at : step(rows, Math.min(index, Math.max(0, rows.length - 1)), 0);
}

// ---- moves in the history (commits: newest first) ----

export const isTip = (c) => c.refs.branches.length > 0 || c.refs.remotes.length > 0;
export const isPush = (c) => c.refs.remotes.length > 0;
// The next commit like that after (by 1) or before (by -1) i; i when there is none.
export function seek(commits, i, by, like) {
  for (let j = i + by; j >= 0 && j < commits.length; j += by) if (like(commits[j])) return j;
  return i;
}

// ---- detail of a commit ----

// data: { message, files, error }. parent: which parent it is compared with.
export function commitRows(commit, data, parent, cols) {
  const rows = [], add = (key, row) => rows.push({ key, ...row });
  const say = (name, text, ink) => wrap(text, cols).forEach((line, i) => add(`${name}:${i}`, { text: line, ink }));
  if (data?.error) { say("error", data.error, "bad"); return rows; }
  const m = data?.message;
  say("subject", m?.subject ?? commit.subject, "strong");
  if (m?.body) { add("gap:body", { text: "" }); say("body", m.body, "text"); }
  add("gap:who", { text: "" });
  add("hash", { text: commit.hash, ink: "accent" });
  say("author", `${m ? `${m.author} <${m.email}>` : commit.author}, ${new Date(commit.at * 1000).toLocaleString()}`, "muted");
  if (m && m.committer !== m.author) say("committer", `committed by ${m.committer}, ${new Date(m.committed * 1000).toLocaleString()}`, "muted");
  if (commit.grafted) say("cut", "Shallow clone: this commit has parents, but they are not on this disk.", "warn");
  else if (!commit.parents.length) add("root", { text: "root commit: no parent", ink: "muted" });
  const merge = commit.parents.length > 1;
  commit.parents.forEach((hash, i) => add(`parent:${i}`, {
    parent: i, hash, ink: merge && i === parent ? "accent" : "muted",
    text: `${merge ? `${i === parent ? "●" : "○"} parent ${i + 1}` : "parent"} ${hash.slice(0, 7)}${merge && i === parent ? "  (compared)" : ""}`,
  }));
  if (!data?.files) return rows;
  const total = data.files.reduce((n, f) => ({ add: n.add + f.add, del: n.del + f.del }), { add: 0, del: 0 });
  add("gap:files", { text: "" });
  add("files", { text: `${plural(data.files.length, "file")}  +${total.add} -${total.del}${merge ? `  against parent ${parent + 1}` : ""}`, ink: "strong" });
  data.files.forEach((f, i) => add(`file:${f.path}`, { file: i, ...f }));
  return rows;
}

// ---- diff ----

// Long lines go on below, without a number. `line`: the diff line a row belongs to, so
// the same place can be found again at another width.
export function diffRows(diff, cols) {
  if (!diff) return [];
  const note = (text) => [{ key: "note", line: 0, kind: "note", old: null, new: null, text }];
  if (diff.error) return note(diff.error);
  if (diff.tooBig) return note(`Too long to show here (over ${DIFF_LIMIT.lines} lines or 1 MB).`);
  if (diff.binary) return note("Binary file: nothing to read here.");
  if (!diff.lines.length) return note("No change in the text (mode, name or empty file).");
  const rows = [];
  diff.lines.forEach((l, line) => {
    let text = l.text.replace(/\t/g, "    ").replace(/\r$/, "");
    for (let part = 0; part === 0 || text; part++) {
      const at = text.length > cols ? cut(text, cols) : text.length;
      rows.push({ key: `${line}:${part}`, line, kind: l.kind, old: part ? null : l.old, new: part ? null : l.new, text: text.slice(0, at), more: part > 0 });
      text = text.slice(at);
    }
  });
  return rows;
}
export const rowOfLine = (rows, line) => Math.max(0, rows.findIndex((r) => r.line === line));
